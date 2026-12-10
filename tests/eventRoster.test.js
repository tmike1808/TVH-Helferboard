import assert from 'node:assert/strict'
import { test } from 'node:test'
import readExcelFile from 'read-excel-file/node'
import { extractText, getDocumentProxy } from 'unpdf'
import { DECKERT_CUP_MATCHES, DECKERT_CUP_TOURNAMENT_SHIFTS } from '../src/domain/deckertCup.js'
import { createEventRosterPdf, createEventRosterXlsx, prepareEventRosterExport } from '../src/services/eventRosterExport.js'
import { buildEventRoster, rosterMinimumLabel, rosterStatusLabel } from '../src/utils/eventRoster.js'

const time = new Date('2027-01-16T08:03:00Z')
const longName = 'Änne Özü-Kovács-López Berücksichtigungsbeispiel Überlanger-Synthetischer-Doppelname'
const hostileText = '=2+2'
const cakeVariety = '+Möhren–Nuss & Zitrone'

function fixture() {
  const tournament = DECKERT_CUP_TOURNAMENT_SHIFTS.map((shift, index) => ({
    id: `internal-duty-${index}`, service: shift.service, date: shift.date, starts_at: shift.startsAt,
    ends_at: shift.endsAt, capacity: shift.capacity, adult_slots: shift.adultSlots ?? 0,
    minimum_staff: shift.minimumStaff, minimum_confirmed: shift.minimumConfirmed,
    participation: shift.participation, sort_order: index + 10
  }))
  const matches = DECKERT_CUP_MATCHES.map((match, index) => ({
    id: `internal-match-${index}`, label: match.label, release_status: 'placeholder',
    start_time: index ? null : '2027-01-16T09:00:00Z', sort_order: index
  }))
  const matchDuties = DECKERT_CUP_MATCHES.flatMap((match, index) => match.roles.map((role, roleIndex) => ({
    id: `internal-match-duty-${index}-${roleIndex}`, match_id: matches[index].id, service: role.service,
    date: '2027-01-16', starts_at: '00:00', capacity: role.capacity, adult_slots: 0,
    minimum_staff: role.minimumStaff, minimum_confirmed: true,
    participation: role.service === 'Wischer' ? 'Ab E-Jugend.' : 'Lizenz erforderlich', sort_order: 100 + index * 3 + roleIndex
  })))
  const cake = { id: 'internal-cake', service: 'Kuchenspende', is_cake: true, starts_at: '00:00',
    date: '2027-01-16', capacity: 15, adult_slots: 0, minimum_staff: null, sort_order: 300 }
  const booking = (shift, name, extra = {}) => ({
    id: 'internal-booking', secret_hash: 'secret-marker', request_id: 'request-marker',
    shift_id: shift.id, helper_name: name, slot_kind: 'general', ...extra
  })
  return {
    event: { name: 'Opel Deckert Cup - Halbfinalturnier A', starts_on: '2027-01-15', ends_on: '2027-01-16',
      cake_dropoff_location: 'Verkaufsraum', cake_dropoff_time: 'ab 09:00 Uhr (Änderung vorbehalten)' },
    matches, shifts: [cake, ...matchDuties, ...tournament].reverse(),
    bookings: [booking(tournament[0], longName), booking(tournament[0], hostileText),
      booking(tournament[6], 'Test Özü', { slot_kind: 'adult', adult_self_declared: true }),
      booking(tournament[6], 'Test Müller'), booking(cake, 'Test Maïa', { slot_kind: 'cake', cake_variety: cakeVariety }),
      booking(tournament[1], 'Storniertes Beispiel', { cancelled_at: '2027-01-16T09:00:00Z' })]
  }
}

