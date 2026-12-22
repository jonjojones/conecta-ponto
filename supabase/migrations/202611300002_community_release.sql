create extension if not exists pg_trgm;

alter table public.publications
  drop constraint publications_category_check;

alter table public.publications
  add constraint publications_category_check check (category in (
    'comercio', 'servicos', 'produtos', 'produtores', 'promocoes',
    'caronas', 'transporte', 'empregos', 'saude', 'servicos_publicos',
    'classificados', 'eventos', 'turismo', 'comunidade', 'avisos'
  ));

alter table public.publications
  drop constraint publications_request_fields_check;

alter table public.publications
  add column request_preferred_at timestamptz;

alter table public.publications
  add constraint publications_request_fields_check check (
    (
      type = 'pedido'
      and request_status in ('open', 'in_progress', 'resolved', 'cancelled', 'expired')
      and request_urgency in ('normal', 'urgent')
      and (
        request_budget is null
        or (request_budget >= 0 and request_budget <> 'NaN'::numeric)
      )
      and request_preferred_contact in ('responses', 'whatsapp')
      and (request_preferred_at is null or request_preferred_at > created_at)
    )
    or (
      type <> 'pedido'
      and request_status is null
      and request_urgency is null
      and request_budget is null
      and request_preferred_contact is null
      and request_preferred_at is null
    )
  );

alter table public.publications
  drop constraint publications_contact_whatsapp_check;

alter table public.publications
  add constraint publications_contact_whatsapp_check check (
    contact_whatsapp is null
    or (
      (
        type = 'pedido'
        or (
          type in ('oferta', 'anuncio')
          and category in (
            'comercio', 'servicos', 'produtos', 'produtores', 'promocoes',
            'caronas', 'transporte', 'empregos', 'saude', 'servicos_publicos',
            'classificados', 'eventos', 'turismo', 'comunidade', 'avisos'
          )
        )
      )
      and contact_whatsapp ~ '^55[0-9]{10,11}$'
    )
  );

create index publications_search_title_trgm_idx
  on public.publications using gin (public.normalize_search(title) gin_trgm_ops);
create index publications_search_description_trgm_idx
  on public.publications using gin (public.normalize_search(description) gin_trgm_ops);
create index publications_search_location_trgm_idx
  on public.publications using gin (public.normalize_search(location) gin_trgm_ops);
create index publications_municipality_feed_idx
  on public.publications (municipality_id, created_at desc)
  where status = 'active';

create or replace view public.publication_rating_summaries as
select p.id, p.title, p.description, p.category, p.type, p.location, p.created_at, p.author_id,
       count(r.stars)::integer as rating_count,
       coalesce(sum(r.stars), 0)::integer as rating_total,
       (coalesce(sum(r.stars), 0) + 15.0) / (count(r.stars) + 5.0) as rank_score,
       p.contact_whatsapp,
       p.municipality_id
from public.publications p
left join public.publication_ratings r on r.publication_id = p.id
where p.status = 'active' and (p.expires_at is null or p.expires_at > now())
  and p.category in ('comercio', 'servicos') and p.type = 'oferta'
group by p.id;

alter table public.request_responses
  add column status text not null default 'active'
  check (status in ('active', 'withdrawn'));

alter table public.request_responses
  drop constraint request_responses_request_id_responder_id_key;

create unique index request_responses_one_active_per_responder_idx
  on public.request_responses (request_id, responder_id)
  where status = 'active';

drop policy "Public can read responses to active requests" on public.request_responses;
revoke all on public.request_responses from anon;
revoke all on public.request_responses from authenticated;
grant select (id, request_id, message, contact_whatsapp, created_at, status)
  on public.request_responses to authenticated;

