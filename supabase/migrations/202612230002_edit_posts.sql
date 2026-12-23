-- Authors can correct their own posts: title, details, place, price and WhatsApp number.
-- The kind and category stay (a different kind of post is a new post), and so do the photos.
--
-- Rules:
--   only the author, signed in with a registered CPF, and only while the post is active
--     (not while it is hidden for review, removed or closed);
--   the same length checks as a new post; a price only on offers that are not donations;
--   at most 10 edits a day per account (SQLSTATE RATE1, like the other limits);
--   edited_at records the last edit, so readers and people who replied can see the post changed.
-- Editing ends a moderator's "keep" on a reported post (trigger publications_end_clearance).

alter table public.publications add column edited_at timestamptz;

create table private.post_edits (
  user_id uuid not null references auth.users(id) on delete cascade,
  edited_at timestamptz not null default now()
);
create index post_edits_user_idx on private.post_edits (user_id, edited_at desc);
alter table private.post_edits enable row level security;
revoke all on private.post_edits from public, anon, authenticated;

create function public.edit_post(
  p_post_id uuid,
  p_title text,
  p_description text,
  p_location text default '',
  p_price numeric default null,
  p_contact_whatsapp text default null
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
      edited_at = pg_catalog.now()
  where id = p_post_id;
end;
$$;
revoke all on function public.edit_post(uuid, text, text, text, numeric, text) from public, anon;
grant execute on function public.edit_post(uuid, text, text, text, numeric, text) to authenticated;

-- Edit records are only needed for a day.
select cron.schedule(
  'conecta-expire-post-edits',
  '23 3 * * *',
  $job$delete from private.post_edits where edited_at < now() - interval '2 days'$job$
);
