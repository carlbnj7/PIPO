-- =============================================================================
-- PIPO: Hatian (split bills with friends), Subscriptions and the Monthly recap
--
--   * Subscriptions are bills with kind = 'subscription' (Netflix, Spotify,
--     load…). They reuse the bill schedule, reminders and "Mark paid" (always
--     confirmed by you, never automatic). Stopping one sets is_active = false.
--   * Hatian: you paid for something and split it with friends (or people who
--     aren't on PIPO yet, by name). Each friend marks their own share as paid;
--     you confirm when you've received it. Only accepted friends can be added.
--     Everyone in a split sees that split and its shares, nothing else.
--   * get_month_recap(): a month's numbers for the recap page, from your own
--     data only (security invoker, so RLS applies).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Subscriptions
-- -----------------------------------------------------------------------------
alter table public.bills
  add column if not exists kind text not null default 'bill',
  add column if not exists icon text;

alter table public.bills drop constraint if exists bills_kind_check;
alter table public.bills add constraint bills_kind_check check (kind in ('bill', 'subscription'));
alter table public.bills drop constraint if exists bills_icon_check;
alter table public.bills add constraint bills_icon_check check (icon is null or icon ~ '^[a-z0-9-]{1,30}$');
-- A subscription always repeats and never ends on its own.
alter table public.bills drop constraint if exists bills_subscription_repeats;
alter table public.bills add constraint bills_subscription_repeats
  check (kind <> 'subscription' or (recurrence <> 'once' and payments_total is null));

-- -----------------------------------------------------------------------------
-- Notification switch and types
-- -----------------------------------------------------------------------------
alter table public.user_preferences
  add column if not exists notify_splits boolean not null default true;

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'budget_warning', 'budget_exceeded', 'bill_due', 'bill_paid_off', 'goal_milestone',
  'goal_completed', 'challenge_completed', 'challenge_milestone',
  'monthly_summary', 'system',
  'friend_request', 'friend_accepted', 'goal_invite', 'goal_activity',
  'split_request', 'split_activity'));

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
    if p_type in ('bill_due', 'bill_paid_off') and not prefs.notify_bills then return; end if;
    if p_type in ('goal_milestone', 'goal_completed', 'goal_activity') and not prefs.notify_goals then return; end if;
    if p_type in ('challenge_completed', 'challenge_milestone') and not prefs.notify_challenges then return; end if;
    if p_type = 'monthly_summary' and not prefs.notify_summary then return; end if;
    if p_type in ('split_request', 'split_activity') and not prefs.notify_splits then return; end if;
  end if;

  insert into public.notifications (user_id, type, title, body, link, dedupe_key)
  values (p_user_id, p_type, p_title, p_body, p_link, p_dedupe_key)
  on conflict (user_id, dedupe_key) do nothing;
end;
$$;

-- -----------------------------------------------------------------------------
-- Hatian tables
-- -----------------------------------------------------------------------------
create table if not exists public.splits (
  id            uuid primary key default gen_random_uuid(),
  created_by    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title         text not null check (char_length(trim(title)) between 1 and 80),
  total_amount  numeric(14,2) not null check (total_amount > 0 and total_amount <= 100000000),
  category      text not null default 'Food and Dining' check (char_length(category) between 1 and 60),
  date          date not null default current_date,
  notes         text check (notes is null or char_length(notes) <= 500),
  settled_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists splits_created_by_idx on public.splits (created_by, date desc);

-- One row per person in the split. user_id for a PIPO friend (or yourself), guest_name for
-- someone who isn't on PIPO. status: unpaid -> paid (they say they paid) -> received (you confirm).
create table if not exists public.split_shares (
  id            uuid primary key default gen_random_uuid(),
  split_id      uuid not null references public.splits (id) on delete cascade,
  user_id       uuid references auth.users (id) on delete cascade,
  guest_name    text check (guest_name is null or char_length(trim(guest_name)) between 1 and 60),
  amount        numeric(14,2) not null check (amount > 0),
  status        text not null default 'unpaid' check (status in ('unpaid', 'paid', 'received')),
  paid_at       timestamptz,
  received_at   timestamptz,
  reminded_at   timestamptz,
  created_at    timestamptz not null default now(),
  check ((user_id is null) <> (guest_name is null))
);
create unique index if not exists split_shares_member_key on public.split_shares (split_id, user_id) where user_id is not null;
create index if not exists split_shares_user_idx on public.split_shares (user_id, status);
create index if not exists split_shares_split_idx on public.split_shares (split_id);

-- The expense PIPO adds for your share points back to it, so undoing removes exactly that one.
alter table public.transactions
  add column if not exists split_share_id uuid references public.split_shares (id) on delete set null;
create index if not exists transactions_split_share_idx on public.transactions (split_share_id) where split_share_id is not null;

drop trigger if exists splits_updated_at on public.splits;
create trigger splits_updated_at before update on public.splits
  for each row execute function public.set_updated_at();

-- You paid for it, or you're in it.
create or replace function public.is_split_member(p_split_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.splits where id = p_split_id and created_by = auth.uid())
      or exists (select 1 from public.split_shares where split_id = p_split_id and user_id = auth.uid())
$$;

alter table public.splits enable row level security;
alter table public.split_shares enable row level security;

drop policy if exists "splits_select" on public.splits;
create policy "splits_select" on public.splits
  for select to authenticated using (created_by = (select auth.uid()) or public.is_split_member(id));
drop policy if exists "splits_update_own" on public.splits;
create policy "splits_update_own" on public.splits
  for update to authenticated using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));
