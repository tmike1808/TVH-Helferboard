import {
  readPendingEventBooking,
  removeEventBookingProof,
  savePendingEventBooking,
  settleEventBookingProof
} from './eventBookingProofs.js'

const REJECTED_CODES = new Set(['P0001', '22023', '22P02', '23514'])
const UNCERTAIN = 'Die Buchung konnte nicht bestätigt werden. Bitte versuche denselben Eintrag erneut.'

function createSecret(cryptoApi) {
  const bytes = cryptoApi.getRandomValues(new Uint8Array(32))
  return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('')
}

export function createEventBookingSubmitter(rpc, { storage, cryptoApi = globalThis.crypto } = {}) {
  const inFlight = new Map()

  async function submit(slug, shiftId, payload) {
    let order = readPendingEventBooking(slug, shiftId, storage)
    if (!order) {
      if (!payload) throw new Error('Der offene Auftrag ist in diesem Browser nicht mehr verfügbar.')
      if (!cryptoApi?.randomUUID || !cryptoApi?.getRandomValues) {
        throw new Error('Dieser Browser kann auf dieser Seite keinen sicheren Buchungsnachweis erstellen.')
      }
      order = {
        id: cryptoApi.randomUUID(),
        secret: createSecret(cryptoApi),
        payload: { ...payload, shiftId }
      }
      if (!savePendingEventBooking(slug, order, storage)) {
        throw new Error('Bitte erlaube den Browserspeicher, damit du dich später wieder austragen kannst.')
      }
    }

    let response
    try {
      response = await rpc('create_event_booking', {
        p_shift_id: shiftId,
        p_helper_name: order.payload.helperName,
        p_slot_kind: order.payload.slotKind,
        p_cake_variety: order.payload.cakeVariety || null,
        p_adult_self_declared: Boolean(order.payload.adultSelfDeclared),
        p_request_id: order.id,
        p_secret: order.secret
      })
    } catch {
      throw new Error(UNCERTAIN)
    }
    const { data, error } = response

    if (error) {
      if (!REJECTED_CODES.has(error.code)) throw new Error(UNCERTAIN)
      removeEventBookingProof(slug, order.id, storage)
      throw new Error(error.code === 'P0001'
        ? 'Der Platz ist nicht mehr frei oder der Dienst wurde geschlossen.'
        : 'Bitte prüfe deine Angaben und versuche es erneut.')
    }

    if (data?.booking_id !== order.id) throw new Error(UNCERTAIN)
    if (data.status === 'cancelled') {
      removeEventBookingProof(slug, order.id, storage)
      throw new Error('Diese Buchung wurde bereits ausgetragen.')
    }
    if (data.status !== 'booked') throw new Error(UNCERTAIN)
    settleEventBookingProof(slug, order.id, storage)
    return data
  }

  return (slug, shiftId, payload) => {
    const key = `${slug}:${shiftId}`
    if (!inFlight.has(key)) {
      const request = submit(slug, shiftId, payload).finally(() => inFlight.delete(key))
      inFlight.set(key, request)
    }
    return inFlight.get(key)
  }
}