test('verwalteter Cup zeigt alle aktiven Namen pro Schicht und getrennte Kuchen', () => {
  const roster = buildEventRoster(fixture())
  assert.equal(roster.duties.length, 48)
  assert.equal(roster.totals.capacity, 110)
  assert.equal(roster.totals.booked, 4)
  assert.equal(roster.totals.free, 106)
  assert.equal(roster.totals.cakeSlots, 15)
  assert.equal(roster.totals.cakeBooked, 1)
  assert.equal(roster.totals.cakeFree, 14)
  assert.equal(roster.totals.adultSlots, 12)
  assert.equal(roster.totals.adultFree, 11)
  assert.equal(roster.totals.unconfirmed, 1)
  const active = roster.duties.flatMap(duty => duty.places.filter(place => place.booked))
  assert.deepEqual(new Set(active.map(place => place.name)), new Set([longName, hostileText, 'Test Özü', 'Test Müller', 'Test Maïa']))
  assert.equal(active.find(place => place.kind === 'cake').cake, cakeVariety)
  assert.doesNotMatch(JSON.stringify(roster), /secret-marker|request-marker|internal-|Storniertes Beispiel/)
})

test('unbesetzte, teilweise und voll besetzte Schichten verwenden die bestehende Erwachsenen- und Mindestlogik', () => {
  const roster = buildEventRoster(fixture())
  const [sale, emptySale] = roster.duties.filter(duty => duty.service === 'Verkauf')
  assert.equal(sale.booked, 2)
  assert.equal(sale.adultFree, 1)
  assert.equal(sale.generalFree, 0)
  assert.equal(sale.ready, false)
  assert.match(rosterStatusLabel(sale), /Erwachsenenplatz fehlt/)
  assert.equal(emptySale.free, 3)
  const full = roster.duties.find(duty => duty.service === 'Popcorn-Verkauf')
  assert.equal(full.free, 0)
  assert.equal(full.ready, true)
  assert.equal(full.places.find(place => place.kind === 'adult').confirmed, true)
  const noMinimum = roster.duties.find(duty => duty.service === 'Aufbau' && duty.date === '2027-01-16')
  assert.equal(noMinimum.checkedMinimum, false)
  assert.equal(noMinimum.ready, false)
  assert.equal(rosterMinimumLabel(noMinimum), 'Nicht festgelegt')
  assert.equal(rosterStatusLabel(noMinimum), 'Mindestbesetzung nicht bestätigt')
})

test('Gruppen sind nach Datum und Begegnung sortiert und verwenden nur veröffentlichte Berliner Anwurfzeiten', () => {
  const data = fixture()
  data.matches[1].release_status = 'released'
  data.matches[1].start_time = '2027-01-16T23:05:00Z'
  const roster = buildEventRoster(data)
  assert.equal(roster.groups[0].date, '2027-01-15')
  assert.equal(roster.groups[1].service, 'Spieldienste')
  const first = roster.groups[1].encounters[0]
  assert.equal(first.label, 'Begegnung 1')
  assert.match(first.kickoff, /rechtzeitig veröffentlicht/)
  assert(first.duties.every(duty => duty.start === 'Anwurfzeit offen'))
  const released = roster.duties.filter(duty => duty.encounter === 'Begegnung 2')
  assert(released.every(duty => duty.date === '2027-01-17' && duty.start === '00:05 Uhr'))
})

test('XLSX wird wieder eingelesen und enthält fünf vollständige Blätter mit ungefährlichen Textzellen', async () => {
  const roster = buildEventRoster(fixture())
  const bytes = Buffer.from(await (await createEventRosterXlsx(roster, time)).arrayBuffer())
  assert.equal(bytes.subarray(0, 4).toString('hex'), '504b0304')
  const sheets = await readExcelFile(bytes)
  assert.deepEqual(sheets.map(sheet => sheet.sheet), ['Übersicht', 'Gesamtliste', 'Turnierdienste', 'Spieldienste', 'Kuchenspenden'])
  const [summary, all, tournament, matches, cakes] = sheets.map(sheet => sheet.data)
  assert.match(JSON.stringify(summary), /09:03 Uhr/)
  assert.equal(all.length, 126)
  assert.equal(tournament.length, 87)
  assert.equal(matches.length, 25)
  assert.equal(cakes.length, 16)
  assert.deepEqual(all[0].slice(0, 8), ['Datum', 'Dienstgruppe', 'Begegnung', 'Beginn', 'Ende', 'Platzart', 'Helfername', 'Buchungsstatus'])
  assert.equal(all.filter(row => row[7] === 'Frei').length, 120)
  assert(all.some(row => row[6] === hostileText && row[7] === 'Belegt'))
  assert(all.some(row => row[6] === longName))
  assert(matches.slice(1).every(row => row[3] === 'Anwurfzeit offen'))
  assert(cakes.some(row => row[0] === 'Test Maïa' && row[1] === cakeVariety && row[4] === 'Verkaufsraum'))
  assert.doesNotMatch(JSON.stringify(sheets), /secret-marker|request-marker|internal-|Storniertes Beispiel/)
})

