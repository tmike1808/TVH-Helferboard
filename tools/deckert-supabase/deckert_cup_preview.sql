-- Beispieldaten für den lokalen Supabase-Stack.
begin;

update public.events
set name = 'Deckert Cup 2027 · Testvorschau',
    cake_dropoff_location = 'Beispiel: Halleneingang',
    cake_contact = 'Testteam Kuchenannahme'
where slug = 'deckert-cup';

update public.event_matches
set label = 'Begegnung ' || sort_order || ' (Platzhalter)',
    pairing = 'Musterteam ' || (2 * sort_order - 1) || ' – Musterteam ' || (2 * sort_order),
    start_time = timestamptz '2027-01-16 11:00:00+01' + (sort_order - 1) * interval '30 minutes',
    release_status = 'released'
where event_id = (select id from public.events where slug = 'deckert-cup');

update public.event_shifts
set release_status = 'released'
where event_id = (select id from public.events where slug = 'deckert-cup');

insert into public.games (id, team_id, start_time, opponent, is_home)
select 'dcc00000-0000-4000-8000-000000000002', id,
       '2027-01-17 14:00:00+01', 'Musterverein (Testspiel)', true
from public.teams
where import_name = 'Herren 1'
on conflict (id) do nothing;

commit;
