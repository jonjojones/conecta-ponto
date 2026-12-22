-- 1. General publications are published immediately instead of waiting for approval.
--    Clients cannot write the status column, so the default decides it.

alter table public.publications alter column status set default 'active';

drop policy "Users submit their own publications" on public.publications;
create policy "Users publish their own publications" on public.publications for insert to authenticated
  with check (
    author_id = auth.uid() and created_at <= now() and expires_at is null and status = 'active'
  );

-- Publications already waiting for approval had no way to be reviewed in the app;
-- publish them under the same rule as new ones.
update public.publications set status = 'active' where status = 'pending';

-- 2. A valid, unique CPF is required before publishing, responding to requests or rating.
--    Only a keyed SHA-256 of the 11 digits is stored. The key lives in the private schema,
--    so a copy of the CPF table alone cannot be matched to CPFs; someone holding the whole
--    database could still test all possible CPFs against it.

create function public.is_valid_cpf(p_cpf text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  digits text;
  total integer;
  check_digit integer;
begin
  if p_cpf is null or p_cpf !~ '^\s*[0-9]{3}\.?[0-9]{3}\.?[0-9]{3}-?[0-9]{2}\s*$' then
    return false;
  end if;
  digits := pg_catalog.regexp_replace(p_cpf, '[^0-9]', '', 'g');
  if digits ~ '^([0-9])\1{10}$' then
    return false;
  end if;
  for check_position in 10..11 loop
    total := 0;
    for digit_index in 1..check_position - 1 loop
      total := total + pg_catalog.substr(digits, digit_index, 1)::integer * (check_position + 1 - digit_index);
    end loop;
    check_digit := (total * 10) % 11 % 10;
    if check_digit <> pg_catalog.substr(digits, check_position, 1)::integer then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

revoke all on function public.is_valid_cpf(text) from public;
grant execute on function public.is_valid_cpf(text) to anon, authenticated;

create table private.cpf_hash_key (
  id boolean primary key default true check (id),
  key bytea not null check (pg_catalog.length(key) = 32)
);
alter table private.cpf_hash_key enable row level security;
revoke all on private.cpf_hash_key from public, anon, authenticated;
insert into private.cpf_hash_key (key)
values (pg_catalog.decode(
  pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '')
    || pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''),
  'hex'
));

create table private.user_cpf (
  user_id uuid primary key references auth.users(id) on delete cascade,
  cpf_hash bytea not null unique,
  registered_at timestamptz not null default now()
);
alter table private.user_cpf enable row level security;
revoke all on private.user_cpf from public, anon, authenticated;

create function private.cpf_hash(p_digits text)
returns bytea
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.sha256(k.key || pg_catalog.convert_to(p_digits, 'UTF8'))
  from private.cpf_hash_key k;
$$;
revoke all on function private.cpf_hash(text) from public, anon, authenticated;

-- Error codes for the app: CPF01 = CPF required, CPF02 = account already has a CPF,
-- CPF03 = CPF belongs to another account, 22023 = invalid CPF.
create function public.register_cpf(p_cpf text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not public.is_valid_cpf(p_cpf) then
    raise exception 'CPF is invalid' using errcode = '22023';
  end if;
  if exists (select 1 from private.user_cpf c where c.user_id = auth.uid()) then
    raise exception 'This account already has a registered CPF' using errcode = 'CPF02';
  end if;
  begin
    insert into private.user_cpf (user_id, cpf_hash)
    values (auth.uid(), private.cpf_hash(pg_catalog.regexp_replace(p_cpf, '[^0-9]', '', 'g')));
  exception when unique_violation then
    raise exception 'This CPF is already registered to another account' using errcode = 'CPF03';
  end;
end;
$$;
revoke all on function public.register_cpf(text) from public, anon;
grant execute on function public.register_cpf(text) to authenticated;

create function public.has_registered_cpf()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (select 1 from private.user_cpf c where c.user_id = auth.uid());
$$;
revoke all on function public.has_registered_cpf() from public, anon;
grant execute on function public.has_registered_cpf() to authenticated;

-- Runs inside the database functions too (they insert on the user's behalf), so every
-- path is covered. Requests without a signed-in user, such as SQL editor or cron work,
-- are not affected. Named to fire before the other insert triggers on publications.
create function private.check_registered_cpf()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null
     and not exists (select 1 from private.user_cpf c where c.user_id = auth.uid()) then
    raise exception 'A registered CPF is required for this action' using errcode = 'CPF01';
  end if;
  return new;
end;
$$;
revoke all on function private.check_registered_cpf() from public, anon, authenticated;

create trigger check_registered_cpf before insert on public.publications
  for each row execute function private.check_registered_cpf();
create trigger check_registered_cpf before insert on public.request_responses
  for each row execute function private.check_registered_cpf();
create trigger check_registered_cpf before insert or update on public.publication_ratings
  for each row execute function private.check_registered_cpf();
