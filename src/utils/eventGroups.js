import { getGameCalendarDay } from './formatDateTime.js'

export function groupEventShifts(shifts, matchById) {
  const groups = new Map()

  for (const shift of shifts) {
    const match = matchById.get(shift.match_id)
    const date = getGameCalendarDay(match?.start_time)?.dateKey ?? shift.date
    const service = match ? 'Spieldienste' : shift.service
    const key = `${date}|${service}`

    if (!groups.has(key)) {
      groups.set(key, { key, date, service, shifts: [], matches: new Map() })
    }

    const group = groups.get(key)
    group.shifts.push(shift)
    if (match) {
      if (!group.matches.has(match.id)) {
        group.matches.set(match.id, { match, shifts: [] })
      }
      group.matches.get(match.id).shifts.push(shift)
    }
  }

  return [...groups.values()].sort((first, second) => {
    const dateOrder = first.date.localeCompare(second.date)
    if (dateOrder !== 0) return dateOrder

    return Number(second.matches.size > 0) - Number(first.matches.size > 0)
  })
}

export function filterEventGroups(groups, services) {
  return services.length ? groups.filter(group => services.includes(group.service)) : groups
}
