import { formatEventDate } from '../utils/eventFormatting'
import { rosterMinimumLabel, rosterStatusLabel } from '../utils/eventRoster'

export default function AdminEventRoster({ roster }) {
  const { event, groups, totals } = roster
  const groupsByDate = new Map()
  for (const group of groups) {
    if (!groupsByDate.has(group.date)) groupsByDate.set(group.date, [])
    groupsByDate.get(group.date).push(group)
  }

  return (
    <div className="space-y-5">
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
        <Summary title="Helferplätze" items={[
          ['Gesamt', totals.capacity], ['Belegt', totals.booked], ['Frei', totals.free]
        ]} />
        <Summary title="Mindestbesetzungen" items={[
          ['Erreicht', totals.ready], ['Bestätigtes Minimum offen', totals.needsStaff], ['Ohne bestätigtes Minimum', totals.unconfirmed]
        ]} />
        <Summary title="Erwachsenenplätze" items={[
          ['Reserviert', totals.adultSlots], ['Belegt', totals.adultBooked], ['Frei', totals.adultFree]
        ]} />
        <Summary title="Kuchenzusagen" items={[
          ['Gesamt', totals.cakeSlots], ['Aktive Zusagen', totals.cakeBooked], ['Frei', totals.cakeFree]
        ]} />
      </div>

      {[...groupsByDate].map(([date, dayGroups]) => (
        <section key={date} className="space-y-3">
          <h3 className="text-lg font-black">{formatEventDate(date)}</h3>
          {dayGroups.map(group => (
            <details key={group.service} className="min-w-0 rounded-2xl border border-slate-200 bg-white">
              <summary className="cursor-pointer rounded-2xl p-4 font-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B1E2D]">
                {group.service}{' '}
                <span className="ml-2 text-sm font-semibold text-slate-600">
                  {group.totals.booked + group.totals.cakeBooked} belegt · {group.totals.free + group.totals.cakeFree} frei
                </span>
              </summary>
              <div className="space-y-4 border-t border-slate-200 p-3 sm:p-4">
                {group.totals.cakeSlots > 0 && (
                  <p className="break-words text-sm text-slate-700">
                    Abgabe {event.cakeLocation || 'Ort noch offen'} · {event.cakeTime || 'Zeit noch offen'}
                  </p>
                )}
                {group.encounters.length > 0 ? group.encounters.map((encounter, index) => (
                  <section key={index} className="min-w-0 space-y-3">
                    <h4 className="break-words font-black">{encounter.label}</h4>
                    <p className="text-sm text-slate-600">{encounter.kickoff}</p>
                    {encounter.duties.map((duty, dutyIndex) => <Duty key={dutyIndex} duty={duty} />)}
                  </section>
                )) : group.duties.map((duty, index) => <Duty key={index} duty={duty} />)}
              </div>
            </details>
          ))}
        </section>
      ))}
    </div>
  )
}

function Summary({ title, items }) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
      <h3 className="mb-2 break-words font-black text-slate-900">{title}</h3>
      <dl className="space-y-1 text-sm text-slate-700">
        {items.map(([label, count]) => (
          <div className="flex justify-between gap-2" key={label}>
            <dt className="min-w-0 break-words">{label}</dt>
            <dd className="font-bold tabular-nums">{count}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function Duty({ duty }) {
  const statusColor = duty.ready ? 'text-emerald-800'
    : duty.checkedMinimum ? 'text-amber-900' : 'text-slate-700'
  return (
    <article className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h5 className="min-w-0 break-words font-black">{duty.service}</h5>
        <p className="text-sm font-bold text-slate-700">{duty.booked}/{duty.capacity} belegt · {duty.free} frei</p>
      </div>
      {!duty.isCake && <p className="text-sm text-slate-700">{[duty.start, duty.end].filter(Boolean).join(' – ')}</p>}
      {!duty.isCake && (
        <p className={`mt-1 break-words text-sm font-semibold ${statusColor}`}>
          Minimum {rosterMinimumLabel(duty)} · {rosterStatusLabel(duty)}
        </p>
      )}
      {!duty.isCake && <p className="mt-1 text-sm text-slate-700">
        {duty.generalFree} allgemeine Plätze frei
        {duty.adultSlots > 0 && ` · ${duty.adultBooked}/${duty.adultSlots} Erwachsenenplätze belegt · ${duty.adultFree} frei`}
      </p>}
      {duty.condition && <p className="mt-1 break-words text-sm text-slate-700">{duty.condition}</p>}
      <ul className="mt-2 divide-y divide-slate-200 text-sm">
        {duty.places.map((place, index) => (
          <li key={index} className="flex min-w-0 flex-wrap justify-between gap-x-3 gap-y-0.5 py-1.5">
            <span className="min-w-0 [overflow-wrap:anywhere] font-bold">{place.booked ? place.name : 'Frei'}</span>
            <span className="min-w-0 break-words text-slate-700">
              {place.label}{place.kind === 'adult' && ' (reserviert)'}
              {place.kind === 'adult' && place.booked && (place.confirmed ? ' · Volljährigkeit bestätigt' : ' · Volljährigkeit nicht bestätigt')}
              {place.cake && <span className="[overflow-wrap:anywhere]"> · {place.cake}</span>}
            </span>
          </li>
        ))}
      </ul>
    </article>
  )
}
