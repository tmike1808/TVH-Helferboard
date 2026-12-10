import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AdminEventRoster from '../components/AdminEventRoster'
import Topbar from '../components/Topbar'
import { DECKERT_CUP_SLUG } from '../domain/deckertCup'
import {
  getManagedEventBundle,
  updateManagedEvent,
  updateManagedMatch,
  updateManagedShift,
  verifyManagedEventAccess
} from '../services/eventService'
import { prepareEventRosterExport } from '../services/eventRosterExport'
import { buildEventRoster } from '../utils/eventRoster'
import { formatEventDate, formatEventDateTime, parseBerlinDateTimeLocal, toDateTimeLocal } from '../utils/eventFormatting'

export default function AdminEventPage() {
  const [bundle, setBundle] = useState(null)
  const [busy, setBusy] = useState('refresh')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [lastUpdated, setLastUpdated] = useState(null)
  const currentOperation = useRef(null)
  const roster = useMemo(() => bundle && buildEventRoster(bundle), [bundle])

  const load = useCallback(async signal => {
    try {
      const current = await getManagedEventBundle(DECKERT_CUP_SLUG, signal)
      signal.throwIfAborted()
      setBundle(current)
      setLastUpdated(new Date())
      return current
    } catch (loadError) {
      if (!signal.aborted) setBundle(null)
      throw loadError
    }
  }, [])

  const run = useCallback(async (kind, action, errorMessage) => {
    if (currentOperation.current) return
    const operation = new AbortController()
    currentOperation.current = operation
    setBusy(kind)
    setError('')
    setMessage('')
    try {
      const feedback = await action(operation.signal)
      if (!operation.signal.aborted && feedback) setMessage(feedback)
    } catch {
      if (!operation.signal.aborted) setError(errorMessage)
    } finally {
      if (currentOperation.current === operation) {
        currentOperation.current = null
        setBusy(null)
      }
    }
  }, [])

  const refresh = useCallback(() => run('refresh', async signal => {
    await load(signal)
  }, 'Die Veranstaltungsdaten konnten nicht aktuell geladen werden. Bitte versuche es erneut.'), [load, run])

  useEffect(() => {
    refresh()
    return () => {
      currentOperation.current?.abort()
      currentOperation.current = null
    }
  }, [refresh])

  useEffect(() => {
    if (!bundle) return
    const accessCheck = new AbortController()
    function checkAccess() {
      verifyManagedEventAccess(bundle.event.id, accessCheck.signal).catch(() => {
        if (accessCheck.signal.aborted) return
        currentOperation.current?.abort()
        currentOperation.current = null
        setBusy(null)
        setBundle(null)
        setMessage('')
        setError('Der Veranstaltungszugriff konnte nicht bestätigt werden. Bitte aktualisiere die Übersicht.')
      })
    }
    window.addEventListener('focus', checkAccess)
    return () => {
      accessCheck.abort()
      window.removeEventListener('focus', checkAccess)
    }
  }, [bundle])

  function runUpdate(action, successMessage) {
    return run('save', async signal => {
      await action()
      signal.throwIfAborted()
      await load(signal)
      return successMessage
    }, 'Die Änderung oder die anschließende Aktualisierung konnte nicht bestätigt werden. Bitte prüfe Eingaben und Datenstand.')
  }

  function exportRoster(format) {
    return run(format, async signal => {
      const { blob, filename } = await prepareEventRosterExport(format, {
        signal,
        load: async () => {
          const current = await load(signal)
          return { eventId: current.event.id, roster: buildEventRoster(current) }
        },
        verify: async (id, currentSignal) => {
          try {
            await verifyManagedEventAccess(id, currentSignal)
          } catch (accessError) {
            if (!currentSignal.aborted) setBundle(null)
            throw accessError
          }
        }
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.append(link)
      try {
        link.click()
      } finally {
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
      return 'Die aktuelle Helferliste wurde zum Download bereitgestellt.'
    }, 'Der Export konnte nicht erstellt werden. Bitte prüfe den Zugriff und aktualisiere die Helferliste.')
  }

  return (
    <section className="min-w-0">
      <Topbar title="Deckert Cup verwalten" subtitle="Freigaben, Zeiten und Besetzungen" />
      {error && <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800" role="alert">{error}</div>}
      {message && <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 font-bold text-emerald-800" role="status">{message}</div>}
      <section className="mb-8 min-w-0 space-y-4 rounded-3xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5" aria-labelledby="admin-event-roster">
        <h2 id="admin-event-roster" className="text-xl font-black">Helferübersicht</h2>
        <div className="flex flex-wrap gap-2">
          <RosterButton onClick={refresh} disabled={Boolean(busy)}>{busy === 'refresh' ? 'Wird aktualisiert …' : 'Aktualisieren'}</RosterButton>
          <RosterButton onClick={() => exportRoster('xlsx')} disabled={!roster || Boolean(busy)}>{busy === 'xlsx' ? 'Excel wird erstellt …' : 'Excel exportieren'}</RosterButton>
          <RosterButton onClick={() => exportRoster('pdf')} disabled={!roster || Boolean(busy)}>{busy === 'pdf' ? 'PDF wird erstellt …' : 'PDF exportieren'}</RosterButton>
        </div>
        <p className="text-sm text-slate-600">Die Helferliste enthält personenbezogene Daten und ist ausschließlich für die interne Veranstaltungsorganisation bestimmt.</p>
        <p role="status" className="text-sm text-slate-700">
          {busy === 'refresh' ? 'Veranstaltungsdaten werden geladen. ' : ''}
          {lastUpdated
            ? `Letzte erfolgreiche Aktualisierung (Berlin): ${formatEventDateTime(lastUpdated)}${!roster ? ' · derzeit kein aktueller Datenstand' : ''}`
            : 'Noch keine erfolgreiche Aktualisierung.'}
        </p>
        {roster && <AdminEventRoster roster={roster} />}
      </section>
      {bundle && (
        <fieldset disabled={Boolean(busy)} className="min-w-0 space-y-8">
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
        </fieldset>
      )}
    </section>
  )
}

function EventSettings({ event, onSave }) {
  const [form, setForm] = useState({
    cake_dropoff_location: event.cake_dropoff_location ?? '',
    cake_dropoff_time: event.cake_dropoff_time ?? ''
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
      </div>
      <SaveButton saving={saving} />
    </form>
  )
}

function MatchManagement({ matches, onSave }) {
  return (
    <section>
      <h2 className="mb-4 text-xl font-black">Begegnungen</h2>
      <p className="mb-4 text-sm text-slate-600">Freigegebene Spieldienste sind auch bei sichtbaren Platzhaltern ohne Anwurfzeit buchbar.</p>
      <div className="grid gap-4 xl:grid-cols-2">
        {matches.map(match => <MatchEditor key={match.id} match={match} onSave={onSave} />)}
      </div>
    </section>
  )
}

function MatchEditor({ match, onSave }) {
  const [startTime, setStartTime] = useState(toDateTimeLocal(match.start_time))
  const [releaseStatus, setReleaseStatus] = useState(match.release_status)
  const [saving, setSaving] = useState(false)
  const [timeError, setTimeError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setTimeError('')
    const start = startTime ? parseBerlinDateTimeLocal(startTime) : null
    if (startTime && !start) {
      setTimeError('Diese Uhrzeit ist in Berlin ungültig oder mehrdeutig. Bitte wähle eine andere Uhrzeit.')
      return
    }
    setSaving(true)
    try {
      await onSave(match.id, {
        start_time: start,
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
        <label className="block text-sm font-bold text-slate-700">Anwurfzeit (Berliner Zeit)<input type="datetime-local" required={releaseStatus === 'released'} value={startTime} onChange={event => { setStartTime(event.target.value); setTimeError('') }} aria-invalid={Boolean(timeError)} className="mt-1 h-12 w-full rounded-xl border border-slate-300 px-3 font-normal" /></label>
        {timeError && <p className="text-sm font-bold text-red-700" role="alert">{timeError}</p>}
        <StatusSelect value={releaseStatus} onChange={setReleaseStatus} allowPlaceholder />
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
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 2xl:grid-cols-[minmax(0,1.3fr)_repeat(5,minmax(0,1fr))_auto] 2xl:items-end">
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

function RosterButton({ onClick, disabled, children }) {
  return <button type="button" onClick={onClick} disabled={disabled} className="min-h-11 rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-950 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B1E2D] disabled:opacity-50">{children}</button>
}

function TextField({ label, value, onChange }) {
  return <label className="block text-sm font-bold text-slate-700">{label}<input value={value} onChange={event => onChange(event.target.value)} className="mt-1 h-12 w-full rounded-xl border border-slate-300 px-4 font-normal" /></label>
}

function StatusSelect({ value, onChange, compact = false, allowPlaceholder = false }) {
  return (
    <label className={`block text-sm font-bold text-slate-700 ${compact ? '' : 'w-full'}`}>
      Freigabe
      <select value={value} onChange={event => onChange(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-2 font-normal">
        <option value="draft">Intern</option>
        {allowPlaceholder && <option value="placeholder">Platzhalter anzeigen</option>}
        <option value="released">Freigegeben</option>
      </select>
    </label>
  )
}

function SaveButton({ saving }) {
  return <button type="submit" disabled={saving} className="mt-5 h-12 rounded-xl bg-emerald-600 px-5 font-black text-white disabled:bg-slate-400">{saving ? 'Wird gespeichert …' : 'Speichern'}</button>
}
