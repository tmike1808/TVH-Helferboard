import { formatEventDate, formatEventDateTime, formatEventTime, toDateTimeLocal } from './eventFormatting.js'
import { groupEventShifts } from './eventGroups.js'
import { getEventStaffingStatus } from './staffingStatus.js'

const nameOrder = new Intl.Collator('de')
const slotKinds = {
  general: 'Allgemeiner Helferplatz',
  adult: 'Erwachsenenplatz',
  cake: 'Kuchenzusage'
}

export function buildEventRoster({ event, matches, shifts, bookings }) {
  const byShift = new Map()
  for (const booking of bookings) {
    if (booking.cancelled_at) continue
    if (!byShift.has(booking.shift_id)) byShift.set(booking.shift_id, [])
    byShift.get(booking.shift_id).push(booking)
  }

  const matchById = new Map([...matches].sort((a, b) => a.sort_order - b.sort_order).map(match => [
    match.id, { ...match, start_time: match.release_status === 'released' ? match.start_time : null }
  ]))
  const orderedShifts = [...shifts].sort((a, b) => a.date.localeCompare(b.date) || a.sort_order - b.sort_order)
  const groups = groupEventShifts(orderedShifts, matchById).map(group => {
    const encounters = [...group.matches.values()]
      .sort((a, b) => a.match.sort_order - b.match.sort_order)
      .map(({ match, shifts: duties }) => ({
        label: match.label,
        kickoff: formatEventDateTime(match.start_time),
        duties: duties.map(shift => buildDuty(shift, group.date, match, byShift.get(shift.id) ?? []))
      }))
    const duties = encounters.length
      ? encounters.flatMap(encounter => encounter.duties)
      : group.shifts.map(shift => buildDuty(shift, group.date, null, byShift.get(shift.id) ?? []))
    return { date: group.date, service: group.service, encounters, duties, totals: summarize(duties) }
  })

  const duties = groups.flatMap(group => group.duties)
  return {
    event: {
      name: event.name,
      date: event.ends_on,
      dateLabel: event.starts_on === event.ends_on
        ? formatEventDate(event.ends_on)
        : `${formatEventDate(event.starts_on)} bis ${formatEventDate(event.ends_on)}`,
      cakeLocation: event.cake_dropoff_location ?? '',
      cakeTime: event.cake_dropoff_time ?? ''
    },
    groups,
    duties,
    totals: summarize(duties)
  }
}

function buildDuty(shift, date, match, bookings) {
  const adultBooked = bookings.filter(booking => booking.slot_kind === 'adult' && booking.adult_self_declared).length
  const staffing = getEventStaffingStatus({ ...shift, booked_count: bookings.length, adult_booked: adultBooked })
  const kinds = shift.is_cake
    ? [['cake', shift.capacity]]
    : [['general', shift.capacity - shift.adult_slots], ['adult', shift.adult_slots]]
  const places = kinds.flatMap(([kind, capacity]) => {
    const booked = bookings.filter(booking => booking.slot_kind === kind)
      .sort((a, b) => nameOrder.compare(a.helper_name, b.helper_name))
    return [
      ...booked.map(booking => ({ kind, label: slotKinds[kind], booked: true, name: booking.helper_name,
        confirmed: kind === 'adult' && booking.adult_self_declared === true, cake: booking.cake_variety ?? '' })),
      ...Array.from({ length: Math.max(0, capacity - booked.length) }, () => ({
        kind, label: slotKinds[kind], booked: false, name: '', confirmed: false, cake: ''
      }))
    ]
  })
  const start = match ? toDateTimeLocal(match.start_time).slice(11) : shift.starts_at
  return {
    date, service: shift.service, encounter: match?.label ?? '',
    start: shift.is_cake ? '' : start ? formatEventTime(start) : 'Anwurfzeit offen',
    end: !shift.is_cake && (!match || start) && shift.ends_at ? formatEventTime(shift.ends_at) : '',
    capacity: shift.capacity, booked: bookings.length, free: places.filter(place => !place.booked).length,
    adultSlots: shift.adult_slots, adultBooked,
    adultFree: places.filter(place => !place.booked && place.kind === 'adult').length,
    generalFree: places.filter(place => !place.booked && place.kind === 'general').length,
    isCake: shift.is_cake, minimum: shift.minimum_staff, minimumConfirmed: shift.minimum_confirmed,
    checkedMinimum: staffing.minimumStaff > 0, ready: staffing.ready, missingAdult: staffing.missingAdult,
    condition: shift.participation ?? '', places
  }
}

function summarize(duties) {
  const totals = { capacity: 0, booked: 0, free: 0, ready: 0, needsStaff: 0, unconfirmed: 0,
    adultSlots: 0, adultBooked: 0, adultFree: 0, cakeSlots: 0, cakeBooked: 0, cakeFree: 0 }
  for (const duty of duties) {
    if (duty.isCake) {
      totals.cakeSlots += duty.capacity
      totals.cakeBooked += duty.booked
      totals.cakeFree += duty.free
    } else {
      totals.capacity += duty.capacity
      totals.booked += duty.booked
      totals.free += duty.free
      totals.adultSlots += duty.adultSlots
      totals.adultBooked += duty.adultBooked
      totals.adultFree += duty.adultFree
      if (duty.ready) totals.ready += 1
      else if (duty.checkedMinimum) totals.needsStaff += 1
      else totals.unconfirmed += 1
    }
  }
  return totals
}

export function rosterMinimumLabel(duty) {
  if (duty.isCake) return ''
  if (duty.minimum == null) return 'Nicht festgelegt'
  return duty.minimumConfirmed ? String(duty.minimum) : `${duty.minimum} (nicht bestätigt)`
}

export function rosterStatusLabel(duty) {
  if (duty.isCake) return 'Kuchenzusagen'
  if (!duty.checkedMinimum) return 'Mindestbesetzung nicht bestätigt'
  if (duty.ready) return duty.free ? 'Mindestbesetzung erreicht' : 'Vollständig besetzt'
  return duty.missingAdult ? 'Mindestbesetzung offen, Erwachsenenplatz fehlt' : 'Mindestbesetzung offen'
}
