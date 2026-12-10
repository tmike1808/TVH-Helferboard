import { execSync, spawn } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { copyFile, mkdir, readdir } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'

const slug = 'deckert-cup'
const auth = { persistSession: false, autoRefreshToken: false }
const mode = process.argv[2]
const previewDir = '.deckert-preview/supabase'

function unwrap(result) {
  if (result.error) throw new Error(`Lokaler Supabase-Aufruf fehlgeschlagen (${result.error.code || 'Verbindung'}).`)
  return result.data
}

function rpc(client, functionName, params) {
  return client.rpc(functionName, params)
}

async function preparePreviewProject() {
  const templates = 'tools/deckert-supabase'
  const migrationDir = 'supabase/migrations'
  await mkdir(`${previewDir}/migrations`, { recursive: true })
  await Promise.all([
    copyFile(`${templates}/config.toml`, `${previewDir}/config.toml`),
    copyFile('supabase/seed.sql', `${previewDir}/seed.sql`),
    copyFile(`${templates}/deckert_cup_preview.sql`, `${previewDir}/deckert_cup_preview.sql`),
    copyFile(`${templates}/20260727000150_preview_base_teams.sql`,
      `${previewDir}/migrations/20260727000150_preview_base_teams.sql`),
    ...(await readdir(migrationDir)).filter(file => /^\d{14}_[\w-]+\.sql$/.test(file))
      .map(file => copyFile(`${migrationDir}/${file}`, `${previewDir}/migrations/${file}`))
  ])
}

