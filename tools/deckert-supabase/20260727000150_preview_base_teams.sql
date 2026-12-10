-- Lokale Basisteams für die historischen Datenmigrationen.
insert into public.teams (name, category)
values
  ('TVH Herren 1', 'Aktive'),
  ('TVH Herren 2', 'Aktive'),
  ('TVH Männliche Jugend E', 'Jugend'),
  ('TVH Weibliche Jugend D', 'Jugend')
on conflict (name, category) do nothing;
