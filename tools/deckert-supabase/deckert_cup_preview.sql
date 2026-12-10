-- Beispieldaten für den lokalen Supabase-Stack.
begin;

update public.event_matches
set release_status = 'placeholder'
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
