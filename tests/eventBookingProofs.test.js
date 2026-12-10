import assert from 'node:assert/strict'
import test from 'node:test'
import {
  findEventBookingProof,
  readEventBookingProofs,
  removeEventBookingProof,
  saveEventBookingProof
} from '../src/services/eventBookingProofs.js'

function createStorage() {
  const values = new Map()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  }
}

test('booking proof survives a reload in the same browser storage', () => {
  const storage = createStorage()
  const proof = { id: 'booking-1', secret: 'private-secret' }

  assert.equal(saveEventBookingProof('deckert-cup', proof, storage), true)
  assert.deepEqual(readEventBookingProofs('deckert-cup', storage), [proof])
  assert.deepEqual(findEventBookingProof('deckert-cup', 'booking-1', storage), proof)
})

test('individual cake or helper proof can be removed without touching another', () => {
  const storage = createStorage()
  saveEventBookingProof('deckert-cup', { id: 'one', secret: 'a' }, storage)
  saveEventBookingProof('deckert-cup', { id: 'two', secret: 'b' }, storage)

  assert.equal(removeEventBookingProof('deckert-cup', 'one', storage), true)
  assert.deepEqual(readEventBookingProofs('deckert-cup', storage), [
    { id: 'two', secret: 'b' }
  ])
})

test('corrupt local storage does not expose or invent a proof', () => {
  const storage = createStorage()
  storage.setItem('tvh:event-bookings:v1:deckert-cup', '{broken')
  assert.deepEqual(readEventBookingProofs('deckert-cup', storage), [])
})
