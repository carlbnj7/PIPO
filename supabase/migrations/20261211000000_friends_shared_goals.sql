-- =============================================================================
-- PIPO: friends and shared Ipon goals
--
--   * profiles get a unique @username (auto-generated, editable) and a
--     "discoverable" switch that controls whether others can find you by name.
--   * friendships: request -> accept. Written only through RPCs.
--   * goal_members: the goal owner invites friends; once they accept, every
--     member can see the goal and add to it ("add to ipon").
--
-- Privacy rules (enforced here, not in the app):
--   * Other people's profiles are never readable directly. The RPCs return
--     only name, @username and photo.
--   * A shared goal exposes only that goal and its contributions to its
--     members. Balances, transactions, budgets and every other goal stay
--     owner-only.
--   * Each contribution belongs to the person who made it and counts toward
--     their own balance and savings. A member can withdraw only up to what
--     they put in.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Usernames + discoverability
-- -----------------------------------------------------------------------------
create or replace function private.generate_username(p_name text)
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  base text;
  candidate text;
  tries int := 0;
begin
  base := translate(lower(coalesce(p_name, '')), 'áàâäãåéèêëíìîïóòôöõúùûüñç', 'aaaaaaeeeeiiiiooooouuuunc');
  base := left(regexp_replace(base, '[^a-z0-9]', '', 'g'), 14);
  if char_length(base) < 3 then
    base := 'ipon' || base;
  end if;
  loop
    candidate := base || lpad(floor(random() * 10000)::int::text, 4, '0');
    exit when not exists (select 1 from public.profiles where username = candidate);
    tries := tries + 1;
    if tries > 20 then
      candidate := left(base, 12) || substr(md5(random()::text), 1, 6);
      exit;
    end if;
  end loop;
  return candidate;
end;
$$;
revoke execute on function private.generate_username(text) from public, anon, authenticated;

alter table public.profiles
  add column if not exists username text,
  add column if not exists discoverable boolean not null default true;

update public.profiles set username = private.generate_username(full_name) where username is null;

alter table public.profiles
  alter column username set not null,
  add constraint profiles_username_format check (username ~ '^[a-z0-9_.]{3,20}$');
create unique index if not exists profiles_username_key on public.profiles (username);
create index if not exists profiles_full_name_lower_idx on public.profiles (lower(full_name));

-- Fill in a username for every new profile (sign-up trigger or app insert).
create or replace function public.profiles_set_username()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.username is null or new.username = '' then
    new.username := private.generate_username(new.full_name);
  else
    new.username := lower(new.username);
  end if;
  return new;
end;
$$;
revoke execute on function public.profiles_set_username() from public, anon, authenticated;
create trigger profiles_username_default
  before insert on public.profiles
  for each row execute function public.profiles_set_username();

create or replace function public.profiles_lower_username()
returns trigger
language plpgsql
as $$
begin
  new.username := lower(trim(new.username));
  return new;
end;
$$;
create trigger profiles_username_lower
  before update of username on public.profiles
  for each row execute function public.profiles_lower_username();

-- -----------------------------------------------------------------------------
-- Notification types for the social features
-- -----------------------------------------------------------------------------
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'budget_warning', 'budget_exceeded', 'bill_due', 'goal_milestone',
  'goal_completed', 'challenge_completed', 'challenge_milestone',
  'monthly_summary', 'system',
  'friend_request', 'friend_accepted', 'goal_invite', 'goal_activity'));

