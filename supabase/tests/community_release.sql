\set ON_ERROR_STOP on

create role anon;
create role authenticated;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable
  as $$ select nullif(current_setting('test.user_id', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

\ir ../migrations/202611270001_initial.sql
\ir ../migrations/202611270002_ratings.sql
\ir ../migrations/202611270003_service_offers.sql
\ir ../migrations/202611300001_community_experience.sql
\ir ../migrations/202611300002_community_release.sql

insert into auth.users values
  ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002');

insert into public.municipalities (id, name, state, slug)
values ('c5b8c5e7-383b-4db4-b3f6-a6bc54ee165b', 'Pirapora', 'MG', 'pirapora');

set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select public.create_community_request_v2(
  'Preciso de pão caseiro',
  'Alguém conhece quem vende pão caseiro fresquinho no Centro?',
  'produtos',
  'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a',
  'Centro',
  'urgent',
  25,
  now() + interval '2 days',
  14,
  'responses',
  null
) as request_id \gset
select set_config('test.request_id', :'request_id', false);

do $$
begin
  if (select count(*) from public.publications
      where id = current_setting('test.request_id')::uuid
        and status = 'active'
        and type = 'pedido'
        and request_status = 'open'
        and request_urgency = 'urgent'
        and request_budget = 25
        and request_preferred_at > now()
        and expires_at > now() + interval '13 days') <> 1 then
    raise exception 'Request fields or expiration were not persisted';
  end if;
  if (select count(*) from public.search_publications_v2(
      array['pao'], 'produtos', 'pedido',
      'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a', 'Centro', 'urgent', null, 0, 24
    ) where id = current_setting('test.request_id')::uuid) <> 1 then
    raise exception 'Municipality-scoped accent-insensitive search failed';
  end if;
  if (select count(*) from public.search_publications_v2(
      array[]::text[], null, null,
      'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165b', null, null, null, 0, 24
    ) where id = current_setting('test.request_id')::uuid) <> 0 then
    raise exception 'Search returned a publication from another municipality';
  end if;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
select public.create_community_request_response(
  :'request_id'::uuid,
  'Posso ajudar. Tenho pão caseiro disponível amanhã.',
  '5538999991234'
) as response_id \gset
select set_config('test.response_id', :'response_id', false);

do $$
begin
  if (select count(*) from public.request_responses
      where id = current_setting('test.response_id')::uuid
        and request_id = current_setting('test.request_id')::uuid
        and status = 'active') <> 1 then
    raise exception 'Request response was not persisted';
  end if;
  if public.get_request_response_count(current_setting('test.request_id')::uuid) <> 1 then
    raise exception 'Public response count was not available';
  end if;
  begin
    perform public.create_community_request_response(
      current_setting('test.request_id')::uuid,
      'Esta resposta duplicada não deve ser aceita.',
      null
    );
    raise exception 'Duplicate active response was accepted';
  exception when unique_violation then null;
  end;
  begin
    perform public.set_community_request_status(current_setting('test.request_id')::uuid, 'resolved');
    raise exception 'A non-owner resolved the request';
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from public.notifications) <> 0 then
    raise exception 'A user can read another user''s notifications';
  end if;
end $$;

select public.withdraw_community_request_response(:'response_id'::uuid);
select public.create_community_request_response(
  :'request_id'::uuid,
  'Posso passar para combinar a entrega.',
  null
) as response_id \gset

set role anon;
do $$
begin
  begin
    perform message from public.request_responses;
    raise exception 'Anonymous users can read private responses';
  exception when insufficient_privilege then null;
  end;
  if public.normalize_search('Ação em Pão') <> 'acao em pao' then
    raise exception 'Portuguese text normalization failed';
  end if;
end $$;
reset role;

set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
do $$
begin
  if (select count(*) from public.request_responses
      where request_id = current_setting('test.request_id')::uuid
        and status = 'active') <> 1 then
    raise exception 'Request author cannot view responses to their request';
  end if;
  -- RLS limits notifications to the recipient, and recipient_id is not a granted column.
  -- The responder withdrew and responded again, so the author has two unread notices.
  if (select count(*) from public.notifications
      where notification_type = 'request_response'
        and entity_id = current_setting('test.request_id')::uuid
        and read_at is null) <> 2 then
    raise exception 'Request author did not receive a persistent notification for each response';
  end if;
  begin
    perform public.create_community_request_response(
      current_setting('test.request_id')::uuid,
      'The request owner cannot respond to their own request.',
      null
    );
    raise exception 'Request author responded to their own request';
  exception when insufficient_privilege then null;
  end;
end $$;

select public.set_community_request_status(:'request_id'::uuid, 'in_progress');
select public.update_community_request(
  :'request_id'::uuid,
  'Preciso de pão caseiro para um encontro',
  'Alguém conhece quem vende pão caseiro fresquinho para um encontro?',
  'produtos',
  'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a',
  'Centro',
  'normal',
  30,
  now() + interval '3 days',
  21,
  'responses',
  null
);
select public.set_community_request_status(:'request_id'::uuid, 'resolved');

do $$
begin
  if exists (
    select 1 from public.search_publications_v2(
      array['pao'], 'produtos', 'pedido',
      'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a', null, null, null, 0, 24
    ) where id = current_setting('test.request_id')::uuid
  ) then
    raise exception 'Resolved request appeared in active discovery';
  end if;
  begin
    perform public.set_community_request_status(
      current_setting('test.request_id')::uuid, 'open'
    );
    raise exception 'Invalid status transition was accepted';
  exception when invalid_parameter_value then null;
  end;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
do $$
begin
  -- One notice for in_progress and one for resolved.
  if (select count(*) from public.notifications
      where notification_type = 'request_status'
        and entity_id = current_setting('test.request_id')::uuid) <> 2 then
    raise exception 'Responders were not notified of each request status change';
  end if;
end $$;

reset role;
update public.publications
set request_status = 'open', expires_at = now() - interval '1 minute'
where id = current_setting('test.request_id')::uuid;
select public.expire_community_requests();

set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
do $$
begin
  if (select request_status from public.publications
      where id = current_setting('test.request_id')::uuid) <> 'expired' then
    raise exception 'Expired request was not transitioned';
  end if;
  if (select count(*) from public.notifications
      where notification_type = 'request_expired') <> 1 then
    raise exception 'Request owner was not notified of expiry';
  end if;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
do $$
begin
  begin
    perform public.renew_community_request(current_setting('test.request_id')::uuid, 30);
    raise exception 'A non-owner renewed the request';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select public.renew_community_request(:'request_id'::uuid, 30);
do $$
begin
  if (select count(*) from public.publications
      where id = current_setting('test.request_id')::uuid
        and request_status = 'open'
        and expires_at > now() + interval '29 days') <> 1 then
    raise exception 'Renewed request was not reopened for the requested period';
  end if;
  if (select count(*) from public.search_publications_v2(
      array['pao'], 'produtos', 'pedido',
      'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a', null, null, null, 0, 24
    ) where id = current_setting('test.request_id')::uuid) <> 1 then
    raise exception 'Renewed request did not return to active discovery';
  end if;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
do $$
begin
  if (select count(*) from public.notifications
      where notification_type = 'request_status'
        and entity_id = current_setting('test.request_id')::uuid
        and title = 'Um pedido foi reaberto') <> 1 then
    raise exception 'Responder was not notified that the request was renewed';
  end if;
end $$;

-- Since 202611300001, WhatsApp contact is allowed on general offers, not only on services.
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
insert into public.publications (author_id, title, description, category, type, location, contact_whatsapp)
values (
  '00000000-0000-0000-0000-000000000001', 'Mercadinho do bairro',
  'Alimentos e produtos de limpeza para o dia a dia.', 'comercio', 'oferta', 'Centro',
  '5538999995678'
);
reset role;
do $$
begin
  if exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.publications'::regclass and conname = 'publications_check'
  ) then
    raise exception 'The original service-only WhatsApp constraint was not replaced';
  end if;
end $$;
