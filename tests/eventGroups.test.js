import assert from 'node:assert/strict'
import test from 'node:test'
import { filterEventGroups, groupEventShifts } from '../src/utils/eventGroups.js'

test('Dienstgruppen lassen sich über mehrere Tage und in Kombination filtern', () => {
  const shifts = [
    { date: '2027-01-16', service: 'Aufbau' },
    { date: '2027-01-16', service: 'Verkauf' },
    { date: '2027-01-15', service: 'Aufbau' },
    { date: '2027-01-16', service: 'Kuchenspende' }
  ]
  const groups = groupEventShifts(shifts, new Map())

  assert.deepEqual(filterEventGroups(groups, []).map(group => group.key), [
    '2027-01-15|Aufbau', '2027-01-16|Aufbau', '2027-01-16|Verkauf', '2027-01-16|Kuchenspende'
  ])
  assert.deepEqual(filterEventGroups(groups, ['Aufbau', 'Kuchenspende']).map(group => group.key), [
    '2027-01-15|Aufbau', '2027-01-16|Aufbau', '2027-01-16|Kuchenspende'
  ])
})

test('Spieldienste bleiben je Platzhalterspiel zusammen und folgen dem Anstoßdatum', () => {
  const matches = Array.from({ length: 6 }, (_, index) => ({
    id: String(index),
    start_time: '2027-01-17T10:00:00+01:00'
  }))
  const roles = [
    { service: 'Wischer', capacity: 2 },
    { service: 'Zeitnehmer', capacity: 1 },
    { service: 'Sekretär', capacity: 1 }
  ]
  const shifts = matches.flatMap(match => roles.map(role => ({
    ...role, match_id: match.id, date: '2027-01-16'
  })))
  const groups = groupEventShifts(shifts, new Map(matches.map(match => [match.id, match])))
  const [group] = filterEventGroups(groups, ['Spieldienste'])

  assert.equal(groups.length, 1)
  assert.equal(group.date, '2027-01-17')
  assert.equal(group.matches.size, 6)
  for (const { shifts } of group.matches.values()) {
    assert.deepEqual(shifts.map(({ service, capacity }) => ({ service, capacity })), roles)
  }
})

test('Spieldienste stehen am Turniertag vor den übrigen Dienstgruppen', () => {
  const shifts = [
    { date: '2027-01-15', service: 'Aufbau' },
    { date: '2027-01-16', service: 'Aufbau' },
    { date: '2027-01-16', service: 'Verkauf' },
    { date: '2027-01-16', service: 'Wischer', match_id: 'game-1' },
    { date: '2027-01-16', service: 'Ordner' }
  ]
  const groups = groupEventShifts(shifts, new Map([['game-1', { id: 'game-1' }]]))

  assert.deepEqual(groups.map(group => group.key), [
    '2027-01-15|Aufbau', '2027-01-16|Spieldienste', '2027-01-16|Aufbau',
    '2027-01-16|Verkauf', '2027-01-16|Ordner'
  ])
})
