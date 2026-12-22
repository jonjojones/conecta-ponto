-- Businesses on the /mapa sketch, added by their owners.
--
-- An owner with a confirmed CPF fills a form and taps the map where the business is. It waits
-- for a moderator ("pending"); approved businesses appear on the map for everyone. Editing an
-- approved business sends it back for review, so a checked pin cannot quietly become another.
-- Owners can remove their own; moderators can reject a submission or take a business off.
-- At most 3 businesses per account (not counting removed or rejected ones), and at most 3
-- submissions a day.

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  municipality_id uuid not null references public.municipalities(id),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  category text not null check (category in ('mercado', 'comida', 'loja', 'servicos', 'beleza', 'saude', 'outro')),
  description text not null default '' check (char_length(description) <= 300),
  address text not null check (char_length(btrim(address)) between 3 and 120),
  hours text not null default '' check (char_length(hours) <= 120),
  phone text check (phone ~ '^55[0-9]{10,11}$'),
  phone_is_whatsapp boolean not null default false,
  -- The area the map draws: a pin outside it could not be shown.
  lat double precision not null check (lat between -16.6390 and -16.6258),
  lon double precision not null check (lon between -45.0762 and -45.0555),
  status text not null default 'pending' check (status in ('pending', 'active', 'rejected', 'removed')),
  review_note text not null default '' check (char_length(review_note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index businesses_active_idx on public.businesses (municipality_id) where status = 'active';
create index businesses_owner_idx on public.businesses (owner_id, created_at desc);

alter table public.businesses enable row level security;
revoke all on public.businesses from public, anon, authenticated;
grant select on public.businesses to anon, authenticated;
create policy "Approved businesses are public" on public.businesses
  for select to anon, authenticated using (status = 'active');
create policy "Owners see their own businesses" on public.businesses
  for select to authenticated using (owner_id = (select auth.uid()));

-- New notification types for owners.
alter table public.notifications drop constraint notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check
  check (notification_type in (
    'request_response', 'request_status', 'request_expired',
    'post_expiring', 'post_hidden', 'post_restored', 'post_removed',
    'moderation_needed', 'business_approved', 'business_rejected'
  ));

create function private.notify_moderators_business(p_business_id uuid, p_title text, p_message text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (recipient_id, notification_type, entity_id, title, message, event_key)
  select m.user_id, 'moderation_needed', null, p_title, pg_catalog.left(p_message, 300),
         'business:' || p_business_id::text || ':' || pg_catalog.to_char(pg_catalog.now(), 'YYYYMMDDHH24MISSUS')
  from private.moderators m
  on conflict (recipient_id, event_key) do nothing;
$$;
revoke all on function private.notify_moderators_business(uuid, text, text) from public, anon, authenticated;

-- Create (p_id null) or edit (p_id of one of the caller's businesses). Returns the id.
create function public.save_business(
  p_id uuid,
  p_name text,
  p_category text,
  p_description text,
  p_address text,
  p_hours text,
  p_phone text,
  p_phone_is_whatsapp boolean,
  p_lat double precision,
  p_lon double precision
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved_id uuid;
  municipality uuid := 'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a';
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not public.has_registered_cpf() then
    raise exception 'A registered CPF is required for this action' using errcode = 'CPF01';
  end if;
  if p_name is null or pg_catalog.char_length(pg_catalog.btrim(p_name)) not between 2 and 80
     or p_category is null or p_category not in ('mercado', 'comida', 'loja', 'servicos', 'beleza', 'saude', 'outro')
     or pg_catalog.char_length(coalesce(p_description, '')) > 300
     or p_address is null or pg_catalog.char_length(pg_catalog.btrim(p_address)) not between 3 and 120
     or pg_catalog.char_length(coalesce(p_hours, '')) > 120
     or (p_phone is not null and p_phone !~ '^55[0-9]{10,11}$')
     or p_lat is null or p_lon is null
     or p_lat not between -16.6390 and -16.6258 or p_lon not between -45.0762 and -45.0555 then
    raise exception 'Business details are invalid' using errcode = '22023';
  end if;

  perform private.lock_rate_limit('business');
  if p_id is null then
    if (select count(*) from public.businesses b
        where b.owner_id = auth.uid() and b.status in ('pending', 'active')) >= 3 then
      raise exception 'Business limit reached' using errcode = 'RATE1', hint = 'businesses: 3 per account';
    end if;
    if (select count(*) from public.businesses b
        where b.owner_id = auth.uid() and b.created_at > pg_catalog.now() - interval '24 hours') >= 3 then
      raise exception 'Business limit reached' using errcode = 'RATE1', hint = 'businesses: 3 per 24 hours';
    end if;
    insert into public.businesses (owner_id, municipality_id, name, category, description, address, hours, phone, phone_is_whatsapp, lat, lon)
    values (auth.uid(), municipality, pg_catalog.btrim(p_name), p_category, pg_catalog.btrim(coalesce(p_description, '')),
            pg_catalog.btrim(p_address), pg_catalog.btrim(coalesce(p_hours, '')), p_phone,
            coalesce(p_phone_is_whatsapp, false) and p_phone is not null, p_lat, p_lon)
    returning id into saved_id;
    perform private.notify_moderators_business(saved_id, 'Comércio para conferir',
      '"' || pg_catalog.btrim(p_name) || '" pediu para entrar no mapa. Confira em Revisar denúncias.');
  else
    update public.businesses
    set name = pg_catalog.btrim(p_name), category = p_category, description = pg_catalog.btrim(coalesce(p_description, '')),
        address = pg_catalog.btrim(p_address), hours = pg_catalog.btrim(coalesce(p_hours, '')), phone = p_phone,
        phone_is_whatsapp = coalesce(p_phone_is_whatsapp, false) and p_phone is not null,
        lat = p_lat, lon = p_lon, status = 'pending', review_note = '', updated_at = pg_catalog.now()
    where id = p_id and owner_id = auth.uid() and status in ('pending', 'active', 'rejected')
    returning id into saved_id;
    if saved_id is null then
      raise exception 'Business not found or not owned by the current user' using errcode = '42501';
    end if;
    perform private.notify_moderators_business(saved_id, 'Comércio para conferir',
      '"' || pg_catalog.btrim(p_name) || '" foi alterado e precisa ser conferido de novo.');
  end if;
  return saved_id;
end;
$$;
revoke all on function public.save_business(uuid, text, text, text, text, text, text, boolean, double precision, double precision) from public, anon;
grant execute on function public.save_business(uuid, text, text, text, text, text, text, boolean, double precision, double precision) to authenticated;

create function public.remove_my_business(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  update public.businesses set status = 'removed', updated_at = pg_catalog.now()
  where id = p_id and owner_id = auth.uid() and status <> 'removed';
  if not found then
    raise exception 'Business not found or not owned by the current user' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.remove_my_business(uuid) from public, anon;
grant execute on function public.remove_my_business(uuid) to authenticated;

-- Submissions waiting for a moderator, oldest first.
create function public.business_queue()
returns setof public.businesses
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_moderator() then
    raise exception 'Only moderators can review businesses' using errcode = '42501';
  end if;
  return query select * from public.businesses b where b.status = 'pending' order by b.updated_at limit 100;
end;
$$;
revoke all on function public.business_queue() from public, anon;
grant execute on function public.business_queue() to authenticated;

-- 'approve' puts a pending business on the map; 'reject' turns a pending one down (the owner
-- can fix it and send it again); 'remove' takes an approved one off. The owner is told.
create function public.moderate_business(p_id uuid, p_action text, p_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  business record;
begin
  if not public.is_moderator() then
    raise exception 'Only moderators can review businesses' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('approve', 'reject', 'remove')
     or pg_catalog.char_length(coalesce(p_note, '')) > 200 then
    raise exception 'Action is invalid' using errcode = '22023';
  end if;
  select * into business from public.businesses b where b.id = p_id for update;
  if not found
     or (p_action in ('approve', 'reject') and business.status <> 'pending')
     or (p_action = 'remove' and business.status <> 'active') then
    raise exception 'Business cannot be moderated' using errcode = '22023';
  end if;

  update public.businesses
  set status = case p_action when 'approve' then 'active' when 'reject' then 'rejected' else 'removed' end,
      review_note = pg_catalog.btrim(coalesce(p_note, '')), reviewed_at = pg_catalog.now()
  where id = p_id;

  insert into public.notifications (recipient_id, notification_type, entity_id, title, message, event_key)
  values (business.owner_id,
          case when p_action = 'approve' then 'business_approved' else 'business_rejected' end,
          null,
          case p_action when 'approve' then 'Seu comércio está no mapa' when 'reject' then 'Seu comércio não entrou no mapa' else 'Seu comércio saiu do mapa' end,
          pg_catalog.left(case p_action
            when 'approve' then '"' || business.name || '" já aparece no mapa da cidade.'
            when 'reject' then '"' || business.name || '" não foi aprovado.' || case when pg_catalog.btrim(coalesce(p_note, '')) <> '' then ' Motivo: ' || pg_catalog.btrim(p_note) else '' end || ' Você pode corrigir em Meus e mandar de novo.'
            else '"' || business.name || '" foi tirado do mapa pela administração.' || case when pg_catalog.btrim(coalesce(p_note, '')) <> '' then ' Motivo: ' || pg_catalog.btrim(p_note) else '' end
          end, 300),
          'business-' || p_action || ':' || p_id::text || ':' || pg_catalog.to_char(pg_catalog.now(), 'YYYYMMDDHH24MISS'))
  on conflict (recipient_id, event_key) do nothing;
end;
$$;
revoke all on function public.moderate_business(uuid, text, text) from public, anon;
grant execute on function public.moderate_business(uuid, text, text) to authenticated;
