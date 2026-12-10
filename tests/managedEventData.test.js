import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadManagedEventBundle } from '../src/services/managedEventData.js'

function clientFixture({ allow = true, bookings = [] } = {}) {
  const calls = []
  const data = { events: [{ id: 'event', slug: 'deckert-cup' }], event_matches: [], event_shifts: [], event_bookings: bookings }
  return {
    calls,
    from(table) {
      let rows = data[table]
      const state = { table, filters: [] }
      calls.push(state)
      const query = {
        select(columns) { state.columns = columns; return query },
        eq(field, value) { state.filters.push([field, value]); return query },
        order(field) { state.sort = field; return query },
        limit(max) { state.limit = max; return query },
        is(field, value) { state.filters.push([field, value]); rows = rows.filter(row => row[field] === value); return query },
        gt(field, value) { rows = rows.filter(row => row[field] > value); return query },
        abortSignal(signal) { state.signal = signal; return query },
        async single() { return { data: rows[0], error: null } },
        then(resolve) { return resolve({ data: rows.slice(0, state.limit), error: null }) }
      }
      return query
    },
    rpc(name, args) {
      calls.push({ name, args })
      return { abortSignal: () => Promise.resolve({ data: allow, error: null }) }
    }
  }
}

test('zustandsfreier Verwaltungsabruf liest aktive Buchungen über mehrere Seiten und nur benötigte Felder', async () => {
  const bookings = Array.from({ length: 205 }, (_, i) => ({
    id: String(i).padStart(3, '0'), shift_id: 'shift', helper_name: 'Synthetischer Name',
    slot_kind: i % 2 ? 'general' : 'adult', cancelled_at: i === 9 ? '2027-01-16' : null
  }))
  const client = clientFixture({ bookings })
  const signal = new AbortController().signal
  const result = await loadManagedEventBundle(client, 'deckert-cup', signal)
  assert.equal(result.bookings.length, 204)
  assert.equal(new Set(result.bookings.map(booking => booking.id)).size, 204)
  assert(result.bookings.every(booking => booking.id !== '009'))
  const requests = client.calls.filter(call => call.table === 'event_bookings')
  assert.equal(requests.length, 2)
  assert(requests.every(call => call.columns === 'id,shift_id,helper_name,slot_kind,cake_variety,adult_self_declared' && call.signal === signal))
  assert.deepEqual(client.calls.at(-1), { name: 'can_manage_event', args: { p_event_id: 'event' } })
})

test('bei einem Berechtigungswechsel verwirft der Verwaltungsabruf bereits gelesene Daten', async () => {
  const client = clientFixture({ allow: false, bookings: [{ id: '1', cancelled_at: null }] })
  await assert.rejects(loadManagedEventBundle(client, 'deckert-cup', new AbortController().signal), /Veranstaltungszugriff/)
})
