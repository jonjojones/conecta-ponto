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

-- Users 1 to 13. Everyone has a CPF; 2-4 registered today, the rest 8 days ago. 13 moderates.
create function pg_temp.uid(n integer) returns uuid language sql immutable
  as $$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
insert into auth.users select pg_temp.uid(n) from generate_series(1, 13) as n;
insert into private.user_cpf (user_id, cpf_hash, registered_at)
select pg_temp.uid(n), decode(md5(n::text), 'hex'),
       case when n between 2 and 4 then now() else now() - interval '8 days' end
from generate_series(1, 13) as n;
insert into private.moderators (user_id) values (pg_temp.uid(13));

insert into public.publications (author_id, title, description, category, type, location)
select pg_temp.uid(1), t, 'Descrição da publicação ' || t || ' no mural de Ponto Chique.', 'vendas', 'oferta', 'Centro'
from unnest(array['Post A', 'Post B', 'Post C', 'Post Z', 'Post Y']) as t;

-- Reports resolved before this migration get an outcome from what happened to the post.
update public.publications set status = 'removed' where title = 'Post Z';
insert into public.post_reports (post_id, reporter_id, reason, resolved_at)
select p.id, pg_temp.uid(12), 'golpe', now() - interval '1 day'
from public.publications p where p.title in ('Post Z', 'Post Y');

\ir ../migrations/202612220006_report_safeguards.sql

do $$
begin
  if (select r.outcome from public.post_reports r join public.publications p on p.id = r.post_id where p.title = 'Post Z') <> 'upheld'
     or (select r.outcome from public.post_reports r join public.publications p on p.id = r.post_id where p.title = 'Post Y') <> 'dismissed' then
    raise exception 'Earlier resolved reports were not backfilled correctly';
  end if;
end $$;
-- That backfilled dismissal would mute user 12; clear it so 12 is a normal reporter below.
delete from public.post_reports where reporter_id = pg_temp.uid(12);

