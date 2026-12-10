import { formatEventDate, formatEventDateTime } from '../utils/eventFormatting.js'
import { rosterMinimumLabel, rosterStatusLabel } from '../utils/eventRoster.js'

const rosterHeaders = ['Datum', 'Dienstgruppe', 'Begegnung', 'Beginn', 'Ende', 'Platzart', 'Helfername',
  'Buchungsstatus', 'Volljährigkeit bestätigt', 'Kuchensorte', 'Mindestbesetzung', 'Besetzungsstatus', 'Teilnahme / Lizenz']
const rosterWidths = [26, 22, 18, 19, 13, 26, 34, 17, 23, 28, 24, 38, 48]

export async function prepareEventRosterExport(format, { load, verify, signal, now = () => new Date() }) {
  const { eventId, roster } = await load(signal)
  signal.throwIfAborted()
  const exportedAt = now()
  const blob = format === 'xlsx'
    ? await createEventRosterXlsx(roster, exportedAt)
    : await createEventRosterPdf(roster, exportedAt)
  signal.throwIfAborted()
  await verify(eventId, signal)
  signal.throwIfAborted()
  return { blob, filename: `TVH_Deckert_Cup_Helferliste_${roster.event.date}.${format}` }
}

export async function createEventRosterXlsx(roster, now) {
  const { default: writeExcelFile } = await import('write-excel-file/browser')
  const tables = splitDuties(roster)
  const sheets = [
    sheet('Übersicht', [24, 32, 24, 19, 24, 24, 22], [
      heading(['Veranstaltung', 'Wert']),
      cells(['Veranstaltung', roster.event.name]),
      cells(['Datum', roster.event.dateLabel]),
      cells(['Exportzeitpunkt (Berlin)', formatEventDateTime(now)]),
      ...summaryRows(roster.totals).map(cells),
      [],
      heading(['Datum', 'Dienstgruppe', 'Plätze / Zusagen', 'Belegt', 'Frei', 'Minimum erreicht', 'Minimum offen']),
      ...roster.groups.map(group => cells([
        formatEventDate(group.date), group.service, group.totals.capacity + group.totals.cakeSlots,
        group.totals.booked + group.totals.cakeBooked, group.totals.free + group.totals.cakeFree,
        group.totals.cakeSlots ? '' : group.totals.ready, group.totals.cakeSlots ? '' : group.totals.needsStaff
      ]))
    ]),
    dutySheet('Gesamtliste', roster.duties),
    dutySheet('Turnierdienste', tables.tournament),
    dutySheet('Spieldienste', tables.matches),
    sheet('Kuchenspenden', [34, 29, 21, 21, 24, 40], [
      heading(['Helfername', 'Kuchensorte', 'Buchungsstatus', 'Freie Zusagen', 'Abgabeort', 'Abgabezeit']),
      ...tables.cakes.flatMap(duty => duty.places.map(place => cells([
        place.name, place.cake, place.booked ? 'Zugesagt' : 'Frei', place.booked ? '' : 1,
        roster.event.cakeLocation, roster.event.cakeTime
      ], !place.booked)))
    ])
  ]
  const autoFilter = {
    files: { transform: { 'xl/worksheets/sheet{id}.xml': {
      transform(xml, _options, { sheetIndex }) {
        if (sheetIndex === 0) return xml
        const { data } = sheets[sheetIndex]
        const lastColumn = String.fromCharCode(64 + data[0].length)
        return xml.replace('</sheetData>', `</sheetData><autoFilter ref="A1:${lastColumn}${data.length}"/>`)
      }
    } } }
  }
  return writeExcelFile(sheets, { fontFamily: 'Calibri', fontSize: 11, features: [autoFilter] }).toBlob()
}

function dutySheet(name, duties) {
  return sheet(name, rosterWidths, [heading(rosterHeaders), ...duties.flatMap(duty => duty.places.map(place => cells([
    formatEventDate(duty.date), duty.service, duty.encounter, duty.start, duty.end, taggedPlace(place), place.name,
    place.booked ? duty.isCake ? 'Zugesagt' : 'Belegt' : 'Frei', adultConfirmation(place), place.cake,
    rosterMinimumLabel(duty), rosterStatusLabel(duty), duty.condition
  ], !place.booked)))])
}

function sheet(name, widths, data) {
  return { sheet: name, data, columns: widths.map(width => ({ width })), stickyRowsCount: 1, orientation: 'landscape' }
}

function cells(values, free = false) {
  return values.map(value => ({
    value, type: typeof value === 'number' ? Number : String, wrap: true, verticalAlign: 'top',
    ...(free ? { backgroundColor: '#F1F5F9' } : {})
  }))
}

function heading(values) {
  return cells(values).map(cell => ({ ...cell, backgroundColor: '#8B1E2D', textColor: '#FFFFFF', fontWeight: 'bold', height: 30 }))
}

