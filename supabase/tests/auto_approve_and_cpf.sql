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
  ('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003');

-- A publication still waiting for approval when the migration runs.
insert into public.publications (author_id, title, description, category, type, location)
values ('00000000-0000-0000-0000-000000000003', 'Feira de sábado',
        'Feira com produtos da roça na praça neste sábado.', 'eventos', 'anuncio', 'Praça');

\ir ../migrations/202612220001_auto_approve_and_cpf.sql

do $$
begin
  if exists (select 1 from public.publications where status = 'pending') then
    raise exception 'Pending publications were not published';
  end if;
  if not public.is_valid_cpf('529.982.247-25') or not public.is_valid_cpf('52998224725')
     or not public.is_valid_cpf(' 111.444.777-35 ') then
    raise exception 'A valid CPF was rejected';
  end if;
  if public.is_valid_cpf('529.982.247-24') or public.is_valid_cpf('111.111.111-11')
     or public.is_valid_cpf('5299822472') or public.is_valid_cpf('abc52998224725')
     or public.is_valid_cpf('529.982.247/25') or public.is_valid_cpf(null) then
    raise exception 'An invalid CPF was accepted';
  end if;
end $$;

set role anon;
do $$
begin
  begin
    perform public.register_cpf('529.982.247-25');
    raise exception 'Anonymous users can register a CPF';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from private.user_cpf;
    raise exception 'Anonymous users can read registered CPFs';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Without a CPF, a signed-in user can browse but cannot publish.
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select set_config('request.headers', '{"cf-connecting-ip":"192.0.2.10"}', false);
do $$
begin
  if public.has_registered_cpf() then
    raise exception 'A user without a CPF was reported as registered';
  end if;
  begin
    insert into public.publications (author_id, title, description, category, type, location)
    values ('00000000-0000-0000-0000-000000000001', 'Mercadinho do bairro',
            'Alimentos e produtos de limpeza para o dia a dia.', 'comercio', 'oferta', 'Centro');
    raise exception 'A publication was accepted without a CPF';
  exception when sqlstate 'CPF01' then null;
  end;
  begin
    insert into public.publications (author_id, title, description, category, type, location)
    values ('00000000-0000-0000-0000-000000000001', 'Eletricista local',
            'Instalações e pequenos reparos elétricos.', 'servicos', 'oferta', '');
    raise exception 'A service offer was accepted without a CPF';
  exception when sqlstate 'CPF01' then null;
  end;
  begin
    perform public.create_community_request_v2(
      'Preciso de um eletricista', 'Preciso trocar a fiação da cozinha nesta semana.',
      'servicos', 'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a'
    );
    raise exception 'A community request was accepted without a CPF';
  exception when sqlstate 'CPF01' then null;
  end;
  begin
    perform * from private.user_cpf;
    raise exception 'Authenticated users can read registered CPFs';
  exception when insufficient_privilege then null;
  end;
  begin
    perform private.cpf_hash('52998224725');
    raise exception 'Authenticated users can compute CPF hashes';
  exception when insufficient_privilege then null;
  end;
end $$;

select public.register_cpf('529.982.247-25');
do $$
begin
  if not public.has_registered_cpf() then
    raise exception 'Registered CPF was not reported';
  end if;
  begin
    perform public.register_cpf('111.444.777-35');
    raise exception 'An account registered a second CPF';
  exception when sqlstate 'CPF02' then null;
  end;
end $$;

-- General publications go live immediately once the author has a CPF.
insert into public.publications (author_id, title, description, category, type, location)
values ('00000000-0000-0000-0000-000000000001', 'Mercadinho do bairro',
        'Alimentos e produtos de limpeza para o dia a dia.', 'comercio', 'oferta', 'Centro');
select public.create_community_request_v2(
  'Preciso de um eletricista', 'Preciso trocar a fiação da cozinha nesta semana.',
  'servicos', 'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a'
) as request_id \gset
select set_config('test.request_id', :'request_id', false);

select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
do $$
begin
  begin
    perform public.register_cpf('529.982.247-24');
    raise exception 'An invalid CPF was registered';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.register_cpf('52998224725');
    raise exception 'A CPF was registered to a second account';
  exception when sqlstate 'CPF03' then null;
  end;
end $$;
select public.register_cpf('111.444.777-35');

-- Users without a CPF cannot respond or rate; users with one can.
select set_config('test.user_id', '00000000-0000-0000-0000-000000000003', false);
do $$
begin
  begin
    perform public.create_community_request_response(
      current_setting('test.request_id')::uuid, 'Posso ajudar amanhã de manhã.', null
    );
    raise exception 'A response was accepted without a CPF';
  exception when sqlstate 'CPF01' then null;
  end;
  begin
    perform public.save_publication_rating(
      (select id from public.publications where title = 'Mercadinho do bairro'), 5::smallint
    );
    raise exception 'A rating was accepted without a CPF';
  exception when sqlstate 'CPF01' then null;
  end;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
select public.create_community_request_response(
  :'request_id'::uuid, 'Posso ajudar amanhã de manhã.', null
);
select public.save_publication_rating(
  (select id from public.publications where title = 'Mercadinho do bairro'), 4::smallint
);
select public.save_publication_rating(
  (select id from public.publications where title = 'Mercadinho do bairro'), 5::smallint
);
reset role;

set role anon;
do $$
begin
  if (select count(*) from public.publications
      where title in ('Mercadinho do bairro', 'Feira de sábado')) <> 2 then
    raise exception 'Auto-approved publications are not public';
  end if;
  if (select rating_count from public.publication_rating_summaries
      where title = 'Mercadinho do bairro') <> 1 then
    raise exception 'Rating was not recorded';
  end if;
end $$;
reset role;

do $$
begin
  if (select count(*) from private.user_cpf) <> 2
     or exists (
       select 1 from private.user_cpf
       where cpf_hash in (pg_catalog.convert_to('52998224725', 'UTF8'),
                          pg_catalog.convert_to('11144477735', 'UTF8'))
          or pg_catalog.length(cpf_hash) <> 32
     ) then
    raise exception 'CPFs were not stored as keyed hashes';
  end if;
  if exists (select 1 from private.user_cpf where cpf_hash = pg_catalog.sha256(pg_catalog.convert_to('52998224725', 'UTF8'))) then
    raise exception 'CPF hash is not keyed';
  end if;
end $$;
