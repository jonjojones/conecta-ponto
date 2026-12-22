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
  name text not null, owner_id text, created_at timestamptz default now(), unique (bucket_id, name)
);
create function storage.foldername(name text) returns text[] language sql immutable
  as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;

\ir ../migrations/202611270001_initial.sql
\ir ../migrations/202611270002_ratings.sql
\ir ../migrations/202611270003_service_offers.sql
\ir ../migrations/202611300001_community_experience.sql
\ir ../migrations/202611300002_community_release.sql
\ir ../migrations/202612220001_auto_approve_and_cpf.sql
\ir ../migrations/202612220002_bulletin_board.sql
\ir ../migrations/202612220003_photos_expiry_reports.sql

insert into auth.users values ('00000000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select public.register_cpf('529.982.247-25');

-- Before: a service offer without the gateway IP header is refused.
do $$
begin
  insert into public.publications (author_id, title, description, category, type, location)
  values ('00000000-0000-0000-0000-000000000001', 'Faço consertos elétricos',
          'Atendo em casa, com material ou sem material.', 'servicos', 'oferta', 'Centro');
  raise exception 'Expected the old trigger to refuse a service offer without an IP header';
exception when sqlstate 'P0001' then null;
end $$;
reset role;

\ir ../migrations/202612220004_remove_service_ip_log.sql

-- After: the same offer is published, and no IP log or cleanup job is left.
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
insert into public.publications (author_id, title, description, category, type, location)
values ('00000000-0000-0000-0000-000000000001', 'Faço consertos elétricos',
        'Atendo em casa, com material ou sem material.', 'servicos', 'oferta', 'Centro');
reset role;

do $$
begin
  if (select status from public.publications where title = 'Faço consertos elétricos') <> 'active' then
    raise exception 'The service offer should be on the mural';
  end if;
  if to_regclass('private.service_submission_audit') is not null then
    raise exception 'The IP log table still exists';
  end if;
  if exists (select 1 from cron.job where jobname = 'conecta-expire-service-submission-audit') then
    raise exception 'The IP log cleanup job is still scheduled';
  end if;
  if exists (select 1 from pg_trigger where tgname in ('prepare_service_offer', 'audit_service_offer')) then
    raise exception 'A service-offer trigger is still installed';
  end if;
end $$;

\echo 'remove_service_ip_log.sql: all checks passed'