create or replace function public.push_notification(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_link text,
  p_dedupe_key text
) returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  prefs public.user_preferences;
begin
  select * into prefs from public.user_preferences where user_id = p_user_id;
  if found then
    if p_type in ('budget_warning', 'budget_exceeded') and not prefs.notify_budget then return; end if;
    if p_type = 'bill_due' and not prefs.notify_bills then return; end if;
    if p_type in ('goal_milestone', 'goal_completed', 'goal_activity') and not prefs.notify_goals then return; end if;
    if p_type in ('challenge_completed', 'challenge_milestone') and not prefs.notify_challenges then return; end if;
    if p_type = 'monthly_summary' and not prefs.notify_summary then return; end if;
  end if;

  insert into public.notifications (user_id, type, title, body, link, dedupe_key)
  values (p_user_id, p_type, p_title, p_body, p_link, p_dedupe_key)
  on conflict (user_id, dedupe_key) do nothing;
end;
$$;

-- -----------------------------------------------------------------------------
-- friendships
-- -----------------------------------------------------------------------------
create table public.friendships (
  id            uuid primary key default gen_random_uuid(),
  requester_id  uuid not null references auth.users (id) on delete cascade,
  addressee_id  uuid not null references auth.users (id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz,
  check (requester_id <> addressee_id)
);
create unique index friendships_pair_key
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_addressee_idx on public.friendships (addressee_id, status);
create index friendships_requester_idx on public.friendships (requester_id, status);

alter table public.friendships enable row level security;
create policy "friendships_select_own" on public.friendships
  for select to authenticated
  using (requester_id = (select auth.uid()) or addressee_id = (select auth.uid()));
-- No insert/update/delete policies: changes go through the RPCs below.
revoke insert, update, delete, truncate on public.friendships from anon, authenticated;

create or replace function public.are_friends(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.friendships
     where status = 'accepted'
       and least(requester_id, addressee_id) = least(p_a, p_b)
       and greatest(requester_id, addressee_id) = greatest(p_a, p_b))
$$;

-- -----------------------------------------------------------------------------
-- goal_members (the owner is savings_goals.user_id and is not listed here)
-- -----------------------------------------------------------------------------
create table public.goal_members (
  goal_id     uuid not null references public.savings_goals (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  invited_by  uuid references auth.users (id) on delete set null,
  status      text not null default 'invited' check (status in ('invited', 'accepted')),
  created_at  timestamptz not null default now(),
  joined_at   timestamptz,
  primary key (goal_id, user_id)
);
create index goal_members_user_idx on public.goal_members (user_id, status);

create or replace function public.is_goal_owner(p_goal_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.savings_goals where id = p_goal_id and user_id = auth.uid())
$$;

-- Owner or accepted member.
create or replace function public.is_goal_participant(p_goal_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.savings_goals where id = p_goal_id and user_id = auth.uid())
      or exists (select 1 from public.goal_members
                  where goal_id = p_goal_id and user_id = auth.uid() and status = 'accepted')
$$;

alter table public.goal_members enable row level security;
create policy "goal_members_select" on public.goal_members
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_goal_owner(goal_id));
revoke insert, update, delete, truncate on public.goal_members from anon, authenticated;

-- Members can read the shared goal (but only the owner can edit, archive or delete it:
-- the existing update/delete policies stay owner-only).
create policy "savings_goals_select_shared" on public.savings_goals
  for select to authenticated
  using (public.is_goal_participant(id));

-- Contributions: everyone in the goal sees its history; you can only add your own,
-- and only to a goal you own or have joined; you can only delete your own.
alter table public.savings_contributions drop constraint savings_contributions_goal_id_user_id_fkey;
alter table public.savings_contributions
  add constraint savings_contributions_goal_id_fkey
  foreign key (goal_id) references public.savings_goals (id) on delete cascade;

create policy "savings_contributions_select_shared" on public.savings_contributions
  for select to authenticated
  using (public.is_goal_participant(goal_id));
drop policy "savings_contributions_insert_own" on public.savings_contributions;
create policy "savings_contributions_insert_own" on public.savings_contributions
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_goal_participant(goal_id));

