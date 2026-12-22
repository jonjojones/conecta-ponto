-- Photos on posts, a 30-day life for every post (with renewal and a reminder), and
-- reports from verified neighbours that hide a post for review after three of them.

-- 0. New notification types.
alter table public.notifications drop constraint notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check
  check (notification_type in (
    'request_response', 'request_status', 'request_expired',
    'post_expiring', 'post_hidden', 'post_restored', 'post_removed'
  ));

-- 1. Every post stays 30 days on the mural. Requests already got their expiry from
--    create_community_request_v2; offers and notices now get one here.
create function private.set_post_expiry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.type <> 'pedido' then
    new.expires_at := pg_catalog.now() + pg_catalog.make_interval(days => 30);
  end if;
  return new;
end;
$$;
revoke all on function private.set_post_expiry() from public, anon, authenticated;
create trigger set_post_expiry before insert on public.publications
  for each row execute function private.set_post_expiry();

-- The insert policy required expires_at to be null; the trigger above now sets it.
-- Clients still cannot write expires_at: it has no insert grant.
drop policy "Users publish their own publications" on public.publications;
create policy "Users publish their own publications" on public.publications for insert to authenticated
  with check (author_id = auth.uid() and created_at <= now() and status = 'active');

-- Posts already on the mural get at least two more weeks before they expire.
update public.publications
set expires_at = greatest(created_at + interval '30 days', now() + interval '14 days')
where type <> 'pedido' and expires_at is null and status in ('active', 'pending');

-- The author keeps a post up for 30 more days. An expired request opens again.
create function public.renew_post(p_post_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_expiry timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  update public.publications p
  set expires_at = pg_catalog.now() + pg_catalog.make_interval(days => 30),
      request_status = case when p.type = 'pedido' and p.request_status = 'expired' then 'open' else p.request_status end
  where p.id = p_post_id
    and p.author_id = auth.uid()
    and p.status = 'active'
    and (p.type <> 'pedido' or p.request_status in ('open', 'in_progress', 'expired'))
  returning p.expires_at into new_expiry;
  if not found then
    raise exception 'Post not found, closed, or not owned by the current user' using errcode = '42501';
  end if;
  return new_expiry;
end;
$$;
revoke all on function public.renew_post(uuid) from public, anon;
grant execute on function public.renew_post(uuid) to authenticated;

-- Three days before a post leaves the mural, its author is told and can renew it.
-- The key includes the expiry date, so a renewed post is reminded again next time.
create function public.remind_expiring_posts()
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
    and p.expires_at > pg_catalog.now()
    and p.expires_at <= pg_catalog.now() + pg_catalog.make_interval(days => 3)
    and (p.type <> 'pedido' or p.request_status in ('open', 'in_progress'))
  on conflict (recipient_id, event_key) do nothing;
  get diagnostics affected = row_count;
  return affected;
end;
$$;
revoke all on function public.remind_expiring_posts() from public, anon, authenticated;

select cron.schedule(
  'conecta-remind-expiring-posts',
  '7 * * * *',
  $job$select public.remind_expiring_posts()$job$
);

-- 2. Up to three photos per post, in a public Storage bucket. The app shrinks them to
--    1280 px JPEG before upload, which also drops the camera's location data.
--    Files live under "<author id>/<uuid>.jpg", so only their author can add or delete them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-photos', 'post-photos', true, 1048576, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "Verified users upload post photos to their own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'post-photos'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
  and (select public.has_registered_cpf())
);

create policy "Users delete their own post photos"
on storage.objects for delete to authenticated
using (bucket_id = 'post-photos' and (storage.foldername(name))[1] = (select auth.uid()::text));