create policy "Request participants can read responses"
on public.request_responses for select to authenticated
using (
  responder_id = auth.uid()
  or exists (
    select 1
    from public.publications p
    where p.id = request_id
      and p.type = 'pedido'
      and p.author_id = auth.uid()
  )
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  notification_type text not null check (notification_type in (
    'request_response', 'request_status', 'request_expired'
  )),
  entity_id uuid references public.publications(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  message text not null check (char_length(btrim(message)) between 1 and 300),
  event_key text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (recipient_id, event_key)
);

create index notifications_recipient_feed_idx
  on public.notifications (recipient_id, created_at desc);
create index notifications_unread_idx
  on public.notifications (recipient_id, created_at desc)
  where read_at is null;

alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated;
grant select (id, notification_type, entity_id, title, message, created_at, read_at)
  on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy "Recipients can read their notifications"
on public.notifications for select to authenticated
using (recipient_id = auth.uid());

create policy "Recipients can mark their notifications read"
on public.notifications for update to authenticated
using (recipient_id = auth.uid())
with check (recipient_id = auth.uid());

create function public.get_request_response_count(p_request_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(r.id)::integer
  from public.request_responses r
  join public.publications p on p.id = r.request_id
  where r.request_id = p_request_id
    and r.status = 'active'
    and p.type = 'pedido'
    and p.status = 'active'
    and (p.expires_at is null or p.expires_at > pg_catalog.now());
$$;

revoke all on function public.get_request_response_count(uuid) from public;
grant execute on function public.get_request_response_count(uuid) to anon, authenticated;

create function public.has_responded_to_request(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.request_responses r
    where r.request_id = p_request_id
      and r.responder_id = auth.uid()
      and r.status = 'active'
  );
$$;

revoke all on function public.has_responded_to_request(uuid) from public, anon;
grant execute on function public.has_responded_to_request(uuid) to authenticated;

create function public.get_my_community_responses()
returns table (
  response_id uuid,
  request_id uuid,
  request_title text,
  request_status text,
  message text,
  response_status text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.request_id, p.title, p.request_status,
         r.message, r.status, r.created_at
  from public.request_responses r
  join public.publications p on p.id = r.request_id
  where r.responder_id = auth.uid()
  order by r.created_at desc
  limit 100;
$$;

revoke all on function public.get_my_community_responses() from public, anon;
grant execute on function public.get_my_community_responses() to authenticated;

create function public.create_community_request_v2(
  p_title text,
  p_description text,
  p_category text,
  p_municipality_id uuid,
  p_location text default '',
  p_urgency text default 'normal',
  p_budget numeric default null,
  p_preferred_at timestamptz default null,
  p_expiration_days integer default 30,
  p_preferred_contact text default 'responses',
  p_contact_whatsapp text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if pg_catalog.char_length(pg_catalog.btrim(coalesce(p_title, ''))) not between 5 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_description, ''))) not between 20 and 2000 then
    raise exception 'Request title or description is invalid' using errcode = '22023';
  end if;
  if p_category is null or p_category not in (
    'comercio', 'servicos', 'produtos', 'produtores', 'promocoes',
    'caronas', 'transporte', 'empregos', 'saude', 'servicos_publicos',
    'classificados', 'eventos', 'turismo', 'comunidade', 'avisos'
  ) then
    raise exception 'Request category is invalid' using errcode = '22023';
  end if;
  if p_municipality_id is null or not exists (
    select 1 from public.municipalities m where m.id = p_municipality_id
  ) then
    raise exception 'Municipality is invalid' using errcode = '22023';
  end if;
  if p_urgency is null or p_urgency not in ('normal', 'urgent')
     or p_preferred_contact is null or p_preferred_contact not in ('responses', 'whatsapp')
     or (p_budget is not null and (p_budget < 0 or p_budget = 'NaN'::numeric))
     or pg_catalog.char_length(coalesce(p_location, '')) > 100
     or p_expiration_days is null
     or p_expiration_days not between 1 and 90
     or (p_preferred_at is not null and p_preferred_at <= pg_catalog.now()) then
    raise exception 'Request details are invalid' using errcode = '22023';
  end if;
  if p_contact_whatsapp is not null and p_contact_whatsapp !~ '^55[0-9]{10,11}$' then
    raise exception 'WhatsApp number is invalid' using errcode = '22023';
  end if;
  if p_preferred_contact = 'whatsapp' and p_contact_whatsapp is null then
    raise exception 'WhatsApp contact is required for this preference' using errcode = '22023';
  end if;

  insert into public.publications (
    municipality_id, author_id, title, description, category, type, location,
    status, expires_at, contact_whatsapp, request_status, request_urgency,
    request_budget, request_preferred_contact, request_preferred_at
  )
  values (
    p_municipality_id, auth.uid(), pg_catalog.btrim(p_title), pg_catalog.btrim(p_description),
    p_category, 'pedido', pg_catalog.btrim(coalesce(p_location, '')),
    'active', pg_catalog.now() + pg_catalog.make_interval(days => p_expiration_days),
    p_contact_whatsapp, 'open', p_urgency, p_budget, p_preferred_contact, p_preferred_at
  )
  returning id into created_id;

  return created_id;
end;
$$;

revoke all on function public.create_community_request_v2(text, text, text, uuid, text, text, numeric, timestamptz, integer, text, text)
  from public, anon;
grant execute on function public.create_community_request_v2(text, text, text, uuid, text, text, numeric, timestamptz, integer, text, text)
  to authenticated;

create or replace function public.create_community_request(
  p_title text,
  p_description text,
  p_category text,
  p_location text default '',
  p_urgency text default 'normal',
  p_budget numeric default null,
  p_preferred_contact text default 'responses',
  p_contact_whatsapp text default null
)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select public.create_community_request_v2(
    p_title, p_description, p_category,
    'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a'::uuid,
    p_location, p_urgency, p_budget, null, 30, p_preferred_contact, p_contact_whatsapp
  );
$$;

create or replace function public.create_community_request_response(
  p_request_id uuid,
  p_message text,
  p_contact_whatsapp text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_author uuid;
  request_status text;
  response_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if pg_catalog.char_length(pg_catalog.btrim(coalesce(p_message, ''))) not between 10 and 1000 then
    raise exception 'Response message is invalid' using errcode = '22023';
  end if;
  if p_contact_whatsapp is not null and p_contact_whatsapp !~ '^55[0-9]{10,11}$' then
    raise exception 'WhatsApp number is invalid' using errcode = '22023';
  end if;

  select p.author_id, p.request_status
  into request_author, request_status
  from public.publications p
  where p.id = p_request_id
    and p.type = 'pedido'
    and p.status = 'active'
    and (p.expires_at is null or p.expires_at > pg_catalog.now())
  for update;

  if not found or request_status not in ('open', 'in_progress') then
    raise exception 'Request is not open for responses' using errcode = '22023';
  end if;
  if request_author = auth.uid() then
    raise exception 'Request authors cannot respond to their own request' using errcode = '42501';
  end if;

  insert into public.request_responses (request_id, responder_id, message, contact_whatsapp)
  values (p_request_id, auth.uid(), pg_catalog.btrim(p_message), p_contact_whatsapp)
  returning id into response_id;

  return response_id;
end;
$$;

create function public.withdraw_community_request_response(p_response_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  update public.request_responses
  set status = 'withdrawn', contact_whatsapp = null
  where id = p_response_id
    and responder_id = auth.uid()
    and status = 'active';
  if not found then
    raise exception 'Response not found or already withdrawn' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.withdraw_community_request_response(uuid) from public, anon;
grant execute on function public.withdraw_community_request_response(uuid) to authenticated;

create function public.update_community_request(
  p_request_id uuid,
  p_title text,
  p_description text,
  p_category text,
  p_municipality_id uuid,
  p_location text,
  p_urgency text,
  p_budget numeric,
  p_preferred_at timestamptz,
  p_expiration_days integer,
  p_preferred_contact text,
  p_contact_whatsapp text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_title is null or p_description is null or p_category is null
     or p_municipality_id is null or p_urgency is null
     or p_preferred_contact is null or p_expiration_days is null
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_title, ''))) not between 5 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_description, ''))) not between 20 and 2000
     or p_category not in (
       'comercio', 'servicos', 'produtos', 'produtores', 'promocoes',
       'caronas', 'transporte', 'empregos', 'saude', 'servicos_publicos',
       'classificados', 'eventos', 'turismo', 'comunidade', 'avisos'
     )
     or not exists (select 1 from public.municipalities m where m.id = p_municipality_id)
     or p_urgency not in ('normal', 'urgent')
     or p_preferred_contact not in ('responses', 'whatsapp')
     or (p_budget is not null and (p_budget < 0 or p_budget = 'NaN'::numeric))
     or pg_catalog.char_length(coalesce(p_location, '')) > 100
     or p_expiration_days not between 1 and 90
     or (p_preferred_at is not null and p_preferred_at <= pg_catalog.now())
     or (p_preferred_contact = 'whatsapp' and p_contact_whatsapp is null)
     or (p_contact_whatsapp is not null and p_contact_whatsapp !~ '^55[0-9]{10,11}$') then
    raise exception 'Request details are invalid' using errcode = '22023';
  end if;

  update public.publications
  set title = pg_catalog.btrim(p_title),
      description = pg_catalog.btrim(p_description),
      category = p_category,
      municipality_id = p_municipality_id,
      location = pg_catalog.btrim(coalesce(p_location, '')),
      request_urgency = p_urgency,
      request_budget = p_budget,
      request_preferred_at = p_preferred_at,
      request_preferred_contact = p_preferred_contact,
      contact_whatsapp = p_contact_whatsapp,
      expires_at = pg_catalog.now() + pg_catalog.make_interval(days => p_expiration_days)
  where id = p_request_id
    and author_id = auth.uid()
    and type = 'pedido'
    and status = 'active'
    and request_status in ('open', 'in_progress')
    and expires_at > pg_catalog.now();

  if not found then
    raise exception 'Request not found, expired, closed, or not owned by current user' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.update_community_request(uuid, text, text, text, uuid, text, text, numeric, timestamptz, integer, text, text)
  from public, anon;
