import assert from 'node:assert/strict'
import test from 'node:test'
import { createEventBookingSubmitter } from '../src/services/eventBookingRequests.js'
import {
  findEventBookingProof, readPendingEventBooking, settleEventBookingProof
} from '../src/services/eventBookingProofs.js'

const slug = 'deckert-cup'
const shiftId = 'shift-test'
const payload = { helperName: 'Testperson', slotKind: 'general' }

function memoryStorage() {
  const values = new Map()
  return {
    get length() { return values.size },
    key: index => [...values.keys()][index] ?? null,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  }
}

for (const lostAfterCommit of [false, true]) {
  test(`Wiederholung nach Reload, Serverantwort ${lostAfterCommit ? 'nach Speicherung verloren' : 'vor Verarbeitung ausgefallen'}`, async () => {
    const storage = memoryStorage()
    const requests = []
    const bookings = new Map()
    const rpc = async (_name, args) => {
      const pending = readPendingEventBooking(slug, shiftId, storage)
      assert.equal(pending.id, args.p_request_id)
      assert.equal(pending.secret, args.p_secret)
      assert.match(args.p_secret, /^[0-9a-f]{64}$/)
      requests.push(args)
      if (lostAfterCommit || requests.length > 1) bookings.set(args.p_request_id, args.p_secret)
      if (requests.length === 1) throw new TypeError('network')
      return { data: { booking_id: args.p_request_id, status: 'booked' } }
    }
    await assert.rejects(createEventBookingSubmitter(rpc, { storage })(slug, shiftId, payload), /denselben Eintrag erneut/)
    const id = requests[0].p_request_id
    assert.equal(findEventBookingProof(slug, id, storage).secret, requests[0].p_secret)
    const recovered = await createEventBookingSubmitter(rpc, { storage })(slug, shiftId)
    assert.equal(recovered.booking_id, id)
    assert.deepEqual(requests[0], requests[1])
    assert.equal(bookings.size, 1)
    assert.equal(readPendingEventBooking(slug, shiftId, storage), null)
    assert.equal(findEventBookingProof(slug, id, storage).secret, requests[0].p_secret)
  })
}

test('fehlender, gesperrter oder nicht schreibender Browserspeicher stoppt den RPC', async () => {
  for (const storage of [null, { setItem() { throw new Error('QuotaExceededError') } },
    { setItem() {}, getItem() { return null } }]) {
    let calls = 0
    const submit = createEventBookingSubmitter(async () => { calls++ }, { storage })
    await assert.rejects(submit(slug, shiftId, payload), /Browserspeicher/)
    assert.equal(calls, 0)
  }
})

test('gesperrter Zugriff auf window.localStorage wirft keine ungefangene Ausnahme', async () => {
  const oldWindow = globalThis.window
  globalThis.window = { get localStorage() { throw new Error('SecurityError') } }
  try {
    const submit = createEventBookingSubmitter(async () => assert.fail('Kein Netzwerkzugriff erlaubt'))
    await assert.rejects(submit(slug, shiftId, payload), /Browserspeicher/)
  } finally {
    if (oldWindow === undefined) delete globalThis.window
    else globalThis.window = oldWindow
  }
})

test('Doppelklick teilt einen Auftrag, spätere bewusste Eintragung erhält eigenen Schlüssel', async () => {
  const storage = memoryStorage()
  const calls = []
  let release
  const blocked = new Promise(resolve => { release = resolve })
  const submit = createEventBookingSubmitter(async (_name, args) => {
    calls.push(args.p_request_id)
    await blocked
    return { data: { booking_id: args.p_request_id, status: 'booked' } }
  }, { storage })

  const first = submit(slug, shiftId, payload)
  assert.equal(submit(slug, shiftId, payload), first)
  release()
  await first
  await submit(slug, shiftId, payload)
  assert.equal(new Set(calls).size, 2)
})

test('vorläufiger Nachweis überlebt eine Schreibexception beim Bestätigen und ermöglicht Austragen', async () => {
  const storage = memoryStorage()
  const setItem = storage.setItem
  const submit = createEventBookingSubmitter(async (_name, args) => {
    storage.setItem = () => { throw new Error('QuotaExceededError') }
    return { data: { booking_id: args.p_request_id, status: 'booked' } }
  }, { storage })

  const { booking_id: id } = await submit(slug, shiftId, payload)
  assert.equal(readPendingEventBooking(slug, shiftId, storage).id, id)
  assert.equal(findEventBookingProof(slug, id, storage).id, id)
  storage.setItem = setItem
  settleEventBookingProof(slug, id, storage)
  assert.equal(readPendingEventBooking(slug, shiftId, storage), null)
  assert.equal(findEventBookingProof(slug, id, storage).id, id)
})

test('eindeutige Serverablehnung räumt den Auftrag auf, verlorene Browserdaten liefern keinen Nachweis', async () => {
  const storage = memoryStorage()
  const submit = createEventBookingSubmitter(async () => ({ error: { code: 'P0001' } }), { storage })
  await assert.rejects(submit(slug, shiftId, payload), /nicht mehr frei/)
  assert.equal(readPendingEventBooking(slug, shiftId, storage), null)
  const otherBrowser = memoryStorage()
  const retry = createEventBookingSubmitter(async () => assert.fail('Keine Wiederholung ohne Auftrag'), { storage: otherBrowser })
  await assert.rejects(retry(slug, shiftId), /nicht mehr verfügbar/)
})
