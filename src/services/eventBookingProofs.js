const LEGACY_PREFIX = 'tvh:event-bookings:v1:'
const STORAGE_PREFIX = 'tvh:event-bookings:v2:'

function getStorage(storage) {
  try {
    return storage === undefined ? globalThis.window?.localStorage : storage
  } catch {
    return null
  }
}

function isProof(value) {
  return typeof value?.id === 'string' && value.id
    && typeof value.secret === 'string' && value.secret
}

function keysForSlug(slug, storage) {
  const prefix = `${STORAGE_PREFIX}${slug}:`
  return Array.from({ length: storage.length }, (_, index) => storage.key(index))
    .filter(key => key?.startsWith(prefix))
}

function readLegacyProofs(slug, storage) {
  try {
    const saved = JSON.parse(storage.getItem(`${LEGACY_PREFIX}${slug}`) ?? '[]')
    return Array.isArray(saved) ? saved.filter(isProof) : []
  } catch {
    return []
  }
}

function readRecord(storage, key) {
  try {
    const record = JSON.parse(storage.getItem(key))
    return isProof(record) ? record : null
  } catch {
    return null
  }
}

export function readEventBookingProofs(slug, storage) {
  const target = getStorage(storage)
  if (!target || !slug) return []

  try {
    const proofs = new Map(readLegacyProofs(slug, target).map(proof => [proof.id, proof]))
    for (const key of keysForSlug(slug, target)) {
      const record = readRecord(target, key)
      if (record) proofs.set(record.id, record)
    }
    return [...proofs.values()].map(({ id, secret }) => ({ id, secret }))
  } catch {
    return []
  }
}

function saveRecord(slug, record, storage) {
  const target = getStorage(storage)
  if (!target || !slug || !isProof(record)) return false

  try {
    const key = `${STORAGE_PREFIX}${slug}:${record.id}`
    const value = JSON.stringify(record)
    target.setItem(key, value)
    return target.getItem(key) === value
  } catch {
    return false
  }
}

export function saveEventBookingProof(slug, { id, secret }, storage) {
  return saveRecord(slug, { id, secret }, storage)
}

export function savePendingEventBooking(slug, { id, secret, payload }, storage) {
  return saveRecord(slug, { id, secret, payload }, storage)
}

export function readPendingEventBooking(slug, shiftId, storage) {
  const target = getStorage(storage)
  if (!target || !slug || !shiftId) return null

  try {
    for (const key of keysForSlug(slug, target)) {
      const record = readRecord(target, key)
      if (record?.payload?.shiftId === shiftId) return record
    }
  } catch {
    return null
  }
  return null
}

export function settleEventBookingProof(slug, id, storage) {
  const target = getStorage(storage)
  if (!target || !slug || !id) return

  const record = readRecord(target, `${STORAGE_PREFIX}${slug}:${id}`)
  // Ein fehlgeschlagenes Umschreiben lässt den ursprünglichen Nachweis stehen.
  if (record?.payload) saveEventBookingProof(slug, record, target)
}

export function removeEventBookingProof(slug, bookingId, storage) {
  const target = getStorage(storage)
  if (!target || !slug || !bookingId) return false

  try {
    target.removeItem(`${STORAGE_PREFIX}${slug}:${bookingId}`)
    const legacy = readLegacyProofs(slug, target)
    const remaining = legacy.filter(item => item.id !== bookingId)
    if (remaining.length !== legacy.length) {
      target.setItem(`${LEGACY_PREFIX}${slug}`, JSON.stringify(remaining))
    }
    return true
  } catch {
    return false
  }
}

export function findEventBookingProof(slug, bookingId, storage) {
  return readEventBookingProofs(slug, storage)
    .find(proof => proof.id === bookingId) ?? null
}
