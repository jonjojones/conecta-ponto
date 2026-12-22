\set ON_ERROR_STOP on

create role anon;
create role authenticated;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable
  as $$ select nullif(current_setting('test.user_id', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

-- A minimal stand-in for Supabase Storage: the bucket and object tables the migration
-- touches, with the same grants Supabase gives the API roles.
create schema storage;
create table storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text not null,
  owner_id text default nullif(current_setting('test.user_id', true), ''),
  created_at timestamptz default now(),
  unique (bucket_id, name)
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

insert into auth.users values
  ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003'),
  ('00000000-0000-0000-0000-000000000004'),
  ('00000000-0000-0000-0000-000000000005'),
  ('00000000-0000-0000-0000-000000000006');

-- A sale posted before this migration, when offers never expired.
insert into public.publications (author_id, title, description, category, type, location, created_at)
values ('00000000-0000-0000-0000-000000000001', 'Rede de pesca antiga', 'Rede de pesca usada, boa para o rio.',
        'vendas', 'oferta', 'Beira-rio', now() - interval '40 days');

\ir ../migrations/202612220003_photos_expiry_reports.sql

do $$
begin
  if (select expires_at from public.publications where title = 'Rede de pesca antiga') < now() + interval '13 days' then
    raise exception 'An existing post was given less than two weeks before expiring';
  end if;
  if not exists (select 1 from storage.buckets where id = 'post-photos' and public and file_size_limit = 1048576) then
    raise exception 'The photo bucket was not created';
  end if;
  if not exists (select 1 from cron.job where jobname = 'conecta-remind-expiring-posts') then
    raise exception 'The expiry reminder job was not scheduled';
  end if;
end $$;

-- Accounts 1 to 4 and 6 confirm a CPF; account 5 does not. Account 6 moderates.
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select public.register_cpf('529.982.247-25');
select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
select public.register_cpf('111.444.777-35');
select set_config('test.user_id', '00000000-0000-0000-0000-000000000003', false);
select public.register_cpf('123.456.789-09');
select set_config('test.user_id', '00000000-0000-0000-0000-000000000004', false);
select public.register_cpf('987.654.321-00');
select set_config('test.user_id', '00000000-0000-0000-0000-000000000006', false);
select public.register_cpf('246.813.579-28');
reset role;
insert into private.moderators (user_id) values ('00000000-0000-0000-0000-000000000006');

-- 1. Expiry ----------------------------------------------------------------------------
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
insert into public.publications (author_id, title, description, category, type, location)
values ('00000000-0000-0000-0000-000000000001', 'Farinha de mandioca', 'Farinha torrada no forno a lenha, saco de 5 kg.',
        'vendas', 'oferta', 'Zona rural');

do $$
declare
  expiry timestamptz;
begin
  select expires_at into expiry from public.publications where title = 'Farinha de mandioca';
  if expiry is null or expiry not between now() + interval '29 days 23 hours' and now() + interval '30 days 1 hour' then
    raise exception 'A new offer should leave the mural in 30 days, got %', expiry;
  end if;
  begin
    insert into public.publications (author_id, title, description, category, type, location, expires_at)
    values ('00000000-0000-0000-0000-000000000001', 'Oferta eterna', 'Esta oferta tentou nunca expirar.',
            'vendas', 'oferta', 'Centro', now() + interval '10 years');
    raise exception 'A client set its own expiry';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A post close to expiring gets one reminder; the author renews it for 30 more days.
reset role;
update public.publications set expires_at = now() + interval '2 days' where title = 'Farinha de mandioca';
select public.remind_expiring_posts();
select public.remind_expiring_posts();
do $$
begin
  if (select count(*) from public.notifications
      where notification_type = 'post_expiring'
        and recipient_id = '00000000-0000-0000-0000-000000000001'
        and entity_id = (select id from public.publications where title = 'Farinha de mandioca')) <> 1 then
    raise exception 'The author should get exactly one expiry reminder';
  end if;
  if exists (select 1 from public.notifications n join public.publications p on p.id = n.entity_id
             where n.notification_type = 'post_expiring' and p.title = 'Rede de pesca antiga') then
    raise exception 'A post far from expiring got a reminder';
  end if;
end $$;

set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
do $$
begin
  perform public.renew_post((select id from public.publications where title = 'Farinha de mandioca'));
  raise exception 'Someone else renewed the post';
exception when insufficient_privilege then null;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
do $$
declare
  renewed timestamptz;
begin
  renewed := public.renew_post((select id from public.publications where title = 'Farinha de mandioca'));
  if renewed < now() + interval '29 days 23 hours' then
    raise exception 'Renewal should give 30 more days';
  end if;
end $$;

-- An expired request opens again when renewed, and an expired offer comes back.
select public.create_community_request_v2(
  'Preciso de pedreiro', 'Preciso de um pedreiro para levantar um muro pequeno.', 'servicos',
  'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a', 'Centro', 'normal', null, null, 30, 'responses', null);
reset role;
update public.publications set expires_at = now() - interval '1 hour', request_status = 'expired'
where title = 'Preciso de pedreiro';
update public.publications set expires_at = now() - interval '1 hour' where title = 'Rede de pesca antiga';
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select public.renew_post((select id from public.publications where title = 'Preciso de pedreiro'));
select public.renew_post((select id from public.publications where title = 'Rede de pesca antiga'));
do $$
begin
  if (select request_status from public.publications where title = 'Preciso de pedreiro') <> 'open' then
    raise exception 'A renewed request should be open again';
  end if;
  if (select count(*) from public.mural_posts('{}', null) m where m.title in ('Preciso de pedreiro', 'Rede de pesca antiga')) <> 2 then
    raise exception 'Renewed posts should be back on the mural';
  end if;
end $$;

-- 2. Photos ----------------------------------------------------------------------------
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
insert into storage.objects (bucket_id, name) values
  ('post-photos', '00000000-0000-0000-0000-000000000001/11111111-1111-4111-8111-111111111111.jpg'),
  ('post-photos', '00000000-0000-0000-0000-000000000001/22222222-2222-4222-8222-222222222222.jpg');

do $$
begin
  begin
    insert into storage.objects (bucket_id, name)
    values ('post-photos', '00000000-0000-0000-0000-000000000002/33333333-3333-4333-8333-333333333333.jpg');
    raise exception 'A user uploaded into someone else''s folder';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000005', false);
do $$
begin
  insert into storage.objects (bucket_id, name)
  values ('post-photos', '00000000-0000-0000-0000-000000000005/44444444-4444-4444-8444-444444444444.jpg');
  raise exception 'A user without a CPF uploaded a photo';
exception when insufficient_privilege then null;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select public.set_post_photos(
  (select id from public.publications where title = 'Farinha de mandioca'),
  array['00000000-0000-0000-0000-000000000001/11111111-1111-4111-8111-111111111111.jpg',
        '00000000-0000-0000-0000-000000000001/22222222-2222-4222-8222-222222222222.jpg']);

do $$
declare
  post_id uuid := (select id from public.publications where title = 'Farinha de mandioca');
begin
  if (select cardinality(m.photos) from public.mural_posts('{farinha}', null) m) <> 2 then
    raise exception 'The mural should return the post''s two photos';
  end if;
  begin
    perform public.set_post_photos(post_id, array['00000000-0000-0000-0000-000000000001/99999999-9999-4999-8999-999999999999.jpg']);
    raise exception 'A photo that was never uploaded was attached';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.set_post_photos(post_id, array['00000000-0000-0000-0000-000000000002/11111111-1111-4111-8111-111111111111.jpg']);
    raise exception 'Someone else''s photo path was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.set_post_photos(post_id, array['00000000-0000-0000-0000-000000000001/x.jpg']);
    raise exception 'A malformed photo path was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.set_post_photos(post_id, array[
      '00000000-0000-0000-0000-000000000001/11111111-1111-4111-8111-111111111111.jpg',
      '00000000-0000-0000-0000-000000000001/11111111-1111-4111-8111-111111111111.jpg']);
    raise exception 'The same photo twice was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.set_post_photos(post_id, array[
      '00000000-0000-0000-0000-000000000001/11111111-1111-4111-8111-111111111111.jpg',
      '00000000-0000-0000-0000-000000000001/22222222-2222-4222-8222-222222222222.jpg',
      '00000000-0000-0000-0000-000000000001/55555555-5555-4555-8555-555555555555.jpg',
      '00000000-0000-0000-0000-000000000001/66666666-6666-4666-8666-666666666666.jpg']);
    raise exception 'Four photos were accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    update public.publications set photos = '{}' where id = post_id;
    raise exception 'A client changed photos directly';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Someone else cannot attach photos to this post, even their own uploads.
