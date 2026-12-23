-- Rides: carona posts carry a destination, a date and a number of seats (offered, or needed in a
-- request). The Caronas filter lists upcoming trips soonest first and can be narrowed to one
-- destination. A trip leaves the mural at the end of its day, and its author is not asked to
-- renew it.
--
--   ride_destination  2 to 60 letters, e.g. "Pirapora"
--   ride_date         from today to 120 days ahead (Brasília time), when set by a signed-in user
--   ride_seats        1 to 8
-- Only carona posts may have them. Older carona posts without them keep working.

alter table public.publications
  add column ride_date date,
  add column ride_destination text check (ride_destination is null or pg_catalog.char_length(ride_destination) between 2 and 60),
  add column ride_seats smallint check (ride_seats is null or ride_seats between 1 and 8),
  add constraint publications_ride_only_caronas check (
    category = 'caronas' or (ride_date is null and ride_destination is null and ride_seats is null)
  );
grant insert (ride_date, ride_destination, ride_seats) on public.publications to authenticated;

create index publications_rides_idx on public.publications (ride_date)
  where category = 'caronas' and status = 'active';

-- Brasília time decides what "today" is for a trip.
create function private.today_in_brazil()
returns date
language sql
stable
set search_path = ''
as $$
  select (pg_catalog.now() at time zone 'America/Sao_Paulo')::date;
$$;
revoke all on function private.today_in_brazil() from public, anon, authenticated;

-- Tidies the destination (trimmed, first letter capital), checks the date when a person sets it, and makes the post leave the
-- mural when the trip's day ends. Named to run after set_post_expiry, which gives 30 days.
create function private.prepare_ride()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- "pirapora" is saved as "Pirapora", so the same town reads the same everywhere.
  new.ride_destination := nullif(pg_catalog.btrim(new.ride_destination), '');
  new.ride_destination := pg_catalog.upper(pg_catalog.left(new.ride_destination, 1)) || pg_catalog.substr(new.ride_destination, 2);
  if new.ride_date is not null
     and auth.uid() is not null
     and (tg_op = 'INSERT' or new.ride_date is distinct from old.ride_date)
     and new.ride_date not between private.today_in_brazil() and private.today_in_brazil() + 120 then
    raise exception 'The trip date must be between today and 120 days from now' using errcode = '22023';
  end if;
  -- A trip stays on the mural until its day ends, however far ahead (at most 120 days) and
  -- however often it is renewed or its date is moved.
  if new.ride_date is not null then
    new.expires_at := (new.ride_date + 1)::timestamp at time zone 'America/Sao_Paulo';
  end if;
  return new;
end;
$$;
revoke all on function private.prepare_ride() from public, anon, authenticated;
create trigger set_ride_expiry
  before insert or update of ride_date, ride_destination, expires_at on public.publications
  for each row execute function private.prepare_ride();

-- Requests are created by create_community_request_v2, which has no ride fields; the app adds
-- them right after, with this. Only the author, only on a new carona post that has none yet.
create function public.set_post_ride(p_post_id uuid, p_date date, p_destination text, p_seats integer default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  post public.publications;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select * into post from public.publications p where p.id = p_post_id for update;
  if not found or post.author_id <> auth.uid() then
    raise exception 'Post not found or not owned by the current user' using errcode = '42501';
  end if;
  if post.category <> 'caronas' or post.status <> 'active'
     or post.ride_date is not null or post.ride_destination is not null
     or post.created_at < pg_catalog.now() - interval '10 minutes' then
    raise exception 'Trip details can only be added to a new carona post' using errcode = '22023';
  end if;
  if p_date is null or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_destination, ''))) < 2 then
    raise exception 'A trip needs a date and a destination' using errcode = '22023';
  end if;
  update public.publications
  set ride_date = p_date, ride_destination = p_destination, ride_seats = p_seats
  where id = p_post_id;
end;
$$;
revoke all on function public.set_post_ride(uuid, date, text, integer) from public, anon;
grant execute on function public.set_post_ride(uuid, date, text, integer) to authenticated;

