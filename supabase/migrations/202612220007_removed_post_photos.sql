-- Deletes the photo files of removed posts. The post-photos bucket is public, so until now
-- a removed post's photos stayed reachable by anyone who had their address.
--
-- Supabase blocks deleting files with SQL (it would orphan them in storage), so files are
-- deleted through the Storage API by a moderator's browser:
--   1. When a post is removed, or deleted (e.g. with its account), its photos are queued in
--      private.photo_deletions and detached from the post.
--   2. Right after removing a post, and whenever /moderar opens, the app asks for the queue
--      (photos_to_delete) and deletes those files. Paths already gone leave the queue.
--
-- The Storage API needs both select and delete permission on a file to delete it. The
-- bucket had no select policy, so even authors could not delete their own files through
-- the API (the app's clean-up after a failed post silently did nothing). Both are added.

create table private.photo_deletions (
  path text primary key,
  queued_at timestamptz not null default now()
);
revoke all on private.photo_deletions from public, anon, authenticated;

-- 1. Queue photos when a post is removed or deleted.
create function private.queue_removed_post_photos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    insert into private.photo_deletions (path)
    select x.path from pg_catalog.unnest(old.photos) as x(path)
    on conflict (path) do nothing;
    return old;
  end if;
  insert into private.photo_deletions (path)
  select x.path from pg_catalog.unnest(new.photos) as x(path)
  on conflict (path) do nothing;
  new.photos := '{}';
  return new;
end;
$$;
revoke all on function private.queue_removed_post_photos() from public, anon, authenticated;

create trigger publications_queue_photos_on_remove
  before update of status on public.publications
  for each row
  when (new.status = 'removed' and old.status is distinct from 'removed'
        and pg_catalog.cardinality(new.photos) > 0)
  execute function private.queue_removed_post_photos();

create trigger publications_queue_photos_on_delete
  after delete on public.publications
  for each row
  when (pg_catalog.cardinality(old.photos) > 0)
  execute function private.queue_removed_post_photos();

-- Posts removed before this migration.
insert into private.photo_deletions (path)
select x.path
from public.publications p, pg_catalog.unnest(p.photos) as x(path)
where p.status = 'removed'
on conflict (path) do nothing;
update public.publications set photos = '{}'
where status = 'removed' and pg_catalog.cardinality(photos) > 0;

-- 2. Who may see and delete which files.
create function public.is_photo_queued_for_deletion(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.photo_deletions d where d.path = p_path);
$$;
revoke all on function public.is_photo_queued_for_deletion(text) from public, anon;
grant execute on function public.is_photo_queued_for_deletion(text) to authenticated;

create policy "Users see their own post photos"
on storage.objects for select to authenticated
using (bucket_id = 'post-photos' and (storage.foldername(name))[1] = (select auth.uid()::text));

create policy "Moderators see photos of removed posts"
on storage.objects for select to authenticated
using (bucket_id = 'post-photos' and (select public.is_moderator()) and public.is_photo_queued_for_deletion(name));

create policy "Moderators delete photos of removed posts"
on storage.objects for delete to authenticated
using (bucket_id = 'post-photos' and (select public.is_moderator()) and public.is_photo_queued_for_deletion(name));

-- 3. The queue, for moderators. Paths whose file is already gone leave the queue first.
create function public.photos_to_delete()
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  paths text[];
begin
  if not public.is_moderator() then
    raise exception 'Only moderators can delete photos' using errcode = '42501';
  end if;
  delete from private.photo_deletions d
  where not exists (
    select 1 from storage.objects o where o.bucket_id = 'post-photos' and o.name = d.path
  );
  select coalesce(pg_catalog.array_agg(q.path), '{}') into paths
  from (select d.path from private.photo_deletions d order by d.queued_at limit 100) q;
  return paths;
end;
$$;
revoke all on function public.photos_to_delete() from public, anon;
grant execute on function public.photos_to_delete() to authenticated;
