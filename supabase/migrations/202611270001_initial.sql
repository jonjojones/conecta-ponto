create extension if not exists pgcrypto;

create table public.municipalities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  state char(2) not null,
  slug text not null unique
);

insert into public.municipalities (id, name, state, slug)
values ('c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a', 'Ponto Chique', 'MG', 'ponto-chique');

create table public.publications (
  id uuid primary key default gen_random_uuid(),
  municipality_id uuid not null default 'c5b8c5e7-383b-4db4-b3f6-a6bc54ee165a' references public.municipalities(id),
  author_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 5 and 100),
  description text not null check (char_length(btrim(description)) between 20 and 2000),
  category text not null check (category in ('comercio', 'servicos', 'produtores', 'caronas', 'empregos', 'classificados', 'eventos', 'comunidade', 'avisos')),
  type text not null check (type in ('oferta', 'pedido', 'anuncio')),
  location text not null default '' check (char_length(location) <= 100),
  status text not null default 'pending' check (status in ('pending', 'active', 'archived', 'removed')),
  created_at timestamptz not null default now(),
  expires_at timestamptz
);
create index publications_public_idx on public.publications (municipality_id, created_at desc) where status = 'active';
create index publications_category_idx on public.publications (category, created_at desc) where status = 'active';

create table public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  publication_id uuid not null references public.publications(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, publication_id)
);

alter table public.municipalities enable row level security;
alter table public.publications enable row level security;
alter table public.favorites enable row level security;

create policy "Municipalities are public" on public.municipalities for select to anon, authenticated using (true);
create policy "Active unexpired publications are public" on public.publications for select to anon, authenticated
  using (status = 'active' and (expires_at is null or expires_at > now()));
create policy "Users submit their own pending publications" on public.publications for insert to authenticated
  with check (author_id = auth.uid() and status = 'pending' and created_at <= now() and expires_at is null);
create policy "Users view their own favorites" on public.favorites for select to authenticated using (user_id = auth.uid());
create policy "Users save public publications" on public.favorites for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.publications where id = publication_id));
create policy "Users remove their own favorites" on public.favorites for delete to authenticated using (user_id = auth.uid());

revoke all on public.municipalities, public.publications, public.favorites from public, anon, authenticated;
grant select on public.municipalities, public.publications to anon, authenticated;
grant insert (author_id, title, description, category, type, location) on public.publications to authenticated;
grant select, insert, delete on public.favorites to authenticated;