-- Editing a carona post also edits its trip (and a carona post must keep a date and destination).
drop function public.edit_post(uuid, text, text, text, numeric, text);
create function public.edit_post(
  p_post_id uuid,
  p_title text,
  p_description text,
  p_location text default '',
  p_price numeric default null,
  p_contact_whatsapp text default null,
  p_ride_date date default null,
  p_ride_destination text default null,
  p_ride_seats integer default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  post public.publications;
  v_title text := pg_catalog.btrim(coalesce(p_title, ''));
  v_description text := pg_catalog.btrim(coalesce(p_description, ''));
  v_place text := pg_catalog.btrim(coalesce(p_location, ''));
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not exists (select 1 from private.user_cpf c where c.user_id = auth.uid()) then
    raise exception 'A registered CPF is required for this action' using errcode = 'CPF01';
  end if;

  select * into post from public.publications p where p.id = p_post_id for update;
  if not found or post.author_id <> auth.uid() then
    raise exception 'Post not found or not owned by the current user' using errcode = '42501';
  end if;
  if post.status <> 'active' or (post.expires_at is not null and post.expires_at <= pg_catalog.now())
     or (post.type = 'pedido' and post.request_status not in ('open', 'in_progress')) then
    raise exception 'Only posts that are on the mural can be edited' using errcode = '22023';
  end if;

  if pg_catalog.char_length(v_title) not between 5 and 100
     or pg_catalog.char_length(v_description) not between 20 and 2000
     or pg_catalog.char_length(v_place) > 100 then
    raise exception 'Title, details or place have the wrong length' using errcode = '22023';
  end if;
  if p_price is not null and (post.type <> 'oferta' or post.category = 'doacoes' or p_price < 0 or p_price = 'NaN'::numeric) then
    raise exception 'A price is only allowed on offers that are not donations' using errcode = '22023';
  end if;
  if p_contact_whatsapp is not null and p_contact_whatsapp !~ '^55[0-9]{10,11}$' then
    raise exception 'WhatsApp number is invalid' using errcode = '22023';
  end if;
  if post.category = 'caronas' then
    if p_ride_date is null or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_ride_destination, ''))) < 2 then
      raise exception 'A trip needs a date and a destination' using errcode = '22023';
    end if;
  elsif p_ride_date is not null or p_ride_destination is not null or p_ride_seats is not null then
    raise exception 'Only carona posts have trip details' using errcode = '22023';
  end if;

  perform private.lock_rate_limit('edit');
  if (select count(*) from private.post_edits e
      where e.user_id = auth.uid() and e.edited_at > pg_catalog.now() - interval '24 hours') >= 10 then
    raise exception 'Too many edits today' using errcode = 'RATE1', hint = 'edits';
  end if;
  insert into private.post_edits (user_id) values (auth.uid());

  update public.publications
  set title = v_title,
      description = v_description,
      location = v_place,
      price = p_price,
      contact_whatsapp = p_contact_whatsapp,
      ride_date = p_ride_date,
      ride_destination = p_ride_destination,
      ride_seats = p_ride_seats,
      edited_at = pg_catalog.now()
  where id = p_post_id;
end;
$$;
revoke all on function public.edit_post(uuid, text, text, text, numeric, text, date, text, integer) from public, anon;
grant execute on function public.edit_post(uuid, text, text, text, numeric, text, date, text, integer) to authenticated;

-- The mural feed: trip fields, a destination filter, and in Caronas the soonest trips first.
drop function public.mural_posts(text[], text, uuid, integer, integer);
create function public.mural_posts(
  p_search_terms text[] default '{}',
  p_category text default null,
  p_municipality_id uuid default 'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a',
  p_offset integer default 0,
  p_limit integer default 20,
  p_ride_destination text default null
)
returns table (
  id uuid,
  title text,
  description text,
  category text,
  type text,
  location text,
  created_at timestamptz,
  expires_at timestamptz,
  author_id uuid,
  contact_whatsapp text,
  price numeric,
  request_status text,
  photos text[],
  ride_date date,
  ride_destination text,
  ride_seats smallint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.id, p.title, p.description, p.category, p.type, p.location, p.created_at, p.expires_at,
         p.author_id, p.contact_whatsapp, p.price, p.request_status, p.photos,
         p.ride_date, p.ride_destination, p.ride_seats
  from public.publications p
  where p.status = 'active'
    and (p.expires_at is null or p.expires_at > pg_catalog.now())
    and (p.type <> 'pedido' or p.request_status in ('open', 'in_progress'))
    and p.municipality_id = p_municipality_id
    and (p_category is null or p.category = p_category)
    and (
      p_ride_destination is null
      or public.normalize_search(p.ride_destination) = public.normalize_search(pg_catalog.btrim(p_ride_destination))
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
            or public.normalize_search(coalesce(p.ride_destination, '')) like '%' || public.normalize_search(term) || '%'
          )
      )
    )
  order by (case when p_category = 'caronas' then p.ride_date end) asc nulls last, p.created_at desc, p.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;
revoke all on function public.mural_posts(text[], text, uuid, integer, integer, text) from public;
grant execute on function public.mural_posts(text[], text, uuid, integer, integer, text) to anon, authenticated;

-- Destinations of upcoming trips, most frequent first: the chips of the Caronas filter.
create function public.ride_destinations(p_municipality_id uuid default 'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a')
returns table (destination text, rides bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select pg_catalog.mode() within group (order by p.ride_destination), pg_catalog.count(*)
  from public.publications p
  where p.status = 'active'
    and p.category = 'caronas'
    and p.ride_destination is not null
    and (p.expires_at is null or p.expires_at > pg_catalog.now())
    and (p.type <> 'pedido' or p.request_status in ('open', 'in_progress'))
    and p.municipality_id = p_municipality_id
  group by public.normalize_search(p.ride_destination)
  order by 2 desc, 1
  limit 8;
$$;
revoke all on function public.ride_destinations(uuid) from public;
grant execute on function public.ride_destinations(uuid) to anon, authenticated;

-- A trip ends on its date: its author is not asked to renew it.
create or replace function public.remind_expiring_posts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected integer;
begin
  insert into public.notifications (recipient_id, notification_type, entity_id, title, message, event_key)
  select p.author_id, 'post_expiring', p.id,
         'Sua publicação sai do mural em breve',
         'A publicação "' || p.title || '" sai do mural em até 3 dias. Abra para deixar mais 30 dias.',
         'post-expiring:' || p.id::text || ':' || pg_catalog.to_char(p.expires_at, 'YYYYMMDD')
  from public.publications p
  where p.status = 'active'
    and p.ride_date is null
    and p.expires_at > pg_catalog.now()
    and p.expires_at <= pg_catalog.now() + pg_catalog.make_interval(days => 3)
    and (p.type <> 'pedido' or p.request_status in ('open', 'in_progress'))
  on conflict (recipient_id, event_key) do nothing;
  get diagnostics affected = row_count;
  return affected;
end;
$$;
