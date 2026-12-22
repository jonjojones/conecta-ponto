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

insert into auth.users values
  ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003'),
  ('00000000-0000-0000-0000-000000000004');

do $$
begin
  if not exists (select 1 from cron.job where jobname = 'conecta-expire-cpf-attempts') then
    raise exception 'The CPF attempt cleanup job was not scheduled';
  end if;
end $$;

-- CPF registration now answers with a status.
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
do $$
begin
  if public.register_cpf('529.982.247-25') <> 'registered' then raise exception 'First registration should succeed'; end if;
  if public.register_cpf('529.982.247-25') <> 'already_registered' then raise exception 'Second registration should say already registered'; end if;
end $$;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
do $$
begin
  if public.register_cpf('529.982.247-25') <> 'taken' then raise exception 'Another account''s CPF should be reported as taken'; end if;
  if public.register_cpf('111.444.777-35') <> 'registered' then raise exception 'Account 2 should register its own CPF'; end if;
end $$;

-- Five attempts a day, counting failures; the sixth is refused even with a valid CPF.
select set_config('test.user_id', '00000000-0000-0000-0000-000000000003', false);
do $$
declare
  attempt integer;
begin
  for attempt in 1..5 loop
    if public.register_cpf('123.456.789-00') <> 'invalid' then raise exception 'Attempt % should be invalid', attempt; end if;
  end loop;
  if public.register_cpf('123.456.789-09') <> 'too_many_attempts' then
    raise exception 'The sixth CPF attempt in a day should be refused';
  end if;
end $$;
reset role;
update private.cpf_attempts set attempted_at = now() - interval '25 hours'
where user_id = '00000000-0000-0000-0000-000000000003';
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000003', false);
do $$
begin
  if public.register_cpf('123.456.789-09') <> 'registered' then
    raise exception 'After 24 hours the account should be able to try again';
  end if;
end $$;

-- 1. Posts: five a day, whichever way they are created.
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
insert into public.publications (author_id, title, description, category, type, location)
select '00000000-0000-0000-0000-000000000001', 'Oferta número ' || n, 'Descrição da oferta número ' || n || ' no mural.', 'vendas', 'oferta', 'Centro'
from generate_series(1, 4) as n;
select public.create_community_request_v2(
  'Preciso de pedreiro', 'Preciso de um pedreiro para levantar um muro pequeno.', 'servicos',
  'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a', 'Centro', 'normal', null, null, 30, 'responses', null);
do $$
begin
  begin
    insert into public.publications (author_id, title, description, category, type, location)
    values ('00000000-0000-0000-0000-000000000001', 'Sexta oferta', 'Esta seria a sexta publicação do dia.', 'vendas', 'oferta', 'Centro');
    raise exception 'A sixth post in a day was accepted';
  exception when sqlstate 'RATE1' then null;
  end;
  begin
    perform public.create_community_request_v2(
      'Preciso de carona', 'Preciso de carona para Pirapora na segunda cedo.', 'caronas',
      'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a', 'Centro', 'normal', null, null, 30, 'responses', null);
    raise exception 'A sixth post through the request function was accepted';
  exception when sqlstate 'RATE1' then null;
  end;
end $$;

-- Posts older than 24 hours no longer count.
reset role;
update public.publications set created_at = now() - interval '25 hours'
where author_id = '00000000-0000-0000-0000-000000000001';
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
insert into public.publications (author_id, title, description, category, type, location)
values ('00000000-0000-0000-0000-000000000001', 'Oferta de hoje', 'Publicada depois de passar um dia inteiro.', 'vendas', 'oferta', 'Centro');

-- Work without a signed-in user (SQL editor, cron) is not limited.
reset role;
select set_config('test.user_id', '', false);
insert into public.publications (author_id, title, description, category, type, location)
select '00000000-0000-0000-0000-000000000001', 'Anúncio de teste ' || n, 'Anúncio criado pela administração número ' || n || '.', 'vendas', 'oferta', 'Centro'
from generate_series(1, 31) as n;

-- 2. Replies: thirty a day.
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
do $$
declare
  post record;
  replied integer := 0;
begin
  for post in select id from public.publications where title like 'Anúncio de teste %' order by title loop
    if replied < 30 then
      perform public.create_community_request_response(post.id, 'Tenho interesse, ainda está disponível?', null);
      replied := replied + 1;
    else
      begin
        perform public.create_community_request_response(post.id, 'Tenho interesse, ainda está disponível?', null);
        raise exception 'A 31st reply in a day was accepted';
      exception when sqlstate 'RATE1' then null;
      end;
    end if;
  end loop;
  if replied <> 30 then raise exception 'Expected 30 accepted replies, got %', replied; end if;
end $$;

-- 3. Reports: ten a day; repeating a report on the same post does not count.
do $$
declare
  post record;
  reported integer := 0;
begin
  for post in select id from public.publications where title like 'Anúncio de teste %' order by title limit 11 loop
    if reported < 10 then
      perform public.report_post(post.id, 'repetido', '');
      perform public.report_post(post.id, 'repetido', '');
      reported := reported + 1;
    else
      begin
        perform public.report_post(post.id, 'repetido', '');
        raise exception 'An 11th report in a day was accepted';
      exception when sqlstate 'RATE1' then null;
      end;
    end if;
  end loop;
end $$;

-- 4. Photo uploads: twenty a day.
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
insert into storage.objects (bucket_id, name)
select 'post-photos', '00000000-0000-0000-0000-000000000001/' || gen_random_uuid() || '.jpg'
from generate_series(1, 20);
do $$
begin
  insert into storage.objects (bucket_id, name)
  values ('post-photos', '00000000-0000-0000-0000-000000000001/' || gen_random_uuid() || '.jpg');
  raise exception 'A 21st photo upload in a day was accepted';
exception when insufficient_privilege then null;
end $$;

-- Another account is not affected by account 1's uploads.
select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
insert into storage.objects (bucket_id, name)
values ('post-photos', '00000000-0000-0000-0000-000000000002/' || gen_random_uuid() || '.jpg');

reset role;
\echo 'rate_limits.sql: all checks passed'
