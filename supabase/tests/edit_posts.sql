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
\ir ../migrations/202612230002_edit_posts.sql

-- Users: 1 author with CPF, 2 another resident with CPF, 3 an author without CPF.
insert into auth.users values
  ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003');
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select public.register_cpf('529.982.247-25');
select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
select public.register_cpf('111.444.777-35');
reset role;

-- Posts, created without a signed-in user (no CPF or rate checks).
insert into public.publications (author_id, title, description, category, type, location, price) values
  ('00000000-0000-0000-0000-000000000001', 'Bicicleta aro 26', 'Bicicleta em bom estado, pneus novos.', 'vendas', 'oferta', 'Centro', 300),
  ('00000000-0000-0000-0000-000000000001', 'Preciso de pedreiro', 'Preciso de um pedreiro para um muro pequeno.', 'servicos', 'pedido', 'Centro', null),
  ('00000000-0000-0000-0000-000000000001', 'Doo um berço', 'Berço de madeira com colchão, em bom estado.', 'doacoes', 'oferta', 'Centro', null),
  ('00000000-0000-0000-0000-000000000001', 'Post removido', 'Esta publicação foi removida pela moderação.', 'vendas', 'oferta', 'Centro', null),
  ('00000000-0000-0000-0000-000000000001', 'Post encerrado', 'Esta publicação foi encerrada pelo autor.', 'vendas', 'oferta', 'Centro', null),
  ('00000000-0000-0000-0000-000000000003', 'Post sem CPF', 'Publicação de uma conta que ainda não tem CPF.', 'vendas', 'oferta', 'Centro', null);
update public.publications set status = 'removed' where title = 'Post removido';
update public.publications set status = 'archived' where title = 'Post encerrado';
select id as bike from public.publications where title = 'Bicicleta aro 26' \gset
select id as request from public.publications where title = 'Preciso de pedreiro' \gset
select id as donation from public.publications where title = 'Doo um berço' \gset
select id as removed from public.publications where title = 'Post removido' \gset
select id as closed from public.publications where title = 'Post encerrado' \gset
select id as nocpf from public.publications where title = 'Post sem CPF' \gset
insert into private.post_clearances (post_id) values (:'bike');

do $$
begin
  if not exists (select 1 from cron.job where jobname = 'conecta-expire-post-edits') then
    raise exception 'The edit cleanup job was not scheduled';
  end if;
end $$;

-- 1. The author corrects the price, place and number; edited_at is set and the clearance ends.
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select public.edit_post(:'bike', '  Bicicleta aro 26 revisada ', 'Bicicleta em bom estado, pneus novos e freio revisado.', 'Praça Santana', 250, '5538999991234');
reset role;
do $$
declare
  post public.publications;
begin
  select * into post from public.publications where title = 'Bicicleta aro 26 revisada';
  if not found then raise exception 'The title was not trimmed and saved'; end if;
  if post.price <> 250 or post.location <> 'Praça Santana' or post.contact_whatsapp <> '5538999991234' then
    raise exception 'The edit did not save every field';
  end if;
  if post.edited_at is null then raise exception 'edited_at should be set'; end if;
  if post.category <> 'vendas' or post.type <> 'oferta' then raise exception 'Kind and category must not change'; end if;
  if exists (select 1 from private.post_clearances where post_id = post.id) then
    raise exception 'Editing should end a moderator''s keep';
  end if;
end $$;

-- 2. Each refusal, as the author unless noted.
create function pg_temp.refused(p_sql text, p_state text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'Should have been refused: %', p_sql;
exception
  when others then
    if sqlstate <> p_state then raise exception 'Expected % but got % (%) for: %', p_state, sqlstate, sqlerrm, p_sql; end if;
end $$;
grant execute on function pg_temp.refused(text, text) to authenticated;

set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select pg_temp.refused(format($q$select public.edit_post(%L, 'Título bom', 'Descrição com tamanho suficiente aqui.', 'Centro', 10, null)$q$, :'request'), '22023');
select pg_temp.refused(format($q$select public.edit_post(%L, 'Título bom', 'Descrição com tamanho suficiente aqui.', 'Centro', 10, null)$q$, :'donation'), '22023');
select pg_temp.refused(format($q$select public.edit_post(%L, 'Título bom', 'Descrição com tamanho suficiente aqui.', 'Centro', -1, null)$q$, :'bike'), '22023');
select pg_temp.refused(format($q$select public.edit_post(%L, 'Oi', 'Descrição com tamanho suficiente aqui.', 'Centro', null, null)$q$, :'bike'), '22023');
select pg_temp.refused(format($q$select public.edit_post(%L, 'Título bom', 'Curta', 'Centro', null, null)$q$, :'bike'), '22023');
select pg_temp.refused(format($q$select public.edit_post(%L, 'Título bom', 'Descrição com tamanho suficiente aqui.', 'Centro', null, '38999991234')$q$, :'bike'), '22023');
select pg_temp.refused(format($q$select public.edit_post(%L, 'Título bom', 'Descrição com tamanho suficiente aqui.', 'Centro', null, null)$q$, :'removed'), '22023');
select pg_temp.refused(format($q$select public.edit_post(%L, 'Título bom', 'Descrição com tamanho suficiente aqui.', 'Centro', null, null)$q$, :'closed'), '22023');
-- Someone else's post, and a post that does not exist.
select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
select pg_temp.refused(format($q$select public.edit_post(%L, 'Título bom', 'Descrição com tamanho suficiente aqui.', 'Centro', null, null)$q$, :'bike'), '42501');
select pg_temp.refused($q$select public.edit_post(gen_random_uuid(), 'Título bom', 'Descrição com tamanho suficiente aqui.', 'Centro', null, null)$q$, '42501');
-- An author without a CPF.
select set_config('test.user_id', '00000000-0000-0000-0000-000000000003', false);
select pg_temp.refused(format($q$select public.edit_post(%L, 'Título bom', 'Descrição com tamanho suficiente aqui.', 'Centro', null, null)$q$, :'nocpf'), 'CPF01');
reset role;
-- Signed out: no access to the function at all.
set role anon;
select pg_temp.refused(format($q$select public.edit_post(%L, 'Título bom', 'Descrição com tamanho suficiente aqui.', 'Centro', null, null)$q$, :'bike'), '42501');
reset role;

do $$
begin
  if (select price from public.publications where title = 'Doo um berço') is not null
     or (select title from public.publications where title like 'Bicicleta%') <> 'Bicicleta aro 26 revisada' then
    raise exception 'A refused edit changed a post';
  end if;
end $$;

-- 3. Ten edits a day per account (refused edits do not count); the eleventh is refused.
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select public.edit_post(:'request', 'Preciso de pedreiro ' || n, 'Preciso de um pedreiro para um muro pequeno.', 'Centro', null, null)
from generate_series(1, 9) as n;
select pg_temp.refused(format($q$select public.edit_post(%L, 'Preciso de pedreiro 10', 'Preciso de um pedreiro para um muro pequeno.', 'Centro', null, null)$q$, :'request'), 'RATE1');
reset role;
update private.post_edits set edited_at = now() - interval '25 hours';
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select public.edit_post(:'request', 'Preciso de pedreiro amanhã', 'Preciso de um pedreiro para um muro pequeno.', 'Centro', null, null);
reset role;

select 'edit_posts: ok';