create function public.test_report(n integer, post_title text) returns void language plpgsql as $$
begin
  perform set_config('test.user_id', ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0')), false);
  perform public.report_post((select id from public.publications where title = post_title), 'golpe', '');
end $$;
grant execute on function public.test_report(integer, text) to authenticated;
create function public.test_status(post_title text) returns text language sql
  as $$ select status from public.publications where title = post_title $$;
create function public.test_mod_notes() returns bigint language sql
  as $$ select count(*) from public.notifications where notification_type = 'moderation_needed' $$;

-- 1. Three new accounts cannot hide a post; moderators are told it has 3 reports.
set role authenticated;
select public.test_report(2, 'Post A'), public.test_report(3, 'Post A'), public.test_report(4, 'Post A');
reset role;
do $$
begin
  if public.test_status('Post A') <> 'active' then raise exception 'Three new accounts hid a post'; end if;
  if public.test_mod_notes() <> 1 then raise exception 'Moderators should be told about 3 reports, got %', public.test_mod_notes(); end if;
end $$;

-- A repeated report changes nothing and does not notify again.
set role authenticated;
select public.test_report(2, 'Post A');
reset role;
do $$ begin
  if public.test_mod_notes() <> 1 then raise exception 'A repeated report notified moderators again'; end if;
end $$;

-- 2. Three established accounts hide it; the author and moderators are told.
set role authenticated;
select public.test_report(5, 'Post A'), public.test_report(6, 'Post A');
reset role;
do $$ begin
  if public.test_status('Post A') <> 'active' then raise exception 'Two established reports hid a post'; end if;
end $$;
set role authenticated;
select public.test_report(7, 'Post A');
reset role;
do $$
begin
  if public.test_status('Post A') <> 'pending' then raise exception 'Three established reports should hide the post'; end if;
  if not exists (select 1 from public.notifications where notification_type = 'post_hidden' and recipient_id = pg_temp.uid(1)) then
    raise exception 'The author was not told the post was hidden';
  end if;
  if not exists (select 1 from public.notifications where notification_type = 'moderation_needed'
                 and recipient_id = pg_temp.uid(13) and title = 'Publicação fora do mural') then
    raise exception 'Moderators were not told the post was hidden';
  end if;
end $$;

-- The queue shows total and counting reports.
set role authenticated;
select set_config('test.user_id', pg_temp.uid(13)::text, false);
do $$
declare
  item record;
begin
  select * into item from public.moderation_queue() q where q.title = 'Post A';
  if item.report_count <> 6 or item.counting_reports <> 3 or item.cleared then
    raise exception 'Queue entry is wrong: %', item;
  end if;
  -- 3. The moderator keeps it: back on the mural, reports dismissed, post protected.
  perform public.moderate_post(item.id, 'keep');
end $$;
reset role;
do $$
begin
  if public.test_status('Post A') <> 'active' then raise exception 'Keeping should restore the post'; end if;
  if exists (select 1 from public.post_reports r join public.publications p on p.id = r.post_id
             where p.title = 'Post A' and r.outcome is distinct from 'dismissed') then
    raise exception 'Kept post reports should all be dismissed';
  end if;
end $$;

-- 4. Reporters whose reports were dismissed no longer count, for 90 days.
set role authenticated;
select public.test_report(5, 'Post B'), public.test_report(6, 'Post B'), public.test_report(7, 'Post B');
reset role;
do $$ begin
  if public.test_status('Post B') <> 'active' then raise exception 'Reporters with dismissed reports hid a post'; end if;
end $$;
update public.post_reports set resolved_at = now() - interval '91 days'
where outcome = 'dismissed' and reporter_id = pg_temp.uid(5);
set role authenticated;
select public.test_report(5, 'Post C'), public.test_report(9, 'Post C'), public.test_report(10, 'Post C');
reset role;
do $$ begin
  if public.test_status('Post C') <> 'pending' then raise exception 'A dismissal older than 90 days should no longer mute a reporter'; end if;
end $$;

-- 5. A kept post is not hidden again, even by established reporters; the queue says it was kept.
set role authenticated;
select public.test_report(9, 'Post A'), public.test_report(10, 'Post A'), public.test_report(11, 'Post A');
reset role;
do $$ begin
  if public.test_status('Post A') <> 'active' then raise exception 'A kept post was hidden again by reports'; end if;
end $$;
set role authenticated;
select set_config('test.user_id', pg_temp.uid(13)::text, false);
do $$ begin
  if not (select q.cleared from public.moderation_queue() q where q.title = 'Post A') then
    raise exception 'The queue should show the post was kept';
  end if;
end $$;
reset role;

-- Changing the status alone (moderation) keeps the protection; editing the content ends it.
update public.publications set expires_at = now() + interval '20 days' where title = 'Post A';
do $$ begin
  if not exists (select 1 from private.post_clearances c join public.publications p on p.id = c.post_id where p.title = 'Post A') then
    raise exception 'A change other than content ended the protection';
  end if;
end $$;
update public.publications set description = 'Descrição nova, trocada depois da revisão da administração.' where title = 'Post A';
set role authenticated;
select public.test_report(12, 'Post A');
reset role;
do $$ begin
  if public.test_status('Post A') <> 'pending' then raise exception 'An edited post should lose its protection'; end if;
end $$;

-- 6. Removing upholds the reports; upheld reports do not mute the reporter.
select id as post_c from public.publications where title = 'Post C' \gset
set role authenticated;
select set_config('test.user_id', pg_temp.uid(13)::text, false);
select public.moderate_post(:'post_c', 'remove');
reset role;
do $$
begin
  if exists (select 1 from public.post_reports r join public.publications p on p.id = r.post_id
             where p.title = 'Post C' and r.outcome is distinct from 'upheld') then
    raise exception 'Removed post reports should be upheld';
  end if;
  if not private.report_counts(pg_temp.uid(9)) then raise exception 'An upheld report muted its reporter'; end if;
end $$;

-- 7. Users cannot read clearances or call the private helpers.
set role authenticated;
do $$
begin
  begin
    perform 1 from private.post_clearances;
    raise exception 'A user read post clearances';
  exception when insufficient_privilege then null;
  end;
  begin
    perform private.report_counts(auth.uid());
    raise exception 'A user called report_counts';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

\echo 'report_safeguards.sql: all checks passed'
