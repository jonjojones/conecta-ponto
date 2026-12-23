\set ON_ERROR_STOP on

create role anon;
create role authenticated;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable
  as $$ select nullif(current_setting('test.user_id', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

create schema storage;
create table storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
  name text not null, owner_id text default nullif(current_setting('test.user_id', true), ''),
  created_at timestamptz default now(), unique (bucket_id, name)
);
create function storage.foldername(name text) returns text[] language sql immutable
  as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant select, insert, delete on storage.objects to authenticated;
grant execute on function storage.foldername(text) to anon, authenticated;
\ir ../migrations/202611270001_initial.sql
\ir ../migrations/202611270002_ratings.sql
\ir ../migrations/202611270003_service_offers.sql
\ir ../migrations/202611300001_community_experience.sql
\ir ../migrations/202611300002_community_release.sql
\ir ../migrations/202612220001_auto_approve_and_cpf.sql
\ir ../migrations/202612220002_bulletin_board.sql
\ir ../migrations/202612220003_photos_expiry_reports.sql
\ir ../migrations/202612220004_remove_service_ip_log.sql
\ir ../migrations/202612220005_rate_limits.sql
\ir ../migrations/202612220006_report_safeguards.sql
\ir ../migrations/202612220007_removed_post_photos.sql
\ir ../migrations/202612220008_businesses.sql
\ir ../migrations/202612230001_donations.sql
\ir ../migrations/202612230002_edit_posts.sql
\ir ../migrations/202612230003_rides.sql

insert into auth.users values
  ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002');
select (now() at time zone 'America/Sao_Paulo')::date as today \gset
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select public.register_cpf('529.982.247-25');
select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
select public.register_cpf('111.444.777-35');
reset role;

create function pg_temp.refused(p_sql text, p_state text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'Should have been refused: %', p_sql;
exception
  when others then
    if sqlstate <> p_state then raise exception 'Expected % but got % (%) for: %', p_state, sqlstate, sqlerrm, p_sql; end if;
end $$;
grant execute on function pg_temp.refused(text, text) to authenticated, anon;

-- 1. An offered ride, inserted directly like the app does; it leaves the mural when its day ends.
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
insert into public.publications (author_id, title, description, category, type, location, ride_date, ride_destination, ride_seats)
values ('00000000-0000-0000-0000-000000000001', 'Carona para Pirapora', 'Saio cedo da praça e volto à tarde.', 'caronas', 'oferta', 'Centro',
        :'today'::date + 3, '  Pirapora ', 3);
insert into public.publications (author_id, title, description, category, type, location, ride_date, ride_destination, ride_seats)
values ('00000000-0000-0000-0000-000000000001', 'Carona no sábado', 'Vou no sábado e volto no domingo.', 'caronas', 'oferta', 'Centro',
        :'today'::date + 1, 'Montes Claros', 2);
reset role;
do $$
declare
  post public.publications;
  today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  select * into post from public.publications where title = 'Carona para Pirapora';
  if post.ride_destination <> 'Pirapora' then raise exception 'The destination should be trimmed'; end if;
  if post.expires_at <> ((today + 4)::timestamp at time zone 'America/Sao_Paulo') then
    raise exception 'A ride should leave the mural when its day ends, got %', post.expires_at;
  end if;
end $$;

-- 2. A requested ride: created by the request function, then its trip is added once.
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
select public.create_community_request_v2('Alguém vai a Pirapora?', 'Tenho consulta às 9h no hospital de lá.', 'caronas',
  'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a', 'Caraíbas', 'normal', null, null, 30, 'responses', null) as request \gset
select public.set_post_ride(:'request', :'today'::date + 2, 'pirapora', 1);
select pg_temp.refused(format($q$select public.set_post_ride(%L, %L::date + 5, 'Pirapora', 1)$q$, :'request', :'today'), '22023');
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select pg_temp.refused(format($q$select public.set_post_ride(%L, %L::date + 5, 'Pirapora', 1)$q$, :'request', :'today'), '42501');
reset role;
do $$
begin
  if (select ride_seats from public.publications where title = 'Alguém vai a Pirapora?') <> 1
     or (select expires_at from public.publications where title = 'Alguém vai a Pirapora?')
        <> (((now() at time zone 'America/Sao_Paulo')::date + 3)::timestamp at time zone 'America/Sao_Paulo') then
    raise exception 'The request should get its trip and end with it';
  end if;
end $$;

-- 3. Refusals.
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
-- dates in the past or too far ahead
select pg_temp.refused(format($q$insert into public.publications (author_id, title, description, category, type, ride_date, ride_destination)
  values (auth.uid(), 'Carona ontem', 'Esta viagem já aconteceu ontem.', 'caronas', 'oferta', %L::date - 1, 'Pirapora')$q$, :'today'), '22023');
select pg_temp.refused(format($q$insert into public.publications (author_id, title, description, category, type, ride_date, ride_destination)
  values (auth.uid(), 'Carona distante', 'Esta viagem fica para daqui a muito tempo.', 'caronas', 'oferta', %L::date + 121, 'Pirapora')$q$, :'today'), '22023');
-- trip details only on caronas; seats and destination limits
select pg_temp.refused(format($q$insert into public.publications (author_id, title, description, category, type, ride_date, ride_destination)
  values (auth.uid(), 'Queijo com data', 'Queijo não é carona e não tem viagem.', 'vendas', 'oferta', %L::date + 1, 'Pirapora')$q$, :'today'), '23514');
select pg_temp.refused(format($q$insert into public.publications (author_id, title, description, category, type, ride_date, ride_destination, ride_seats)
  values (auth.uid(), 'Carona lotada', 'Carro com lugares demais para ser verdade.', 'caronas', 'oferta', %L::date + 1, 'Pirapora', 9)$q$, :'today'), '23514');
select pg_temp.refused(format($q$insert into public.publications (author_id, title, description, category, type, ride_date, ride_destination)
  values (auth.uid(), 'Carona sem destino', 'O destino tem uma letra só e não vale.', 'caronas', 'oferta', %L::date + 1, 'P')$q$, :'today'), '23514');
reset role;
insert into public.publications (author_id, title, description, category, type, location)
values ('00000000-0000-0000-0000-000000000001', 'Bicicleta aro 26', 'Bicicleta em bom estado, pneus novos.', 'vendas', 'oferta', 'Centro');
select id as bike from public.publications where title = 'Bicicleta aro 26' \gset
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select pg_temp.refused(format($q$select public.set_post_ride(%L, %L::date + 1, 'Pirapora', 1)$q$, :'bike', :'today'), '22023');
reset role;

-- 4. The feed: in Caronas the soonest trip first, filtered by destination ignoring accents and
--    case, and the destination is searchable. Destination chips group spellings.
set role anon;
do $$
declare
  titles text;
begin
  select string_agg(title, ' | ' order by n) into titles
  from (select title, row_number() over () as n from public.mural_posts('{}', 'caronas', 'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a', 0, 20, null)) s;
  if titles <> 'Carona no sábado | Alguém vai a Pirapora? | Carona para Pirapora' then
    raise exception 'Caronas should list the soonest trip first, got %', titles;
  end if;
  if (select count(*) from public.mural_posts('{}', 'caronas', 'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a', 0, 20, ' PIRAPORA')) <> 2 then
    raise exception 'The destination filter should match ignoring case and spaces';
  end if;
  if (select count(*) from public.mural_posts(array['montes'], null, 'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a', 0, 20, null)) <> 1 then
    raise exception 'Search should find a trip by its destination';
  end if;
  if (select string_agg(destination || ':' || rides, ', ') from public.ride_destinations()) <> 'Pirapora:2, Montes Claros:1' then
    raise exception 'Destination chips are wrong: %', (select string_agg(destination || ':' || rides, ', ') from public.ride_destinations());
  end if;
  if (select ride_seats from public.mural_posts('{}', 'caronas', 'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a', 0, 1, null)) <> 2 then
    raise exception 'The feed should return the trip fields';
  end if;
end $$;
reset role;

-- 5. Editing a ride changes its trip; a carona edit must keep a date and destination; other
--    posts cannot get one.
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select id as pirapora from public.publications where title = 'Carona para Pirapora' \gset
select public.edit_post(:'pirapora', 'Carona para Pirapora', 'Saio cedo da praça e volto à tarde.', 'Centro', null, null, :'today'::date + 5, 'Pirapora', 4);
select pg_temp.refused(format($q$select public.edit_post(%L, 'Carona para Pirapora', 'Saio cedo da praça e volto à tarde.', 'Centro', null, null, null, null, null)$q$, :'pirapora'), '22023');
select pg_temp.refused(format($q$select public.edit_post(%L, 'Bicicleta aro 26', 'Bicicleta em bom estado, pneus novos.', 'Centro', 200, null, %L::date + 1, 'Pirapora', 1)$q$, :'bike', :'today'), '22023');
select pg_temp.refused(format($q$select public.edit_post(%L, 'Carona para Pirapora', 'Saio cedo da praça e volto à tarde.', 'Centro', null, null, %L::date - 2, 'Pirapora', 1)$q$, :'pirapora', :'today'), '22023');
reset role;
do $$
begin
  if (select ride_seats from public.publications where title = 'Carona para Pirapora') <> 4
     or (select ride_date from public.publications where title = 'Carona para Pirapora') <> (now() at time zone 'America/Sao_Paulo')::date + 5 then
    raise exception 'The edit should change the trip';
  end if;
  if (select expires_at from public.publications where title = 'Carona para Pirapora')
     <> (((now() at time zone 'America/Sao_Paulo')::date + 6)::timestamp at time zone 'America/Sao_Paulo') then
    raise exception 'Moving a trip later should keep it on the mural until its new day ends';
  end if;
end $$;

-- 6. Renewing does not keep a trip past its day, and trips get no renewal reminder.
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select public.renew_post(:'pirapora');
reset role;
do $$
begin
  if (select expires_at from public.publications where title = 'Carona para Pirapora')
     <> (((now() at time zone 'America/Sao_Paulo')::date + 6)::timestamp at time zone 'America/Sao_Paulo') then
    raise exception 'Renewing must not extend a trip past its day';
  end if;
end $$;
update public.publications set expires_at = now() + interval '2 days' where title = 'Bicicleta aro 26';
select public.remind_expiring_posts();
do $$
begin
  if not exists (select 1 from public.notifications where entity_id = (select id from public.publications where title = 'Bicicleta aro 26')) then
    raise exception 'An ordinary post close to expiry should be reminded';
  end if;
  if exists (select 1 from public.notifications n join public.publications p on p.id = n.entity_id where p.category = 'caronas') then
    raise exception 'Trips should not get a renewal reminder';
  end if;
end $$;

-- A trip two months ahead stays until its day, past the usual 30 days.
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select public.edit_post(:'pirapora', 'Carona para Pirapora', 'Saio cedo da praça e volto à tarde.', 'Centro', null, null, :'today'::date + 60, 'Pirapora', 4);
reset role;
do $$
begin
  if (select expires_at from public.publications where title = 'Carona para Pirapora')
     <> (((now() at time zone 'America/Sao_Paulo')::date + 61)::timestamp at time zone 'America/Sao_Paulo') then
    raise exception 'A trip two months ahead should stay until its day ends';
  end if;
end $$;

-- 7. Once the trip's day has passed (seen from the database's side), it leaves the feed and the chips.
-- Done without a signed-in user (like the SQL editor), which may set any date.
select set_config('test.user_id', '', false);
update public.publications set ride_date = (now() at time zone 'America/Sao_Paulo')::date - 1 where title = 'Carona no sábado';
set role anon;
do $$
begin
  if exists (select 1 from public.mural_posts('{}', 'caronas', 'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a', 0, 20, null) where title = 'Carona no sábado')
     or exists (select 1 from public.ride_destinations() where destination = 'Montes Claros') then
    raise exception 'A past trip should leave the mural and the chips';
  end if;
end $$;
reset role;

select 'rides: ok';
