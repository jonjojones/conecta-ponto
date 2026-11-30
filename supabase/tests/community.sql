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

insert into auth.users values
  ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002');

set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select public.create_community_request(
  'Preciso de pão caseiro',
  'Alguém conhece quem vende pão caseiro fresquinho no Centro?',
  'produtos',
  'Centro',
  'urgent',
  25,
  'responses',
  null
) as request_id \gset
select set_config('test.request_id', :'request_id', false);

do $$
begin
  if (select count(*) from public.publications
      where id = current_setting('test.request_id')::uuid and status = 'active'
        and type = 'pedido' and request_status = 'open'
        and request_urgency = 'urgent' and request_budget = 25
        and request_preferred_contact = 'responses') <> 1 then
    raise exception 'Community request was not persisted with its details';
  end if;
  if (select count(*) from public.search_publications(array['pao'], 'produtos', null, 0, 24)
      where id = current_setting('test.request_id')::uuid) <> 1 then
    raise exception 'Accent-insensitive publication search failed';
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
        and request_id = current_setting('test.request_id')::uuid) <> 1 then
    raise exception 'Community response was not persisted';
  end if;
  begin
    perform public.create_community_request_response(
      current_setting('test.request_id')::uuid,
      'Esta resposta duplicada não deve ser aceita.',
      null
    );
    raise exception 'Duplicate response was accepted';
  exception when unique_violation then null;
  end;
  begin
    perform public.set_community_request_status(current_setting('test.request_id')::uuid, 'resolved');
    raise exception 'A non-owner resolved the request';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
do $$
begin
  begin
    perform public.create_community_request_response(
      current_setting('test.request_id')::uuid,
      'A pessoa que publicou não pode responder ao próprio pedido.',
      null
    );
    raise exception 'Request author responded to their own request';
  exception when insufficient_privilege then null;
  end;
end $$;
select public.set_community_request_status(current_setting('test.request_id')::uuid, 'resolved');

do $$
begin
  if exists (
    select 1 from public.search_publications(array['pao'], 'produtos', null, 0, 24)
    where id = current_setting('test.request_id')::uuid
  ) then
    raise exception 'Resolved request appeared in active discovery';
  end if;
  if (select request_status from public.publications where id = current_setting('test.request_id')::uuid) <> 'resolved' then
    raise exception 'Request resolution was not persisted';
  end if;
end $$;

set role anon;
do $$
begin
  if (select count(*) from public.request_responses
      where request_id = current_setting('test.request_id')::uuid) <> 1 then
    raise exception 'Public request responses are not visible';
  end if;
  begin
    perform responder_id from public.request_responses;
    raise exception 'Public users can read responder identity';
  exception when insufficient_privilege then null;
  end;
  if public.normalize_search('Ação em Pão') <> 'acao em pao' then
    raise exception 'Portuguese text normalization failed';
  end if;
end $$;
reset role;

set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
insert into public.publications (author_id, title, description, category, type, location)
values (
  auth.uid(),
  'Pedido aguardando análise',
  'Este pedido permanece privado até ser aprovado por um moderador.',
  'comunidade',
  'pedido',
  'Zona rural'
);
do $$
begin
  if (select count(*) from public.publications
      where title = 'Pedido aguardando análise'
        and status = 'pending'
        and request_status = 'open') <> 1 then
    raise exception 'Legacy pending publication flow changed';
  end if;
end $$;
reset role;