export async function createEventRosterPdf(roster, now) {
  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([
    import('pdfmake/build/pdfmake.js'), import('pdfmake/build/vfs_fonts.js')
  ])
  pdfMake.addVirtualFileSystem(fonts)
  pdfMake.setUrlAccessPolicy(() => false)
  return pdfMake.createPdf(createPdfDefinition(roster, now)).getBlob()
}

function createPdfDefinition(roster, now) {
  const { event, totals } = roster
  const tables = splitDuties(roster)
  const dutyRows = duties => duties.map(duty => [
    [duty.service, formatEventDate(duty.date), duty.encounter, duty.start && [duty.start, duty.end].filter(Boolean).join(' – ')].filter(Boolean).join('\n'),
    duty.places.map(place => ({ text: `${place.booked ? place.name : 'Frei'} · ${taggedPlace(place)}${adultConfirmation(place) ? ` · Volljährigkeit ${adultConfirmation(place).toLowerCase()}` : ''}`, margin: [0, 0, 0, 2] })),
    [`${duty.booked}/${duty.capacity} belegt · ${duty.free} frei`, `Minimum: ${rosterMinimumLabel(duty)}`, rosterStatusLabel(duty)].join('\n'),
    duty.condition
  ])
  const serviceTable = (title, duties) => pdfTable(title, ['Dienst / Termin', 'Helfer und freie Plätze', 'Besetzung', 'Teilnahme / Lizenz'],
    [125, '*', 145, 150], dutyRows(duties))
  const cakes = tables.cakes.flatMap(duty => duty.places.map(place => [
    place.name || 'Frei', place.cake, place.booked ? 'Zugesagt' : 'Freie Zusage', event.cakeLocation, event.cakeTime
  ]))

  return {
    pageSize: 'A4', pageOrientation: 'landscape', pageMargins: [34, 32, 34, 38],
    info: { title: `TVH – ${event.name}`, subject: 'Interne Helferliste' },
    defaultStyle: { font: 'Roboto', fontSize: 10, lineHeight: 1.12 },
    footer: (current, total) => ({ text: `TVH Dashboard  ·  Interne Veranstaltungsorganisation  ·  Seite ${current} / ${total}`,
      fontSize: 9, alignment: 'right', margin: [34, 8, 34, 0] }),
    content: [
      { text: 'TVH Dashboard · Organisationsplan', bold: true, fontSize: 11 },
      { text: event.name, bold: true, fontSize: 21, margin: [0, 4, 0, 2] },
      { text: `${event.dateLabel}\nExport (Berlin): ${formatEventDateTime(now)}`, margin: [0, 0, 0, 10] },
      pdfTable('Übersicht', ['Kennzahl', 'Stand'], [250, '*'], summaryRows(totals).map(([label, value]) => [label, String(value)])),
      serviceTable('Turnierdienste', tables.tournament), serviceTable('Spieldienste', tables.matches),
      pdfTable('Kuchenspenden', ['Helfername', 'Kuchensorte', 'Buchungsstatus', 'Abgabeort', 'Abgabezeit'], ['*', 165, 100, 105, 150], cakes)
    ]
  }
}

function pdfTable(title, headers, widths, rows) {
  const titleRow = [{ colSpan: headers.length, text: title, fontSize: 12, bold: true, fillColor: '#D5D5D5' }, ...headers.slice(1).map(() => ({}))]
  return {
    margin: [0, 0, 0, 12], layout: 'lightHorizontalLines',
    table: {
      headerRows: 2, keepWithHeaderRows: 1, dontBreakRows: true, widths,
      body: [titleRow, headers.map(text => ({ text, bold: true, fillColor: '#EEEEEE' })),
        ...rows.map(row => row.map(value => Array.isArray(value) ? { stack: value } : value))]
    }
  }
}

function splitDuties(roster) {
  return {
    tournament: roster.duties.filter(duty => !duty.isCake && !duty.encounter),
    matches: roster.duties.filter(duty => Boolean(duty.encounter)),
    cakes: roster.duties.filter(duty => duty.isCake)
  }
}

function taggedPlace(place) {
  return place.kind === 'adult' ? 'Erwachsenenplatz (reserviert)' : place.label
}

function adultConfirmation(place) {
  return place.kind === 'adult' && place.booked ? (place.confirmed ? 'Bestätigt' : 'Nicht bestätigt') : ''
}

function summaryRows(totals) {
  return [
    ['Helferplätze insgesamt', totals.capacity], ['Helferplätze belegt', totals.booked], ['Helferplätze frei', totals.free],
    ['Mindestbesetzungen erreicht', totals.ready], ['Bestätigte Mindestbesetzungen offen', totals.needsStaff],
    ['Dienste ohne bestätigtes Minimum', totals.unconfirmed], ['Erwachsenenplätze reserviert', totals.adultSlots],
    ['Erwachsenenplätze belegt', totals.adultBooked], ['Erwachsenenplätze frei', totals.adultFree],
    ['Kuchenzusagen insgesamt', totals.cakeSlots], ['Kuchenzusagen aktiv', totals.cakeBooked], ['Kuchenzusagen frei', totals.cakeFree]
  ]
}