-- -----------------------------------------------------------------------------
-- Contribution rules: you can only take out what you put in.
-- Runs before every insert/delete; it locks the goal row so concurrent changes
-- by different members are checked one at a time.
-- -----------------------------------------------------------------------------
create or replace function public.check_contribution_share()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  mine numeric(14,2);
begin
  if tg_op = 'INSERT' then
    perform 1 from public.savings_goals where id = new.goal_id for update;
    if new.kind = 'withdrawal' then
      select coalesce(sum(case when kind = 'deposit' then amount else -amount end), 0) into mine
        from public.savings_contributions where goal_id = new.goal_id and user_id = new.user_id;
      if new.amount > mine then
        raise exception 'You can only withdraw up to the % you saved in this goal.', to_char(mine, 'FM999,999,999,990.00')
          using errcode = 'P0001';
      end if;
    end if;
    return new;
  end if;

  -- DELETE of a deposit by the person themselves: later withdrawals may depend on it.
  -- (Skipped for cascades, e.g. deleting the whole goal or account.)
  if old.kind = 'deposit' and pg_trigger_depth() = 1 then
    perform 1 from public.savings_goals where id = old.goal_id for update;
    select coalesce(sum(case when kind = 'deposit' then amount else -amount end), 0) into mine
      from public.savings_contributions where goal_id = old.goal_id and user_id = old.user_id;
    if mine - old.amount < 0 then
      raise exception 'Remove the later withdrawal first: it uses money from this deposit.' using errcode = 'P0001';
    end if;
  end if;
  return old;
end;
$$;
revoke execute on function public.check_contribution_share() from public, anon, authenticated;
create trigger savings_contributions_check_share
  before insert or delete on public.savings_contributions
  for each row execute function public.check_contribution_share();

-- Everyone in a goal: owner first, then accepted members.
create or replace function private.goal_participant_ids(p_goal_id uuid)
returns setof uuid
language sql
stable
set search_path = public
as $$
  select user_id from public.savings_goals where id = p_goal_id
  union all
  select user_id from public.goal_members where goal_id = p_goal_id and status = 'accepted'
$$;

create or replace function private.display_name(p_user_id uuid)
returns text
language sql
stable
set search_path = public
as $$
  select coalesce(nullif(split_part(trim(full_name), ' ', 1), ''), '@' || username)
    from public.profiles where id = p_user_id
$$;

-- Keep current_amount in step with contributions (now from every member) and tell
-- the whole group about milestones, completion and each other's deposits/withdrawals.
-- security definer: a member's contribution updates a goal row owned by someone else.
create or replace function public.apply_contribution()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  delta numeric(14,2);
  g public.savings_goals;
  old_pct numeric;
  new_pct numeric;
  milestone int;
  who uuid;
  shared boolean;
  c public.savings_contributions;
