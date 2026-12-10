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

test('Deckert Cup has 110 helper places plus 15 separate cake places', () => {
  assert.deepEqual(getDeckertCupCapacitySummary(), {
    tournamentCapacity: 86,
    matchCapacity: 24,
    helperCapacity: 110,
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
    { startsAt: '19:00', endsAt: null, capacity: 8 }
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
  assert(adultShifts.filter(shift => shift.service === 'Popcorn-Verkauf')
    .every(shift => shift.capacity === 2 && shift.minimumStaff === 1))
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
  assert.deepEqual(getEventStaffingStatus(shift), { minimumStaff: 2, ready: false, missingAdult: false })
  assert.equal(getEventStaffingStatus({ ...shift, booked_count: 2 }).ready, true)
  assert.equal(getEventStaffingStatus({ ...shift, minimum_staff: 1 }).ready, true)
  assert.equal(getEventStaffingStatus({ ...shift, minimum_staff: null }).ready, false)
  assert.equal(getEventStaffingStatus({ ...shift, booked_count: 2, minimum_confirmed: false }).ready, false)
  assert.equal(getEventStaffingStatus({ ...shift, booked_count: 2, is_cake: true }).ready, false)
  const adultShift = { ...shift, booked_count: 2, adult_slots: 1 }
  assert.equal(getEventStaffingStatus({ ...adultShift, adult_booked: 0 }).ready, false)
  assert.equal(getEventStaffingStatus({ ...adultShift, adult_booked: 1 }).ready, true)
})

const staffingCases = [
  ['Popcorn-Verkauf', 2, 1, [
    [0, 0, false], [0, 1, false], [1, 0, true], [1, 1, true], [0, 2, false]
  ]],
  ['Verkauf', 3, 2, [
    [0, 0, false], [0, 1, false], [0, 2, false], [1, 0, false], [1, 1, true], [1, 2, true]
  ]]
]

for (const [service, capacity, minimum, cases] of staffingCases) {
  test(`${service}: ganze Statusmatrix einschließlich Austragen und freier Plätze`, () => {
    const seed = DECKERT_CUP_TOURNAMENT_SHIFTS.find(shift => shift.service === service)
    assert.equal(seed.capacity, capacity)
    assert.equal(seed.minimumStaff, minimum)
    for (const [adults, others, ready] of cases) {
      const shift = {
        capacity, minimum_confirmed: true, minimum_staff: minimum,
        adult_slots: seed.adultSlots, adult_booked: adults, booked_count: adults + others
      }
      const status = getEventStaffingStatus(shift)
      assert.equal(status.ready, ready, `${adults} Erwachsene, ${others} weitere Helfer`)
      assert.equal(status.missingAdult, adults === 0)
      if (ready) {
        const afterCancellation = { ...shift, adult_booked: 0, booked_count: shift.booked_count - 1 }
        assert.equal(getEventStaffingStatus(afterCancellation).ready, false)
      }
    }
    const atMinimum = { minimum_confirmed: true, minimum_staff: minimum, adult_slots: 1, adult_booked: 1, booked_count: minimum }
    assert.equal(getEventStaffingStatus(atMinimum).ready, true)
    assert.equal(capacity - atMinimum.booked_count, 1)
  })
}

test('Friday setup has minimum 4, Saturday setup starts at 08:30 and Saturday teardown has minimum 5', () => {
  const setupAndTeardown = DECKERT_CUP_TOURNAMENT_SHIFTS.filter(shift => (
    shift.service === 'Aufbau' || shift.service === 'Abbau'
  ))
  assert.deepEqual(setupAndTeardown.map(shift => shift.minimumStaff), [4, null, 5])
  assert.deepEqual(setupAndTeardown.map(shift => shift.minimumConfirmed), [true, false, true])
  assert.equal(setupAndTeardown[1].startsAt, '08:30')
  assert.equal(setupAndTeardown[1].participation, 'Ab D-Jugend.')
})

test('six unpublished matches each provide the four specified game places', () => {
  assert.equal(DECKERT_CUP_MATCHES.length, 6)
  DECKERT_CUP_MATCHES.forEach(match => {
    assert.equal(match.status, 'draft')
    assert.equal(match.roles.reduce((sum, role) => sum + role.capacity, 0), 4)
    assert.deepEqual(match.roles.map(role => role.service), ['Wischer', 'Zeitnehmer', 'Sekretär'])
    assert.deepEqual(match.roles[0], { service: 'Wischer', capacity: 2, minimumStaff: 1 })
  })
})

test('migration protects the last place and cancellation proof server-side', async () => {
  const migration = await readFile(
    new URL('../supabase/migrations/20261210000100_deckert_cup_events.sql', import.meta.url),
    'utf8'
  )

  assert.match(migration, /for update of shift/i)
  assert.match(migration, /pg_advisory_xact_lock\(hashtextextended\(p_request_id::text, 0\)\)/i)
  assert.match(migration, /active_count >= target_shift\.capacity/i)
  assert.match(migration, /request_id uuid not null unique/i)
  assert.match(migration, /secret_hash bytea not null/i)
  assert.match(migration, /booking\.secret_hash is distinct from extensions\.digest/i)
  assert.match(migration, /release_status <> 'released' or start_time is not null/i)
  const bookingFunction = migration.slice(migration.indexOf('create or replace function public.create_event_booking('))
  assert.match(bookingFunction, /shift\.release_status = 'released'[\s\S]*?match\.release_status in \('placeholder', 'released'\)/i)
  assert.doesNotMatch(migration, /grant select[^;]+event_bookings[^;]+to anon/is)
})
