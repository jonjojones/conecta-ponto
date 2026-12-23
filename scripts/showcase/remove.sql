-- Removes every piece of showcase data added by seed.sql. Real posts, accounts and businesses are untouched.
-- Run: supabase db query --remote --yes -f scripts/showcase/remove.sql
begin;
-- The owner's notifications about showcase posts, then the showcase posts (including the two on the
-- owner's account, with their replies), then the fictional accounts, which takes their posts,
-- replies, notifications and businesses with them.
delete from public.notifications where entity_id::text like '5eed1000-%';
delete from public.publications where id::text like '5eed1000-%';
delete from public.businesses where id::text like '5eed2000-%';
delete from auth.users
where id::text like '5eed0000-%' and email like '%@exemplo.invalid' and raw_app_meta_data ->> 'showcase' = 'true';
commit;

select
  (select count(*) from auth.users where raw_app_meta_data ->> 'showcase' = 'true') as accounts_left,
  (select count(*) from public.publications where id::text like '5eed1000-%') as posts_left,
  (select count(*) from public.businesses where id::text like '5eed2000-%') as businesses_left;
