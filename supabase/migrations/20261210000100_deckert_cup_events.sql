-- Deckert Cup 2027: getrennte Veranstaltungs-, Einsatz- und Buchungsdaten.
-- Diese Migration wird erst nach gesonderter Freigabe produktiv angewendet.

begin;

create extension if not exists pgcrypto with schema extensions;

create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  status text not null default 'draft',
  cake_dropoff_location text,
  cake_dropoff_time text,
  cake_contact text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_slug_valid check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint events_name_valid check (
    name = btrim(name) and char_length(name) between 1 and 160
  ),
  constraint events_dates_valid check (ends_on >= starts_on),
  constraint events_status_valid check (status in ('draft', 'published', 'archived'))
);

create table public.event_matches (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  label text not null,
  pairing text,
  start_time timestamptz,
  release_status text not null default 'draft',
  sort_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint event_matches_label_valid check (
    label = btrim(label) and char_length(label) between 1 and 120
  ),
  constraint event_matches_pairing_valid check (
    pairing is null or (
      pairing = btrim(pairing) and char_length(pairing) between 1 and 180
    )
  ),
  constraint event_matches_release_valid check (
    release_status in ('draft', 'released')
  ),
  constraint event_matches_release_ready check (
    release_status = 'draft' or (pairing is not null and start_time is not null)
  ),
  constraint event_matches_sort_positive check (sort_order > 0),
  constraint event_matches_order_unique unique (event_id, sort_order)
);

create table public.event_shifts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  match_id uuid references public.event_matches (id) on delete cascade,
  service text not null,
  date date not null,
  starts_at time not null,
  ends_at time,
  capacity integer not null,
  minimum_staff integer,
  minimum_confirmed boolean not null default false,
  adult_slots integer not null default 0,
  participation text,
  release_status text not null default 'draft',
  is_cake boolean not null default false,
  sort_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint event_shifts_service_valid check (
    service = btrim(service) and char_length(service) between 1 and 120
  ),
  constraint event_shifts_capacity_valid check (capacity > 0),
  constraint event_shifts_minimum_valid check (
    minimum_staff is null or minimum_staff between 1 and capacity
  ),
  constraint event_shifts_adult_slots_valid check (
    adult_slots between 0 and capacity
  ),
  constraint event_shifts_participation_valid check (
    participation = btrim(participation)
    and char_length(participation) between 1 and 500
  ),
  constraint event_shifts_release_valid check (
    release_status in ('draft', 'released')
  ),
  constraint event_shifts_sort_positive check (sort_order > 0),
  constraint event_shifts_cake_valid check (
    not is_cake or (match_id is null and adult_slots = 0)
  )
);

create table public.event_bookings (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  shift_id uuid not null references public.event_shifts (id) on delete cascade,
  helper_name text not null,
  slot_kind text not null,
  cake_variety text,
  adult_self_declared boolean not null default false,
  adult_confirmed boolean not null default false,
  request_id uuid not null unique,
  secret_hash bytea not null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  constraint event_bookings_name_valid check (
    helper_name = btrim(helper_name)
    and char_length(helper_name) between 1 and 100
  ),
  constraint event_bookings_kind_valid check (
    slot_kind in ('general', 'adult', 'cake')
  ),
  constraint event_bookings_cake_variety_valid check (
    cake_variety is null or (
      cake_variety = btrim(cake_variety)
      and char_length(cake_variety) between 1 and 80
    )
  ),
  constraint event_bookings_adult_valid check (
    (slot_kind = 'adult' and adult_self_declared)
    or (slot_kind <> 'adult' and not adult_self_declared and not adult_confirmed)
  )
);

