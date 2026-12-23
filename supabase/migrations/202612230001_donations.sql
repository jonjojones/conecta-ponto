-- A sixth mural category, "Doações": people offering or asking for donated things
-- (clothes, furniture, food). Before, donations went under "Avisos".
-- Every post check (the table constraint and the post functions) goes through this function.
create or replace function public.is_post_category(p_category text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_category in ('vendas', 'servicos', 'trabalho', 'caronas', 'doacoes', 'avisos'), false);
$$;