async function checkDatabase(apiUrl, publicKey, serviceKey) {
  const publicClient = createClient(apiUrl, publicKey, { auth })
  const service = createClient(apiUrl, serviceKey, { auth })
  const dashboard = async () => unwrap(await rpc(publicClient, 'get_event_dashboard', { p_slug: slug }))
  const initial = await dashboard()
  assert.equal(initial.event.name, 'Opel Deckert Cup - Halbfinalturnier A')
  assert.equal(initial.matches.length, 6)
  for (const match of initial.matches) {
    assert.equal(match.start_time, null)
    const shifts = initial.shifts.filter(shift => shift.match_id === match.id)
    const capacities = Object.fromEntries(shifts.map(shift => [shift.service, shift.capacity]))
    assert.deepEqual(capacities, { Wischer: 2, Zeitnehmer: 1, Sekretär: 1 })
    const wipers = shifts.find(shift => shift.service === 'Wischer')
    assert.equal(wipers.minimum_staff, 1)
    assert.equal(wipers.participation, 'Ab E-Jugend.')
    for (const service of ['Zeitnehmer', 'Sekretär']) {
      assert.equal(shifts.find(shift => shift.service === service).participation, 'Lizenz erforderlich')
    }
  }
  assert.equal(initial.event.cake_dropoff_location, 'Verkaufsraum')
  assert(initial.shifts.some(s => s.date === '2027-01-15' && s.capacity === 8 && s.minimum_staff === 4))
  assert(initial.shifts.some(s => s.service === 'Aufbau' && s.date === '2027-01-16'
    && s.starts_at.startsWith('08:30') && s.minimum_staff === null))
  assert(initial.shifts.some(s => s.service === 'Abbau' && s.minimum_staff === 5))
  assert(initial.shifts.some(s => s.is_cake && s.capacity === 15))

  const [timer, replayShift, independentTimer] = initial.shifts.filter(s => s.service === 'Zeitnehmer' && s.booked_count === 0)
  const independentSecretary = initial.shifts.find(s => s.service === 'Sekretär' && s.booked_count === 0)
  const popcorns = initial.shifts.filter(s => s.service === 'Popcorn-Verkauf')
  assert.equal(popcorns.length, 6)
  assert(popcorns.every(s => s.capacity === 2 && s.minimum_staff === 1 && s.adult_slots === 1))
  const popcorn = popcorns.find(s => s.booked_count === 0)
  assert(timer && replayShift && independentTimer && independentSecretary && popcorn,
    'Die Prüfung benötigt freie Beispieldienste.')

  const ids = []
  function attempt(shiftId, kind = 'general', adult = false) {
    const id = randomUUID()
    ids.push(id)
    return {
      p_shift_id: shiftId,
      p_helper_name: 'Automatischer Test',
      p_slot_kind: kind,
      p_cake_variety: null,
      p_adult_self_declared: adult,
      p_request_id: id,
      p_secret: randomBytes(32).toString('hex')
    }
  }
  const create = (params, client = publicClient) => rpc(client, 'create_event_booking', params)
  const secondVisitor = createClient(apiUrl, publicKey, { auth })
  const race = (first, second) => Promise.all([create(first), create(second, secondVisitor)])
  const bookingId = async result => unwrap(await result).booking_id
  const cancel = (id, proof) => rpc(publicClient, 'cancel_event_booking', {
    p_booking_id: id, p_secret: proof
  })
  const own = (id, secret) => rpc(createClient(apiUrl, publicKey, { auth }), 'get_own_event_bookings', {
    p_proofs: [{ id, secret }]
  })
  const loopbackEvent = unwrap(await service.from('events').select('id').eq('slug', slug).single())
  const draftId = randomUUID()

  try {
    const a = [attempt(timer.id), attempt(timer.id)]
    const responses = await race(...a)
    assert.equal(responses.filter(result => result.error?.code === 'P0001').length, 1)
    const winner = a[responses.findIndex(result => result.data?.booking_id)]
    assert(winner, 'A und G: Ein freigegebener Zeitnehmerplatz ohne Anwurfzeit ist buchbar.')
    assert.equal(await bookingId(create(winner)), winner.p_request_id)
    const { p_request_id: id, p_secret: proof } = winner
    assert.equal((await create(attempt(timer.id))).error?.code, 'P0001', 'E: Schicht ist voll')

    const pending = attempt(replayShift.id)
    const replay = await race(pending, pending)
    for (const result of replay) assert.equal(await bookingId(result), pending.p_request_id, 'B: gleicher Auftrag')
    assert.equal((await dashboard()).shifts.find(s => s.id === replayShift.id).booked_count, 1)
    assert.equal((await create({ ...pending, p_helper_name: 'Abweichender Testname' })).error?.code, '22023')
    assert.equal((await create({ ...pending, p_secret: randomUUID() })).error?.code, '42501')

    assert.equal((await create(attempt(popcorn.id, 'adult'))).error?.code, '22023', 'H: Selbstauskunft fehlt')
    const adults = [attempt(popcorn.id, 'adult', true), attempt(popcorn.id, 'adult', true)]
    const adultResults = await race(...adults)
    assert.equal(adultResults.filter(result => result.error?.code === 'P0001').length, 1)
    const adult = adults[adultResults.findIndex(result => result.data?.booking_id)]
    assert(adult, 'C: Genau ein reservierter Erwachsenenplatz wird belegt.')
    assert.equal((await dashboard()).shifts.find(s => s.id === popcorn.id).adult_booked, 1)
    assert(await bookingId(create(attempt(popcorn.id))))
    assert.equal(unwrap(await cancel(adult.p_request_id, adult.p_secret)).status, 'cancelled')
    assert.equal((await dashboard()).shifts.find(s => s.id === popcorn.id).adult_booked, 0)
    assert.equal((await create(attempt(popcorn.id))).error?.code, 'P0001', 'Der freie Erwachsenenplatz bleibt reserviert.')

    const independent = [attempt(independentTimer.id), attempt(independentSecretary.id)]
    const independentResults = await race(...independent)
    for (const [index, result] of independentResults.entries()) {
      assert.equal(await bookingId(result), independent[index].p_request_id, 'D: unterschiedliche Schichten')
    }
    unwrap(await service.from('event_shifts').insert({
      id: draftId, event_id: loopbackEvent.id, date: timer.date, service: 'Automatischer interner Test',
      starts_at: '09:00:00', capacity: 1, sort_order: 10000, release_status: 'draft'
    }))
    assert.equal((await create(attempt(draftId))).error?.code, 'P0001', 'F: interner Dienst')

    const bookings = await publicClient.from('event_bookings').select('id').eq('id', id)
    assert(bookings.error?.code === '42501' || bookings.data?.length === 0)
    assert.equal(unwrap(await own(id, pending.p_secret)).length, 0)
    assert.equal((await cancel(id, null)).error?.code, '42501')
    assert.equal((await cancel(id, randomUUID())).error?.code, '42501')
    assert.equal((await cancel(id, pending.p_secret)).error?.code, '42501')
    assert.equal((await cancel(pending.p_request_id, proof)).error?.code, '42501')
    assert.equal(unwrap(await own(id, proof)).length, 1, 'Eigener Eintrag ist im neuen Client sichtbar')
    assert.equal(unwrap(await cancel(id, proof)).status, 'cancelled', 'Austragen nach Reload')
    assert.equal(unwrap(await cancel(id, proof)).status, 'already_cancelled')
    assert.equal(unwrap(await create(winner)).status, 'cancelled')
    assert.equal((await dashboard()).shifts.find(s => s.id === timer.id).booked_count, 0)

    const lostResponse = attempt(timer.id)
    await create(lostResponse)
    assert.equal(unwrap(await own(lostResponse.p_request_id, lostResponse.p_secret)).length, 1,
      'Wiederfinden mit zuvor gespeichertem Nachweis bei verworfener Antwort')
    assert.equal(await bookingId(create(lostResponse)), lostResponse.p_request_id)
    assert.equal(unwrap(await cancel(lostResponse.p_request_id, lostResponse.p_secret)).status, 'cancelled')

    const email = process.env.DECKERT_TEST_EMAIL
    const password = process.env.DECKERT_TEST_PASSWORD
    const manager = createClient(apiUrl, publicKey, { auth })
    if (!email || !password) {
      throw new Error('RPC-Fälle A–H geprüft. Für die Auth-Abnahme DECKERT_TEST_EMAIL und DECKERT_TEST_PASSWORD eines vorhandenen lokalen Kontos bereitstellen.')
    }
    unwrap(await manager.auth.signInWithPassword({ email, password }))
    const access = unwrap(await rpc(manager, 'get_dashboard_access'))
    assert(access.is_admin || access.event_slugs.includes(slug))
    const visible = unwrap(await manager.from('event_bookings').select('id').eq('id', pending.p_request_id))
    assert.equal(visible.length, 1)
    unwrap(await manager.auth.signOut({ scope: 'local' }))
    const signedOut = await manager.from('event_bookings').select('id').eq('id', pending.p_request_id)
    assert(signedOut.error?.code === '42501' || signedOut.data?.length === 0)
  } finally {
    if (ids.length) {
      unwrap(await service.from('event_bookings').delete().eq('event_id', loopbackEvent.id).in('id', ids))
      assert.equal(unwrap(await service.from('event_bookings').select('id').in('id', ids)).length, 0)
    }
    unwrap(await service.from('event_shifts').delete().eq('event_id', loopbackEvent.id).eq('id', draftId))
  }
  console.log('Datenbankprüfung bestanden: Freigaben, Koordination, Platzkonkurrenz und Austragen.')
}