create table public.event_coordinators (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index event_matches_event_idx on public.event_matches (event_id);
create index event_shifts_event_date_idx on public.event_shifts (event_id, date, sort_order);
create index event_shifts_match_idx on public.event_shifts (match_id);
create index event_bookings_shift_active_idx
  on public.event_bookings (shift_id)
  where cancelled_at is null;
create index event_bookings_event_active_idx
  on public.event_bookings (event_id)
  where cancelled_at is null;

create trigger events_set_updated_at
before update on public.events
for each row execute function public.set_updated_at();

create trigger event_matches_set_updated_at
before update on public.event_matches
for each row execute function public.set_updated_at();

create trigger event_shifts_set_updated_at
before update on public.event_shifts
for each row execute function public.set_updated_at();

create or replace function public.validate_event_shift_release()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.release_status = 'released' and new.is_cake and not exists (
    select 1
    from public.events
    where id = new.event_id
      and cake_dropoff_location is not null
      and cake_dropoff_time is not null
      and cake_contact is not null
  ) then
    raise exception using
      errcode = '23514',
      message = 'Kuchenspenden benötigen Abgabeort, Abgabezeit und Annahmeverantwortung.';
  end if;
  return new;
end;
$$;

revoke all on function public.validate_event_shift_release() from public;

create trigger event_shifts_validate_release
before insert or update of release_status on public.event_shifts
for each row execute function public.validate_event_shift_release();

create or replace function public.can_manage_event(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select public.is_admin()) or exists (
    select 1
    from public.event_coordinators
    where event_id = p_event_id
      and user_id = auth.uid()
  );
$$;

revoke all on function public.can_manage_event(uuid) from public, anon, authenticated;
grant execute on function public.can_manage_event(uuid) to authenticated;

create or replace function public.get_dashboard_access()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'is_admin', (select public.is_admin()),
    'event_slugs', coalesce((
      select jsonb_agg(event.slug order by event.slug)
      from public.event_coordinators as coordinator
      join public.events as event on event.id = coordinator.event_id
      where coordinator.user_id = auth.uid()
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.get_dashboard_access() from public, anon, authenticated;
grant execute on function public.get_dashboard_access() to authenticated;

alter table public.events enable row level security;
alter table public.event_matches enable row level security;
alter table public.event_shifts enable row level security;
alter table public.event_bookings enable row level security;
alter table public.event_coordinators enable row level security;

revoke all on table public.events from anon, authenticated;
revoke all on table public.event_matches from anon, authenticated;
revoke all on table public.event_shifts from anon, authenticated;
revoke all on table public.event_bookings from anon, authenticated;
revoke all on table public.event_coordinators from anon, authenticated;

grant select, insert, update, delete on table public.events to authenticated;
grant select, insert, update, delete on table public.event_matches to authenticated;
grant select, insert, update, delete on table public.event_shifts to authenticated;
grant select, update on table public.event_bookings to authenticated;
grant select, insert, delete on table public.event_coordinators to authenticated;

create policy events_manager_all on public.events
for all to authenticated
using ((select public.can_manage_event(id)))
with check ((select public.can_manage_event(id)));

create policy event_matches_manager_all on public.event_matches
for all to authenticated
using ((select public.can_manage_event(event_id)))
with check ((select public.can_manage_event(event_id)));

create policy event_shifts_manager_all on public.event_shifts
for all to authenticated
using ((select public.can_manage_event(event_id)))
with check ((select public.can_manage_event(event_id)));

create policy event_bookings_manager_read on public.event_bookings
for select to authenticated
using ((select public.can_manage_event(event_id)));

create policy event_bookings_manager_update on public.event_bookings
for update to authenticated
using ((select public.can_manage_event(event_id)))
with check ((select public.can_manage_event(event_id)));

create policy event_coordinators_manager_all on public.event_coordinators
for all to authenticated
using ((select public.is_admin()) or user_id = auth.uid())
with check ((select public.is_admin()));

create or replace function public.get_event_dashboard(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when event.id is null then null
    else jsonb_build_object(
      'event', jsonb_build_object(
        'id', event.id,
        'slug', event.slug,
        'name', event.name,
        'starts_on', event.starts_on,
        'ends_on', event.ends_on,
        'cake_dropoff_location', event.cake_dropoff_location,
        'cake_dropoff_time', event.cake_dropoff_time,
        'cake_contact', event.cake_contact
      ),
      'matches', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', match.id,
            'label', match.label,
            'pairing', match.pairing,
            'start_time', match.start_time,
            'sort_order', match.sort_order
          ) order by match.sort_order
        )
        from public.event_matches as match
        where match.event_id = event.id
          and match.release_status = 'released'
      ), '[]'::jsonb),
      'shifts', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', shift.id,
            'match_id', shift.match_id,
            'service', shift.service,
            'date', shift.date,
            'starts_at', shift.starts_at,
            'ends_at', shift.ends_at,
            'capacity', shift.capacity,
            'minimum_staff', shift.minimum_staff,
            'minimum_confirmed', shift.minimum_confirmed,
            'adult_slots', shift.adult_slots,
            'participation', shift.participation,
            'is_cake', shift.is_cake,
            'sort_order', shift.sort_order,
            'booked_count', (
              select count(*)
              from public.event_bookings as booking
              where booking.shift_id = shift.id
                and booking.cancelled_at is null
            ),
            'adult_booked', (
              select count(*)
              from public.event_bookings as booking
              where booking.shift_id = shift.id
                and booking.cancelled_at is null
                and booking.slot_kind = 'adult'
            ),
            'adult_confirmed', (
              select count(*)
              from public.event_bookings as booking
              where booking.shift_id = shift.id
                and booking.cancelled_at is null
                and booking.slot_kind = 'adult'
                and booking.adult_confirmed
            )
          ) order by shift.date, shift.sort_order
        )
        from public.event_shifts as shift
        left join public.event_matches as match on match.id = shift.match_id
        where shift.event_id = event.id
          and shift.release_status = 'released'
          and (shift.match_id is null or match.release_status = 'released')
      ), '[]'::jsonb)
    )
  end
  from (
    select * from public.events
    where slug = p_slug and status = 'published'
    limit 1
  ) as event;
