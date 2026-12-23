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

insert into auth.users values ('00000000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select public.register_cpf('529.982.247-25');

-- A donation offer goes in directly, a donation request through the request function.
insert into public.publications (author_id, title, description, category, type, location)
values ('00000000-0000-0000-0000-000000000001', 'Doo um berço', 'Berço de madeira em bom estado, com colchão.', 'doacoes', 'oferta', 'Centro');
select public.create_community_request_v2(
  'Preciso de roupa de frio', 'Roupa de frio para duas crianças de 4 e 7 anos.', 'doacoes',
  'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a', 'Centro', 'normal', null, null, 30, 'responses', null);

do $$
begin
  if (select count(*) from public.publications where category = 'doacoes') <> 2 then
    raise exception 'Both donation posts should be saved';
  end if;
  if public.is_post_category('doacao') or public.is_post_category(null) then raise exception 'Only known categories pass'; end if;
  if not (select bool_and(public.is_post_category(c)) from unnest(array['vendas', 'servicos', 'trabalho', 'caronas', 'avisos']) as c) then
    raise exception 'The earlier categories must still pass';
  end if;
  begin
    insert into public.publications (author_id, title, description, category, type, location)
    values ('00000000-0000-0000-0000-000000000001', 'Categoria errada', 'Esta categoria não existe no mural.', 'brindes', 'oferta', 'Centro');
    raise exception 'An unknown category was accepted';
  exception when check_violation then null;
  end;
end $$;
reset role;

select 'donations: ok';