begin
  if tg_op = 'INSERT' then
    c := new;
    delta := case when new.kind = 'deposit' then new.amount else -new.amount end;
  else
    c := old;
    delta := case when old.kind = 'deposit' then -old.amount else old.amount end;
  end if;

  update public.savings_goals
     set current_amount = current_amount + delta
   where id = c.goal_id
   returning * into g;

  if g.id is null then
    return c;
  end if;

  shared := exists (select 1 from public.goal_members where goal_id = g.id and status = 'accepted');

  -- Tell the rest of the group about a new deposit or withdrawal.
  if tg_op = 'INSERT' and shared and c.challenge_progress_id is null then
    for who in select * from private.goal_participant_ids(g.id) loop
      continue when who = c.user_id;
      perform public.push_notification(
        who, 'goal_activity',
        case when c.kind = 'deposit'
             then private.display_name(c.user_id) || ' added ' || to_char(c.amount, 'FM999,999,999,990.00') || ' to ' || g.name
             else private.display_name(c.user_id) || ' withdrew ' || to_char(c.amount, 'FM999,999,999,990.00') || ' from ' || g.name end,
        to_char(g.current_amount, 'FM999,999,999,990.00') || ' of ' || to_char(g.target_amount, 'FM999,999,999,990.00') || ' saved together.',
        '/goals/' || g.id, null);
    end loop;
  end if;

  -- completion / re-opening
  if g.current_amount >= g.target_amount and g.status = 'active' then
    update public.savings_goals set status = 'completed', completed_at = now() where id = g.id;
    for who in select * from private.goal_participant_ids(g.id) loop
      perform public.push_notification(
        who, 'goal_completed',
        'Goal completed: ' || g.name,
        case when shared then 'Amazing teamwork! You reached your ' || g.name || ' target together. PIPO is so proud of you!'
             else 'Amazing! You reached your ' || g.name || ' target. PIPO is so proud of you!' end,
        '/goals/' || g.id, 'goal_completed:' || g.id);
    end loop;
  elsif g.current_amount < g.target_amount and g.status = 'completed' then
    update public.savings_goals set status = 'active', completed_at = null where id = g.id;
  elsif tg_op = 'INSERT' and delta > 0 and g.status = 'active' then
    -- 25 / 50 / 75 % milestones
    old_pct := ((g.current_amount - delta) / g.target_amount) * 100;
    new_pct := (g.current_amount / g.target_amount) * 100;
    foreach milestone in array array[75, 50, 25] loop
      if old_pct < milestone and new_pct >= milestone then
        for who in select * from private.goal_participant_ids(g.id) loop
          perform public.push_notification(
            who, 'goal_milestone',
            g.name || ' is ' || milestone || '% funded',
            case when shared then 'You''re getting closer together! Keep it up.' else 'You''re getting closer to your goal! Keep it up.' end,
            '/goals/' || g.id, 'goal_milestone:' || g.id || ':' || milestone);
        end loop;
        exit;
      end if;
    end loop;
  end if;

  return c;
end;
$$;
revoke execute on function public.apply_contribution() from public, anon, authenticated;

-- When the owner deletes a shared goal, tell the members their money went back.
create or replace function public.notify_shared_goal_deleted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  m record;
begin
  for m in select gm.user_id from public.goal_members gm
            where gm.goal_id = old.id and gm.status = 'accepted'
              and exists (select 1 from auth.users u where u.id = gm.user_id) loop
    begin
      perform public.push_notification(
        m.user_id, 'goal_activity',
        old.name || ' was deleted',
        coalesce(private.display_name(old.user_id), 'The owner') || ' deleted this shared goal. What you saved in it is back in your balance.',
        '/goals', null);
    exception when others then
      null; -- a notice must never block deleting a goal or an account
    end;
  end loop;
  return old;
end;
$$;
revoke execute on function public.notify_shared_goal_deleted() from public, anon, authenticated;
create trigger savings_goals_notify_deleted
  before delete on public.savings_goals
  for each row execute function public.notify_shared_goal_deleted();

-- Removes everything a person saved in a goal (withdrawals first, so the
-- running total never dips below zero). Their money returns to their balance.
create or replace function private.clear_member_contributions(p_goal_id uuid, p_user_id uuid)
returns void
language plpgsql
set search_path = public
as $$
begin
  update public.savings_contributions set challenge_progress_id = null
   where goal_id = p_goal_id and user_id = p_user_id and challenge_progress_id is not null;
  delete from public.savings_contributions where goal_id = p_goal_id and user_id = p_user_id and kind = 'withdrawal';
  delete from public.savings_contributions where goal_id = p_goal_id and user_id = p_user_id and kind = 'deposit';
end;
$$;