$$;

revoke all on function public.get_event_dashboard(text) from public;
grant execute on function public.get_event_dashboard(text) to anon, authenticated;

create or replace function public.get_own_event_bookings(p_proofs jsonb)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with proofs as (
    select
      (proof ->> 'id')::uuid as id,
      proof ->> 'secret' as secret
    from jsonb_array_elements(coalesce(p_proofs, '[]'::jsonb)) as proof
    where proof ->> 'id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and char_length(proof ->> 'secret') between 24 and 200
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', booking.id,
      'shift_id', booking.shift_id,
      'helper_name', booking.helper_name,
      'slot_kind', booking.slot_kind,
      'cake_variety', booking.cake_variety,
      'adult_confirmed', booking.adult_confirmed,
      'created_at', booking.created_at
    ) order by booking.created_at
  ), '[]'::jsonb)
  from proofs
  join public.event_bookings as booking on booking.id = proofs.id
  where booking.cancelled_at is null
    and booking.secret_hash = extensions.digest(
      convert_to(proofs.secret, 'UTF8'),
      'sha256'
    );
$$;

revoke all on function public.get_own_event_bookings(jsonb) from public;
grant execute on function public.get_own_event_bookings(jsonb) to anon, authenticated;

create or replace function public.create_event_booking(
  p_shift_id uuid,
  p_helper_name text,
  p_slot_kind text,
  p_cake_variety text,
  p_adult_self_declared boolean,
  p_request_id uuid,
  p_secret text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_shift public.event_shifts%rowtype;
  existing_booking public.event_bookings%rowtype;
  active_count integer;
  kind_count integer;
  new_booking_id uuid;
  normalized_name text := btrim(p_helper_name);
  normalized_variety text := nullif(btrim(coalesce(p_cake_variety, '')), '');
  hashed_secret bytea;
begin
  if p_secret is null or char_length(p_secret) not between 24 and 200 then
    raise exception using errcode = '22023', message = 'Ungültiger Buchungsnachweis.';
  end if;

  hashed_secret := extensions.digest(convert_to(p_secret, 'UTF8'), 'sha256');

  select * into existing_booking
  from public.event_bookings
  where request_id = p_request_id;

  if found then
    if existing_booking.secret_hash <> hashed_secret then
      raise exception using errcode = '42501', message = 'Ungültiger Buchungsnachweis.';
    end if;
    return jsonb_build_object(
      'booking_id', existing_booking.id,
      'status', case when existing_booking.cancelled_at is null then 'booked' else 'cancelled' end
    );
  end if;

  select shift.* into target_shift
  from public.event_shifts as shift
  left join public.event_matches as match on match.id = shift.match_id
  join public.events as event on event.id = shift.event_id
  where shift.id = p_shift_id
    and shift.release_status = 'released'
    and event.status = 'published'
    and (shift.match_id is null or match.release_status = 'released')
  for update of shift;

  if not found then
    raise exception using errcode = 'P0001', message = 'Dieser Einsatz ist nicht freigegeben.';
  end if;

  if normalized_name is null or char_length(normalized_name) not between 1 and 100 then
    raise exception using errcode = '22023', message = 'Bitte einen gültigen Namen eingeben.';
  end if;

  select count(*) into active_count
  from public.event_bookings
  where shift_id = target_shift.id and cancelled_at is null;

  if active_count >= target_shift.capacity then
    raise exception using errcode = 'P0001', message = 'Der letzte Platz wurde bereits vergeben.';
  end if;

  if target_shift.is_cake then
    if p_slot_kind <> 'cake' or normalized_variety is null
       or char_length(normalized_variety) > 80 then
      raise exception using errcode = '22023', message = 'Bitte eine Kuchensorte angeben.';
    end if;
  else
    if p_slot_kind = 'cake' or normalized_variety is not null then
      raise exception using errcode = '22023', message = 'Ungültige Platzart.';
    end if;

    if p_slot_kind = 'adult' then
      if target_shift.adult_slots = 0 or not p_adult_self_declared then
        raise exception using errcode = '22023', message = 'Der Erwachsenenplatz erfordert die Volljährigkeitsbestätigung.';
      end if;
      select count(*) into kind_count
      from public.event_bookings
      where shift_id = target_shift.id
        and cancelled_at is null
        and slot_kind = 'adult';
      if kind_count >= target_shift.adult_slots then
        raise exception using errcode = 'P0001', message = 'Der Erwachsenenplatz ist bereits vergeben.';
      end if;
    elsif p_slot_kind = 'general' then
      if p_adult_self_declared then
        raise exception using errcode = '22023', message = 'Ungültige Platzart.';
      end if;
      select count(*) into kind_count
      from public.event_bookings
      where shift_id = target_shift.id
        and cancelled_at is null
        and slot_kind = 'general';
      if kind_count >= target_shift.capacity - target_shift.adult_slots then
        raise exception using errcode = 'P0001', message = 'Die regulären Plätze sind bereits vergeben.';
      end if;
    else
      raise exception using errcode = '22023', message = 'Ungültige Platzart.';
    end if;
  end if;

  insert into public.event_bookings (
    event_id,
    shift_id,
    helper_name,
    slot_kind,
    cake_variety,
    adult_self_declared,
    adult_confirmed,
    request_id,
    secret_hash
  ) values (
    target_shift.event_id,
    target_shift.id,
    normalized_name,
    p_slot_kind,
    normalized_variety,
    p_slot_kind = 'adult' and p_adult_self_declared,
    false,
    p_request_id,
    hashed_secret
  ) returning id into new_booking_id;

  return jsonb_build_object('booking_id', new_booking_id, 'status', 'booked');
end;
$$;

revoke all on function public.create_event_booking(uuid, text, text, text, boolean, uuid, text) from public;
grant execute on function public.create_event_booking(uuid, text, text, text, boolean, uuid, text)
  to anon, authenticated;

create or replace function public.cancel_event_booking(
  p_booking_id uuid,
  p_secret text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  booking public.event_bookings%rowtype;
begin
  select * into booking
  from public.event_bookings
  where id = p_booking_id
  for update;

  if not found or booking.secret_hash is distinct from extensions.digest(
    convert_to(p_secret, 'UTF8'),
    'sha256'
  ) then
    raise exception using errcode = '42501', message = 'Der Buchungsnachweis ist ungültig.';
  end if;

  if booking.cancelled_at is null then
    update public.event_bookings
    set cancelled_at = now()
    where id = booking.id;
  end if;

  return jsonb_build_object(
    'booking_id', booking.id,
    'status', case when booking.cancelled_at is null then 'cancelled' else 'already_cancelled' end
  );
end;
$$;

revoke all on function public.cancel_event_booking(uuid, text) from public;
grant execute on function public.cancel_event_booking(uuid, text) to anon, authenticated;

-- Veranstaltung und sechs noch nicht bestätigte Begegnungen.
insert into public.events (
  id, slug, name, starts_on, ends_on, status, cake_dropoff_time
) values (
  'dcc00000-0000-4000-8000-000000000001',
  'deckert-cup',
  'Deckert Cup 2027',
  date '2027-01-15',
  date '2027-01-16',
  'published',
  'ab 09:00 Uhr am 16.01.27 (Änderung vorbehalten)'
);

insert into public.event_matches (event_id, label, sort_order)
select
  'dcc00000-0000-4000-8000-000000000001',
  'Begegnung ' || number,
  number
from generate_series(1, 6) as number;

-- 18 Verkauf, 12 Popcorn, 16 Kasse und 18 Ordner.
with shift_data(service, starts_at, ends_at, capacity, minimum_staff,
  minimum_confirmed, adult_slots, participation, sort_order) as (
  values
    ('Verkauf', time '09:30', time '11:00', 3, 2, true, 1, 'Ab D-Jugend. Der Erwachsenenplatz erfordert die Bestätigung „Ich bin volljährig“.', 10),
    ('Verkauf', time '11:00', time '12:30', 3, 2, true, 1, 'Ab D-Jugend. Der Erwachsenenplatz erfordert die Bestätigung „Ich bin volljährig“.', 11),
    ('Verkauf', time '12:30', time '14:00', 3, 2, true, 1, 'Ab D-Jugend. Der Erwachsenenplatz erfordert die Bestätigung „Ich bin volljährig“.', 12),
    ('Verkauf', time '14:00', time '15:30', 3, 2, true, 1, 'Ab D-Jugend. Der Erwachsenenplatz erfordert die Bestätigung „Ich bin volljährig“.', 13),
    ('Verkauf', time '15:30', time '17:00', 3, 2, true, 1, 'Ab D-Jugend. Der Erwachsenenplatz erfordert die Bestätigung „Ich bin volljährig“.', 14),
    ('Verkauf', time '17:00', time '18:00', 3, 2, true, 1, 'Ab D-Jugend. Der Erwachsenenplatz erfordert die Bestätigung „Ich bin volljährig“.', 15),
    ('Popcorn-Verkauf', time '10:00', time '11:30', 2, 2, true, 1, 'Ab E-Jugend. Der Erwachsenenplatz erfordert die Bestätigung „Ich bin volljährig“.', 20),
    ('Popcorn-Verkauf', time '11:30', time '13:00', 2, 2, true, 1, 'Ab E-Jugend. Der Erwachsenenplatz erfordert die Bestätigung „Ich bin volljährig“.', 21),
    ('Popcorn-Verkauf', time '13:00', time '14:30', 2, 2, true, 1, 'Ab E-Jugend. Der Erwachsenenplatz erfordert die Bestätigung „Ich bin volljährig“.', 22),
    ('Popcorn-Verkauf', time '14:30', time '16:00', 2, 2, true, 1, 'Ab E-Jugend. Der Erwachsenenplatz erfordert die Bestätigung „Ich bin volljährig“.', 23),
    ('Popcorn-Verkauf', time '16:00', time '17:30', 2, 2, true, 1, 'Ab E-Jugend. Der Erwachsenenplatz erfordert die Bestätigung „Ich bin volljährig“.', 24),
    ('Popcorn-Verkauf', time '17:30', time '18:00', 2, 2, true, 1, 'Ab E-Jugend. Der Erwachsenenplatz erfordert die Bestätigung „Ich bin volljährig“.', 25),
    ('Eintritt/Kasse', time '09:00', time '10:00', 2, 2, true, 0, null, 30),
    ('Eintritt/Kasse', time '10:00', time '11:00', 2, 2, true, 0, null, 31),
    ('Eintritt/Kasse', time '11:00', time '12:00', 2, 2, true, 0, null, 32),
    ('Eintritt/Kasse', time '12:00', time '13:00', 2, 1, true, 0, null, 33),
    ('Eintritt/Kasse', time '13:00', time '14:00', 2, 1, true, 0, null, 34),
    ('Eintritt/Kasse', time '14:00', time '15:00', 2, 1, true, 0, null, 35),
    ('Eintritt/Kasse', time '15:00', time '16:00', 2, 1, true, 0, null, 36),
    ('Eintritt/Kasse', time '16:00', time '17:00', 2, 1, true, 0, null, 37),
    ('Ordner', time '10:00', time '11:30', 3, 2, true, 0, null, 40),
    ('Ordner', time '11:30', time '13:00', 3, 2, true, 0, null, 41),
    ('Ordner', time '13:00', time '14:30', 3, 2, true, 0, null, 42),
    ('Ordner', time '14:30', time '16:00', 3, 2, true, 0, null, 43),
    ('Ordner', time '16:00', time '17:30', 3, 2, true, 0, null, 44),
    ('Ordner', time '17:30', time '18:00', 3, 2, true, 0, null, 45)
)
insert into public.event_shifts (
  event_id, service, date, starts_at, ends_at, capacity, minimum_staff,
  minimum_confirmed, adult_slots, participation, sort_order
)
select
  'dcc00000-0000-4000-8000-000000000001', service, date '2027-01-16',
  starts_at, ends_at, capacity, minimum_staff, minimum_confirmed, adult_slots,
  participation, sort_order
from shift_data;

-- 24 Plätze für Auf- und Abbau; Endzeiten und Mindestzahlen bleiben offen.
insert into public.event_shifts (
  event_id, service, date, starts_at, capacity, participation, sort_order
) values
  ('dcc00000-0000-4000-8000-000000000001', 'Aufbau', date '2027-01-15', time '19:00', 10, 'Ab D-Jugend. Die Endzeit und Mindestbesetzung legt die Einsatzleitung fest.', 1),
  ('dcc00000-0000-4000-8000-000000000001', 'Aufbau', date '2027-01-16', time '09:00', 4, 'Ab D-Jugend. Die Endzeit und Mindestbesetzung legt die Einsatzleitung fest.', 2),
  ('dcc00000-0000-4000-8000-000000000001', 'Abbau', date '2027-01-16', time '19:00', 10, 'Ab D-Jugend. Die Endzeit und Mindestbesetzung legt die Einsatzleitung fest.', 90);

-- Sechs Begegnungen mit je 2 Wischern, 1 Zeitnehmer und 1 Sekretär.
insert into public.event_shifts (
  event_id, match_id, service, date, starts_at, capacity, minimum_staff,
  minimum_confirmed, participation, sort_order
)
select
  match.event_id,
  match.id,
  role.service,
  date '2027-01-16',
  time '00:00',
  role.capacity,
  role.capacity,
  true,
  role.participation,
  100 + match.sort_order * 10 + role.role_order
from public.event_matches as match
cross join (
  values
    ('Wischer', 2, 'Ab E-Jugend. Eine Ausnahme mit nur einem Wischer entscheidet die Turnierleitung vor Ort.', 1),
    ('Zeitnehmer', 1, null, 2),
    ('Sekretär', 1, null, 3)
) as role(service, capacity, participation, role_order)
where match.event_id = 'dcc00000-0000-4000-8000-000000000001';

-- 15 separate Kuchenzusagen; die Abgabezeit steht an der Veranstaltung.
insert into public.event_shifts (
  event_id, service, date, starts_at, capacity, participation, is_cake, sort_order
) values (
  'dcc00000-0000-4000-8000-000000000001',
  'Kuchenspende',
  date '2027-01-16',
  time '00:00',
  15,
  'Eine Zusage gilt für einen Kuchen. Name und Kuchensorte werden einzeln erfasst.',
  true,
  200
);

commit;
