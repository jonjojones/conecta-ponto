-- Stops a small group of accounts from taking a legitimate post off the mural.
--
-- Before: any three open reports hid a post until a moderator looked. Now:
--   * Only reports from established accounts count toward hiding: CPF registered at least
--     7 days ago and no report dismissed by a moderator in the last 90 days. Every report
--     still reaches the moderation queue.
--   * A post a moderator kept cannot be hidden again by reports until its content changes.
--     New reports on it still reach the queue.
--   * Moderators are notified when a post is hidden, and when a post reaches three open
--     reports without being hidden.
--   * Each report records whether a moderator upheld or dismissed it.

-- 1. Report outcomes. Earlier resolved reports are backfilled from what happened to the post.
alter table public.post_reports
  add column outcome text check (outcome in ('upheld', 'dismissed'));
update public.post_reports r
set outcome = case when p.status = 'removed' then 'upheld' else 'dismissed' end
from public.publications p
where p.id = r.post_id and r.resolved_at is not null;
alter table public.post_reports
  add constraint post_reports_outcome_resolved check ((outcome is null) = (resolved_at is null));
create index post_reports_dismissed_idx on public.post_reports (reporter_id, resolved_at desc)
  where outcome = 'dismissed';

-- 2. Posts a moderator kept. Private, so the mural API does not expose moderation history.
create table private.post_clearances (
  post_id uuid primary key references public.publications(id) on delete cascade,
  cleared_at timestamptz not null default now()
);
revoke all on private.post_clearances from public, anon, authenticated;

-- Editing what readers see ends the protection: the moderator kept the old version.
create function private.end_post_clearance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.post_clearances where post_id = new.id;
  return null;
end;
$$;
revoke all on function private.end_post_clearance() from public, anon, authenticated;
create trigger publications_end_clearance
  after update of title, description, category, location, price, photos, contact_whatsapp
  on public.publications
  for each row
  when (old.title is distinct from new.title
     or old.description is distinct from new.description
     or old.category is distinct from new.category
     or old.location is distinct from new.location
     or old.price is distinct from new.price
     or old.photos is distinct from new.photos
     or old.contact_whatsapp is distinct from new.contact_whatsapp)
  execute function private.end_post_clearance();

-- 3. Whose reports count toward hiding a post.
create function private.report_counts(p_reporter uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
      select 1 from private.user_cpf c
      where c.user_id = p_reporter and c.registered_at <= pg_catalog.now() - interval '7 days')
    and not exists (
      select 1 from public.post_reports r
      where r.reporter_id = p_reporter and r.outcome = 'dismissed'
        and r.resolved_at > pg_catalog.now() - interval '90 days');
$$;
revoke all on function private.report_counts(uuid) from public, anon, authenticated;

-- 4. New notification type for moderators.
alter table public.notifications drop constraint notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check
  check (notification_type in (
    'request_response', 'request_status', 'request_expired',
    'post_expiring', 'post_hidden', 'post_restored', 'post_removed',
    'moderation_needed'
  ));

create function private.notify_moderators(p_post_id uuid, p_title text, p_message text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (recipient_id, notification_type, entity_id, title, message, event_key)
  select m.user_id, 'moderation_needed', p_post_id, p_title, pg_catalog.left(p_message, 300),
         'moderation:' || p_post_id::text || ':' || pg_catalog.to_char(pg_catalog.now(), 'YYYYMMDDHH24MISSUS')
  from private.moderators m
  on conflict (recipient_id, event_key) do nothing;
$$;
revoke all on function private.notify_moderators(uuid, text, text) from public, anon, authenticated;

-- 5. Reporting.
create or replace function public.report_post(p_post_id uuid, p_reason text, p_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  post_author uuid;
  post_title text;
  inserted integer;
  open_reports integer;
  counting_reports integer;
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
  get diagnostics inserted = row_count;
  if inserted = 0 then
    return;
  end if;

  select count(*), count(*) filter (where private.report_counts(r.reporter_id))
  into open_reports, counting_reports
  from public.post_reports r
  where r.post_id = p_post_id and r.resolved_at is null;

  if counting_reports >= 3
     and not exists (select 1 from private.post_clearances c where c.post_id = p_post_id) then
    update public.publications set status = 'pending' where id = p_post_id;
    insert into public.notifications (recipient_id, notification_type, entity_id, title, message, event_key)
    values (post_author, 'post_hidden', p_post_id,
            'Sua publicação está em revisão',
            'Algumas pessoas denunciaram "' || post_title || '". Ela saiu do mural até a administração revisar.',
            'post-hidden:' || p_post_id::text || ':' || pg_catalog.to_char(pg_catalog.now(), 'YYYYMMDDHH24MISS'))
    on conflict (recipient_id, event_key) do nothing;
    perform private.notify_moderators(p_post_id, 'Publicação fora do mural',
      '"' || post_title || '" saiu do mural depois de denúncias. Revise em Revisar denúncias.');
  elsif open_reports = 3 then
    perform private.notify_moderators(p_post_id, 'Publicação com 3 denúncias',
      '"' || post_title || '" tem 3 denúncias e continua no mural. Revise em Revisar denúncias.');
  end if;
end;
$$;

-- 6. The queue also says how many open reports count toward hiding, and whether a
--    moderator already kept the post.
drop function public.moderation_queue();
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
  counting_reports integer,
  cleared boolean,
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
         (count(r.reporter_id) filter (where private.report_counts(r.reporter_id)))::integer,
         exists (select 1 from private.post_clearances c where c.post_id = p.id),
         coalesce(array_agg(r.reason order by r.created_at) filter (where r.reporter_id is not null), '{}'),
         coalesce(array_agg(r.note order by r.created_at) filter (where r.note <> ''), '{}')
  from public.publications p
  left join public.post_reports r on r.post_id = p.id and r.resolved_at is null
  where p.status = 'pending' or r.reporter_id is not null
  group by p.id
  order by (p.status = 'pending') desc, count(r.reporter_id) desc, p.created_at desc
  limit 100;
end;
$$;
revoke all on function public.moderation_queue() from public, anon;
grant execute on function public.moderation_queue() to authenticated;

-- 7. Moderating records the outcome of each open report; keeping a post protects it.
create or replace function public.moderate_post(p_post_id uuid, p_action text)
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

  update public.post_reports
  set resolved_at = pg_catalog.now(),
      outcome = case when p_action = 'remove' then 'upheld' else 'dismissed' end
  where post_id = p_post_id and resolved_at is null;

  if p_action = 'remove' then
    update public.publications set status = 'removed' where id = p_post_id;
    insert into public.notifications (recipient_id, notification_type, entity_id, title, message, event_key)
    values (post_author, 'post_removed', p_post_id,
            'Sua publicação foi removida',
            'A publicação "' || post_title || '" foi removida por não seguir as regras do mural.',
            'post-removed:' || p_post_id::text)
    on conflict (recipient_id, event_key) do nothing;
    return;
  end if;

  insert into private.post_clearances (post_id) values (p_post_id)
  on conflict (post_id) do update set cleared_at = excluded.cleared_at;

  if post_status = 'pending' then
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