select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
insert into storage.objects (bucket_id, name)
values ('post-photos', '00000000-0000-0000-0000-000000000002/77777777-7777-4777-8777-777777777777.jpg');
do $$
begin
  perform public.set_post_photos((select id from public.publications where title = 'Farinha de mandioca'),
    array['00000000-0000-0000-0000-000000000002/77777777-7777-4777-8777-777777777777.jpg']);
  raise exception 'Someone else attached photos to the post';
exception when insufficient_privilege then null;
end $$;

-- 3. Reports ---------------------------------------------------------------------------
select set_config('test.user_id', '00000000-0000-0000-0000-000000000005', false);
do $$
begin
  perform public.report_post((select id from public.publications where title = 'Farinha de mandioca'), 'golpe', '');
  raise exception 'A user without a CPF reported a post';
exception when sqlstate 'CPF01' then null;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
do $$
begin
  perform public.report_post((select id from public.publications where title = 'Farinha de mandioca'), 'golpe', '');
  raise exception 'An author reported their own post';
exception when insufficient_privilege then null;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
do $$
declare
  post_id uuid := (select id from public.publications where title = 'Farinha de mandioca');
begin
  begin
    perform public.report_post(post_id, 'nao-gostei', '');
    raise exception 'An unknown reason was accepted';
  exception when invalid_parameter_value then null;
  end;
  perform public.report_post(post_id, 'golpe', 'Pediu Pix adiantado e sumiu.');
  -- Reporting twice counts once.
  perform public.report_post(post_id, 'golpe', '');
  begin
    perform 1 from public.post_reports;
    raise exception 'A user could read reports';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000003', false);
