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

-- User 1 posts, user 2 is another resident, user 3 moderates.
create function pg_temp.uid(n integer) returns uuid language sql immutable
  as $$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.photo(n integer) returns text language sql immutable
  as $$ select '00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-' || lpad(n::text, 12, '0') || '.jpg' $$;
insert into auth.users select pg_temp.uid(n) from generate_series(1, 3) as n;
insert into private.user_cpf (user_id, cpf_hash) select pg_temp.uid(n), decode(md5(n::text), 'hex') from generate_series(1, 3) as n;
insert into private.moderators (user_id) values (pg_temp.uid(3));

insert into storage.buckets (id, name, public) values ('post-photos', 'post-photos', true) on conflict do nothing;
insert into storage.objects (bucket_id, name) select 'post-photos', pg_temp.photo(n) from generate_series(1, 9) as n;
insert into public.publications (author_id, title, description, category, type, location, photos)
values
  (pg_temp.uid(1), 'Already removed', 'Publicação removida antes desta mudança no banco.', 'vendas', 'oferta', 'Centro', array[pg_temp.photo(1)]),
  (pg_temp.uid(1), 'To remove', 'Publicação que a administração vai remover agora.', 'vendas', 'oferta', 'Centro', array[pg_temp.photo(2), pg_temp.photo(3)]),
  (pg_temp.uid(1), 'To keep', 'Publicação que a administração vai manter no mural.', 'vendas', 'oferta', 'Centro', array[pg_temp.photo(4)]),
  (pg_temp.uid(1), 'To delete', 'Publicação apagada junto com a conta de quem publicou.', 'vendas', 'oferta', 'Centro', array[pg_temp.photo(5)]),
  (pg_temp.uid(1), 'No photos', 'Publicação sem fotos que também vai ser removida.', 'vendas', 'oferta', 'Centro', '{}');
update public.publications set status = 'removed' where title = 'Already removed';

\ir ../migrations/202612220007_removed_post_photos.sql

create function pg_temp.queued() returns text[] language sql
  as $$ select coalesce(array_agg(path order by path), '{}') from private.photo_deletions $$;
create function pg_temp.photos(t text) returns text[] language sql
  as $$ select photos from public.publications where title = t $$;

-- 1. Posts removed before the migration have their photos queued and detached.
do $$ begin
  if pg_temp.queued() <> array[pg_temp.photo(1)] or pg_temp.photos('Already removed') <> '{}' then
    raise exception 'Earlier removed post was not backfilled: %', pg_temp.queued();
  end if;
end $$;

-- 2. Removing and deleting queue photos; keeping does not.
select id as remove_id from public.publications where title = 'To remove' \gset
select id as keep_id from public.publications where title = 'To keep' \gset
select id as none_id from public.publications where title = 'No photos' \gset
set role authenticated;
select set_config('test.user_id', pg_temp.uid(3)::text, false);
select public.moderate_post(:'remove_id', 'remove'), public.moderate_post(:'keep_id', 'keep'), public.moderate_post(:'none_id', 'remove');
reset role;
delete from public.publications where title = 'To delete';
do $$ begin
  if pg_temp.queued() <> array[pg_temp.photo(1), pg_temp.photo(2), pg_temp.photo(3), pg_temp.photo(5)] then
    raise exception 'Wrong photos queued: %', pg_temp.queued();
  end if;
  if pg_temp.photos('To remove') <> '{}' or pg_temp.photos('To keep') <> array[pg_temp.photo(4)] then
    raise exception 'Photos should be detached from removed posts only';
  end if;
end $$;

-- 3. Authors see their own files, nobody else's.
set role authenticated;
select set_config('test.user_id', pg_temp.uid(1)::text, false);
do $$ begin
  if (select count(*) from storage.objects) <> 9 then raise exception 'An author should see their own 9 files'; end if;
end $$;
select set_config('test.user_id', pg_temp.uid(2)::text, false);
do $$ begin
  if (select count(*) from storage.objects) <> 0 then raise exception 'A user saw someone else''s files'; end if;
end $$;

-- 4. Other residents can neither read the queue nor delete queued files.
do $$
declare
  deleted integer;
begin
  begin
    perform public.photos_to_delete();
    raise exception 'A non-moderator read the deletion queue';
  exception when insufficient_privilege then null;
  end;
  delete from storage.objects where name = '00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000002.jpg';
  get diagnostics deleted = row_count;
  if deleted <> 0 then raise exception 'A non-moderator deleted a queued photo'; end if;
end $$;

-- 5. A moderator deletes exactly the queued files, and only those.
select set_config('test.user_id', pg_temp.uid(3)::text, false);
do $$
declare
  paths text[] := public.photos_to_delete();
  deleted integer;
begin
  if array_length(paths, 1) <> 4 then raise exception 'Moderator should get 4 paths, got %', paths; end if;
  delete from storage.objects where name = any(paths);
  get diagnostics deleted = row_count;
  if deleted <> 4 then raise exception 'Moderator deleted % of 4 queued files', deleted; end if;
  delete from storage.objects where name = '00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000004.jpg';
  get diagnostics deleted = row_count;
  if deleted <> 0 then raise exception 'A moderator deleted a photo of a post still on the mural'; end if;
  if public.photos_to_delete() <> '{}' then raise exception 'Deleted files should leave the queue'; end if;
end $$;
reset role;
do $$ begin
  if pg_temp.queued() <> '{}' then raise exception 'Queue should be empty, got %', pg_temp.queued(); end if;
  if (select count(*) from storage.objects) <> 5 then raise exception 'Expected 5 files left'; end if;
end $$;

-- 6. Authors can delete their own files (the app's clean-up after a failed post).
set role authenticated;
select set_config('test.user_id', pg_temp.uid(1)::text, false);
do $$
declare
  deleted integer;
begin
  delete from storage.objects where name = '00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000009.jpg';
  get diagnostics deleted = row_count;
  if deleted <> 1 then raise exception 'An author could not delete their own file'; end if;
end $$;
reset role;

\echo 'removed_post_photos.sql: all checks passed'
