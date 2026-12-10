import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, CakeSlice, ChevronDown, Users } from 'lucide-react'
import MultiSelectFilter from '../components/MultiSelectFilter'
import Topbar from '../components/Topbar'
import { DECKERT_CUP_DATES, DECKERT_CUP_SLUG } from '../domain/deckertCup'
import { readPendingEventBooking } from '../services/eventBookingProofs'
import {
  cancelEventBooking,
  createEventBooking,
  getOwnEventBookings,
  getPublicEvent
} from '../services/eventService'
import {
  formatEventDate,
  formatEventDateTime,
  formatEventWindow
} from '../utils/eventFormatting'
import { filterEventGroups, groupEventShifts } from '../utils/eventGroups'
import { getEventStaffingStatus } from '../utils/staffingStatus'

export default function EventPage({ slug, onBack }) {
  const [dashboard, setDashboard] = useState(null)
  const [ownBookings, setOwnBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [bookingWarning, setBookingWarning] = useState('')
  const [selectedServices, setSelectedServices] = useState([])
  const latestLoad = useRef(0)

  const load = useCallback(async () => {
    const request = ++latestLoad.current
    setError('')
    const [eventData, bookings] = await Promise.allSettled([
      getPublicEvent(slug),
      getOwnEventBookings(slug)
    ])
    if (request !== latestLoad.current) return null
    if (eventData.status === 'fulfilled') setDashboard(eventData.value)
    if (bookings.status === 'fulfilled') setOwnBookings(bookings.value)
    const complete = eventData.status === 'fulfilled' && bookings.status === 'fulfilled'
    setBookingWarning(complete ? '' : 'Der Stand konnte nicht vollständig geladen werden. Bitte lade die Seite erneut.')
    if (eventData.status === 'rejected') throw eventData.reason
    return bookings.status === 'fulfilled' ? bookings.value : null
  }, [slug])

  useEffect(() => {
    let active = true
    setLoading(true)

    load()
      .catch(() => {
        if (active) setError('Die Veranstaltung konnte nicht geladen werden.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [load])

  const shifts = dashboard?.shifts ?? []
  const matches = dashboard?.matches ?? []
  const matchById = useMemo(
    () => new Map(matches.map(match => [match.id, match])),
    [matches]
  )
  const groups = useMemo(() => groupEventShifts(shifts, matchById), [shifts, matchById])
  const services = [...new Set(groups.map(group => group.service))]
  const selectedAvailableServices = selectedServices.filter(service => services.includes(service))
  const visibleGroups = filterEventGroups(groups, selectedAvailableServices)
  const visibleDates = [...new Set(visibleGroups.map(group => group.date))]
  const showCakeDetails = visibleGroups.some(group => group.shifts.some(shift => shift.is_cake))
  const helperShifts = shifts.filter(shift => !shift.is_cake)
  const cakeShifts = shifts.filter(shift => shift.is_cake)
  const freeHelperPlaces = helperShifts.reduce(
    (sum, shift) => sum + Math.max(0, shift.capacity - Number(shift.booked_count)),
    0
  )
  const cakeCapacity = cakeShifts.reduce((sum, shift) => sum + shift.capacity, 0)
  const cakeBooked = cakeShifts.reduce((sum, shift) => sum + Number(shift.booked_count), 0)

  if (loading) {
    return <div className="rounded-3xl bg-white p-8 shadow-sm" role="status">Veranstaltung wird geladen …</div>
  }

  if (error || !dashboard?.event) {
    return (
      <section>
        <Topbar title="Deckert Cup" subtitle="Veranstaltung nicht verfügbar" />
        <div className="rounded-3xl border border-red-200 bg-red-50 p-6 text-red-800" role="alert">
          {error || 'Die Veranstaltung wurde nicht gefunden oder ist noch nicht veröffentlicht.'}
        </div>
        <BackButton onBack={onBack} />
      </section>
    )
  }

  const event = dashboard.event
  const isDeckertCup = event.slug === DECKERT_CUP_SLUG
  function renderShift(shift, inMatch = false) {
    const isSaturdaySetup = isDeckertCup
      && shift.service === 'Aufbau'
      && shift.date === DECKERT_CUP_DATES.tournament
    return (
      <EventShiftCard
        key={shift.id}
        shift={shift}
        inMatch={inMatch}
        showOpenMinimum={!isSaturdaySetup}
        cakeDropoffTime={event.cake_dropoff_time}
        ownBookings={ownBookings.filter(item => item.shift_id === shift.id)}
        slug={slug}
        onChanged={load}
      />
    )
  }

  return (
    <section className="min-w-0">
      <BackButton onBack={onBack} />
      <Topbar
        title={event.name}
        subtitle="Helferplätze und Kuchenspenden direkt im Dashboard"
      />

      {bookingWarning && (
        <p className="mb-4 rounded-2xl bg-amber-50 p-4 text-amber-950" role="status">{bookingWarning}</p>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <SummaryCard icon={<Users />} label="Freie Helferplätze" value={freeHelperPlaces} />
        <SummaryCard icon={<CakeSlice />} label="Kuchenzusagen" value={`${cakeBooked} / ${cakeCapacity || '–'}`} />
      </div>

      <div className="mb-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="font-bold text-slate-900">
          {formatEventDate(event.starts_on)} bis {formatEventDate(event.ends_on)}
        </p>
        {isDeckertCup && <DeckertCupInformation />}
        <p className="mt-2 text-sm text-slate-600">
          Platz wählen, Namen eingeben und „Eintragen“ klicken. Der eigene Eintrag bleibt in diesem Browser sichtbar und kann über × wieder ausgetragen werden.
        </p>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-3xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
          Noch keine Dienste sind freigegeben. Die bestätigten Zeiten erscheinen hier direkt am Einsatz.
        </div>
      ) : (
        <>
          <div className="mb-6 max-w-sm">
            <MultiSelectFilter
              label="Dienstgruppen"
              options={services.map(service => ({ value: service, label: service }))}
              selectedValues={selectedAvailableServices}
              allLabel="Alle Dienstgruppen"
              selectedPluralLabel="Dienstgruppen"
              onChange={(service, selected) => setSelectedServices(current => (
                selected ? [...current, service] : current.filter(value => value !== service)
              ))}
              onClear={() => setSelectedServices([])}
            />
          </div>
          <div className="space-y-8">
            {visibleDates.map(date => (
              <section key={date} aria-labelledby={`event-day-${date}`}>
                <h2 id={`event-day-${date}`} className="mb-3 border-l-4 border-[#8B1E2D] pl-3 text-xl font-black text-slate-950">
                  {formatEventDate(date)}
                </h2>
                <div className="space-y-3">
                  {visibleGroups.filter(group => group.date === date).map(group => (
                    <EventServiceGroup
                      key={group.key}
                      group={group}
                      ownBookings={ownBookings}
                      renderShift={renderShift}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}

      {showCakeDetails && (
        <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-5 text-sm text-slate-700 shadow-sm">
          <h2 className="font-black text-slate-950">Abgabe Kuchenspende</h2>
          <p className="mt-2">
            {event.cake_dropoff_location || 'Abgabeort noch offen'} · {event.cake_dropoff_time || 'Abgabezeit noch offen'}
          </p>
        </div>
      )}
    </section>
  )
}

function DeckertCupInformation() {
  return (
    <div className="my-4 grid gap-4 border-y border-slate-200 py-4 text-sm text-slate-700 sm:grid-cols-2">
      <div>
        <p className="mb-2"><strong className="text-slate-950">Turnierstart:</strong> voraussichtlich 10:00 Uhr</p>
        <ul className="space-y-1">
          <li>15.01.27 - Aufbau ab 19:00 Uhr</li>
          <li>16.01.27 - Aufbau ab 08:30 Uhr</li>
          <li>16.01.27 - Abbau ab ca. 19:00 Uhr - direkt nach Turnierende</li>
        </ul>
      </div>
      <div>
        <h2 className="mb-2 font-bold text-slate-950">Turnierteilnehmer</h2>
        <ul className="space-y-1">
          <li>TV Homburg</li>
          <li>SG Zweibrücken</li>
          <li>HSG TVA/ATSV Saarbrücken</li>
          <li>HF Untere Saar</li>
        </ul>
      </div>
    </div>
  )
}

function EventServiceGroup({ group, ownBookings, renderShift }) {
  const available = group.shifts.reduce(
    (total, shift) => total + Math.max(0, shift.capacity - Number(shift.booked_count)), 0
  )
  const shiftIds = new Set(group.shifts.map(shift => shift.id))
  const ownCount = ownBookings.filter(booking => shiftIds.has(booking.shift_id)).length
  const isMatchGroup = group.matches.size > 0

  return (
    <details className="group rounded-3xl border border-slate-200 bg-white shadow-sm">
      <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-3xl px-4 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8B1E2D] [&::-webkit-details-marker]:hidden">
        <ChevronDown aria-hidden="true" size={18} className="shrink-0 group-open:rotate-180" />
        <span className="mr-auto min-w-0">
          <span className="block font-black text-slate-950">{group.service}</span>
          {isMatchGroup && (
            <span className="block text-sm font-medium text-slate-600">Zeitnehmer / Sekretär / Wischer</span>
          )}
        </span>
        <span className="text-sm font-semibold text-slate-600">
          {isMatchGroup && `${group.matches.size} ${group.matches.size === 1 ? 'Spiel' : 'Spiele'} · `}
          {available} frei
          {ownCount > 0 && ` · ${ownCount} eigene ${ownCount === 1 ? 'Buchung' : 'Buchungen'}`}
        </span>
      </summary>
      <div className="border-t border-slate-200 bg-slate-50 p-4">
        {isMatchGroup ? (
          <div className="space-y-6">
            {[...group.matches.values()].map(({ match, shifts }) => (
              <section key={match.id} aria-labelledby={`event-match-${match.id}`}>
                <h3 id={`event-match-${match.id}`} className="font-black text-slate-950">
                  {match.label}
                </h3>
                <p className="mb-3 text-sm text-slate-600">{formatEventDateTime(match.start_time)}</p>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {shifts.map(shift => renderShift(shift, true))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {group.shifts.map(shift => renderShift(shift))}
          </div>
        )}
      </div>
    </details>
  )
}

function BackButton({ onBack }) {
  return (
    <button type="button" onClick={onBack} className="mb-5 inline-flex min-h-11 items-center gap-2 font-bold text-slate-700 hover:text-slate-950">
      <ArrowLeft size={18} /> Zum Dashboard
    </button>
  )
}

function SummaryCard({ icon, label, value }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-3 text-[#8B1E2D]">{icon}<span className="text-sm font-bold text-slate-600">{label}</span></div>
      <div className="mt-3 break-words text-2xl font-black text-slate-950">{value}</div>
    </div>
  )
}

function EventShiftCard({ shift, inMatch, showOpenMinimum, cakeDropoffTime, ownBookings, slug, onChanged }) {
  const generalCapacity = shift.capacity - shift.adult_slots
  const generalBooked = Number(shift.booked_count) - Number(shift.adult_booked)
  const generalRemaining = Math.max(0, generalCapacity - generalBooked)
  const adultRemaining = Math.max(0, shift.adult_slots - Number(shift.adult_booked))
  const remaining = Math.max(0, shift.capacity - Number(shift.booked_count))
  const [name, setName] = useState('')
  const [cakeVariety, setCakeVariety] = useState('')
  const [slotKind, setSlotKind] = useState(
    shift.is_cake ? 'cake' : generalRemaining > 0 ? 'general' : 'adult'
  )
  const [adultSelfDeclared, setAdultSelfDeclared] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [feedback, setFeedback] = useState('')
  const submitLockRef = useRef(false)

  useEffect(() => {
    if (shift.is_cake) {
      setSlotKind('cake')
    } else if (slotKind === 'general' && generalRemaining === 0 && adultRemaining > 0) {
      setSlotKind('adult')
    } else if (slotKind === 'adult' && adultRemaining === 0 && generalRemaining > 0) {
      setSlotKind('general')
    }
  }, [adultRemaining, generalRemaining, shift.is_cake, slotKind])

  let timeLabel = formatEventWindow(shift.starts_at, shift.ends_at)
  if (shift.is_cake) {
    timeLabel = cakeDropoffTime || 'Abgabezeit wird noch bekanntgegeben'
  }
  const Heading = inMatch ? 'h4' : 'h3'
  const { minimumStaff, ready, missingAdult } = getEventStaffingStatus(shift)
  const pending = readPendingEventBooking(slug, shift.id)
  const retryPending = pending && !ownBookings.some(booking => booking.id === pending.id)

  async function book(payload) {
    if (submitLockRef.current || (!retryPending && remaining === 0)) return
    submitLockRef.current = true
    setSaving(true)
    setMessage('')
    setFeedback('')

    try {
      await createEventBooking(slug, shift.id, payload)
      setName('')
      setCakeVariety('')
      setAdultSelfDeclared(false)
      setFeedback('Dein Eintrag wurde gespeichert.')
      await onChanged().catch(() => undefined)
    } catch (error) {
      const currentPending = readPendingEventBooking(slug, shift.id)
      const refreshed = await onChanged().catch(() => null)
      if (currentPending && refreshed?.some(booking => booking.id === currentPending.id)) {
        setName('')
        setCakeVariety('')
        setAdultSelfDeclared(false)
        setFeedback('Dein Eintrag wurde gespeichert.')
      } else {
        setMessage(error?.message || 'Der Eintrag konnte nicht gespeichert werden.')
      }
    } finally {
      submitLockRef.current = false
      setSaving(false)
    }
  }

  function submit(event) {
    event.preventDefault()
    if (slotKind === 'adult' && !adultSelfDeclared) {
      setMessage('Bitte die Volljährigkeit bestätigen.')
      return
    }

    return book({
      helperName: name.trim(),
      slotKind,
      cakeVariety: cakeVariety.trim(),
      adultSelfDeclared: slotKind === 'adult' && adultSelfDeclared
    })
  }

  async function remove(bookingId) {
    if (submitLockRef.current) return
    submitLockRef.current = true
    setSaving(true)
    setMessage('')
    setFeedback('')
    try {
      await cancelEventBooking(slug, bookingId)
      setFeedback('Dein Eintrag wurde ausgetragen.')
    } catch {
      setMessage('Die Abmeldung konnte nicht bestätigt werden. Bitte versuche es erneut.')
    } finally {
      await onChanged().catch(() => undefined)
      submitLockRef.current = false
      setSaving(false)
    }
  }

  return (
    <article className={`min-w-0 rounded-3xl border p-5 shadow-sm ${ready
      ? 'border-emerald-300 bg-emerald-50'
      : 'border-slate-200 bg-white'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Heading className="font-black text-slate-950">{inMatch ? shift.service : timeLabel}</Heading>
          {shift.participation && (
            <p className="mt-1 text-sm text-slate-600">{shift.participation}</p>
          )}
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-black text-slate-800">
          {remaining} frei
        </span>
      </div>

      <div className={`mt-4 text-sm font-semibold ${ready ? 'text-emerald-900' : 'text-slate-600'}`}>
        {Number(shift.booked_count)} von {shift.capacity} belegt
        {minimumStaff > 0 && (ready
          ? ' · Mindestbesetzung erreicht'
          : ` · Minimum: ${minimumStaff}`)}
        {showOpenMinimum && !shift.is_cake && minimumStaff === 0 && ' · Mindestbesetzung noch offen'}
        {minimumStaff > 0 && Number(shift.booked_count) >= minimumStaff
          && missingAdult && ' · Der Erwachsenenplatz fehlt noch.'}
      </div>

      {ownBookings.length > 0 && (
        <div className="mt-4 space-y-2" aria-label="Eigene Einträge">
          {ownBookings.map(booking => (
            <div key={booking.id} className="flex items-center justify-between gap-3 rounded-2xl bg-emerald-50 p-3 text-emerald-950">
              <div className="min-w-0">
                <div className="truncate font-black">{booking.helper_name}</div>
                <div className="text-sm">
                  {booking.cake_variety || (booking.slot_kind === 'adult' ? 'Erwachsenenplatz' : 'Eigener Eintrag')}
                </div>
              </div>
              <button type="button" disabled={saving} onClick={() => remove(booking.id)} aria-label={`${booking.helper_name} austragen`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-600 text-2xl font-bold text-white hover:bg-red-700 disabled:bg-slate-400">×</button>
            </div>
          ))}
        </div>
      )}

      {retryPending && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-slate-700" role="status">
            Für diesen Dienst liegt ein unbestätigter Auftrag in diesem Browser vor.
          </p>
          <button type="button" disabled={saving} onClick={() => book()}
            className="min-h-12 w-full rounded-xl border border-slate-400 px-4 font-bold text-slate-900 hover:bg-slate-100 disabled:opacity-70">
            {saving ? 'Wird geprüft …' : 'Eintrag erneut versuchen'}
          </button>
        </div>
      )}

      {remaining > 0 && !retryPending && (
        <form onSubmit={submit} className="mt-4 space-y-3">
          <label className="block text-sm font-bold text-slate-700">
            Name
            <input required maxLength={100} value={name} onChange={event => setName(event.target.value)} className="mt-1 h-12 w-full min-w-0 rounded-xl border border-slate-300 px-4 font-normal" />
          </label>

          {shift.is_cake && (
            <label className="block text-sm font-bold text-slate-700">
              Kuchensorte
              <input required maxLength={80} value={cakeVariety} onChange={event => setCakeVariety(event.target.value)} className="mt-1 h-12 w-full rounded-xl border border-slate-300 px-4 font-normal" />
            </label>
          )}

          {!shift.is_cake && shift.adult_slots > 0 && (
            <label className="block text-sm font-bold text-slate-700">
              Platz
              <select value={slotKind} onChange={event => setSlotKind(event.target.value)} className="mt-1 h-12 w-full rounded-xl border border-slate-300 px-4 font-normal">
                {generalRemaining > 0 && <option value="general">Helferplatz</option>}
                {adultRemaining > 0 && <option value="adult">Reservierter Erwachsenenplatz</option>}
              </select>
            </label>
          )}

          {slotKind === 'adult' && (
            <label className="flex items-start gap-3 rounded-xl bg-amber-50 p-3 font-bold text-amber-950">
              <input type="checkbox" checked={adultSelfDeclared} onChange={event => setAdultSelfDeclared(event.target.checked)} className="mt-1 h-5 w-5 shrink-0" />
              Ich bin volljährig
            </label>
          )}

          <button type="submit" disabled={saving} className="h-12 w-full rounded-xl bg-emerald-600 px-4 font-black text-white hover:bg-emerald-700 disabled:bg-slate-400">
            {saving ? 'Wird gespeichert …' : 'Eintragen'}
          </button>
        </form>
      )}

      {message && <p className="mt-3 text-sm font-bold text-red-700" role="alert">{message}</p>}
      {feedback && <p className="mt-3 text-sm font-bold text-emerald-900" role="status">{feedback}</p>}
    </article>
  )
}
