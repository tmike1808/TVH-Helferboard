import { supabase } from '../lib/supabase'
import {
  findEventBookingProof,
  readEventBookingProofs,
  removeEventBookingProof,
  settleEventBookingProof
} from './eventBookingProofs'
import { createEventBookingSubmitter } from './eventBookingRequests'
import { assertManagedEventAccess, loadManagedEventBundle } from './managedEventData'

export const createEventBooking = createEventBookingSubmitter(
  async (name, args) => supabase.rpc(name, args)
)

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
  const bookings = data ?? []
  bookings.forEach(booking => settleEventBookingProof(slug, booking.id))
  return bookings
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
  if (data?.booking_id !== bookingId || !['cancelled', 'already_cancelled'].includes(data.status)) {
    throw new Error('Das Austragen konnte nicht bestätigt werden. Bitte versuche es erneut.')
  }
  removeEventBookingProof(slug, bookingId)
  return data
}

export function getManagedEventBundle(slug, signal) {
  return loadManagedEventBundle(supabase, slug, signal)
}

export function verifyManagedEventAccess(eventId, signal) {
  return assertManagedEventAccess(supabase, eventId, signal)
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
