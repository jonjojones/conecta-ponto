alter table public.publications
  drop constraint publications_category_check;

alter table public.publications
  add constraint publications_category_check check (category in (
    'comercio', 'servicos', 'produtos', 'produtores', 'promocoes',
    'caronas', 'empregos', 'classificados', 'eventos', 'comunidade', 'avisos'
  ));

alter table public.publications
  add column request_status text,
  add column request_urgency text,
  add column request_budget numeric(10, 2),
  add column request_preferred_contact text;

update public.publications
set request_status = 'open',
    request_urgency = 'normal',
    request_preferred_contact = 'responses'
where type = 'pedido';

alter table public.publications
  add constraint publications_request_fields_check check (
    (
      type = 'pedido'
      and request_status in ('open', 'in_progress', 'resolved', 'cancelled')
      and request_urgency in ('normal', 'urgent')
      and (
        request_budget is null
        or (request_budget >= 0 and request_budget <> 'NaN'::numeric)
      )
      and request_preferred_contact in ('responses', 'whatsapp')
    )
    or (
      type <> 'pedido'
      and request_status is null
      and request_urgency is null
      and request_budget is null
      and request_preferred_contact is null
    )
  );

create policy "Authors can view their own publications"
on public.publications for select to authenticated
using (author_id = auth.uid());

create index publications_open_requests_idx
  on public.publications (created_at desc)
  where type = 'pedido' and status = 'active' and request_status in ('open', 'in_progress');

-- 202611270003 declared this check inline on the column, but because it also
-- references category and type, PostgreSQL named it publications_check.
alter table public.publications
  drop constraint if exists publications_check,
  drop constraint if exists publications_contact_whatsapp_check;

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
              'caronas', 'empregos', 'classificados', 'eventos', 'comunidade', 'avisos'
            )
          )
        )
      and contact_whatsapp ~ '^55[0-9]{10,11}$'
    )
  );

create function public.prepare_community_request()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.type = 'pedido' then
    new.request_status := coalesce(new.request_status, 'open');
    new.request_urgency := coalesce(new.request_urgency, 'normal');
    new.request_preferred_contact := coalesce(new.request_preferred_contact, 'responses');
  elsif new.request_status is not null
     or new.request_urgency is not null
     or new.request_budget is not null
     or new.request_preferred_contact is not null then
    raise exception 'Request fields are only available for requests';
  end if;
  return new;
end;
$$;

revoke all on function public.prepare_community_request() from public, anon, authenticated;

create trigger prepare_community_request
before insert or update on public.publications
for each row execute function public.prepare_community_request();

create table public.request_responses (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.publications(id) on delete cascade,
  responder_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 10 and 1000),
  contact_whatsapp text check (
    contact_whatsapp is null or contact_whatsapp ~ '^55[0-9]{10,11}$'
  ),
  created_at timestamptz not null default now(),
  unique (request_id, responder_id)
);
create index request_responses_feed_idx on public.request_responses (request_id, created_at);

alter table public.request_responses enable row level security;
revoke all on public.request_responses from public, anon, authenticated;
grant select (id, request_id, message, contact_whatsapp, created_at)
  on public.request_responses to anon, authenticated;

create policy "Public can read responses to active requests"
on public.request_responses for select to anon, authenticated
using (
  exists (
    select 1
    from public.publications p
    where p.id = request_id
      and p.type = 'pedido'
      and p.status = 'active'
      and (p.expires_at is null or p.expires_at > now())
  )
);

create function public.create_community_request(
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
    'caronas', 'empregos', 'classificados', 'eventos', 'comunidade', 'avisos'
  ) then
    raise exception 'Request category is invalid' using errcode = '22023';
  end if;
  if p_urgency is null or p_urgency not in ('normal', 'urgent')
     or p_preferred_contact is null or p_preferred_contact not in ('responses', 'whatsapp')
     or (p_budget is not null and (p_budget < 0 or p_budget = 'NaN'::numeric))
     or pg_catalog.char_length(coalesce(p_location, '')) > 100 then
    raise exception 'Request details are invalid' using errcode = '22023';
  end if;
  if p_contact_whatsapp is not null and p_contact_whatsapp !~ '^55[0-9]{10,11}$' then
    raise exception 'WhatsApp number is invalid' using errcode = '22023';
  end if;
  if p_preferred_contact = 'whatsapp' and p_contact_whatsapp is null then
    raise exception 'WhatsApp contact is required for this preference' using errcode = '22023';
  end if;

  insert into public.publications (
    author_id, title, description, category, type, location, status, expires_at,
    contact_whatsapp, request_status, request_urgency, request_budget, request_preferred_contact
  )
  values (
    auth.uid(), pg_catalog.btrim(p_title), pg_catalog.btrim(p_description), p_category,
    'pedido', coalesce(pg_catalog.btrim(p_location), ''), 'active',
    pg_catalog.now() + interval '30 days', p_contact_whatsapp,
    'open', p_urgency, p_budget, p_preferred_contact
  )
  returning id into created_id;

  return created_id;
