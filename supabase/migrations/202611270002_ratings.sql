create table public.publication_ratings (
  publication_id uuid not null references public.publications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  primary key (publication_id, user_id)
);

alter table public.publication_ratings enable row level security;
revoke all on public.publication_ratings from public, anon, authenticated;
grant select, delete on public.publication_ratings to authenticated;
grant insert (publication_id, user_id, stars) on public.publication_ratings to authenticated;
grant update (stars) on public.publication_ratings to authenticated;

create policy "Users read their own ratings" on public.publication_ratings for select to authenticated
  using (user_id = auth.uid());
create policy "Users rate other people's public offers" on public.publication_ratings for insert to authenticated
  with check (
    user_id = auth.uid() and exists (
      select 1 from public.publications p
      where p.id = publication_id and p.author_id <> auth.uid()
        and p.category in ('comercio', 'servicos') and p.type = 'oferta'
        and p.status = 'active' and (p.expires_at is null or p.expires_at > now())
    )
  );
create policy "Users update their own ratings on public offers" on public.publication_ratings for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid() and exists (
      select 1 from public.publications p
      where p.id = publication_id and p.author_id <> auth.uid()
        and p.category in ('comercio', 'servicos') and p.type = 'oferta'
        and p.status = 'active' and (p.expires_at is null or p.expires_at > now())
    )
  );
create policy "Users delete their own ratings" on public.publication_ratings for delete to authenticated
  using (user_id = auth.uid());

create function public.save_publication_rating(target_id uuid, rating smallint)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.publication_ratings (publication_id, user_id, stars)
  values (target_id, auth.uid(), rating)
  on conflict (publication_id, user_id) do update set stars = excluded.stars;
$$;
revoke all on function public.save_publication_rating(uuid, smallint) from public, anon;
grant execute on function public.save_publication_rating(uuid, smallint) to authenticated;

-- This owner-executed view exposes only aggregates for currently public offers.
create view public.publication_rating_summaries as
select p.id, p.title, p.description, p.category, p.type, p.location, p.created_at, p.author_id,
       count(r.stars)::integer as rating_count,
       coalesce(sum(r.stars), 0)::integer as rating_total,
       (coalesce(sum(r.stars), 0) + 15.0) / (count(r.stars) + 5.0) as rank_score
from public.publications p
left join public.publication_ratings r on r.publication_id = p.id
where p.status = 'active' and (p.expires_at is null or p.expires_at > now())
  and p.category in ('comercio', 'servicos') and p.type = 'oferta'
group by p.id;
revoke all on public.publication_rating_summaries from public, anon, authenticated;
grant select on public.publication_rating_summaries to anon, authenticated;