test('PDF enthält dieselben vollständigen Dienste und Namen, wiederholte Tabellenköpfe und lesbare A4-Seiten', async () => {
  const roster = buildEventRoster(fixture())
  const bytes = new Uint8Array(await (await createEventRosterPdf(roster, time)).arrayBuffer())
  assert.equal(Buffer.from(bytes.subarray(0, 5)).toString(), '%PDF-')
  const pdf = await getDocumentProxy(bytes)
  const { text, totalPages } = await extractText(pdf)
  assert(totalPages >= 3)
  const allText = text.join('\n')
  for (const value of ['Verkauf', 'Popcorn-Verkauf', 'Aufbau', 'Abbau', 'Eintritt/Kasse', 'Ordner', 'Wischer',
    'Zeitnehmer', 'Sekretär', 'Kuchenspenden', 'Verkaufsraum', 'Test Özü', 'Test Maïa', cakeVariety,
    'Erwachsenenplatz (reserviert)', 'Anwurfzeit offen', 'Lizenz erforderlich', hostileText]) assert(allText.includes(value), value)
  assert(allText.replace(/\s+/gu, '').includes(longName.replace(/\s+/gu, '')))
  assert.equal((allText.match(/Frei · (Allgemeiner Helferplatz|Erwachsenenplatz)/g) ?? []).length, 106)
  assert.equal((allText.match(/Freie Zusage/g) ?? []).length, 14)
  assert(text.filter(page => page.includes('Helfer und freie Plätze')).length >= 2)
  assert.doesNotMatch(allText, /secret-marker|request-marker|internal-|Storniertes Beispiel|00:00 Uhr/)
  for (let index = 1; index <= totalPages; index++) {
    const page = await pdf.getPage(index)
    const size = page.getViewport({ scale: 1 })
    assert(Math.abs(size.width - 841.89) < 1 && Math.abs(size.height - 595.28) < 1)
    assert(text[index - 1].includes(`Seite ${index} / ${totalPages}`))
    for (const item of (await page.getTextContent()).items.filter(item => item.str)) {
      assert(item.width + item.transform[4] <= size.width + 0.1, 'PDF-Text überragt den rechten Seitenrand')
      assert(item.transform[5] >= 0 && item.transform[5] <= size.height, 'PDF-Text außerhalb der Seitenhöhe')
    }
  }
  await pdf.cleanup?.()
})

test('Export holt für jedes Format frische Daten und prüft den Zugriff direkt vor der Ausgabe', async () => {
  const roster = buildEventRoster(fixture())
  for (const format of ['xlsx', 'pdf']) {
    const steps = []
    const signal = new AbortController().signal
    const result = await prepareEventRosterExport(format, {
      signal, load: async () => { steps.push('fresh'); return { roster, eventId: 'internal' } },
      verify: async (id, currentSignal) => { assert.equal(id, 'internal'); assert.equal(currentSignal, signal); steps.push('authorized') }, now: () => time
    })
    assert.deepEqual(steps, ['fresh', 'authorized'])
    assert.equal(result.filename, `TVH_Deckert_Cup_Helferliste_2027-01-16.${format}`)
    assert(result.blob.size > 2000)
  }
})

test('bei Abruffehler gibt es keinen Export und bei Abmeldung wird kein vorbereiteter Download freigegeben', async () => {
  const controller = new AbortController()
  let verified = false
  const verify = async () => { verified = true }
  await assert.rejects(prepareEventRosterExport('xlsx', {
    signal: controller.signal, load: async () => { throw new Error('Datenabruf fehlgeschlagen') }, verify
  }), /Datenabruf fehlgeschlagen/)
  await assert.rejects(prepareEventRosterExport('pdf', {
    signal: controller.signal, load: async () => {
      controller.abort()
      return { roster: buildEventRoster(fixture()), eventId: 'internal' }
    }, verify
  }), { name: 'AbortError' })
  assert.equal(verified, false)
})