drop policy if exists "splits_delete_own" on public.splits;
create policy "splits_delete_own" on public.splits
  for delete to authenticated using (created_by = (select auth.uid()));

drop policy if exists "split_shares_select" on public.split_shares;
create policy "split_shares_select" on public.split_shares
  for select to authenticated using (public.is_split_member(split_id));

-- New splits and every share change go through the functions below. The person who paid
-- can rename a split, change its category, date or notes, or delete it.
revoke all on public.splits, public.split_shares from anon;
revoke insert, update, delete, truncate on public.splits from authenticated;
revoke insert, update, delete, truncate on public.split_shares from authenticated;
grant select, delete on public.splits to authenticated;
grant update (title, category, date, notes) on public.splits to authenticated;
grant select on public.split_shares to authenticated;

-- Names and photos of the people in your splits (nothing else about them).
create or replace function public.split_people()
returns table (user_id uuid, full_name text, username text, avatar_url text)
language sql
stable
security definer
set search_path = public
as $$
  with mine as (
    select id from public.splits where created_by = auth.uid()
    union
    select split_id from public.split_shares where user_id = auth.uid()
  ), people as (
    select created_by as id from public.splits where id in (select id from mine)
    union
    select user_id from public.split_shares where split_id in (select id from mine) and user_id is not null
  )
  select p.id, p.full_name, p.username, p.avatar_url
    from public.profiles p
   where p.id in (select id from people)
$$;

create or replace function private.peso(p numeric)
returns text
language sql
stable
as $$
  select '₱' || to_char(p, 'FM999,999,999,990.00')
$$;

