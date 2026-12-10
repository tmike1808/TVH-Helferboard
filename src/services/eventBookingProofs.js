const STORAGE_PREFIX = 'tvh:event-bookings:v1:'

function getStorage(storage) {
  if (storage) return storage
  if (typeof window === 'undefined') return null
  return window.localStorage
}

export function readEventBookingProofs(slug, storage) {
  const target = getStorage(storage)
  if (!target || !slug) return []

  try {
    const parsed = JSON.parse(target.getItem(`${STORAGE_PREFIX}${slug}`) ?? '[]')
    if (!Array.isArray(parsed)) return []

    return parsed.filter(proof => (
      typeof proof?.id === 'string'
      && typeof proof?.secret === 'string'
      && proof.id
      && proof.secret
    ))
  } catch {
    return []
  }
}

export function saveEventBookingProof(slug, proof, storage) {
  const target = getStorage(storage)
  if (!target || !slug || !proof?.id || !proof?.secret) return false

  try {
    const proofs = readEventBookingProofs(slug, target)
      .filter(item => item.id !== proof.id)
    proofs.push({ id: proof.id, secret: proof.secret })
    target.setItem(`${STORAGE_PREFIX}${slug}`, JSON.stringify(proofs))
    return true
  } catch {
    return false
  }
}

export function removeEventBookingProof(slug, bookingId, storage) {
  const target = getStorage(storage)
  if (!target || !slug || !bookingId) return false

  try {
    const proofs = readEventBookingProofs(slug, target)
      .filter(item => item.id !== bookingId)
    target.setItem(`${STORAGE_PREFIX}${slug}`, JSON.stringify(proofs))
    return true
  } catch {
    return false
  }
}

export function findEventBookingProof(slug, bookingId, storage) {
  return readEventBookingProofs(slug, storage)
    .find(proof => proof.id === bookingId) ?? null
}
