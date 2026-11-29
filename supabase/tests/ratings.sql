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

insert into auth.users values
  ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003');
insert into public.publications (id, author_id, title, description, category, type, status, expires_at) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'Public offer', 'A sufficiently long description', 'servicos', 'oferta', 'active', null),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'Public request', 'A sufficiently long description', 'servicos', 'pedido', 'active', null),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001', 'Hidden offer', 'A sufficiently long description', 'comercio', 'oferta', 'pending', null),
  ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000001', 'Expired offer', 'A sufficiently long description', 'comercio', 'oferta', 'active', now() - interval '1 day');

set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000002', false);
select public.save_publication_rating('10000000-0000-0000-0000-000000000001', 5::smallint);
select public.save_publication_rating('10000000-0000-0000-0000-000000000001', 4::smallint);
do $$
begin
  if (select count(*) from public.publication_ratings) <> 1
    or (select stars from public.publication_ratings) <> 4 then
    raise exception 'Rating change should replace the existing rating';
  end if;
  begin
    perform public.save_publication_rating('10000000-0000-0000-0000-000000000001', 6::smallint);
    raise exception 'Invalid stars accepted';
  exception when check_violation then null; end;
  begin
    perform public.save_publication_rating('10000000-0000-0000-0000-000000000002', 5::smallint);
    raise exception 'A request was rated';
  exception when insufficient_privilege then null; end;
  begin
    perform public.save_publication_rating('10000000-0000-0000-0000-000000000003', 5::smallint);
    raise exception 'A pending listing was rated';
  exception when insufficient_privilege then null; end;
  begin
    perform public.save_publication_rating('10000000-0000-0000-0000-000000000004', 5::smallint);
    raise exception 'An expired listing was rated';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.publication_ratings (publication_id, user_id, stars)
    values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', 5);
    raise exception 'A rating for another user was accepted';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
do $$
begin
  if exists (select 1 from public.publication_ratings) then raise exception 'Other user ratings are visible'; end if;
  begin
    perform public.save_publication_rating('10000000-0000-0000-0000-000000000001', 5::smallint);
    raise exception 'Self-rating was accepted';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('test.user_id', '00000000-0000-0000-0000-000000000003', false);
select public.save_publication_rating('10000000-0000-0000-0000-000000000001', 1::smallint);
do $$
begin
  update public.publication_ratings set stars = 5 where user_id = '00000000-0000-0000-0000-000000000002';
  if found then raise exception 'Another user rating was modified'; end if;
end $$;

set role anon;
do $$
begin
  if (select rating_count from public.publication_rating_summaries where id = '10000000-0000-0000-0000-000000000001') <> 2
    or (select rating_total from public.publication_rating_summaries where id = '10000000-0000-0000-0000-000000000001') <> 5
    or (select rank_score from public.publication_rating_summaries where id = '10000000-0000-0000-0000-000000000001') <> (20.0 / 7.0)
    or (select count(*) from public.publication_rating_summaries) <> 1 then
    raise exception 'Public summary is incorrect or contains hidden listings';
  end if;
  begin
    perform * from public.publication_ratings;
    raise exception 'Anonymous users can read individual ratings';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000003', false);
do $$
begin
  delete from public.publication_ratings where user_id = '00000000-0000-0000-0000-000000000002';
  if found then raise exception 'Another user rating was deleted'; end if;
  delete from public.publication_ratings where publication_id = '10000000-0000-0000-0000-000000000001';
  if not found then raise exception 'User could not delete their rating'; end if;
end $$;
set role anon;
do $$
begin
  if (select rating_count from public.publication_rating_summaries where id = '10000000-0000-0000-0000-000000000001') <> 1
    or (select rating_total from public.publication_rating_summaries where id = '10000000-0000-0000-0000-000000000001') <> 4 then
    raise exception 'Aggregate did not update after rating removal';
  end if;
end $$;
reset role;

update public.publications set status = 'removed' where id = '10000000-0000-0000-0000-000000000001';
set role anon;
do $$
begin
  if exists (select 1 from public.publication_rating_summaries) then raise exception 'Removed listing remains in public summaries'; end if;
end $$;
reset role;
