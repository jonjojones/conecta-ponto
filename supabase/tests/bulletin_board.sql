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
\ir ../migrations/202612220001_auto_approve_and_cpf.sql

insert into auth.users values
  ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003');

-- Posts in old categories, written before the migration.
insert into public.publications (author_id, title, description, category, type, location) values
  ('00000000-0000-0000-0000-000000000001', 'Queijo caseiro', 'Queijo feito na roça, fresquinho toda semana.', 'produtores', 'oferta', 'Zona rural'),
  ('00000000-0000-0000-0000-000000000001', 'Vaga na colheita', 'Trabalho temporário na colheita de milho.', 'empregos', 'oferta', 'Zona rural'),
  ('00000000-0000-0000-0000-000000000001', 'Ônibus para Pirapora', 'Horários do transporte para Pirapora nesta semana.', 'transporte', 'anuncio', 'Centro'),
  ('00000000-0000-0000-0000-000000000001', 'Posto de saúde', 'O posto de saúde abre mais cedo na segunda.', 'servicos_publicos', 'anuncio', 'Centro');

\ir ../migrations/202612220002_bulletin_board.sql

do $$
begin
  if (select category from public.publications where title = 'Queijo caseiro') <> 'vendas'
     or (select category from public.publications where title = 'Vaga na colheita') <> 'trabalho'
     or (select category from public.publications where title = 'Ônibus para Pirapora') <> 'caronas'
     or (select category from public.publications where title = 'Posto de saúde') <> 'avisos' then
    raise exception 'Old categories were not mapped onto the five mural categories';
  end if;
end $$;

-- Accounts 1 and 2 register a CPF; account 3 does not.
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select public.register_cpf('529.982.247-25');
select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
select public.register_cpf('111.444.777-35');

select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
do $$
begin
  begin
    insert into public.publications (author_id, title, description, category, type, location)
    values ('00000000-0000-0000-0000-000000000001', 'Bicicleta usada',
            'Bicicleta em bom estado, pneus novos.', 'classificados', 'oferta', 'Centro');
    raise exception 'An old category was accepted';
  exception when check_violation then null;
  end;
  begin
    perform public.create_community_request_v2(
      'Preciso de um pedreiro', 'Preciso levantar um muro pequeno no quintal.',
      'comercio', 'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a'
    );
    raise exception 'A request in an old category was accepted';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- A sale with a price and no WhatsApp, and a request with WhatsApp.
insert into public.publications (author_id, title, description, category, type, location, price)
values ('00000000-0000-0000-0000-000000000001', 'Bicicleta usada',
        'Bicicleta em bom estado, pneus novos.', 'vendas', 'oferta', 'Centro', 250.50);
select public.create_community_request_v2(
  'Preciso de um pedreiro', 'Preciso levantar um muro pequeno no quintal.',
  'servicos', 'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a', 'Centro', 'normal', null, null, 30,
  'whatsapp', '5538999991234'
) as request_id \gset
select set_config('test.request_id', :'request_id', false);

do $$
begin
  begin
    insert into public.publications (author_id, title, description, category, type, location, price)
    values ('00000000-0000-0000-0000-000000000001', 'Mesa de madeira',
            'Mesa grande de madeira maciça.', 'vendas', 'oferta', 'Centro', -1);
    raise exception 'A negative price was accepted';
  exception when check_violation then null;
  end;
end $$;
reset role;

set role anon;
do $$
declare
  first_title text;
begin
  if (select count(*) from public.mural_posts()) <> 6 then
    raise exception 'The mural does not list every active post';
  end if;
  select title into first_title from public.mural_posts() limit 1;
  if first_title <> 'Preciso de um pedreiro' then
    raise exception 'The mural is not ordered newest first';
  end if;
  if (select count(*) from public.mural_posts('{}', 'vendas')) <> 2 then
    raise exception 'The category filter failed';
  end if;
  if (select price from public.mural_posts(array['bicicleta'])) <> 250.50 then
    raise exception 'Search or price failed';
  end if;
  if (select count(*) from public.mural_posts(array['onibus'])) <> 1 then
    raise exception 'Accent-insensitive search failed';
  end if;
end $$;
reset role;

-- Replies on a sale (not a request), notified to its author and private to participants.
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
select public.create_community_request_response(
  (select id from public.publications where title = 'Bicicleta usada'),
  'Tenho interesse, ainda está disponível?', '5538988887777'
) as sale_reply_id \gset

select set_config('test.user_id', '00000000-0000-0000-0000-000000000003', false);
do $$
begin
  if exists (select 1 from public.request_responses) then
    raise exception 'A non-participant can read replies';
  end if;
  begin
    perform public.create_community_request_response(
      (select id from public.publications where title = 'Bicicleta usada'),
      'Também tenho interesse nela.', null
    );
    raise exception 'A reply was accepted without a CPF';
  exception when sqlstate 'CPF01' then null;
  end;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
do $$
begin
  if (select count(*) from public.request_responses where status = 'active') <> 1 then
    raise exception 'The author cannot read replies to a sale';
  end if;
  if (select title from public.notifications where notification_type = 'request_response') <> 'Alguém respondeu à sua publicação' then
    raise exception 'The author was not notified of the reply';
  end if;
  if public.get_request_response_count((select id from public.publications where title = 'Bicicleta usada')) <> 1 then
    raise exception 'Reply count failed for a sale';
  end if;
  begin
    perform public.create_community_request_response(
      (select id from public.publications where title = 'Bicicleta usada'),
      'Respondendo à minha própria venda.', null
    );
    raise exception 'An author replied to their own post';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Only the author closes a post; closed posts leave the mural and stop taking replies.
select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
do $$
begin
  begin
    perform public.close_post(current_setting('test.request_id')::uuid);
    raise exception 'A non-author closed a post';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select public.close_post(:'request_id'::uuid);
do $$
begin
  if (select status || '/' || request_status from public.publications
      where id = current_setting('test.request_id')::uuid) <> 'archived/resolved' then
    raise exception 'Closing a request did not archive and resolve it';
  end if;
  if exists (select 1 from public.mural_posts() where id = current_setting('test.request_id')::uuid) then
    raise exception 'A closed post is still on the mural';
  end if;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
do $$
begin
  begin
    perform public.create_community_request_response(
      current_setting('test.request_id')::uuid, 'Posso ajudar com o muro amanhã.', null
    );
    raise exception 'A closed post accepted a reply';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;
