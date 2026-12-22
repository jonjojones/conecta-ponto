-- Simplified bulletin board ("mural"): five categories, optional price on offers,
-- in-app replies on every kind of post, authors can close their own posts, and a
-- newest-first feed. Ratings are no longer used by the app; their tables are kept.

-- 1. Five categories. Existing posts are mapped onto them.
alter table public.publications drop constraint publications_category_check;
alter table public.publications drop constraint publications_contact_whatsapp_check;

update public.publications
set category = case
  when category in ('comercio', 'produtos', 'produtores', 'promocoes', 'classificados') then 'vendas'
  when category in ('servicos', 'saude') then 'servicos'
  when category = 'empregos' then 'trabalho'
  when category in ('caronas', 'transporte') then 'caronas'
  else 'avisos'
end
where category not in ('vendas', 'servicos', 'trabalho', 'caronas', 'avisos');

create function public.is_post_category(p_category text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_category in ('vendas', 'servicos', 'trabalho', 'caronas', 'avisos'), false);
$$;
revoke all on function public.is_post_category(text) from public;
grant execute on function public.is_post_category(text) to anon, authenticated;

alter table public.publications
  add constraint publications_category_check check (public.is_post_category(category));
alter table public.publications
  add constraint publications_contact_whatsapp_check check (
    contact_whatsapp is null or contact_whatsapp ~ '^55[0-9]{10,11}$'
  );

-- 2. Optional price on offers and sales (requests keep their own budget field).
alter table public.publications
  add column price numeric(10, 2)
  check (price is null or (type <> 'pedido' and price >= 0 and price <> 'NaN'::numeric));
grant insert (price) on public.publications to authenticated;

-- 3. Request functions validated the old category list; they now use the new one.
create or replace function public.create_community_request_v2(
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
  if not public.is_post_category(p_category) then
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

create or replace function public.update_community_request(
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
  if p_title is null or p_description is null
     or p_municipality_id is null or p_urgency is null
     or p_preferred_contact is null or p_expiration_days is null
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_title, ''))) not between 5 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_description, ''))) not between 20 and 2000
     or not public.is_post_category(p_category)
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

-- 4. Replies work on every active post, not only on requests.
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
  post_author uuid;
  post_type text;
  post_request_status text;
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

  select p.author_id, p.type, p.request_status
  into post_author, post_type, post_request_status
  from public.publications p
  where p.id = p_request_id
    and p.status = 'active'
    and (p.expires_at is null or p.expires_at > pg_catalog.now())
  for update;

  if not found or (post_type = 'pedido' and post_request_status not in ('open', 'in_progress')) then
    raise exception 'Post is not open for replies' using errcode = '22023';
  end if;
  if post_author = auth.uid() then
    raise exception 'Authors cannot reply to their own post' using errcode = '42501';
  end if;

  insert into public.request_responses (request_id, responder_id, message, contact_whatsapp)
  values (p_request_id, auth.uid(), pg_catalog.btrim(p_message), p_contact_whatsapp)
  returning id into response_id;

  return response_id;
end;
$$;

drop policy "Request participants can read responses" on public.request_responses;
create policy "Post participants can read replies"
on public.request_responses for select to authenticated
using (
  responder_id = auth.uid()
  or exists (
    select 1 from public.publications p
    where p.id = request_id and p.author_id = auth.uid()
  )
);

create or replace function public.get_request_response_count(p_request_id uuid)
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
    and p.status = 'active'
    and (p.expires_at is null or p.expires_at > pg_catalog.now());
$$;

create or replace function public.notify_community_response()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  post_author uuid;
  post_title text;
  post_type text;
begin
  select p.author_id, p.title, p.type
  into post_author, post_title, post_type
  from public.publications p
  where p.id = new.request_id;

  insert into public.notifications (
    recipient_id, notification_type, entity_id, title, message, event_key
  )
  values (
    post_author, 'request_response', new.request_id,
    case when post_type = 'pedido' then 'Alguém pode ajudar com seu pedido'
         else 'Alguém respondeu à sua publicação' end,
    'Você recebeu uma resposta para "' || post_title || '".',
    'request-response:' || new.id::text
  )
  on conflict (recipient_id, event_key) do nothing;

  return new;
end;
$$;

-- 5. Authors close their own posts ("Já resolvi" / "Encerrar"). Closed posts leave the
--    mural; their author can still open them.
create function public.close_post(p_post_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  update public.publications
  set status = 'archived',
      request_status = case when type = 'pedido' then 'resolved' else request_status end
  where id = p_post_id
    and author_id = auth.uid()
    and status = 'active';
  if not found then
    raise exception 'Post not found, already closed, or not owned by the current user' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.close_post(uuid) from public, anon;
grant execute on function public.close_post(uuid) to authenticated;

-- 6. The mural: newest first, optional category and accent-insensitive search terms.
create function public.mural_posts(
  p_search_terms text[] default '{}',
  p_category text default null,
  p_municipality_id uuid default 'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a',
  p_offset integer default 0,
  p_limit integer default 20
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
  price numeric,
  request_status text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.id, p.title, p.description, p.category, p.type, p.location, p.created_at,
         p.author_id, p.contact_whatsapp, p.price, p.request_status
  from public.publications p
  where p.status = 'active'
    and (p.expires_at is null or p.expires_at > pg_catalog.now())
    and (p.type <> 'pedido' or p.request_status in ('open', 'in_progress'))
    and p.municipality_id = p_municipality_id
    and (p_category is null or p.category = p_category)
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
          )
      )
    )
  order by p.created_at desc, p.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;
revoke all on function public.mural_posts(text[], text, uuid, integer, integer) from public;
grant execute on function public.mural_posts(text[], text, uuid, integer, integer) to anon, authenticated;
