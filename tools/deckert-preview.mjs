import { execSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { copyFile, mkdir, readdir } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'

const email = 'deckert-test@example.com'
const password = 'Deckert-Lokal-2027!'
const slug = 'deckert-cup'
const auth = { persistSession: false, autoRefreshToken: false }
const mode = process.argv[2]
const previewDir = '.deckert-preview/supabase'

function unwrap(result) {
  if (result.error) throw new Error(result.error.message)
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

async function configureTestAccount(apiUrl, serviceKey) {
  const service = createClient(apiUrl, serviceKey, { auth })
  const event = unwrap(await service.from('events').select('id').eq('slug', slug).single())
  const users = unwrap(await service.auth.admin.listUsers()).users
  let user = users.find(account => account.email === email)
  if (!user) {
    user = unwrap(await service.auth.admin.createUser({
      email, password, email_confirm: true
    })).user
  }
  unwrap(await service.from('event_coordinators').upsert({
    event_id: event.id, user_id: user.id
  }))
  return event
}

async function checkDatabase(apiUrl, publicKey) {
  const publicClient = createClient(apiUrl, publicKey, { auth })
  const coordinator = createClient(apiUrl, publicKey, { auth })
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

  unwrap(await coordinator.auth.signInWithPassword({ email, password }))
  const access = unwrap(await rpc(coordinator, 'get_dashboard_access'))
  assert.equal(access.is_admin, false)
  assert.deepEqual(access.event_slugs, [slug])
  const bookings = await publicClient.from('event_bookings').select('helper_name')
  assert(bookings.error || bookings.data.length === 0)

  const shift = initial.shifts.find(s => s.service === 'Zeitnehmer' && Number(s.booked_count) === 0)
  assert(shift, 'Der Test benötigt einen freien Zeitnehmerplatz.')
  const attempts = [1, 2].map(number => ({
    p_shift_id: shift.id,
    p_helper_name: `Automatischer Test ${number}`,
    p_slot_kind: 'general',
    p_cake_variety: null,
    p_adult_self_declared: false,
    p_request_id: randomUUID(),
    p_secret: randomUUID()
  }))
  const responses = await Promise.all(attempts.map(params => rpc(publicClient, 'create_event_booking', params)))
  const successful = []
  responses.forEach((result, index) => {
    if (result.data?.booking_id) successful.push({ id: result.data.booking_id, proof: attempts[index].p_secret })
  })
  const cancel = (id, proof) => rpc(publicClient, 'cancel_event_booking', {
    p_booking_id: id, p_secret: proof
  })

  try {
    assert.equal(successful.length, 1)
    assert.equal(responses.find(result => result.error).error.code, 'P0001')
    const [{ id, proof }] = successful
    const retry = attempts.find(params => params.p_secret === proof)
    assert.equal(unwrap(await rpc(publicClient, 'create_event_booking', retry)).booking_id, id)
    assert.equal((await cancel(id, null)).error?.code, '42501')
    assert.equal((await cancel(id, randomUUID())).error?.code, '42501')
    const active = unwrap(await rpc(publicClient, 'get_own_event_bookings', {
      p_proofs: [{ id, secret: proof }]
    }))
    assert.equal(active.length, 1)
    assert.equal(unwrap(await cancel(id, proof)).status, 'cancelled')
    assert.equal(unwrap(await cancel(id, proof)).status, 'already_cancelled')
    assert.equal(Number((await dashboard()).shifts.find(s => s.id === shift.id).booked_count), 0)
  } finally {
    for (const { id, proof } of successful) unwrap(await cancel(id, proof))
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
  if (apiUrl.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(apiUrl.hostname)) {
    throw new Error('Das Vorschau-Skript benötigt eine lokal laufende Supabase-API.')
  }
  const publicKey = status.ANON_KEY || status.PUBLISHABLE_KEY
  const serviceKey = status.SERVICE_ROLE_KEY || status.SECRET_KEY
  if (!publicKey || !serviceKey) throw new Error('Die lokale Supabase CLI lieferte keine Testschlüssel.')

  await configureTestAccount(apiUrl.href, serviceKey)
  if (mode === '--check') {
    await checkDatabase(apiUrl.href, publicKey)
    return
  }

  console.log('Deckert-Cup-Testvorschau: http://localhost:5173/?event=deckert-cup')
  console.log(`Lokales Koordinationskonto: ${email} / ${password}`)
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
  console.error(error.message)
  process.exitCode = 1
})
