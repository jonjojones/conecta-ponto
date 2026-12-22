-- Per-account limits over a rolling 24 hours, enforced in the database so they also apply to
-- anyone calling the API directly. Work without a signed-in user (SQL editor, cron) is not
-- limited. Exceeding a limit raises SQLSTATE RATE1; the hint says which limit.
--
--   posts            5   (publications, any path: direct insert or request function)
--   replies         30   (request_responses)
--   reports         10   (report_post)
--   photo uploads   20   (storage bucket post-photos)
--   CPF attempts     5   (register_cpf, successful or not)

create index if not exists publications_author_created_idx on public.publications (author_id, created_at desc);
create index if not exists request_responses_responder_created_idx on public.request_responses (responder_id, created_at desc);
create index if not exists post_reports_reporter_created_idx on public.post_reports (reporter_id, created_at desc);

-- Serializes one account's writes of one kind, so two requests at once cannot both slip
-- under a limit. The lock is released at the end of the transaction.
create function private.lock_rate_limit(p_action text)
returns void
language sql
set search_path = ''
as $$
  select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_action || ':' || auth.uid()::text, 0));
$$;
revoke all on function private.lock_rate_limit(text) from public, anon, authenticated;

-- 1. Posts.
create function private.limit_post_rate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  perform private.lock_rate_limit('post');
  if (select count(*) from public.publications p
      where p.author_id = auth.uid() and p.created_at > pg_catalog.now() - interval '24 hours') >= 5 then
    raise exception 'Post limit reached' using errcode = 'RATE1', hint = 'posts: 5 per 24 hours';
  end if;
  return new;
end;
$$;
revoke all on function private.limit_post_rate() from public, anon, authenticated;
create trigger limit_post_rate before insert on public.publications
  for each row execute function private.limit_post_rate();

-- 2. Replies.
create function private.limit_reply_rate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  perform private.lock_rate_limit('reply');
  if (select count(*) from public.request_responses r
      where r.responder_id = auth.uid() and r.created_at > pg_catalog.now() - interval '24 hours') >= 30 then
    raise exception 'Reply limit reached' using errcode = 'RATE1', hint = 'replies: 30 per 24 hours';
  end if;
  return new;
end;
$$;
revoke all on function private.limit_reply_rate() from public, anon, authenticated;
create trigger limit_reply_rate before insert on public.request_responses
  for each row execute function private.limit_reply_rate();

-- 3. Reports: report_post inserts through this table, so a trigger covers it. A repeated
--    report on the same post inserts nothing and is not counted.
create function private.limit_report_rate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  perform private.lock_rate_limit('report');
  -- Insert triggers fire before the duplicate check, so skip repeats here: they insert nothing.
  if exists (select 1 from public.post_reports r where r.post_id = new.post_id and r.reporter_id = new.reporter_id) then
    return new;
  end if;
  if (select count(*) from public.post_reports r
      where r.reporter_id = auth.uid() and r.created_at > pg_catalog.now() - interval '24 hours') >= 10 then
    raise exception 'Report limit reached' using errcode = 'RATE1', hint = 'reports: 10 per 24 hours';
  end if;
  return new;
end;
$$;
revoke all on function private.limit_report_rate() from public, anon, authenticated;
create trigger limit_report_rate before insert on public.post_reports
  for each row execute function private.limit_report_rate();

-- 4. Photo uploads: checked by the Storage insert policy. Storage answers a refused upload
--    with a generic error, so the app cannot tell this limit apart from other failures.
create function public.can_upload_post_photo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and (select count(*) from storage.objects o
         where o.bucket_id = 'post-photos'
           and (storage.foldername(o.name))[1] = auth.uid()::text
           and o.created_at > pg_catalog.now() - interval '24 hours') < 20;
$$;
revoke all on function public.can_upload_post_photo() from public, anon;
grant execute on function public.can_upload_post_photo() to authenticated;

drop policy "Verified users upload post photos to their own folder" on storage.objects;
create policy "Verified users upload post photos to their own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'post-photos'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
  and (select public.has_registered_cpf())
  and (select public.can_upload_post_photo())
);

-- 5. CPF registration. Failed attempts must be counted too, and an error would roll back the
--    record of the attempt, so register_cpf now returns a status instead of raising:
--    'registered', 'already_registered', 'taken', 'invalid' or 'too_many_attempts'.
--    This slows down guessing whether a CPF is already used by someone else.
create table private.cpf_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index cpf_attempts_user_idx on private.cpf_attempts (user_id, attempted_at desc);
alter table private.cpf_attempts enable row level security;
revoke all on private.cpf_attempts from public, anon, authenticated;

drop function public.register_cpf(text);
create function public.register_cpf(p_cpf text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if exists (select 1 from private.user_cpf c where c.user_id = auth.uid()) then
    return 'already_registered';
  end if;
  perform private.lock_rate_limit('cpf');
  if (select count(*) from private.cpf_attempts a
      where a.user_id = auth.uid() and a.attempted_at > pg_catalog.now() - interval '24 hours') >= 5 then
    return 'too_many_attempts';
  end if;
  insert into private.cpf_attempts (user_id) values (auth.uid());
  if not public.is_valid_cpf(p_cpf) then
    return 'invalid';
  end if;
  begin
    insert into private.user_cpf (user_id, cpf_hash)
    values (auth.uid(), private.cpf_hash(pg_catalog.regexp_replace(p_cpf, '[^0-9]', '', 'g')));
  exception when unique_violation then
    return 'taken';
  end;
  return 'registered';
end;
$$;
revoke all on function public.register_cpf(text) from public, anon;
grant execute on function public.register_cpf(text) to authenticated;

-- Attempt records are only needed for a day.
select cron.schedule(
  'conecta-expire-cpf-attempts',
  '17 3 * * *',
  $job$delete from private.cpf_attempts where attempted_at < now() - interval '2 days'$job$
);
