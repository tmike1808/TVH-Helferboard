import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  DECKERT_CUP_CAKE_CAPACITY,
  DECKERT_CUP_DATES,
  DECKERT_CUP_MATCHES,
  DECKERT_CUP_TOURNAMENT_SHIFTS,
  getDeckertCupCapacitySummary
} from '../src/domain/deckertCup.js'
import { getEventStaffingStatus } from '../src/utils/staffingStatus.js'

test('Deckert Cup has 112 helper places plus 15 separate cake places', () => {
  assert.deepEqual(getDeckertCupCapacitySummary(), {
    tournamentCapacity: 88,
    matchCapacity: 24,
    helperCapacity: 112,
    cakeCapacity: 15
  })
  assert.equal(DECKERT_CUP_CAKE_CAPACITY, 15)
})

test('Friday setup and all specified shift grids are represented', () => {
  const fridaySetup = DECKERT_CUP_TOURNAMENT_SHIFTS.find(shift => (
    shift.date === DECKERT_CUP_DATES.setup
    && shift.service === 'Aufbau'
  ))
  assert.deepEqual(
    { startsAt: fridaySetup.startsAt, endsAt: fridaySetup.endsAt, capacity: fridaySetup.capacity },
    { startsAt: '19:00', endsAt: null, capacity: 10 }
  )

  assert.equal(DECKERT_CUP_TOURNAMENT_SHIFTS.filter(shift => shift.service === 'Verkauf').length, 6)
  assert.equal(DECKERT_CUP_TOURNAMENT_SHIFTS.filter(shift => shift.service === 'Popcorn-Verkauf').length, 6)
  assert.equal(DECKERT_CUP_TOURNAMENT_SHIFTS.filter(shift => shift.service === 'Eintritt/Kasse').length, 8)
  assert.equal(DECKERT_CUP_TOURNAMENT_SHIFTS.filter(shift => shift.service === 'Ordner').length, 6)
})

test('sale and popcorn reserve exactly one adult place per shift', () => {
  const adultShifts = DECKERT_CUP_TOURNAMENT_SHIFTS.filter(shift => (
    ['Verkauf', 'Popcorn-Verkauf'].includes(shift.service)
  ))
  assert.equal(adultShifts.length, 12)
  adultShifts.forEach(shift => assert.equal(shift.adultSlots, 1))
})

test('Deckert Cup confirms cash-desk minimums by shift and two stewards per shift', () => {
  const cashDesk = DECKERT_CUP_TOURNAMENT_SHIFTS.filter(shift => shift.service === 'Eintritt/Kasse')
  const stewards = DECKERT_CUP_TOURNAMENT_SHIFTS.filter(shift => shift.service === 'Ordner')

  assert.deepEqual(cashDesk.map(shift => shift.minimumStaff), [2, 2, 2, 1, 1, 1, 1, 1])
  assert(cashDesk.every(shift => shift.minimumConfirmed && !shift.participation))
  assert(stewards.every(shift => shift.minimumStaff === 2 && shift.capacity === 3 && shift.minimumConfirmed))
})

test('a shift is ready at its confirmed minimum and when its adult requirement is met', () => {
  const shift = { minimum_confirmed: true, minimum_staff: 2, booked_count: 1 }
  assert.deepEqual(getEventStaffingStatus(shift), { minimumStaff: 2, ready: false })
  assert.equal(getEventStaffingStatus({ ...shift, booked_count: 2 }).ready, true)
  assert.equal(getEventStaffingStatus({ ...shift, minimum_staff: 1 }).ready, true)
  assert.equal(getEventStaffingStatus({ ...shift, minimum_staff: null }).ready, false)
  assert.equal(getEventStaffingStatus({ ...shift, booked_count: 2, minimum_confirmed: false }).ready, false)
  assert.equal(getEventStaffingStatus({ ...shift, booked_count: 2, is_cake: true }).ready, false)
  const adultShift = { ...shift, booked_count: 2, adult_slots: 1 }
  assert.equal(getEventStaffingStatus({ ...adultShift, adult_confirmed: 0 }).ready, false)
  assert.equal(getEventStaffingStatus({ ...adultShift, adult_confirmed: 1 }).ready, true)
})

test('six unpublished matches each provide the four specified game places', () => {
  assert.equal(DECKERT_CUP_MATCHES.length, 6)
  DECKERT_CUP_MATCHES.forEach(match => {
    assert.equal(match.status, 'draft')
    assert.equal(match.roles.reduce((sum, role) => sum + role.capacity, 0), 4)
    assert.deepEqual(match.roles.map(role => role.service), ['Wischer', 'Zeitnehmer', 'Sekretär'])
  })
})

test('migration protects the last place and cancellation proof server-side', async () => {
  const migration = await readFile(
    new URL('../supabase/migrations/20261210000100_deckert_cup_events.sql', import.meta.url),
    'utf8'
  )

  assert.match(migration, /for update of shift/i)
  assert.match(migration, /active_count >= target_shift\.capacity/i)
  assert.match(migration, /request_id uuid not null unique/i)
  assert.match(migration, /secret_hash bytea not null/i)
  assert.match(migration, /booking\.secret_hash is distinct from extensions\.digest/i)
  assert.match(migration, /release_status = 'draft' or \(pairing is not null and start_time is not null\)/i)
  assert.doesNotMatch(migration, /grant select[^;]+event_bookings[^;]+to anon/is)
})
