import { GAME_TIME_ZONE } from './formatDateTime.js'

const eventDateFormatter = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: GAME_TIME_ZONE
})

const eventDateTimeFormatter = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: GAME_TIME_ZONE
})

const berlinInputFormatter = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: GAME_TIME_ZONE
})

const berlinOffsetFormatter = new Intl.DateTimeFormat('en', {
  timeZone: GAME_TIME_ZONE,
  timeZoneName: 'longOffset'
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

  const parts = berlinInputFormatter.formatToParts(date)
  const values = Object.fromEntries(
    parts.filter(part => part.type !== 'literal').map(part => [part.type, part.value])
  )
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`
}

export function parseBerlinDateTimeLocal(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value ?? '')) return null
  const wallTime = Date.parse(`${value}:00Z`)
  if (!Number.isFinite(wallTime)) return null

  // Beide möglichen UTC-Offsets rund um einen Berliner Zeitwechsel prüfen.
  const day = 86_400_000
  const offsets = new Set([wallTime - day, wallTime, wallTime + day].map(time =>
    berlinOffsetFormatter.formatToParts(time).find(part => part.type === 'timeZoneName')?.value
  ))
  const candidates = [...offsets]
    .map(offset => Date.parse(`${value}:00${offset?.replace('GMT', '')}`))
    .filter(time => Number.isFinite(time) && toDateTimeLocal(time) === value)

  // Lokale Zeiten in der übersprungenen oder wiederholten Stunde sind nicht eindeutig.
  return candidates.length === 1 ? new Date(candidates[0]).toISOString() : null
}