end;
$$;

revoke all on function public.create_community_request(text, text, text, text, text, numeric, text, text)
  from public, anon;
grant execute on function public.create_community_request(text, text, text, text, text, numeric, text, text)
  to authenticated;

create function public.create_community_request_response(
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
  request_state text;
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
  into request_author, request_state
  from public.publications p
  where p.id = p_request_id
    and p.type = 'pedido'
    and p.status = 'active'
    and (p.expires_at is null or p.expires_at > pg_catalog.now())
  for update;

  if not found or request_state not in ('open', 'in_progress') then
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

revoke all on function public.create_community_request_response(uuid, text, text) from public, anon;
grant execute on function public.create_community_request_response(uuid, text, text) to authenticated;

create function public.set_community_request_status(
  p_request_id uuid,
  p_status text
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
  if p_status is null or p_status not in ('open', 'in_progress', 'resolved', 'cancelled') then
    raise exception 'Request status is invalid' using errcode = '22023';
  end if;

  update public.publications
  set request_status = p_status,
      expires_at = case
        when p_status in ('open', 'in_progress') and expires_at <= pg_catalog.now()
          then pg_catalog.now() + interval '30 days'
        else expires_at
      end
  where id = p_request_id
    and author_id = auth.uid()
    and type = 'pedido'
    and status = 'active';

  if not found then
    raise exception 'Request not found or not owned by the current user' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.set_community_request_status(uuid, text) from public, anon;
grant execute on function public.set_community_request_status(uuid, text) to authenticated;

create function public.normalize_search(p_value text)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select pg_catalog.translate(
    pg_catalog.lower(p_value),
    'áàãâäåéèêëíìîïóòõôöúùûüç',
    'aaaaaaeeeeiiiiooooouuuuc'
  );
$$;

revoke all on function public.normalize_search(text) from public, anon, authenticated;
grant execute on function public.normalize_search(text) to anon, authenticated;

create function public.search_publications(
  p_search_terms text[] default '{}',
  p_category text default null,
  p_type text default null,
  p_offset integer default 0,
  p_limit integer default 24
)
returns table (
  id uuid,
  title text,
  description text,
  category text,
  type text,
  location text,
  created_at timestamptz,
  author_id uuid,
  contact_whatsapp text,
  request_status text,
  request_urgency text,
  request_budget numeric,
  request_preferred_contact text,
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
      p.id, p.title, p.description, p.category, p.type, p.location,
      p.created_at, p.author_id, p.contact_whatsapp, p.request_status,
      p.request_urgency, p.request_budget, p.request_preferred_contact,
      case
        when coalesce(pg_catalog.cardinality(p_search_terms), 0) = 0 then 0
        when pg_catalog.strpos(
          public.normalize_search(p.title),
          public.normalize_search(p_search_terms[1])
        ) > 0 then 3
        when pg_catalog.strpos(
          public.normalize_search(p.description),
          public.normalize_search(p_search_terms[1])
        ) > 0 then 2
        else 1
      end as relevance
    from public.publications p
    where p.status = 'active'
      and (p.expires_at is null or p.expires_at > pg_catalog.now())
      and (p.type <> 'pedido' or p.request_status in ('open', 'in_progress'))
      and (p_category is null or p.category = p_category)
      and (p_type is null or p.type = p_type)
      and (
        coalesce(pg_catalog.cardinality(p_search_terms), 0) = 0
        or exists (
          select 1
          from pg_catalog.unnest(p_search_terms) as terms(term)
          where pg_catalog.btrim(term) <> ''
            and pg_catalog.strpos(
              public.normalize_search(pg_catalog.concat_ws(
                ' ', p.title, p.description, p.category, p.location
              )),
              public.normalize_search(term)
            ) > 0
        )
      )
  )
  select
    c.id, c.title, c.description, c.category, c.type, c.location,
    c.created_at, c.author_id, c.contact_whatsapp, c.request_status,
    c.request_urgency, c.request_budget, c.request_preferred_contact,
    c.relevance, pg_catalog.count(*) over ()
  from candidates c
  order by c.relevance desc, c.created_at desc, c.id
  limit least(greatest(coalesce(p_limit, 24), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.search_publications(text[], text, text, integer, integer) from public;
grant execute on function public.search_publications(text[], text, text, integer, integer) to anon, authenticated;
