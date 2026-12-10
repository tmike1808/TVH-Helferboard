export async function assertManagedEventAccess(client, eventId, signal) {
  const { data, error } = await client.rpc('can_manage_event', { p_event_id: eventId }).abortSignal(signal)
  if (error || data !== true) throw new Error('Veranstaltungszugriff konnte nicht bestätigt werden.')
}

export async function loadManagedEventBundle(client, slug, signal) {
  const { data: event, error: eventError } = await client.from('events')
    .select('id,slug,name,starts_on,ends_on,cake_dropoff_location,cake_dropoff_time')
    .eq('slug', slug).abortSignal(signal).single()
  if (eventError) throw eventError

  const [matches, shifts, bookings] = await Promise.all([
    readEventRows(client, 'event_matches', 'id,label,start_time,release_status,sort_order', event.id, signal),
    readEventRows(client, 'event_shifts', 'id,match_id,service,date,starts_at,ends_at,capacity,minimum_staff,minimum_confirmed,adult_slots,participation,release_status,is_cake,sort_order', event.id, signal),
    readEventRows(client, 'event_bookings', 'id,shift_id,helper_name,slot_kind,cake_variety,adult_self_declared', event.id, signal)
  ])
  await assertManagedEventAccess(client, event.id, signal)

  matches.sort((a, b) => a.sort_order - b.sort_order)
  shifts.sort((a, b) => a.date.localeCompare(b.date) || a.sort_order - b.sort_order)
  return { event, matches, shifts, bookings }
}

async function readEventRows(client, table, columns, eventId, signal) {
  const rows = []
  let cursor

  while (true) {
    let query = client.from(table).select(columns).eq('event_id', eventId).order('id').limit(200)
    if (table === 'event_bookings') query = query.is('cancelled_at', null)
    if (cursor) query = query.gt('id', cursor)
    const { data, error } = await query.abortSignal(signal)
    if (error) throw error
    if (!data?.length) return rows
    rows.push(...data)
    if (data.length < 200) return rows
    cursor = data.at(-1).id
  }
}