async function main() {
  await preparePreviewProject()
  if (mode === '--prepare') return

  const cli = 'npx --yes supabase --workdir .deckert-preview'
  if (mode !== '--check') execSync(`${cli} start`, { stdio: ['inherit', 'ignore', 'inherit'] })
  const status = JSON.parse(execSync(`${cli} status -o json`, { encoding: 'utf8' }))
  const apiUrl = new URL(status.API_URL)
  const database = new URL(status.DB_URL)
  const localHosts = ['127.0.0.1', 'localhost', '[::1]']
  if (apiUrl.protocol !== 'http:' || apiUrl.port !== '54321' || !localHosts.includes(apiUrl.hostname)
      || database.port !== '54322' || !localHosts.includes(database.hostname)) {
    throw new Error('Das Vorschau-Skript benötigt eine lokal laufende Supabase-API.')
  }
  const publicKey = status.ANON_KEY || status.PUBLISHABLE_KEY
  const serviceKey = status.SERVICE_ROLE_KEY || status.SECRET_KEY
  if (!publicKey || !serviceKey) throw new Error('Die lokale Supabase CLI lieferte keine Testschlüssel.')

  if (mode === '--check') {
    await checkDatabase(apiUrl.href, publicKey, serviceKey)
    return
  }

  console.log('Deckert-Cup-Testvorschau: http://localhost:5173/?event=deckert-cup')
  const vite = spawn(process.execPath, [
    'node_modules/vite/bin/vite.js', '--host', 'localhost', '--port', '5173', '--strictPort'
  ], {
    stdio: 'inherit',
    env: {
      ...process.env,
      VITE_SUPABASE_URL: apiUrl.href,
      VITE_SUPABASE_ANON_KEY: publicKey
    }
  })
  vite.on('error', error => {
    console.error(error.message)
    process.exitCode = 1
  })
  vite.on('exit', code => { process.exitCode = code ?? 1 })
}

main().catch(error => {
  console.error(error.message.split('\n')[0])
  process.exitCode = 1
})