grant execute on function public.update_community_request(uuid, text, text, text, uuid, text, text, numeric, timestamptz, integer, text, text)
  to authenticated;

create or replace function public.set_community_request_status(
  p_request_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_author uuid;
  old_status text;
  request_title text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('open', 'in_progress', 'resolved', 'cancelled') then
    raise exception 'Request status is invalid' using errcode = '22023';
  end if;

  select p.author_id, p.request_status, p.title
  into request_author, old_status, request_title
  from public.publications p
  where p.id = p_request_id
    and p.author_id = auth.uid()
    and p.type = 'pedido'
    and p.status = 'active'
  for update;

  if not found then
    raise exception 'Request not found or not owned by the current user' using errcode = '42501';
  end if;
  if old_status not in ('open', 'in_progress')
     or (old_status = 'open' and p_status not in ('in_progress', 'resolved', 'cancelled'))
     or (old_status = 'in_progress' and p_status not in ('open', 'resolved', 'cancelled'))
     or exists (
       select 1 from public.publications p
       where p.id = p_request_id and p.expires_at <= pg_catalog.now()
     ) then
    raise exception 'Request status transition is not allowed; renew this request if it has expired' using errcode = '22023';
  end if;

  update public.publications
  set request_status = p_status
  where id = p_request_id;

  insert into public.notifications (
    recipient_id, notification_type, entity_id, title, message, event_key
  )
  select distinct rr.responder_id, 'request_status', p_request_id,
         'A situação de um pedido mudou',
         'O pedido "' || request_title || '" está agora ' ||
           case p_status
             when 'open' then 'aberto'
             when 'in_progress' then 'em andamento'
             when 'resolved' then 'resolvido'
             else 'encerrado'
           end || '.',
         'request-status:' || p_request_id::text || ':' || pg_catalog.txid_current()::text
  from public.request_responses rr
  where rr.request_id = p_request_id
    and rr.status = 'active'
    and rr.responder_id <> request_author
  on conflict (recipient_id, event_key) do nothing;
end;
$$;

create function public.renew_community_request(p_request_id uuid, p_expiration_days integer default 30)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_title text;
  renewed_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_expiration_days is null or p_expiration_days not between 1 and 90 then
    raise exception 'Expiration period is invalid' using errcode = '22023';
  end if;

  update public.publications
  set request_status = 'open',
      expires_at = pg_catalog.now() + pg_catalog.make_interval(days => p_expiration_days)
  where id = p_request_id
    and author_id = auth.uid()
    and type = 'pedido'
    and status = 'active'
    and request_status in ('resolved', 'cancelled', 'expired', 'open', 'in_progress')
  returning title, id into request_title, renewed_id;

  if not found then
    raise exception 'Request not found or not owned by the current user' using errcode = '42501';
  end if;

  insert into public.notifications (
    recipient_id, notification_type, entity_id, title, message, event_key
  )
  select distinct rr.responder_id, 'request_status', renewed_id,
         'Um pedido foi reaberto',
         'O pedido "' || request_title || '" está aberto novamente.',
         'request-renewed:' || renewed_id::text || ':' || pg_catalog.txid_current()::text
  from public.request_responses rr
  where rr.request_id = renewed_id
    and rr.status = 'active'
    and rr.responder_id <> auth.uid()
  on conflict (recipient_id, event_key) do nothing;
end;
$$;

revoke all on function public.renew_community_request(uuid, integer) from public, anon;
grant execute on function public.renew_community_request(uuid, integer) to authenticated;

create function public.notify_community_response()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_author uuid;
  request_title text;
begin
  select p.author_id, p.title
  into request_author, request_title
  from public.publications p
  where p.id = new.request_id;

  insert into public.notifications (
    recipient_id, notification_type, entity_id, title, message, event_key
  )
  values (
    request_author, 'request_response', new.request_id,
    'Alguém pode ajudar com seu pedido',
    'Você recebeu uma resposta para "' || request_title || '".',
    'request-response:' || new.id::text
  )
  on conflict (recipient_id, event_key) do nothing;

  return new;
end;
$$;

revoke all on function public.notify_community_response() from public, anon, authenticated;
create trigger notify_community_response
after insert on public.request_responses
for each row execute function public.notify_community_response();

create or replace function public.search_publications_v2(
  p_search_terms text[] default '{}',
  p_category text default null,
  p_type text default null,
  p_municipality_id uuid default 'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a',
  p_location text default null,
  p_urgency text default null,
  p_created_after timestamptz default null,
  p_offset integer default 0,
  p_limit integer default 24
)
returns table (
  id uuid,
  municipality_id uuid,
  title text,
  description text,
  category text,
  type text,
  location text,
  created_at timestamptz,
  expires_at timestamptz,
  author_id uuid,
  status text,
  contact_whatsapp text,
  request_status text,
  request_urgency text,
  request_budget numeric,
  request_preferred_contact text,
  request_preferred_at timestamptz,
  search_rank integer,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with candidates as (
    select
      p.id, p.municipality_id, p.title, p.description, p.category, p.type, p.location,
      p.created_at, p.expires_at, p.author_id, p.status, p.contact_whatsapp,
      p.request_status, p.request_urgency, p.request_budget,
      p.request_preferred_contact, p.request_preferred_at,
      case
        when coalesce(pg_catalog.cardinality(p_search_terms), 0) = 0 then 0
        when public.normalize_search(p.title) like '%' || public.normalize_search(p_search_terms[1]) || '%' then 3
        when public.normalize_search(p.description) like '%' || public.normalize_search(p_search_terms[1]) || '%' then 2
        else 1
      end as relevance
    from public.publications p
    where p.status = 'active'
      and (p.expires_at is null or p.expires_at > pg_catalog.now())
      and (p.type <> 'pedido' or p.request_status in ('open', 'in_progress'))
      and p.municipality_id = p_municipality_id
      and (p_category is null or p.category = p_category)
      and (p_type is null or p.type = p_type)
      and (p_urgency is null or p.request_urgency = p_urgency)
      and (p_created_after is null or p.created_at >= p_created_after)
      and (
        p_location is null or pg_catalog.btrim(p_location) = ''
        or public.normalize_search(p.location) like '%' || public.normalize_search(p_location) || '%'
      )
      and (
        coalesce(pg_catalog.cardinality(p_search_terms), 0) = 0
        or exists (
          select 1
          from pg_catalog.unnest(p_search_terms) as terms(term)
          where pg_catalog.btrim(term) <> ''
            and (
              public.normalize_search(p.title) like '%' || public.normalize_search(term) || '%'
              or public.normalize_search(p.description) like '%' || public.normalize_search(term) || '%'
              or public.normalize_search(p.location) like '%' || public.normalize_search(term) || '%'
              or public.normalize_search(p.category) like '%' || public.normalize_search(term) || '%'
            )
        )
      )
  )
  select
    c.id, c.municipality_id, c.title, c.description, c.category, c.type, c.location,
    c.created_at, c.expires_at, c.author_id, c.status, c.contact_whatsapp,
    c.request_status, c.request_urgency, c.request_budget,
    c.request_preferred_contact, c.request_preferred_at,
    c.relevance, pg_catalog.count(*) over ()
  from candidates c
  order by c.relevance desc, c.created_at desc, c.id
  limit least(greatest(coalesce(p_limit, 24), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.search_publications_v2(text[], text, text, uuid, text, text, timestamptz, integer, integer)
  from public;
grant execute on function public.search_publications_v2(text[], text, text, uuid, text, text, timestamptz, integer, integer)
  to anon, authenticated;

create function public.expire_community_requests()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected integer;
begin
  with expired as (
    update public.publications p
    set request_status = 'expired'
    where p.type = 'pedido'
      and p.status = 'active'
      and p.request_status in ('open', 'in_progress')
      and p.expires_at <= pg_catalog.now()
    returning p.id, p.author_id, p.title
  ),
  recipients as (
    select e.id, e.author_id as recipient_id, e.title
    from expired e
    union
    select e.id, rr.responder_id, e.title
    from expired e
    join public.request_responses rr on rr.request_id = e.id and rr.status = 'active'
  )
  insert into public.notifications (
    recipient_id, notification_type, entity_id, title, message, event_key
  )
  select r.recipient_id, 'request_expired', r.id,
         'Um pedido da comunidade expirou',
         'O pedido "' || r.title || '" não está mais aberto.',
         'request-expired:' || r.id::text
  from recipients r
  on conflict (recipient_id, event_key) do nothing;

  get diagnostics affected = row_count;
  return affected;
end;
$$;

revoke all on function public.expire_community_requests() from public, anon, authenticated;

select cron.schedule(
  'conecta-expire-community-requests',
  '*/15 * * * *',
  $job$select public.expire_community_requests()$job$
);
