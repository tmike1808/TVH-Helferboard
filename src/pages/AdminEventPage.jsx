import { useCallback, useEffect, useMemo, useState } from 'react'
import Topbar from '../components/Topbar'
import { DECKERT_CUP_SLUG } from '../domain/deckertCup'
import {
  confirmAdultBooking,
  getManagedEventBundle,
  updateManagedEvent,
  updateManagedMatch,
  updateManagedShift
} from '../services/eventService'
import { formatEventDate, toDateTimeLocal } from '../utils/eventFormatting'

export default function AdminEventPage() {
  const [bundle, setBundle] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    setError('')
    setBundle(await getManagedEventBundle(DECKERT_CUP_SLUG))
  }, [])

  useEffect(() => {
    let active = true
    load()
      .catch(loadError => {
        console.error('Veranstaltung konnte nicht geladen werden.', loadError)
        if (active) setError('Die Veranstaltungsdaten konnten nicht geladen werden.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [load])

  async function runUpdate(action, successMessage) {
    setError('')
    setMessage('')
    try {
      await action()
      await load()
      setMessage(successMessage)
    } catch (updateError) {
      console.error('Veranstaltungsänderung fehlgeschlagen.', updateError)
      setError(updateError?.message || 'Die Änderung konnte nicht gespeichert werden.')
    }
  }

  if (loading) {
    return <div className="rounded-3xl bg-white p-8 shadow-sm" role="status">Veranstaltung wird geladen …</div>
  }

  return (
    <section className="min-w-0">
      <Topbar title="Deckert Cup verwalten" subtitle="Freigaben, Zeiten und Besetzungen" />
      {error && <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800" role="alert">{error}</div>}
      {message && <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 font-bold text-emerald-800" role="status">{message}</div>}
      {!bundle ? (
        <div className="rounded-3xl bg-white p-8 shadow-sm">Keine Veranstaltung gefunden.</div>
      ) : (
        <div className="space-y-8">
          <EventSettings event={bundle.event} onSave={updates => runUpdate(
            () => updateManagedEvent(bundle.event.id, updates),
            'Veranstaltungsangaben wurden gespeichert.'
          )} />
          <MatchManagement matches={bundle.matches} onSave={(id, updates) => runUpdate(
            () => updateManagedMatch(id, updates),
            'Begegnung wurde gespeichert.'
          )} />
          <ShiftManagement
            shifts={bundle.shifts}
            matches={bundle.matches}
            onSave={(id, updates) => runUpdate(
              () => updateManagedShift(id, updates),
              'Einsatz wurde gespeichert.'
            )}
          />
          <BookingManagement
            bookings={bundle.bookings}
            shifts={bundle.shifts}
            onConfirm={(id, confirmed) => runUpdate(
              () => confirmAdultBooking(id, confirmed),
              'Volljährigkeitsprüfung wurde gespeichert.'
            )}
          />
        </div>
      )}
    </section>
  )
}

function EventSettings({ event, onSave }) {
  const [form, setForm] = useState({
    cake_dropoff_location: event.cake_dropoff_location ?? '',
    cake_dropoff_time: event.cake_dropoff_time ?? '',
    cake_contact: event.cake_contact ?? ''
  })
  const [saving, setSaving] = useState(false)

  async function submit(submitEvent) {
    submitEvent.preventDefault()
    setSaving(true)
    try {
      await onSave(Object.fromEntries(
        Object.entries(form).map(([key, value]) => [key, value.trim() || null])
      ))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-xl font-black">Veranstaltungsangaben</h2>
      <p className="mt-1 text-sm text-slate-600">Direktlink: <code>?event=deckert-cup</code></p>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <TextField label="Kuchen-Abgabeort" value={form.cake_dropoff_location} onChange={value => setForm({ ...form, cake_dropoff_location: value })} />
        <TextField label="Kuchen-Abgabezeit" value={form.cake_dropoff_time} onChange={value => setForm({ ...form, cake_dropoff_time: value })} />
        <TextField label="Annahmeverantwortung" value={form.cake_contact} onChange={value => setForm({ ...form, cake_contact: value })} />
      </div>
      <SaveButton saving={saving} />
    </form>
  )
}

function MatchManagement({ matches, onSave }) {
  return (
    <section>
      <h2 className="mb-4 text-xl font-black">Begegnungen</h2>
      <p className="mb-4 text-sm text-slate-600">Eine Begegnung kann erst mit Paarung und Anstoßzeit freigegeben werden. Ihre Spieldienste bleiben bis dahin intern.</p>
      <div className="grid gap-4 xl:grid-cols-2">
        {matches.map(match => <MatchEditor key={match.id} match={match} onSave={onSave} />)}
      </div>
    </section>
  )
}

function MatchEditor({ match, onSave }) {
  const [pairing, setPairing] = useState(match.pairing ?? '')
  const [startTime, setStartTime] = useState(toDateTimeLocal(match.start_time))
  const [releaseStatus, setReleaseStatus] = useState(match.release_status)
  const [saving, setSaving] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    try {
      await onSave(match.id, {
        pairing: pairing.trim() || null,
        start_time: startTime ? new Date(startTime).toISOString() : null,
        release_status: releaseStatus
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="font-black">{match.label}</h3>
      <div className="mt-4 space-y-3">
        <TextField label="Paarung" value={pairing} onChange={setPairing} />
        <label className="block text-sm font-bold text-slate-700">Anstoßzeit<input type="datetime-local" value={startTime} onChange={event => setStartTime(event.target.value)} className="mt-1 h-12 w-full rounded-xl border border-slate-300 px-3 font-normal" /></label>
        <StatusSelect value={releaseStatus} onChange={setReleaseStatus} />
      </div>
      <SaveButton saving={saving} />
    </form>
  )
}

function ShiftManagement({ shifts, matches, onSave }) {
  const matchById = useMemo(() => new Map(matches.map(match => [match.id, match])), [matches])
  return (
    <section>
      <h2 className="mb-4 text-xl font-black">Einsätze</h2>
      <div className="space-y-3">
        {shifts.map(shift => (
          <ShiftEditor key={shift.id} shift={shift} match={matchById.get(shift.match_id)} onSave={onSave} />
        ))}
      </div>
    </section>
  )
}

function ShiftEditor({ shift, match, onSave }) {
  const [releaseStatus, setReleaseStatus] = useState(shift.release_status)
  const [minimum, setMinimum] = useState(shift.minimum_staff ?? '')
  const [minimumConfirmed, setMinimumConfirmed] = useState(shift.minimum_confirmed)
  const [startsAt, setStartsAt] = useState(String(shift.starts_at).slice(0, 5))
  const [endsAt, setEndsAt] = useState(shift.ends_at ? String(shift.ends_at).slice(0, 5) : '')
  const [saving, setSaving] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    try {
      await onSave(shift.id, {
        starts_at: startsAt,
        ends_at: endsAt || null,
        minimum_staff: minimum === '' ? null : Number(minimum),
        minimum_confirmed: minimum !== '' && minimumConfirmed,
        release_status: releaseStatus
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="grid gap-3 lg:grid-cols-[minmax(12rem,1.3fr)_repeat(5,minmax(7rem,1fr))_auto] lg:items-end">
        <div>
          <div className="font-black">{shift.service}{match ? ` · ${match.label}` : ''}</div>
          <div className="text-sm text-slate-600">{formatEventDate(shift.date)} · {shift.capacity} Plätze{shift.adult_slots ? ` · ${shift.adult_slots} Erwachsenenplatz` : ''}</div>
        </div>
        <label className="text-sm font-bold">Start<input type="time" required value={startsAt} onChange={event => setStartsAt(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-2 font-normal" /></label>
        <label className="text-sm font-bold">Ende<input type="time" value={endsAt} onChange={event => setEndsAt(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-2 font-normal" /></label>
        <label className="text-sm font-bold">Minimum<input type="number" min="1" max={shift.capacity} value={minimum} onChange={event => setMinimum(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-2 font-normal" /></label>
        <label className="flex min-h-11 items-center gap-2 rounded-xl bg-slate-50 px-3 text-sm font-bold"><input type="checkbox" disabled={minimum === ''} checked={minimumConfirmed} onChange={event => setMinimumConfirmed(event.target.checked)} /> bestätigt</label>
        <StatusSelect value={releaseStatus} onChange={setReleaseStatus} compact />
        <button type="submit" disabled={saving} className="h-11 rounded-xl bg-emerald-600 px-4 font-bold text-white disabled:bg-slate-400">{saving ? '…' : 'Speichern'}</button>
      </div>
    </form>
  )
}

function BookingManagement({ bookings, shifts, onConfirm }) {
  const shiftById = useMemo(() => new Map(shifts.map(shift => [shift.id, shift])), [shifts])
  const adultBookings = bookings.filter(booking => booking.slot_kind === 'adult')
  const cakeBookings = bookings.filter(booking => booking.slot_kind === 'cake')

  return (
    <section className="grid gap-6 xl:grid-cols-2">
      <BookingList title="Erwachsenenplätze" empty="Noch keine Erwachsenenplätze belegt.">
        {adultBookings.map(booking => (
          <div key={booking.id} className="flex items-center justify-between gap-4 border-t border-slate-100 py-3 first:border-0">
            <div><div className="font-bold">{booking.helper_name}</div><div className="text-sm text-slate-600">{shiftById.get(booking.shift_id)?.service}</div></div>
            <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={booking.adult_confirmed} onChange={event => onConfirm(booking.id, event.target.checked)} /> geprüft</label>
          </div>
        ))}
      </BookingList>
      <BookingList title={`Kuchenzusagen (${cakeBookings.length})`} empty="Noch keine Kuchenzusagen.">
        {cakeBookings.map(booking => (
          <div key={booking.id} className="border-t border-slate-100 py-3 first:border-0"><div className="font-bold">{booking.helper_name}</div><div className="text-sm text-slate-600">{booking.cake_variety}</div></div>
        ))}
      </BookingList>
    </section>
  )
}

function BookingList({ title, empty, children }) {
  const items = Array.isArray(children) ? children : [children].filter(Boolean)
  return <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-xl font-black">{title}</h2><div className="mt-3">{items.length ? items : <p className="text-slate-600">{empty}</p>}</div></section>
}

function TextField({ label, value, onChange }) {
  return <label className="block text-sm font-bold text-slate-700">{label}<input value={value} onChange={event => onChange(event.target.value)} className="mt-1 h-12 w-full rounded-xl border border-slate-300 px-4 font-normal" /></label>
}

function StatusSelect({ value, onChange, compact = false }) {
  return <label className={`block text-sm font-bold text-slate-700 ${compact ? '' : 'w-full'}`}>Freigabe<select value={value} onChange={event => onChange(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-2 font-normal"><option value="draft">Intern</option><option value="released">Freigegeben</option></select></label>
}

function SaveButton({ saving }) {
  return <button type="submit" disabled={saving} className="mt-5 h-12 rounded-xl bg-emerald-600 px-5 font-black text-white disabled:bg-slate-400">{saving ? 'Wird gespeichert …' : 'Speichern'}</button>
}