-- Marks a split settled when everyone else's share is received (and un-settles it if one is reopened).
create or replace function private.refresh_split_settled(p_split_id uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  sp public.splits;
  open_count integer;
begin
  select * into sp from public.splits where id = p_split_id for update;
  if not found then return; end if;
  select count(*) into open_count from public.split_shares
   where split_id = p_split_id and status <> 'received' and (user_id is null or user_id <> sp.created_by);
  if open_count = 0 and sp.settled_at is null then
    update public.splits set settled_at = now() where id = sp.id;
    perform public.push_notification(sp.created_by, 'split_activity',
      sp.title || ' is all settled', 'Everyone has paid you back. Nice one!', '/hatian', 'split_settled:' || sp.id);
  elsif open_count > 0 and sp.settled_at is not null then
    update public.splits set settled_at = null where id = sp.id;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Hatian functions
-- -----------------------------------------------------------------------------
-- p_shares: [{"user_id": "<uuid>"} or {"guest_name": "Jun"}, with "amount"], yourself included
-- if you're part of the cost. Shares must add up to the total exactly.
create or replace function public.create_split(
  p_title text,
  p_total numeric,
  p_shares jsonb,
  p_date date default null,
  p_category text default 'Food and Dining',
  p_notes text default null,
  p_record_my_share boolean default true,
  p_payment_method text default 'cash'
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  t text := trim(coalesce(p_title, ''));
  total numeric(14,2) := round(coalesce(p_total, 0), 2);
  cat text := coalesce(nullif(trim(p_category), ''), 'Other');
  d date := coalesce(p_date, (now() at time zone 'Asia/Manila')::date);
  sid uuid;
  shid uuid;
  s jsonb;
  member uuid;
  guest text;
  amt numeric(14,2);
  added numeric(14,2) := 0;
  others integer := 0;
  my_share uuid;
  my_amount numeric(14,2);
  who text;
  r record;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  if char_length(t) < 1 or char_length(t) > 80 then raise exception 'Give this split a name (up to 80 characters).'; end if;
  if total <= 0 then raise exception 'Enter the total amount.'; end if;
  if char_length(cat) > 60 then raise exception 'Pick a category.'; end if;
  if p_payment_method not in ('cash', 'bank_transfer', 'gcash', 'maya', 'other') then raise exception 'Pick a payment method.'; end if;
  if p_shares is null or jsonb_typeof(p_shares) <> 'array' or jsonb_array_length(p_shares) < 1 then
    raise exception 'Add at least one person to split with.';
  end if;
  if jsonb_array_length(p_shares) > 20 then raise exception 'A split can have up to 20 people.'; end if;

  insert into public.splits (created_by, title, total_amount, category, date, notes)
  values (uid, t, total, cat, d, nullif(left(trim(coalesce(p_notes, '')), 500), ''))
  returning id into sid;

  for s in select value from jsonb_array_elements(p_shares) loop
    begin
      amt := round((s ->> 'amount')::numeric, 2);
    exception when others then
      raise exception 'Every share needs an amount.';
    end;
    if amt is null or amt <= 0 then raise exception 'Every share must be more than zero.'; end if;
    member := nullif(s ->> 'user_id', '')::uuid;
    guest := nullif(trim(coalesce(s ->> 'guest_name', '')), '');

    if member is not null then
      if member <> uid and not public.are_friends(uid, member) then
        raise exception 'You can only split with your friends on PIPO. Add others by name.';
      end if;
      if exists (select 1 from public.split_shares where split_id = sid and user_id = member) then
        raise exception 'Each person can be in a split only once.';
      end if;
      if member = uid then
        insert into public.split_shares (split_id, user_id, amount, status, paid_at, received_at)
        values (sid, uid, amt, 'received', now(), now())
        returning id into my_share;
        my_amount := amt;
      else
        insert into public.split_shares (split_id, user_id, amount) values (sid, member, amt);
        others := others + 1;
      end if;
    elsif guest is not null then
      insert into public.split_shares (split_id, guest_name, amount) values (sid, left(guest, 60), amt);
      others := others + 1;
    else
      raise exception 'Name everyone in the split.';
    end if;
    added := added + amt;
  end loop;

  if others = 0 then raise exception 'Add at least one other person to split with.'; end if;
  if added <> total then
    raise exception 'The shares add up to %, but the total is %.', private.peso(added), private.peso(total);
  end if;

  if p_record_my_share and my_share is not null then
    insert into public.transactions (user_id, title, amount, type, category, date, payment_method, notes, split_share_id)
    values (uid, t, my_amount, 'expense', cat, d, p_payment_method,
            'Your share of a split bill (' || private.peso(total) || ' in all)', my_share);
  end if;

  who := private.display_name(uid);
  for r in select id, user_id, amount from public.split_shares where split_id = sid and user_id is not null and user_id <> uid loop
    perform public.push_notification(r.user_id, 'split_request',
      who || ' split ' || t || ' with you',
      'Your share is ' || private.peso(r.amount) || '. Mark it paid in Hatian once you''ve paid ' || who || '.',
      '/hatian', 'split_request:' || r.id);
  end loop;

  return sid;
end;
$$;

-- You paid your share (or, if it was already confirmed, just add it to your expenses).
create or replace function public.mark_split_share_paid(
  p_share_id uuid,
  p_record_expense boolean default true,
  p_category text default null,
  p_payment_method text default 'cash',
  p_paid_on date default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  sh public.split_shares;
  sp public.splits;
  cat text;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select * into sh from public.split_shares where id = p_share_id and user_id = uid for update;
  if not found then raise exception 'That share wasn''t found.'; end if;
  select * into sp from public.splits where id = sh.split_id;
  if sp.created_by = uid then raise exception 'That''s your own share of a bill you paid.'; end if;
  if p_payment_method not in ('cash', 'bank_transfer', 'gcash', 'maya', 'other') then raise exception 'Pick a payment method.'; end if;
  cat := coalesce(nullif(trim(p_category), ''), sp.category);
  if char_length(cat) > 60 then raise exception 'Pick a category.'; end if;

  if sh.status = 'unpaid' then
    update public.split_shares set status = 'paid', paid_at = now() where id = sh.id;
    perform public.push_notification(sp.created_by, 'split_activity',
      private.display_name(uid) || ' paid you back for ' || sp.title,
      private.peso(sh.amount) || '. Confirm in Hatian once you''ve received it.', '/hatian', null);
  elsif sh.status = 'paid' then
    raise exception 'You already marked this as paid.';
  elsif not p_record_expense or exists (select 1 from public.transactions where split_share_id = sh.id and user_id = uid) then
    raise exception 'This share is already settled.';
  end if;

  if p_record_expense and not exists (select 1 from public.transactions where split_share_id = sh.id and user_id = uid) then
    insert into public.transactions (user_id, title, amount, type, category, date, payment_method, notes, split_share_id)
    values (uid, sp.title, sh.amount, 'expense', cat,
            least(coalesce(p_paid_on, (now() at time zone 'Asia/Manila')::date), (now() at time zone 'Asia/Manila')::date + 1),
            p_payment_method, 'Your share of ' || private.display_name(sp.created_by) || '''s split bill', sh.id);
  end if;
end;
$$;

-- Take back "I paid" before it's confirmed. The expense PIPO added for it is removed.
create or replace function public.undo_split_share_paid(p_share_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  sh public.split_shares;
  sp public.splits;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select * into sh from public.split_shares where id = p_share_id and user_id = uid for update;
  if not found then raise exception 'That share wasn''t found.'; end if;
  if sh.status <> 'paid' then raise exception 'Only a payment that''s waiting for confirmation can be undone.'; end if;
  select * into sp from public.splits where id = sh.split_id;
  update public.split_shares set status = 'unpaid', paid_at = null where id = sh.id;
  delete from public.transactions where split_share_id = sh.id and user_id = uid;
  perform public.push_notification(sp.created_by, 'split_activity',
    private.display_name(uid) || '''s share of ' || sp.title || ' is back to unpaid',
    'They took back their "paid" mark for ' || private.peso(sh.amount) || '.', '/hatian', null);
end;
$$;

-- The person who paid: confirm you received a share (p_received = true), or say you didn't.
create or replace function public.confirm_split_share(p_share_id uuid, p_received boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  sh public.split_shares;
  sp public.splits;
  removed integer := 0;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select s.* into sh from public.split_shares s join public.splits p on p.id = s.split_id
   where s.id = p_share_id and p.created_by = uid for update of s;
  if not found then raise exception 'Only the person who paid can confirm this.'; end if;
  if sh.user_id = uid then raise exception 'That''s your own share.'; end if;
  select * into sp from public.splits where id = sh.split_id;

  if p_received then
    if sh.status = 'received' then return; end if;
    update public.split_shares set status = 'received', received_at = now(), paid_at = coalesce(paid_at, now()) where id = sh.id;
    if sh.user_id is not null then
      perform public.push_notification(sh.user_id, 'split_activity',
        private.display_name(uid) || ' got your payment for ' || sp.title,
        'Your ' || private.peso(sh.amount) || ' share is all settled.'
          || case when not exists (select 1 from public.transactions where split_share_id = sh.id and user_id = sh.user_id)
                  then ' You can add it to your expenses in Hatian.' else '' end,
        '/hatian', null);
    end if;
  else
    if sh.status = 'unpaid' then return; end if;
    update public.split_shares set status = 'unpaid', paid_at = null, received_at = null where id = sh.id;
    if sh.user_id is not null then
      delete from public.transactions where split_share_id = sh.id and user_id = sh.user_id;
      get diagnostics removed = row_count;
      perform public.push_notification(sh.user_id, 'split_activity',
        private.display_name(uid) || ' hasn''t received your payment for ' || sp.title,
        'Your ' || private.peso(sh.amount) || ' share is back to unpaid'
          || case when removed > 0 then ', and the expense PIPO added for it was removed' else '' end
          || '. Check with ' || private.display_name(uid) || ', then mark it paid again.',
        '/hatian', null);
    end if;
  end if;
  perform private.refresh_split_settled(sp.id);
end;
$$;

-- A friendly nudge, at most once a day per share.
create or replace function public.remind_split_share(p_share_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  sh public.split_shares;
  sp public.splits;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select s.* into sh from public.split_shares s join public.splits p on p.id = s.split_id
   where s.id = p_share_id and p.created_by = uid for update of s;
  if not found then raise exception 'Only the person who paid can send a reminder.'; end if;
  if sh.user_id is null or sh.user_id = uid then raise exception 'Reminders go to friends on PIPO.'; end if;
  if sh.status <> 'unpaid' then raise exception 'This share isn''t waiting for payment.'; end if;
  if sh.reminded_at is not null and sh.reminded_at > now() - interval '20 hours' then
    raise exception 'You already sent a reminder today. Try again tomorrow.';
  end if;
  select * into sp from public.splits where id = sh.split_id;
  update public.split_shares set reminded_at = now() where id = sh.id;
  perform public.push_notification(sh.user_id, 'split_request',
    'Friendly reminder: ' || private.peso(sh.amount) || ' for ' || sp.title,
    'Your share of ' || private.display_name(uid) || '''s split from ' || to_char(sp.date, 'Mon DD')
      || '. Mark it paid in Hatian once you''ve paid.',
    '/hatian', 'split_remind:' || sh.id || ':' || to_char(now() at time zone 'Asia/Manila', 'YYYY-MM-DD'));
end;
$$;

-- Tell everyone else when the person who paid deletes a split.
create or replace function private.notify_split_deleted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  who text;
begin
  begin
    who := coalesce(private.display_name(old.created_by), 'The person who paid');
    for r in select distinct user_id from public.split_shares
              where split_id = old.id and user_id is not null and user_id <> old.created_by loop
      perform public.push_notification(r.user_id, 'split_activity',
        who || ' deleted the split ' || old.title,
        'It''s no longer in Hatian. Expenses you already added stay in your transactions.', '/hatian', null);
    end loop;
  exception when others then
    null; -- a notice must never block deleting a split or an account
  end;
  return old;
end;
$$;
drop trigger if exists splits_notify_deleted on public.splits;
create trigger splits_notify_deleted before delete on public.splits
  for each row execute function private.notify_split_deleted();

-- -----------------------------------------------------------------------------
-- Account deletion: your shares in other people's splits stay as a name, so
-- their totals still add up. Splits you paid for are deleted with you.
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
  update public.split_shares sh
     set guest_name = left(coalesce(private.display_name(uid), 'Former member'), 60), user_id = null
   where sh.user_id = uid
     and exists (select 1 from public.splits s where s.id = sh.split_id and s.created_by <> uid);
  delete from public.splits where created_by = uid;
  delete from public.savings_goals where user_id = uid;
  for m in select goal_id from public.goal_members where user_id = uid loop
    perform private.clear_member_contributions(m.goal_id, uid);
  end loop;
  -- avatar files are removed by the app through the Storage API beforehand
  delete from auth.users where id = uid;
end;
$$;

-- -----------------------------------------------------------------------------
-- Reminders: subscription wording, and the monthly summary opens the recap
-- -----------------------------------------------------------------------------
create or replace function public.refresh_notifications(p_today date default current_date)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  prefs public.user_preferences;
  b record;
  prev_start date := (date_trunc('month', p_today) - interval '1 month')::date;
  this_start date := date_trunc('month', p_today)::date;
  inc numeric;
  exp numeric;
  before_count integer;
  after_count integer;
  n integer;
  left_after integer;
  when_due text;
  title text;
  body text;
  dest text;
begin
  if uid is null then
    return 0;
  end if;
  select count(*) into before_count from public.notifications where user_id = uid;
  select * into prefs from public.user_preferences where user_id = uid;

  for b in
    select * from public.bills
     where user_id = uid and is_active
       and due_date <= p_today + coalesce(prefs.bill_reminder_days, 3)
  loop
    dest := '/bills';
    if b.kind = 'subscription' then
      dest := '/subscriptions';
      title := case when b.due_date < p_today then b.name || ' payment is overdue'
                    when b.due_date = p_today then b.name || ' renews today'
                    else b.name || ' renews ' || to_char(b.due_date, 'Mon DD') end;
      body := '₱' || to_char(b.amount, 'FM999,999,999,990.00') || '. Mark it as paid once it''s charged, or stop it in Subscriptions if you''ve cancelled.';
    else
      when_due := case when b.due_date < p_today then ' is overdue'
                       when b.due_date = p_today then ' is due today'
                       else ' is due ' || to_char(b.due_date, 'Mon DD') end;
      body := 'Amount due: ₱' || to_char(b.amount, 'FM999,999,999,990.00') || '.';

      if b.payments_total is not null and b.recurrence <> 'once' then
        n := least(b.payments_made + 1, b.payments_total);
        left_after := b.payments_total - n;
        if left_after <= 0 then
          title := b.name || ': last payment (' || n || ' of ' || b.payments_total || ')' || when_due;
          body := body || ' Pay this and your installment is complete.';
        else
          title := b.name || ': payment ' || n || ' of ' || b.payments_total || when_due;
          body := body || ' ' || left_after || case when left_after = 1 then ' payment' else ' payments' end
                  || ' left after this. Completes '
                  || to_char(public.bill_last_due(b.recurrence, b.interval_count, b.interval_days,
                                                  b.anchor_date, b.due_date, left_after + 1), 'Mon DD, YYYY')
                  || '.';
        end if;
      else
        title := b.name || when_due;
        body := body || ' Mark it as paid once settled.';
      end if;
    end if;

    perform public.push_notification(uid, 'bill_due', title, body,
      dest, 'bill_due:' || b.id || ':' || b.due_date);
  end loop;

  -- monthly recap for last month, only if there was activity
  select coalesce(sum(amount) filter (where type = 'income'), 0),
         coalesce(sum(amount) filter (where type = 'expense'), 0)
    into inc, exp
    from public.transactions
   where user_id = uid and date >= prev_start and date < this_start;
  if inc > 0 or exp > 0 then
    perform public.push_notification(uid, 'monthly_summary',
      'Your ' || trim(to_char(prev_start, 'Month')) || ' recap is ready',
      'Income ₱' || to_char(inc, 'FM999,999,999,990.00') || ' · Expenses ₱' || to_char(exp, 'FM999,999,999,990.00')
        || '. See where your money went and your wins for the month.',
      '/recap?month=' || to_char(prev_start, 'YYYY-MM'), 'summary:' || to_char(prev_start, 'YYYY-MM'));
  end if;

  select count(*) into after_count from public.notifications where user_id = uid;
  return after_count - before_count;
end;
$$;

-- pay_bill: as before (installments), with "Subscription payment" in the note for subscriptions.
create or replace function public.pay_bill(
  p_bill_id uuid,
  p_paid_on date default current_date,
  p_amount numeric default null,
  p_record_expense boolean default true,
  p_payment_method text default 'cash'
) returns public.bills
language plpgsql
security invoker
set search_path = public
as $$
declare
  b public.bills;
  tx_id uuid;
  amt numeric(14,2);
  is_last boolean;
begin
  select * into b from public.bills where id = p_bill_id and user_id = auth.uid() for update;
  if not found then
    raise exception 'Bill not found';
  end if;
  if not b.is_active then
    raise exception 'This bill is already settled';
  end if;

  amt := coalesce(p_amount, b.amount);
  if amt <= 0 then
    raise exception 'Amount must be greater than zero';
  end if;

  if p_record_expense then
    insert into public.transactions (user_id, title, amount, type, category, date, payment_method, notes, bill_id)
    values (b.user_id, b.name, amt, 'expense', b.category, p_paid_on, p_payment_method,
            case when b.kind = 'subscription'
                 then 'Subscription payment (due ' || to_char(b.due_date, 'Mon DD, YYYY') || ')'
                 when b.payments_total is not null
                 then 'Bill payment ' || (b.payments_made + 1) || ' of ' || b.payments_total
                      || ' (due ' || to_char(b.due_date, 'Mon DD, YYYY') || ')'
                 else 'Bill payment (due ' || to_char(b.due_date, 'Mon DD, YYYY') || ')' end,
            b.id)
    returning id into tx_id;
  end if;

  insert into public.bill_payments (user_id, bill_id, amount, due_date, paid_on, transaction_id)
  values (b.user_id, b.id, amt, b.due_date, p_paid_on, tx_id);

  is_last := b.recurrence = 'once'
             or (b.payments_total is not null and b.payments_made + 1 >= b.payments_total);

  update public.bills
     set payments_made = least(32767, payments_made + 1),
         due_date = case when is_last then due_date
                         else public.bill_next_due(recurrence, interval_count, interval_days, anchor_date, due_date) end,
         is_active = not is_last
   where id = b.id
  returning * into b;

  return b;
end;
$$;

-- -----------------------------------------------------------------------------
-- Monthly recap
-- -----------------------------------------------------------------------------
create or replace function public.get_month_recap(p_month date, p_today date default null)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  m_start date := date_trunc('month', p_month)::date;
  m_next date := (date_trunc('month', p_month) + interval '1 month')::date;
  prev_start date := (date_trunc('month', p_month) - interval '1 month')::date;
  today date := coalesce(p_today, (now() at time zone 'Asia/Manila')::date);
  first_day date;
  last_day date;
  result jsonb;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select greatest(m_start, (created_at at time zone 'Asia/Manila')::date) into first_day from public.profiles where id = uid;
  first_day := coalesce(first_day, m_start);
  last_day := least(m_next - 1, today);

  with tx as (
    select * from public.transactions where user_id = uid and date >= m_start and date < m_next
  ), prev as (
    select coalesce(sum(amount) filter (where type = 'income'), 0) as income,
           coalesce(sum(amount) filter (where type = 'expense'), 0) as expense
      from public.transactions where user_id = uid and date >= prev_start and date < m_start
  ), cats as (
    select category, sum(amount) as total, count(*) as tx_count
      from tx where type = 'expense' group by category order by sum(amount) desc, category limit 5
  ), days as (
    select d::date as day from generate_series(first_day, last_day, interval '1 day') d
  ), contrib as (
    select coalesce(sum(amount) filter (where kind = 'deposit'), 0) as deposits,
           coalesce(sum(amount) filter (where kind = 'withdrawal'), 0) as withdrawals
      from public.savings_contributions where user_id = uid and date >= m_start and date < m_next
  ), bud as (
    select b.id, b.total_amount from public.budgets b where b.user_id = uid and b.month = m_start
  ), bud_cats as (
    select bc.category, bc.amount_limit,
           coalesce((select sum(amount) from tx where type = 'expense' and tx.category = bc.category), 0) as spent
      from public.budget_categories bc join bud on bud.id = bc.budget_id
  ), pays as (
    select p.amount, p.paid_on, p.due_date, bl.kind
      from public.bill_payments p join public.bills bl on bl.id = p.bill_id
     where p.user_id = uid and p.paid_on >= m_start and p.paid_on < m_next
  ), weekday as (
    select trim(to_char(date, 'Day')) as day, sum(amount) as total
      from tx where type = 'expense' group by trim(to_char(date, 'Day')), extract(isodow from date)
     order by sum(amount) desc limit 1
  )
  select jsonb_build_object(
    'month', to_char(m_start, 'YYYY-MM-DD'),
    'is_complete', today >= m_next,
    'days_counted', greatest(last_day - first_day + 1, 0),
    'income', (select coalesce(sum(amount), 0) from tx where type = 'income'),
    'expense', (select coalesce(sum(amount), 0) from tx where type = 'expense'),
    'tx_count', (select count(*) from tx),
    'expense_count', (select count(*) from tx where type = 'expense'),
    'prev_income', (select income from prev),
    'prev_expense', (select expense from prev),
    'top_categories', (select coalesce(jsonb_agg(jsonb_build_object('category', category, 'total', total, 'tx_count', tx_count)), '[]'::jsonb) from cats),
    'biggest_expense', (select to_jsonb(x) from (select title, amount, category, date from tx where type = 'expense' order by amount desc, date limit 1) x),
    'biggest_income', (select to_jsonb(x) from (select title, amount, category, date from tx where type = 'income' order by amount desc, date limit 1) x),
    'no_spend_days', (select count(*) from days where not exists (select 1 from tx where tx.type = 'expense' and tx.date = days.day)),
    'busiest_day', (select to_jsonb(weekday) from weekday),
    'goal_deposits', (select deposits from contrib),
    'goal_withdrawals', (select withdrawals from contrib),
    'goals_completed', (select coalesce(jsonb_agg(name order by completed_at), '[]'::jsonb) from public.savings_goals
                         where user_id = uid and completed_at >= m_start and completed_at < m_next),
    'budget', (select jsonb_build_object(
                 'total', bud.total_amount,
                 'categories', (select count(*) from bud_cats),
                 'categories_within', (select count(*) from bud_cats where spent <= amount_limit))
                 from bud),
    'bills_paid', (select count(*) from pays where kind = 'bill'),
    'bills_total', (select coalesce(sum(amount), 0) from pays where kind = 'bill'),
    'bills_on_time', (select count(*) from pays where kind = 'bill' and paid_on <= due_date),
    'subscriptions_paid', (select count(*) from pays where kind = 'subscription'),
    'subscriptions_total', (select coalesce(sum(amount), 0) from pays where kind = 'subscription'),
    'split_received', (select coalesce(sum(sh.amount), 0) from public.split_shares sh join public.splits s on s.id = sh.split_id
                        where s.created_by = uid and (sh.user_id is null or sh.user_id <> uid) and sh.status = 'received'
                          and (sh.received_at at time zone 'Asia/Manila')::date >= m_start
                          and (sh.received_at at time zone 'Asia/Manila')::date < m_next),
    'split_paid', (select coalesce(sum(sh.amount), 0) from public.split_shares sh join public.splits s on s.id = sh.split_id
                    where sh.user_id = uid and s.created_by <> uid and sh.status in ('paid', 'received')
                      and (sh.paid_at at time zone 'Asia/Manila')::date >= m_start
                      and (sh.paid_at at time zone 'Asia/Manila')::date < m_next),
    'challenge_checkins', (select count(*) from public.challenge_progress where user_id = uid and date >= m_start and date < m_next),
    'challenge_saved', (select coalesce(sum(amount), 0) from public.challenge_progress where user_id = uid and date >= m_start and date < m_next)
  ) into result;

  return result;
end;
$$;

-- -----------------------------------------------------------------------------
-- Grants
-- -----------------------------------------------------------------------------
revoke execute on function public.is_split_member(uuid) from public, anon;
grant execute on function public.is_split_member(uuid) to authenticated;
revoke execute on function public.split_people() from public, anon;
grant execute on function public.split_people() to authenticated;
revoke execute on function public.create_split(text, numeric, jsonb, date, text, text, boolean, text) from public, anon;
grant execute on function public.create_split(text, numeric, jsonb, date, text, text, boolean, text) to authenticated;
revoke execute on function public.mark_split_share_paid(uuid, boolean, text, text, date) from public, anon;
grant execute on function public.mark_split_share_paid(uuid, boolean, text, text, date) to authenticated;
revoke execute on function public.undo_split_share_paid(uuid) from public, anon;
grant execute on function public.undo_split_share_paid(uuid) to authenticated;
revoke execute on function public.confirm_split_share(uuid, boolean) from public, anon;
grant execute on function public.confirm_split_share(uuid, boolean) to authenticated;
revoke execute on function public.remind_split_share(uuid) from public, anon;
grant execute on function public.remind_split_share(uuid) to authenticated;
revoke execute on function public.pay_bill(uuid, date, numeric, boolean, text) from public, anon;
grant execute on function public.pay_bill(uuid, date, numeric, boolean, text) to authenticated;
revoke execute on function public.get_month_recap(date, date) from public, anon;
grant execute on function public.get_month_recap(date, date) to authenticated;
revoke execute on function public.refresh_notifications(date) from public, anon;
grant execute on function public.refresh_notifications(date) to authenticated;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
revoke execute on function private.peso(numeric) from public, anon, authenticated;
revoke execute on function private.refresh_split_settled(uuid) from public, anon, authenticated;
revoke execute on function private.notify_split_deleted() from public, anon, authenticated;
