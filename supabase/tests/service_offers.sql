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

insert into auth.users values ('00000000-0000-0000-0000-000000000001');
set role authenticated;
select set_config('test.user_id', '00000000-0000-0000-0000-000000000001', false);
select set_config('request.headers', '{"cf-connecting-ip":"2001:db8::1"}', false);
insert into public.publications (author_id, title, description, category, type, location, contact_whatsapp)
values ('00000000-0000-0000-0000-000000000001', 'Eletricista local', 'Faço instalações e pequenos consertos.', 'servicos', 'oferta', 'Centro', '5538999991234');
insert into public.publications (author_id, title, description, category, type, location)
values ('00000000-0000-0000-0000-000000000001', 'Preciso de ajuda', 'Preciso de alguém para consertar isto.', 'servicos', 'pedido', 'Centro');
do $$
begin
  if (select count(*) from public.publications where title = 'Eletricista local' and status = 'active') <> 1 then
    raise exception 'Service offer was not published immediately';
  end if;
  if exists (select 1 from public.publications where title = 'Preciso de ajuda') then
    raise exception 'A service request became publicly visible';
  end if;
  begin
    perform * from private.service_submission_audit;
    raise exception 'Authenticated users can read private logs';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.publications (author_id, title, description, category, type, location, status)
    values ('00000000-0000-0000-0000-000000000001', 'Other category', 'A sufficiently long description', 'comercio', 'oferta', '', 'active');
    raise exception 'User could set status directly';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.publications (author_id, title, description, category, type, location, contact_whatsapp)
    values ('00000000-0000-0000-0000-000000000001', 'Bad telephone', 'A sufficiently long description', 'servicos', 'oferta', '', 'not-a-number');
    raise exception 'Invalid WhatsApp number was accepted';
  exception when check_violation then null; end;
end $$;
select set_config('request.headers', '{}', false);
do $$
begin
  begin
    insert into public.publications (author_id, title, description, category, type, location)
    values ('00000000-0000-0000-0000-000000000001', 'No IP address', 'A sufficiently long description', 'servicos', 'oferta', '');
    raise exception 'Missing IP address was accepted' using errcode = 'P0002';
  exception when raise_exception then null; end;
end $$;
select set_config('request.headers', '{"cf-connecting-ip":"192.0.2.0/24"}', false);
do $$
begin
  begin
    insert into public.publications (author_id, title, description, category, type, location)
    values ('00000000-0000-0000-0000-000000000001', 'Invalid IP address', 'A sufficiently long description', 'servicos', 'oferta', '');
    raise exception 'Network prefix was accepted' using errcode = 'P0002';
  exception when raise_exception then null; end;
end $$;
reset role;

do $$
begin
  if (select count(*) from private.service_submission_audit) <> 1
    or (select reported_ip from private.service_submission_audit) <> '2001:db8::1'::inet
    or (select user_id from private.service_submission_audit) <> '00000000-0000-0000-0000-000000000001'::uuid then
    raise exception 'Audit record missing, incorrect, or created for a failed submission';
  end if;
  if (select status from public.publications where title = 'Preciso de ajuda') <> 'pending' then
    raise exception 'Non-offer moderation changed';
  end if;
  if not exists (select 1 from cron.job where jobname = 'conecta-expire-service-submission-audit' and schedule = '* * * * *' and active) then
    raise exception 'Audit cleanup job missing';
  end if;
end $$;

set role anon;
do $$
begin
  if (select count(*) from public.publications where title = 'Eletricista local' and contact_whatsapp = '5538999991234') <> 1
    or (select rating_count from public.publication_rating_summaries where title = 'Eletricista local') <> 0 then
    raise exception 'Unrated service offer is not public';
  end if;
  begin
    perform * from private.service_submission_audit;
    raise exception 'Anonymous users can read private logs';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

update private.service_submission_audit set submitted_at = now() - interval '30 days';
select pg_sleep(70);
do $$ begin
  if exists (select 1 from private.service_submission_audit) then raise exception 'Scheduled job did not remove the expired audit'; end if;
end $$;
