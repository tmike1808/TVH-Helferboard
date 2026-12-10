const eventDateFormatter = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Europe/Berlin'
})

const eventDateTimeFormatter = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Europe/Berlin'
})

export function formatEventDate(date) {
  if (!date) return '–'
  return eventDateFormatter.format(new Date(`${date}T12:00:00+01:00`))
}

export function formatEventTime(time) {
  return time ? `${String(time).slice(0, 5)} Uhr` : 'offen'
}

export function formatEventWindow(startsAt, endsAt) {
  const start = formatEventTime(startsAt)
  return endsAt ? `${start} – ${formatEventTime(endsAt)}` : `ab ${start}`
}

export function formatEventDateTime(value) {
  if (!value) return 'Die Anwurfzeit wird rechtzeitig veröffentlicht.'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Die Anwurfzeit wird rechtzeitig veröffentlicht.'
    : `${eventDateTimeFormatter.format(date)} Uhr`
}

export function toDateTimeLocal(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Europe/Berlin'
  }).formatToParts(date)
  const values = Object.fromEntries(
    parts.filter(part => part.type !== 'literal').map(part => [part.type, part.value])
  )
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`
}
