-- Security hardening (from a review of the live database).
-- Safe to run more than once.

-- 1. Profile photos must be your own upload in PIPO's avatars bucket. Before this, a profile could
--    point at any web address, and friends' phones would load it (a way to track who looked).
alter table public.profiles drop constraint if exists profiles_avatar_url_own;
alter table public.profiles add constraint profiles_avatar_url_own check (
  avatar_url is null or (
    char_length(avatar_url) <= 500
    and avatar_url ~ ('^https?://[A-Za-z0-9.:-]+/storage/v1/object/public/avatars/' || id::text || '/[A-Za-z0-9._-]+$')
  )
);

-- 2. Notification links only open pages inside PIPO.
alter table public.notifications drop constraint if exists notifications_link_internal;
alter table public.notifications add constraint notifications_link_internal check (
  link is null or (char_length(link) <= 300 and link ~ '^/([^/\\]|$)')
);

-- 3. Nobody can list everyone's profile photos (that list showed every user's account id).
--    Photos still open from their public link; you can list and manage only your own folder.
drop policy if exists "avatars_public_read" on storage.objects;
drop policy if exists "avatars_select_own" on storage.objects;
create policy "avatars_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "avatars_update_own" on storage.objects;
create policy "avatars_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 4. are_friends(a, b) is only used inside invite_to_goal. Called directly, it let a signed-in
--    person check whether any two other people are friends.
revoke execute on function public.are_friends(uuid, uuid) from public, anon, authenticated;

-- 5. Money functions need a signed-in person. They already showed nothing without one (row level
--    security); now signed-out visitors can't call them at all.
revoke execute on function public.challenge_check_in(uuid, integer, numeric, date) from public, anon;
revoke execute on function public.challenge_undo(uuid) from public, anon;
revoke execute on function public.get_cashflow(date, date, text) from public, anon;
revoke execute on function public.get_category_totals(date, date, text) from public, anon;
revoke execute on function public.get_financial_summary(date) from public, anon;
revoke execute on function public.get_savings_flow(date, date) from public, anon;
revoke execute on function public.receive_income(uuid, date, numeric, text) from public, anon;
grant execute on function public.challenge_check_in(uuid, integer, numeric, date) to authenticated;
grant execute on function public.challenge_undo(uuid) to authenticated;
grant execute on function public.get_cashflow(date, date, text) to authenticated;
grant execute on function public.get_category_totals(date, date, text) to authenticated;
grant execute on function public.get_financial_summary(date) to authenticated;
grant execute on function public.get_savings_flow(date, date) to authenticated;
grant execute on function public.receive_income(uuid, date, numeric, text) to authenticated;

-- 6. Signed-out visitors get no table access at all. Row level security already hid every row;
--    this is a second lock in case a future table forgets it.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;

-- 7. Pin the search path of the remaining trigger functions.
alter function public.set_updated_at() set search_path = public;
alter function public.profiles_lower_username() set search_path = public;
alter function public.protect_goal_amount() set search_path = public;
alter function public.protect_goal_amount_insert() set search_path = public;
alter function public.block_contribution_update() set search_path = public;
alter function public.goal_target_changed() set search_path = public;
