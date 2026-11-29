create extension if not exists pg_cron;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.service_submission_audit (
  publication_id uuid primary key references public.publications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reported_ip inet not null,
  submitted_at timestamptz not null default now()
);
alter table private.service_submission_audit enable row level security;
revoke all on private.service_submission_audit from public, anon, authenticated;
create index service_submission_audit_submitted_at_idx on private.service_submission_audit (submitted_at);

alter table public.publications add column contact_whatsapp text
  check (contact_whatsapp is null or (
    category = 'servicos' and type = 'oferta' and contact_whatsapp ~ '^55[0-9]{10,11}$'
  ));
grant insert (contact_whatsapp) on public.publications to authenticated;

create function private.prepare_service_offer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ip_text text;
  ip_value inet;
begin
  if auth.uid() is not null and new.author_id = auth.uid()
     and new.category = 'servicos' and new.type = 'oferta' then
    ip_text := nullif(current_setting('request.headers', true)::json ->> 'cf-connecting-ip', '');
    if ip_text is null then
      raise exception 'Service submission requires a gateway IP header' using errcode = 'P0001';
    end if;
    begin
      ip_value := ip_text::inet;
    exception when invalid_text_representation then
      raise exception 'Service submission requires a valid gateway IP header' using errcode = 'P0001';
    end;
    if pg_catalog.strpos(ip_text, '/') > 0 or pg_catalog.masklen(ip_value) not in (32, 128) then
      raise exception 'Service submission requires a valid gateway IP header' using errcode = 'P0001';
    end if;
    new.status := 'active';
  end if;
  return new;
end;
$$;
revoke all on function private.prepare_service_offer() from public, anon, authenticated;
create trigger prepare_service_offer before insert on public.publications
  for each row execute function private.prepare_service_offer();

create function private.audit_service_offer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and new.author_id = auth.uid()
     and new.category = 'servicos' and new.type = 'oferta' and new.status = 'active' then
    insert into private.service_submission_audit (publication_id, user_id, reported_ip)
    values (new.id, auth.uid(), (current_setting('request.headers', true)::json ->> 'cf-connecting-ip')::inet);
  end if;
  return new;
end;
$$;
revoke all on function private.audit_service_offer() from public, anon, authenticated;
create trigger audit_service_offer after insert on public.publications
  for each row execute function private.audit_service_offer();

drop policy "Users submit their own pending publications" on public.publications;
create policy "Users submit their own publications" on public.publications for insert to authenticated
  with check (
    author_id = auth.uid() and created_at <= now() and expires_at is null
    and (status = 'pending' or (status = 'active' and category = 'servicos' and type = 'oferta'))
  );

create or replace view public.publication_rating_summaries as
select p.id, p.title, p.description, p.category, p.type, p.location, p.created_at, p.author_id,
       count(r.stars)::integer as rating_count,
       coalesce(sum(r.stars), 0)::integer as rating_total,
       (coalesce(sum(r.stars), 0) + 15.0) / (count(r.stars) + 5.0) as rank_score,
       p.contact_whatsapp
from public.publications p
left join public.publication_ratings r on r.publication_id = p.id
where p.status = 'active' and (p.expires_at is null or p.expires_at > now())
  and p.category in ('comercio', 'servicos') and p.type = 'oferta'
group by p.id;

select cron.schedule(
  'conecta-expire-service-submission-audit',
  '* * * * *',
  $job$delete from private.service_submission_audit where submitted_at <= now() - interval '30 days'$job$
);
