import assert from 'node:assert/strict'
import test from 'node:test'
import { CALENDAR_EVENTS } from '../src/domain/calendarEvents.js'
import { calculateDashboardKpis, filterDashboardGames } from '../src/utils/dashboardFilters.js'
import {
  createCalendarMonth,
  followCalendarEventLink,
  getCalendarEventHref,
  getCalendarMatchdayGroups,
  getCalendarSelection
} from '../src/utils/matchdayCalendar.js'
import {
  createDashboardPreferences,
  readDashboardPreferences,
  saveDashboardPreferences
} from '../src/services/dashboardPreferences.js'

const teams = [
  { id: 'herren', category: 'Aktive' },
  { id: 'jugend', category: 'Jugend' }
]
const roles = [{ id: 'verkauf', name: 'Verkauf', category: 'Aktive', slots: 1 }]
const games = [
  { id: 'sonntag', team_id: 'herren', start_time: '2027-01-17T14:00:00+01:00', is_home: true },
  { id: 'samstag', team_id: 'herren', start_time: '2027-01-23T18:00:00+01:00', is_home: true },
  { id: 'wochenende', team_id: 'herren', start_time: '2027-01-24T11:00:00+01:00', is_home: true }
]
const now = new Date('2027-01-01T10:00:00Z')

function month(matchdayGroups = [], events = CALENDAR_EVENTS) {
  return createCalendarMonth('2027-01', matchdayGroups, events)
}

test('Januar markiert den 16. Januar als Cup und den Freitagsaufbau nicht', () => {
  const cells = month()
  assert.deepEqual(cells.filter(cell => cell.event).map(cell => cell.dateKey), ['2027-01-16'])
  assert.equal(cells.find(cell => cell.dateKey === '2027-01-16').event.label, 'Deckert Cup')
  assert.equal(cells.find(cell => cell.dateKey === '2027-01-15').event, null)
  assert(createCalendarMonth('2026-12', [], CALENDAR_EVENTS).every(cell => !cell.event))
})

const filterCases = [
  ['Kategorie', { selectedCategory: 'Jugend' }],
  ['Mannschaft', { selectedTeamIds: ['jugend'] }],
  ['Rolle', { selectedRoleNames: ['Schiri'] }],
  ['offene Rollen', {
    selectedRoleNames: ['Verkauf'],
    openSelectedRolesOnly: true,
    assignments: games.map(game => ({ game_id: game.id, role_id: 'verkauf' }))
  }]
]

for (const [label, filters] of filterCases) {
  test(`Cup bleibt sichtbar, wenn der Filter für ${label} alle Spiele ausblendet`, () => {
    const filtered = filterDashboardGames({ games, teams, roles, assignments: [], now, ...filters })
    assert.deepEqual(filtered, [])
    const cells = month(getCalendarMatchdayGroups(filtered))
    assert.equal(cells.find(cell => cell.dateKey === '2027-01-16').event.slug, 'deckert-cup')
  })
}

test('aktivierter Cup-Link übergibt den Veranstaltungsschlüssel und besitzt das direkte Linkziel', () => {
  const { event } = month().find(cell => cell.dateKey === '2027-01-16')
  let prevented = false
  let destination
  followCalendarEventLink({ button: 0, preventDefault() { prevented = true } }, event.slug, slug => {
    destination = getCalendarEventHref(slug)
  })
  assert.equal(getCalendarEventHref(event.slug), '?event=deckert-cup')
  assert.equal(destination, '?event=deckert-cup')
  assert(prevented)
})

test('modifizierter Klick behält das native Linkverhalten', () => {
  for (const click of [{ button: 0, ctrlKey: true }, { button: 1 }, { button: 0, defaultPrevented: true }]) {
    followCalendarEventLink({ ...click, preventDefault: assert.fail }, 'deckert-cup', assert.fail)
  }
})

test('Cup bleibt von Wochenendgruppierung und regulärer Spieltagsauswahl getrennt', () => {
  const groups = getCalendarMatchdayGroups(games)
  const marked = month(groups).filter(cell => cell.matchday)
  assert.deepEqual(marked.map(cell => cell.dateKey), ['2027-01-17', '2027-01-23', '2027-01-24'])
  assert.equal(marked[1].matchday.id, marked[2].matchday.id)
  assert.deepEqual(getCalendarSelection([marked[0].matchday.id], marked[1].matchday.id), [marked[1].matchday.id])
  assert.deepEqual(getCalendarSelection([marked[1].matchday.id], marked[2].matchday.id), [])
  assert.equal(month(groups).find(cell => cell.dateKey === '2027-01-16').matchday, null)
})

test('Veranstaltung und regulärer Spieltag können dieselbe Kalenderzelle belegen', () => {
  const groups = getCalendarMatchdayGroups(games)
  const furtherEvent = { date: '2027-01-23', slug: 'weiteres-turnier', label: 'Weiteres Turnier' }
  const cell = month(groups, [...CALENDAR_EVENTS, furtherEvent]).find(item => item.dateKey === furtherEvent.date)
  assert.equal(cell.event, furtherEvent)
  assert.equal(cell.matchday.id, groups[1].id)
})

test('Cup-Navigation ändert die aktuelle Auswahl und die gespeicherte Ansicht nicht', () => {
  const selection = Object.freeze({
    selectedCategory: 'Aktive',
    selectedTeamIds: Object.freeze(['herren']),
    selectedRoleNames: Object.freeze(['Verkauf']),
    openSelectedRolesOnly: true,
    selectedMatchdayIds: Object.freeze(['2027-01-17'])
  })
  let stored
  const storage = {
    getItem: () => stored,
    setItem: (_key, value) => { stored = value }
  }
  saveDashboardPreferences(selection, storage)
  const before = stored
  let openedEvent
  followCalendarEventLink({ button: 0, preventDefault() {} }, 'deckert-cup', slug => { openedEvent = slug })
  assert.equal(openedEvent, 'deckert-cup')
  assert.equal(stored, before)
  assert.deepEqual(readDashboardPreferences(storage).preferences, createDashboardPreferences(selection))
  assert.deepEqual(selection.selectedMatchdayIds, ['2027-01-17'])
})

test('Heimspiele, offene Dienste und Helfereinträge bleiben reguläre KPIs', () => {
  const assignments = [{ game_id: 'sonntag', role_id: 'verkauf' }]
  const groups = getCalendarMatchdayGroups(games)
  const calendarMatchdayGames = [...new Set(month(groups).flatMap(cell => cell.matchday?.games ?? []))]
  assert.deepEqual(calculateDashboardKpis({ games: calendarMatchdayGames, teams, roles, assignments }), {
    homeGames: 3,
    openTasks: 2,
    assignmentCount: 1,
    teamCount: 1
  })
})
