import { supabase } from '../lib/supabase'
import {
  findEventBookingProof,
  readEventBookingProofs,
  removeEventBookingProof,
  saveEventBookingProof
} from './eventBookingProofs'

function createSecret() {
  const values = new Uint32Array(8)
  crypto.getRandomValues(values)
  return [...values].map(value => value.toString(16).padStart(8, '0')).join('')
}

function assertNoError(error) {
  if (error) throw error
}

export async function getPublicEvent(slug) {
  const { data, error } = await supabase.rpc('get_event_dashboard', {
    p_slug: slug
  })
  assertNoError(error)
  return data
}

export async function getOwnEventBookings(slug) {
  const proofs = readEventBookingProofs(slug)
  if (proofs.length === 0) return []

  const { data, error } = await supabase.rpc('get_own_event_bookings', {
    p_proofs: proofs
  })
  assertNoError(error)
  return data ?? []
}

export async function createEventBooking(slug, payload) {
  const secret = createSecret()
  const requestId = crypto.randomUUID()
  const { data, error } = await supabase.rpc('create_event_booking', {
    p_shift_id: payload.shiftId,
    p_helper_name: payload.helperName,
    p_slot_kind: payload.slotKind,
    p_cake_variety: payload.cakeVariety || null,
    p_adult_self_declared: Boolean(payload.adultSelfDeclared),
    p_request_id: requestId,
    p_secret: secret
  })
  assertNoError(error)

  if (!data?.booking_id) {
    throw new Error('Die Buchung wurde nicht bestätigt.')
  }

  if (!saveEventBookingProof(slug, { id: data.booking_id, secret })) {
    throw new Error(
      'Die Buchung wurde gespeichert, aber der Austragenachweis konnte nicht im Browser abgelegt werden.'
    )
  }

  return data
}

export async function cancelEventBooking(slug, bookingId) {
  const proof = findEventBookingProof(slug, bookingId)
  if (!proof) {
    throw new Error('Der Buchungsnachweis fehlt in diesem Browser.')
  }

  const { data, error } = await supabase.rpc('cancel_event_booking', {
    p_booking_id: bookingId,
    p_secret: proof.secret
  })
  assertNoError(error)
  removeEventBookingProof(slug, bookingId)
  return data
}

export async function getManagedEventBundle(slug) {
  const { data: event, error: eventError } = await supabase
    .from('events')
    .select('*')
    .eq('slug', slug)
    .single()
  assertNoError(eventError)

  const [matchesResult, shiftsResult, bookingsResult] = await Promise.all([
    supabase.from('event_matches').select('*').eq('event_id', event.id).order('sort_order'),
    supabase.from('event_shifts').select('*').eq('event_id', event.id).order('date').order('sort_order'),
    supabase.from('event_bookings').select('*').eq('event_id', event.id).is('cancelled_at', null).order('created_at')
  ])

  assertNoError(matchesResult.error)
  assertNoError(shiftsResult.error)
  assertNoError(bookingsResult.error)

  return {
    event,
    matches: matchesResult.data ?? [],
    shifts: shiftsResult.data ?? [],
    bookings: bookingsResult.data ?? []
  }
}

export async function updateManagedEvent(eventId, updates) {
  const { error } = await supabase.from('events').update(updates).eq('id', eventId)
  assertNoError(error)
}

export async function updateManagedShift(shiftId, updates) {
  const { error } = await supabase.from('event_shifts').update(updates).eq('id', shiftId)
  assertNoError(error)
}

export async function updateManagedMatch(matchId, updates) {
  const { error } = await supabase.from('event_matches').update(updates).eq('id', matchId)
  assertNoError(error)
}

export async function confirmAdultBooking(bookingId, confirmed) {
  const { error } = await supabase
    .from('event_bookings')
    .update({ adult_confirmed: Boolean(confirmed) })
    .eq('id', bookingId)
    .eq('slot_kind', 'adult')
  assertNoError(error)
}
