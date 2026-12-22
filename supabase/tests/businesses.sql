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

-- User 1 and 2 own businesses, user 3 has no CPF, user 4 moderates.
create function pg_temp.uid(n integer) returns uuid language sql immutable
  as $$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
insert into auth.users select pg_temp.uid(n) from generate_series(1, 4) as n;
insert into private.user_cpf (user_id, cpf_hash) select pg_temp.uid(n), decode(md5(n::text), 'hex') from unnest(array[1, 2, 4]) as n;
insert into private.moderators (user_id) values (pg_temp.uid(4));

create function public.test_save(n integer, p_id uuid, p_name text, p_lat double precision default -16.6320, p_phone text default null)
returns uuid language plpgsql as $$
begin
  perform set_config('test.user_id', ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0')), false);
  return public.save_business(p_id, p_name, 'mercado', 'Arroz, feijão e verduras.', 'Rua João Ramos, 50', 'Todo dia, 7h às 19h', p_phone, p_phone is not null, p_lat, -45.0635);
end $$;
grant execute on function public.test_save(integer, uuid, text, double precision, text) to authenticated;

set role authenticated;

-- 1. Signed-out callers, accounts without CPF, bad input and pins outside the map are refused.
select set_config('test.user_id', '', false);
do $$ begin
  perform public.save_business(null, 'Mercadinho', 'mercado', '', 'Rua A', '', null, false, -16.632, -45.0635);
  raise exception 'A signed-out caller saved a business';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform public.test_save(3, null, 'Mercadinho do Zé');
  raise exception 'An account without CPF saved a business';
exception when sqlstate 'CPF01' then null;
end $$;
do $$ begin
  perform public.test_save(1, null, 'Longe', -16.70);
  raise exception 'A pin outside the map was accepted';
exception when sqlstate '22023' then null;
end $$;
do $$ begin
  perform public.test_save(1, null, 'Telefone ruim', -16.632, '3899');
  raise exception 'A malformed phone was accepted';
exception when sqlstate '22023' then null;
end $$;

-- 2. A new business waits for review: invisible to others, visible to its owner, moderators notified.
select public.test_save(1, null, 'Mercadinho Beira Rio', -16.6320, '5538999991234') as biz \gset
select set_config('test.user_id', pg_temp.uid(2)::text, false);
do $$ begin
  if exists (select 1 from public.businesses) then raise exception 'Another user saw a pending business'; end if;
end $$;
select set_config('test.user_id', pg_temp.uid(1)::text, false);
do $$ begin
  if (select status from public.businesses) <> 'pending' then raise exception 'The owner should see their pending business'; end if;
  begin
    perform public.business_queue();
    raise exception 'A non-moderator read the business queue';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.businesses set status = 'active';
    raise exception 'An owner approved their own business';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  if not exists (select 1 from public.notifications where recipient_id = pg_temp.uid(4) and notification_type = 'moderation_needed' and title = 'Comércio para conferir') then
    raise exception 'Moderators were not told about the new business';
  end if;
end $$;

-- 3. The moderator approves it: public to everyone, including signed-out visitors; owner told.
set role authenticated;
select set_config('test.user_id', pg_temp.uid(4)::text, false);
do $$ begin
  if (select count(*) from public.business_queue()) <> 1 then raise exception 'The queue should list the pending business'; end if;
  begin
    perform public.moderate_business((select id from public.business_queue()), 'promote');
    raise exception 'An unknown action was accepted';
  exception when sqlstate '22023' then null;
  end;
end $$;
select public.moderate_business(:'biz', 'approve');
reset role;
set role anon;
select set_config('test.user_id', '', false);
do $$ begin
  if (select name from public.businesses) <> 'Mercadinho Beira Rio' then raise exception 'An approved business should be public'; end if;
end $$;
reset role;
do $$ begin
  if not exists (select 1 from public.notifications where recipient_id = pg_temp.uid(1) and notification_type = 'business_approved') then
    raise exception 'The owner was not told about the approval';
  end if;
end $$;

-- 4. Editing an approved business sends it back for review; only the owner can edit it.
set role authenticated;
select set_config('test.user_id', pg_temp.uid(2)::text, false);
do $$ begin
  perform public.test_save(2, (select id from public.businesses), 'Roubado');
  raise exception 'Another user edited the business';
exception when insufficient_privilege then null;
end $$;
select public.test_save(1, :'biz', 'Mercadinho Beira Rio e Padaria');
select set_config('test.user_id', pg_temp.uid(2)::text, false);
do $$ begin
  if exists (select 1 from public.businesses) then raise exception 'An edited business should leave the map until reviewed'; end if;
end $$;

-- 5. Rejecting tells the owner why; the owner can fix it and send it again.
select set_config('test.user_id', pg_temp.uid(4)::text, false);
select public.moderate_business(:'biz', 'reject', 'O ponto no mapa está na rua errada.');
select set_config('test.user_id', pg_temp.uid(1)::text, false);
do $$ begin
  if (select status || ' / ' || review_note from public.businesses) <> 'rejected / O ponto no mapa está na rua errada.' then
    raise exception 'The owner should see the rejection and its reason';
  end if;
end $$;
select public.test_save(1, :'biz', 'Mercadinho Beira Rio', -16.6325);
select set_config('test.user_id', pg_temp.uid(4)::text, false);
select public.moderate_business(:'biz', 'approve');
-- A moderator can take an approved business off the map.
select public.moderate_business(:'biz', 'remove', 'Fechou.');
reset role;
do $$ begin
  if (select status from public.businesses where name = 'Mercadinho Beira Rio') <> 'removed' then raise exception 'The moderator should be able to remove it'; end if;
  if (select message from public.notifications where recipient_id = pg_temp.uid(1) and notification_type = 'business_rejected' order by created_at desc, title limit 1) not like '%Motivo:%' then
    raise exception 'The owner should be told the reason';
  end if;
end $$;

-- 6. Limits: 3 businesses per account at a time, and 3 submissions a day.
set role authenticated;
select public.test_save(2, null, 'Loja 1'), public.test_save(2, null, 'Loja 2'), public.test_save(2, null, 'Loja 3');
reset role;
-- Old enough that the daily limit does not apply: only the per-account limit is left.
update public.businesses set created_at = now() - interval '2 days' where name like 'Loja %';
set role authenticated;
do $$ begin
  perform public.test_save(2, null, 'Loja 4');
  raise exception 'A fourth business was accepted';
exception when sqlstate 'RATE1' then null;
end $$;
select set_config('test.user_id', pg_temp.uid(2)::text, false);
select public.remove_my_business((select id from public.businesses where name = 'Loja 1'));
select public.test_save(2, null, 'Loja 4');
-- User 1 already submitted once today (removed since); two more is three, a fourth is refused.
select public.test_save(1, null, 'Bar do Rio'), public.test_save(1, null, 'Sorveteria');
do $$ begin
  perform public.test_save(1, null, 'Farmácia');
  raise exception 'A fourth submission in a day was accepted';
exception when sqlstate 'RATE1' then null;
end $$;
reset role;

-- 7. Owners cannot remove someone else's business, even knowing its id.
select id as loja2 from public.businesses where name = 'Loja 2' \gset
set role authenticated;
select set_config('test.user_id', pg_temp.uid(1)::text, false);
\set ON_ERROR_STOP off
select public.remove_my_business(:'loja2');
\set ON_ERROR_STOP on
reset role;
do $$ begin
  if (select status from public.businesses where name = 'Loja 2') <> 'pending' then raise exception 'A user removed someone else''s business'; end if;
end $$;

-- 8. Moderators can only approve or reject pending businesses and remove approved ones.
select id as loja3 from public.businesses where name = 'Loja 3' \gset
set role authenticated;
select set_config('test.user_id', pg_temp.uid(4)::text, false);
select public.moderate_business(:'loja3', 'approve');
\set ON_ERROR_STOP off
select public.moderate_business(:'loja3', 'approve');
select public.moderate_business(:'loja3', 'reject');
select public.moderate_business(:'loja2', 'remove');
\set ON_ERROR_STOP on
reset role;
do $$ begin
  if (select status from public.businesses where name = 'Loja 2') <> 'pending' then raise exception 'A pending business was removed as if approved'; end if;
  if (select status from public.businesses where name = 'Loja 3') <> 'active' then raise exception 'An approved business was rejected as if pending'; end if;
  if (select count(*) from public.notifications where notification_type = 'business_approved' and recipient_id = pg_temp.uid(2)) <> 1 then
    raise exception 'Approving twice should fail and notify once';
  end if;
end $$;

\echo 'businesses.sql: all checks passed'