create function public.are_valid_photo_paths(p_author uuid, p_paths text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_author is not null
    and p_paths is not null
    and pg_catalog.cardinality(p_paths) <= 3
    and (select count(distinct x.path) from pg_catalog.unnest(p_paths) as x(path)) = pg_catalog.cardinality(p_paths)
    and not exists (
      select 1 from pg_catalog.unnest(p_paths) as x(path)
      where x.path is null
         or x.path !~ ('^' || p_author::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|webp)$')
    );
$$;
revoke all on function public.are_valid_photo_paths(uuid, text[]) from public;
grant execute on function public.are_valid_photo_paths(uuid, text[]) to anon, authenticated;

alter table public.publications
  add column photos text[] not null default '{}'
  constraint publications_photos_check check (public.are_valid_photo_paths(author_id, photos));

-- Photos are attached after the post exists, so requests (created by a function) and
-- offers work the same way. Every path must already be uploaded.
create function public.set_post_photos(p_post_id uuid, p_paths text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not public.are_valid_photo_paths(auth.uid(), coalesce(p_paths, '{}')) then
    raise exception 'Photo paths are invalid' using errcode = '22023';
  end if;
  if exists (
    select 1 from pg_catalog.unnest(p_paths) as x(path)
    where not exists (
      select 1 from storage.objects o where o.bucket_id = 'post-photos' and o.name = x.path
    )
  ) then
    raise exception 'A photo was not uploaded' using errcode = '22023';
  end if;
  update public.publications
  set photos = coalesce(p_paths, '{}')
  where id = p_post_id and author_id = auth.uid() and status = 'active';
  if not found then
    raise exception 'Post not found, closed, or not owned by the current user' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.set_post_photos(uuid, text[]) from public, anon;
grant execute on function public.set_post_photos(uuid, text[]) to authenticated;

-- 3. Reports. Only people with a confirmed CPF can report, once per post. Three open
--    reports from different people hide the post ("pending") until a moderator looks.
--    Nobody but moderators sees reports, and they see reasons, not who reported.
create table public.post_reports (
  post_id uuid not null references public.publications(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (reason in ('golpe', 'ofensivo', 'proibido', 'repetido', 'outro')),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  primary key (post_id, reporter_id)
);
create index post_reports_open_idx on public.post_reports (post_id) where resolved_at is null;
alter table public.post_reports enable row level security;
revoke all on public.post_reports from public, anon, authenticated;

create table private.moderators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
revoke all on private.moderators from public, anon, authenticated;

create function public.is_moderator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (select 1 from private.moderators m where m.user_id = auth.uid());
$$;
revoke all on function public.is_moderator() from public, anon;
grant execute on function public.is_moderator() to authenticated;

create function public.report_post(p_post_id uuid, p_reason text, p_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  post_author uuid;
  post_title text;
  open_reports integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not public.has_registered_cpf() then
    raise exception 'A registered CPF is required for this action' using errcode = 'CPF01';
  end if;
  if p_reason is null or p_reason not in ('golpe', 'ofensivo', 'proibido', 'repetido', 'outro')
     or pg_catalog.char_length(coalesce(p_note, '')) > 300 then
    raise exception 'Report is invalid' using errcode = '22023';
  end if;

  select p.author_id, p.title into post_author, post_title
  from public.publications p
  where p.id = p_post_id
    and p.status = 'active'
    and (p.expires_at is null or p.expires_at > pg_catalog.now())
  for update;
  if not found then
    raise exception 'Post is not on the mural' using errcode = '22023';
  end if;
  if post_author = auth.uid() then
    raise exception 'Authors cannot report their own post' using errcode = '42501';
  end if;

  insert into public.post_reports (post_id, reporter_id, reason, note)
  values (p_post_id, auth.uid(), p_reason, pg_catalog.btrim(coalesce(p_note, '')))
  on conflict (post_id, reporter_id) do nothing;

  select count(*) into open_reports
  from public.post_reports r
  where r.post_id = p_post_id and r.resolved_at is null;

  if open_reports >= 3 then
    update public.publications set status = 'pending' where id = p_post_id;
    insert into public.notifications (recipient_id, notification_type, entity_id, title, message, event_key)
    values (post_author, 'post_hidden', p_post_id,
            'Sua publicação está em revisão',
            'Algumas pessoas denunciaram "' || post_title || '". Ela saiu do mural até a administração revisar.',
            'post-hidden:' || p_post_id::text || ':' || pg_catalog.to_char(pg_catalog.now(), 'YYYYMMDDHH24MISS'))
    on conflict (recipient_id, event_key) do nothing;
  end if;
end;
$$;
revoke all on function public.report_post(uuid, text, text) from public, anon;
grant execute on function public.report_post(uuid, text, text) to authenticated;

-- Posts with open reports or waiting for review, most reported first.
create function public.moderation_queue()
returns table (
  id uuid,
  title text,
  description text,
  category text,
  type text,
  location text,
  status text,
  created_at timestamptz,
  photos text[],
  contact_whatsapp text,
  report_count integer,
  reasons text[],
  notes text[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_moderator() then
    raise exception 'Only moderators can see reports' using errcode = '42501';
  end if;
  return query
  select p.id, p.title, p.description, p.category, p.type, p.location, p.status, p.created_at,
         p.photos, p.contact_whatsapp,
         count(r.reporter_id)::integer,
         coalesce(array_agg(r.reason order by r.created_at) filter (where r.reporter_id is not null), '{}'),
         coalesce(array_agg(r.note order by r.created_at) filter (where r.note <> ''), '{}')
  from public.publications p
  left join public.post_reports r on r.post_id = p.id and r.resolved_at is null
  where p.status = 'pending' or r.reporter_id is not null
  group by p.id
  order by count(r.reporter_id) desc, p.created_at desc
  limit 100;
end;
$$;
revoke all on function public.moderation_queue() from public, anon;
grant execute on function public.moderation_queue() to authenticated;

-- 'keep' puts the post back on the mural; 'remove' takes it down for good. Either way
-- its open reports are closed and its author is told.
create function public.moderate_post(p_post_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  post_author uuid;
  post_title text;
  post_status text;
begin
  if not public.is_moderator() then
    raise exception 'Only moderators can moderate posts' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('keep', 'remove') then
    raise exception 'Action is invalid' using errcode = '22023';
  end if;

  select p.author_id, p.title, p.status into post_author, post_title, post_status
  from public.publications p where p.id = p_post_id for update;
  if not found or post_status not in ('active', 'pending') then
    raise exception 'Post cannot be moderated' using errcode = '22023';
  end if;

  update public.post_reports set resolved_at = pg_catalog.now()
  where post_id = p_post_id and resolved_at is null;

  if p_action = 'remove' then
    update public.publications set status = 'removed' where id = p_post_id;
    insert into public.notifications (recipient_id, notification_type, entity_id, title, message, event_key)
    values (post_author, 'post_removed', p_post_id,
            'Sua publicação foi removida',
            'A publicação "' || post_title || '" foi removida por não seguir as regras do mural.',
            'post-removed:' || p_post_id::text)
    on conflict (recipient_id, event_key) do nothing;
  elsif post_status = 'pending' then
    update public.publications set status = 'active' where id = p_post_id;
    insert into public.notifications (recipient_id, notification_type, entity_id, title, message, event_key)
    values (post_author, 'post_restored', p_post_id,
            'Sua publicação voltou ao mural',
            'A administração revisou "' || post_title || '" e ela voltou ao mural.',
            'post-restored:' || p_post_id::text || ':' || pg_catalog.to_char(pg_catalog.now(), 'YYYYMMDDHH24MISS'))
    on conflict (recipient_id, event_key) do nothing;
  end if;
end;
$$;
revoke all on function public.moderate_post(uuid, text) from public, anon;
grant execute on function public.moderate_post(uuid, text) to authenticated;

-- 4. The mural now also returns photos and when each post leaves it.
drop function public.mural_posts(text[], text, uuid, integer, integer);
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
  expires_at timestamptz,
  author_id uuid,
  contact_whatsapp text,
  price numeric,
  request_status text,
  photos text[]
)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.id, p.title, p.description, p.category, p.type, p.location, p.created_at, p.expires_at,
         p.author_id, p.contact_whatsapp, p.price, p.request_status, p.photos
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
