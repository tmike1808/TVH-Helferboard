import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import test from 'node:test'
import { formatEventDateTime, parseBerlinDateTimeLocal } from '../src/utils/eventFormatting.js'

for (const TZ of ['Europe/Berlin', 'UTC', 'America/New_York', 'Asia/Tokyo']) {
  test(`Berliner Anwurfzeit bleibt unter ${TZ} bei Speichern und Laden gleich`, () => {
    const result = execFileSync(process.execPath, ['--input-type=module', '-e', `
      import { parseBerlinDateTimeLocal, toDateTimeLocal, formatEventDateTime }
        from ${JSON.stringify(new URL('../src/utils/eventFormatting.js', import.meta.url).href)}
      const times = ['2027-01-16T10:00', '2027-07-16T10:00']
      console.log(JSON.stringify(times.map(time => {
        const utc = parseBerlinDateTimeLocal(time)
        return [utc, toDateTimeLocal(utc), formatEventDateTime(utc)]
      })))
    `], { encoding: 'utf8', env: { ...process.env, TZ } })
    assert.deepEqual(JSON.parse(result), [
      ['2027-01-16T09:00:00.000Z', '2027-01-16T10:00', '16.01.2027, 10:00 Uhr'],
      ['2027-07-16T08:00:00.000Z', '2027-07-16T10:00', '16.07.2027, 10:00 Uhr']
    ])
  })
}

test('fehlende, ungültige und mehrdeutige Berliner Anwurfzeiten', () => {
  for (const value of ['', null, '2027-02-31T10:00', '2027-03-28T02:30', '2027-10-31T02:30']) {
    assert.equal(parseBerlinDateTimeLocal(value), null)
  }
  assert.equal(formatEventDateTime(null), 'Die Anwurfzeit wird rechtzeitig veröffentlicht.')
})