-- -----------------------------------------------------------------------------
-- Savings totals count only your own money (including what you saved in
-- friends' goals); friends' money in your goal is never added to your savings.
-- -----------------------------------------------------------------------------
create or replace function public.get_financial_summary(p_month date default current_date)
returns table (
  balance                 numeric,
  balance_prev            numeric,
  income_month            numeric,
  income_prev_month       numeric,
  expense_month           numeric,
  expense_prev_month      numeric,
  savings_total           numeric,
  savings_prev            numeric,
  saved_month             numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  with bounds as (
    select date_trunc('month', p_month)::date as m_start,
           (date_trunc('month', p_month) + interval '1 month')::date as m_next,
           (date_trunc('month', p_month) - interval '1 month')::date as p_start
  ),
  uid as (select auth.uid() as id),
  tx as (
    select t.* from public.transactions t, uid where t.user_id = uid.id
  ),
  sc as (
    select c.* from public.savings_contributions c, uid where c.user_id = uid.id
  )
  select
    coalesce((select sum(case when type = 'income' then amount else -amount end) from tx), 0)
      - coalesce((select sum(case when kind = 'deposit' then amount else -amount end) from sc where from_balance), 0)
      as balance,
    coalesce((select sum(case when type = 'income' then amount else -amount end) from tx, bounds where tx.date < bounds.m_start), 0)
      - coalesce((select sum(case when kind = 'deposit' then amount else -amount end) from sc, bounds where from_balance and sc.date < bounds.m_start), 0)
      as balance_prev,
    coalesce((select sum(amount) from tx, bounds where type = 'income' and date >= m_start and date < m_next), 0),
    coalesce((select sum(amount) from tx, bounds where type = 'income' and date >= p_start and date < m_start), 0),
    coalesce((select sum(amount) from tx, bounds where type = 'expense' and date >= m_start and date < m_next), 0),
    coalesce((select sum(amount) from tx, bounds where type = 'expense' and date >= p_start and date < m_start), 0),
    coalesce((select sum(case when kind = 'deposit' then amount else -amount end) from sc), 0),
    coalesce((select sum(case when kind = 'deposit' then amount else -amount end) from sc, bounds where sc.date < bounds.m_start), 0),
    coalesce((select sum(case when kind = 'deposit' then amount else -amount end) from sc, bounds where sc.date >= bounds.m_start and sc.date < bounds.m_next), 0)
$$;

-- -----------------------------------------------------------------------------
-- RPC: find people by name or @username (the search dropdown)
-- -----------------------------------------------------------------------------
create or replace function public.search_people(p_query text)
returns table (id uuid, full_name text, username text, avatar_url text, relation text, friendship_id uuid)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  q text := lower(trim(coalesce(p_query, '')));
  exact text;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;
  q := ltrim(q, '@');
  if char_length(q) < 2 or char_length(q) > 60 then
    return;
  end if;
  exact := q;
  q := replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_');

  return query
    select p.id, p.full_name, p.username, p.avatar_url,
           case when f.status = 'accepted' then 'friend'
                when f.requester_id = uid then 'requested'
                when f.addressee_id = uid then 'incoming'
                else 'none' end,
           f.id
      from public.profiles p
      left join public.friendships f
        on least(f.requester_id, f.addressee_id) = least(uid, p.id)
       and greatest(f.requester_id, f.addressee_id) = greatest(uid, p.id)
     where p.id <> uid
       -- hidden people are found only by friends, or by their exact @username
       and (p.discoverable or f.id is not null or p.username = exact)
       and (p.username like q || '%'
            or lower(p.full_name) like q || '%'
            or lower(p.full_name) like '% ' || q || '%')
     order by (p.username = exact) desc,
              (f.status = 'accepted') desc nulls last,
              (lower(p.full_name) like q || '%') desc,
              p.full_name
     limit 8;
end;
$$;

-- RPC: your friends and pending requests
create or replace function public.list_friends()
returns table (friendship_id uuid, user_id uuid, full_name text, username text, avatar_url text, status text, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select f.id,
         p.id, p.full_name, p.username, p.avatar_url,
         case when f.status = 'accepted' then 'friend'
              when f.addressee_id = auth.uid() then 'incoming'
              else 'outgoing' end,
         coalesce(f.responded_at, f.created_at)
    from public.friendships f
    join public.profiles p
      on p.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
   where auth.uid() in (f.requester_id, f.addressee_id)
   order by 6, p.full_name
$$;

-- RPC: send a friend request (or accept theirs if they already asked you)
create or replace function public.send_friend_request(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  f public.friendships;
  fid uuid;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  if p_user_id is null or p_user_id = uid then raise exception 'You can''t add yourself as a friend.'; end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then raise exception 'That person wasn''t found.'; end if;

  select * into f from public.friendships
   where least(requester_id, addressee_id) = least(uid, p_user_id)
     and greatest(requester_id, addressee_id) = greatest(uid, p_user_id)
   for update;

  if found then
    if f.status = 'accepted' then return 'friend'; end if;
    if f.requester_id = uid then return 'requested'; end if;
    -- They already asked you: accept.
    update public.friendships set status = 'accepted', responded_at = now() where id = f.id;
    perform public.push_notification(p_user_id, 'friend_accepted',
      private.display_name(uid) || ' accepted your friend request',
      'You can now invite each other to save for goals together.', '/friends', 'friend_accepted:' || f.id);
    return 'friend';
  end if;

  if (select count(*) from public.friendships where requester_id = uid and status = 'pending') >= 50 then
    raise exception 'You have too many pending requests. Wait for some to be answered first.';
  end if;

  insert into public.friendships (requester_id, addressee_id) values (uid, p_user_id) returning id into fid;
  perform public.push_notification(p_user_id, 'friend_request',
    private.display_name(uid) || ' wants to be your friend',
    'Accept to save for goals together.', '/friends', 'friend_request:' || fid);
  return 'requested';
end;
$$;

-- RPC: accept or decline a request sent to you
create or replace function public.respond_friend_request(p_friendship_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  f public.friendships;
begin
  select * into f from public.friendships
   where id = p_friendship_id and addressee_id = uid and status = 'pending'
   for update;
  if not found then raise exception 'This friend request is no longer available.'; end if;

  if p_accept then
    update public.friendships set status = 'accepted', responded_at = now() where id = f.id;
    perform public.push_notification(f.requester_id, 'friend_accepted',
      private.display_name(uid) || ' accepted your friend request',
      'You can now invite each other to save for goals together.', '/friends', 'friend_accepted:' || f.id);
  else
    delete from public.friendships where id = f.id;
  end if;
end;
$$;

-- RPC: unfriend, or cancel a request you sent. Shared goals you already
-- joined together are not affected.
create or replace function public.remove_friend(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  delete from public.friendships
   where least(requester_id, addressee_id) = least(uid, p_user_id)
     and greatest(requester_id, addressee_id) = greatest(uid, p_user_id);
  -- Pending goal invites between the two are withdrawn too.
  delete from public.goal_members m
   using public.savings_goals g
   where m.goal_id = g.id and m.status = 'invited'
     and ((g.user_id = uid and m.user_id = p_user_id) or (g.user_id = p_user_id and m.user_id = uid));
end;
$$;

-- -----------------------------------------------------------------------------
-- RPCs: shared goals
-- -----------------------------------------------------------------------------
create or replace function public.invite_to_goal(p_goal_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  g public.savings_goals;
begin
  select * into g from public.savings_goals where id = p_goal_id and user_id = uid;
  if not found then raise exception 'Only the goal''s owner can invite friends.'; end if;
  if g.status = 'archived' then raise exception 'Restore this goal before inviting friends.'; end if;
  if not public.are_friends(uid, p_user_id) then raise exception 'You can only invite friends.'; end if;
  if exists (select 1 from public.goal_members where goal_id = p_goal_id and user_id = p_user_id) then
    return;
  end if;
  if (select count(*) from public.goal_members where goal_id = p_goal_id) >= 10 then
    raise exception 'A shared goal can have up to 10 friends.';
  end if;

  insert into public.goal_members (goal_id, user_id, invited_by) values (p_goal_id, p_user_id, uid);
  perform public.push_notification(p_user_id, 'goal_invite',
    private.display_name(uid) || ' invited you to save for ' || g.name,
    'Target ' || to_char(g.target_amount, 'FM999,999,999,990.00') || '. Join to add to this ipon together.',
    '/goals', null);
end;
$$;

create or replace function public.respond_goal_invite(p_goal_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  g public.savings_goals;
begin
  select g2.* into g
    from public.goal_members m join public.savings_goals g2 on g2.id = m.goal_id
   where m.goal_id = p_goal_id and m.user_id = uid and m.status = 'invited';
  if not found then raise exception 'This invite is no longer available.'; end if;

  if p_accept then
    update public.goal_members set status = 'accepted', joined_at = now()
     where goal_id = p_goal_id and user_id = uid;
    perform public.push_notification(g.user_id, 'goal_activity',
      private.display_name(uid) || ' joined ' || g.name,
      'You''re saving for this goal together now.', '/goals/' || g.id, null);
  else
    delete from public.goal_members where goal_id = p_goal_id and user_id = uid;
  end if;
end;
$$;

-- Leave a goal you joined. What you saved in it returns to your balance.
create or replace function public.leave_goal(p_goal_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  g public.savings_goals;
begin
  select g2.* into g
    from public.goal_members m join public.savings_goals g2 on g2.id = m.goal_id
   where m.goal_id = p_goal_id and m.user_id = uid;
  if not found then raise exception 'You''re not in this goal.'; end if;

  perform 1 from public.savings_goals where id = p_goal_id for update;
  perform private.clear_member_contributions(p_goal_id, uid);
  delete from public.goal_members where goal_id = p_goal_id and user_id = uid;
  perform public.push_notification(g.user_id, 'goal_activity',
    private.display_name(uid) || ' left ' || g.name,
    'Their savings in this goal went back to their own balance.', '/goals/' || g.id, null);
end;
$$;

-- Owner: remove a member (or cancel an invite). Their savings return to their balance.
create or replace function public.remove_goal_member(p_goal_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  g public.savings_goals;
  was text;
begin
  select * into g from public.savings_goals where id = p_goal_id and user_id = uid for update;
  if not found then raise exception 'Only the goal''s owner can remove people.'; end if;
  select status into was from public.goal_members where goal_id = p_goal_id and user_id = p_user_id;
  if not found then return; end if;

  perform private.clear_member_contributions(p_goal_id, p_user_id);
  delete from public.goal_members where goal_id = p_goal_id and user_id = p_user_id;
  if was = 'accepted' then
    perform public.push_notification(p_user_id, 'goal_activity',
      'You were removed from ' || g.name,
      'What you saved in it is back in your balance.', '/goals', null);
  end if;
end;
$$;

-- Everyone in your shared goals (or one goal), with how much each person saved.
-- Only goals that have at least one member or invite are returned when p_goal_id is null.
create or replace function public.get_goal_people(p_goal_id uuid default null)
returns table (goal_id uuid, user_id uuid, full_name text, username text, avatar_url text, role text, saved numeric, joined_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  with mine as (
    select g.id from public.savings_goals g
     where (p_goal_id is null or g.id = p_goal_id)
       and (g.user_id = auth.uid()
            or exists (select 1 from public.goal_members m
                        where m.goal_id = g.id and m.user_id = auth.uid()))
       and (p_goal_id is not null or exists (select 1 from public.goal_members m where m.goal_id = g.id))
  ),
  people as (
    select g.id as goal_id, g.user_id, 'owner'::text as role, g.created_at as joined_at
      from public.savings_goals g join mine on mine.id = g.id
    union all
    select m.goal_id, m.user_id, case when m.status = 'accepted' then 'member' else 'invited' end, coalesce(m.joined_at, m.created_at)
      from public.goal_members m join mine on mine.id = m.goal_id
  )
  select pe.goal_id, pe.user_id, p.full_name, p.username, p.avatar_url, pe.role,
         coalesce((select sum(case when c.kind = 'deposit' then c.amount else -c.amount end)
                     from public.savings_contributions c
                    where c.goal_id = pe.goal_id and c.user_id = pe.user_id), 0)::numeric(14,2),
         pe.joined_at
    from people pe join public.profiles p on p.id = pe.user_id
   order by pe.goal_id, case pe.role when 'owner' then 0 when 'member' then 1 else 2 end, pe.joined_at
$$;

-- Goal invites waiting for you.
create or replace function public.my_goal_invites()
returns table (goal_id uuid, name text, icon text, color text, target_amount numeric, current_amount numeric,
               target_date date, owner_name text, owner_username text, owner_avatar text, invited_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select g.id, g.name, g.icon, g.color, g.target_amount, g.current_amount, g.target_date,
         p.full_name, p.username, p.avatar_url, m.created_at
    from public.goal_members m
    join public.savings_goals g on g.id = m.goal_id
    join public.profiles p on p.id = g.user_id
   where m.user_id = auth.uid() and m.status = 'invited'
   order by m.created_at desc
$$;

-- -----------------------------------------------------------------------------
-- Account deletion: leave shared goals cleanly first (withdrawals before
-- deposits), then delete everything else through the cascades.
-- -----------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  m record;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;
  delete from public.savings_goals where user_id = uid;
  for m in select goal_id from public.goal_members where user_id = uid loop
    perform private.clear_member_contributions(m.goal_id, uid);
  end loop;
  -- avatar files are removed by the app through the Storage API beforehand
  delete from auth.users where id = uid;
end;
$$;

-- -----------------------------------------------------------------------------
-- Grants
-- -----------------------------------------------------------------------------
revoke execute on function private.goal_participant_ids(uuid) from public, anon, authenticated;
revoke execute on function private.display_name(uuid) from public, anon, authenticated;
revoke execute on function private.clear_member_contributions(uuid, uuid) from public, anon, authenticated;

revoke execute on function public.are_friends(uuid, uuid) from public, anon;
revoke execute on function public.is_goal_owner(uuid) from public, anon;
revoke execute on function public.is_goal_participant(uuid) from public, anon;
revoke execute on function public.search_people(text) from public, anon;
revoke execute on function public.list_friends() from public, anon;
revoke execute on function public.send_friend_request(uuid) from public, anon;
revoke execute on function public.respond_friend_request(uuid, boolean) from public, anon;
revoke execute on function public.remove_friend(uuid) from public, anon;
revoke execute on function public.invite_to_goal(uuid, uuid) from public, anon;
revoke execute on function public.respond_goal_invite(uuid, boolean) from public, anon;
revoke execute on function public.leave_goal(uuid) from public, anon;
revoke execute on function public.remove_goal_member(uuid, uuid) from public, anon;
revoke execute on function public.get_goal_people(uuid) from public, anon;
revoke execute on function public.my_goal_invites() from public, anon;

grant execute on function public.are_friends(uuid, uuid) to authenticated;
grant execute on function public.is_goal_owner(uuid) to authenticated;
grant execute on function public.is_goal_participant(uuid) to authenticated;
grant execute on function public.search_people(text) to authenticated;
grant execute on function public.list_friends() to authenticated;
grant execute on function public.send_friend_request(uuid) to authenticated;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
grant execute on function public.invite_to_goal(uuid, uuid) to authenticated;
grant execute on function public.respond_goal_invite(uuid, boolean) to authenticated;
grant execute on function public.leave_goal(uuid) to authenticated;
grant execute on function public.remove_goal_member(uuid, uuid) to authenticated;
grant execute on function public.get_goal_people(uuid) to authenticated;
grant execute on function public.my_goal_invites() to authenticated;
grant execute on function public.get_financial_summary(date) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