select public.report_post((select id from public.publications where title = 'Farinha de mandioca'), 'repetido', '');
do $$
begin
  if not exists (select 1 from public.mural_posts('{farinha}', null)) then
    raise exception 'Two reports from different people should not hide a post';
  end if;
  begin
    perform public.moderation_queue();
    raise exception 'A non-moderator read the moderation queue';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000004', false);
select public.report_post((select id from public.publications where title = 'Farinha de mandioca'), 'golpe', '');
do $$
begin
  if exists (select 1 from public.mural_posts('{farinha}', null)) then
    raise exception 'Three reports should hide the post from the mural';
  end if;
end $$;

-- The author still sees the hidden post and is told why.
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
do $$
begin
  if (select status from public.publications where title = 'Farinha de mandioca') <> 'pending' then
    raise exception 'The author should see the post as waiting for review';
  end if;
  if not exists (select 1 from public.notifications where notification_type = 'post_hidden') then
    raise exception 'The author was not told the post was hidden';
  end if;
end $$;

-- The moderator sees reasons and notes, not who reported, and puts the post back.
select set_config('test.user_id', '00000000-0000-0000-0000-000000000006', false);
do $$
declare
  item record;
begin
  select * into item from public.moderation_queue() q where q.title = 'Farinha de mandioca';
  if item.report_count <> 3 or item.status <> 'pending'
     or item.reasons <> array['golpe', 'repetido', 'golpe']
     or item.notes <> array['Pediu Pix adiantado e sumiu.'] then
    raise exception 'The moderation queue entry is wrong: %', item;
  end if;
  begin
    perform public.moderate_post(item.id, 'delete-everything');
    raise exception 'An unknown moderation action was accepted';
  exception when invalid_parameter_value then null;
  end;
  perform public.moderate_post(item.id, 'keep');
  if exists (select 1 from public.moderation_queue() q where q.id = item.id) then
    raise exception 'A reviewed post stayed in the queue';
  end if;
  if not exists (select 1 from public.mural_posts('{farinha}', null)) then
    raise exception 'A kept post should be back on the mural';
  end if;
end $$;

-- Earlier reporters cannot hide it again by themselves; a moderator can still remove it.
select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
select public.report_post((select id from public.publications where title = 'Farinha de mandioca'), 'golpe', '');
select set_config('test.user_id', '00000000-0000-0000-0000-000000000006', false);
do $$
declare
  post_id uuid := (select id from public.publications where title = 'Farinha de mandioca');
begin
  if exists (select 1 from public.moderation_queue() q where q.id = post_id) then
    raise exception 'A repeated report from the same person reopened the case';
  end if;
  perform public.moderate_post(post_id, 'remove');
  if exists (select 1 from public.mural_posts('{farinha}', null)) then
    raise exception 'A removed post is still on the mural';
  end if;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000003', false);
do $$
begin
  perform public.report_post((select id from public.publications where title = 'Rede de pesca antiga'), 'outro', '');
  perform public.report_post(
    (select p.id from public.publications p where p.title = 'Rede de pesca antiga'), 'outro', repeat('x', 301));
  raise exception 'A report note over 300 letters was accepted';
exception when invalid_parameter_value then null;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
do $$
begin
  if (select status from public.publications where title = 'Farinha de mandioca') <> 'removed' then
    raise exception 'The post should be removed';
  end if;
  if (select count(*) from public.notifications where notification_type in ('post_restored', 'post_removed')) <> 2 then
    raise exception 'The author should be told the post came back and was later removed';
  end if;
  begin
    perform public.renew_post((select id from public.publications where title = 'Farinha de mandioca'));
    raise exception 'A removed post was renewed';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
\echo 'photos_expiry_reports.sql: all checks passed'
