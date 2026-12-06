-- =============================================================================
-- IPON — initial schema
-- Save Smart. Spend Wisely. Live Better.
--
-- Money is always NUMERIC(14,2). Never floating point.
-- Every table has Row Level Security enabled; a user can only ever see and
-- change rows where user_id = auth.uid().
--
-- Accounting model (prevents double counting):
--   cash balance = income - expenses
--                  - goal deposits taken from balance
--                  + goal withdrawals returned to balance
--   total savings = sum(savings_goals.current_amount)
-- Goal contributions are NOT expenses. savings_goals.current_amount is kept in
-- sync by a trigger on savings_contributions in the same database transaction.
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------
create table public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  full_name       text not null default '' check (char_length(full_name) <= 120),
  avatar_url      text,
  monthly_income  numeric(14,2) check (monthly_income is null or monthly_income >= 0),
  onboarded       boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- user_preferences
-- -----------------------------------------------------------------------------
create table public.user_preferences (
  user_id               uuid primary key references auth.users (id) on delete cascade,
  currency              text not null default 'PHP' check (currency ~ '^[A-Z]{3}$'),
  theme                 text not null default 'system' check (theme in ('light', 'dark', 'system')),
  date_format           text not null default 'MMM d, yyyy'
                        check (date_format in ('MMM d, yyyy', 'dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd')),
  hide_amounts          boolean not null default false,
  daily_limit_enabled   boolean not null default false,
  notify_budget         boolean not null default true,
  notify_bills          boolean not null default true,
  notify_goals          boolean not null default true,
  notify_challenges     boolean not null default true,
  notify_summary        boolean not null default true,
  bill_reminder_days    smallint not null default 3 check (bill_reminder_days between 0 and 30),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- transactions (income & expenses)
-- -----------------------------------------------------------------------------
create table public.transactions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title           text not null check (char_length(title) between 1 and 120),
  amount          numeric(14,2) not null check (amount > 0),
  type            text not null check (type in ('income', 'expense')),
  category        text not null check (char_length(category) between 1 and 60),
  date            date not null default current_date,
  payment_method  text not null default 'cash'
                  check (payment_method in ('cash', 'bank_transfer', 'gcash', 'maya', 'other')),
  notes           text check (notes is null or char_length(notes) <= 1000),
  bill_id         uuid,
  income_schedule_id uuid,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index transactions_user_date_idx on public.transactions (user_id, date desc);
create index transactions_user_type_date_idx on public.transactions (user_id, type, date);
create index transactions_user_category_idx on public.transactions (user_id, category);

-- -----------------------------------------------------------------------------
-- savings goals ("Ipon Goals")
-- -----------------------------------------------------------------------------
create table public.savings_goals (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 80),
  description     text check (description is null or char_length(description) <= 500),
  target_amount   numeric(14,2) not null check (target_amount > 0),
  current_amount  numeric(14,2) not null default 0 check (current_amount >= 0),
  target_date     date,
  icon            text not null default 'piggy-bank',
  color           text not null default '#10B981' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  status          text not null default 'active' check (status in ('active', 'completed', 'archived')),
  completed_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, user_id)
);
create index savings_goals_user_idx on public.savings_goals (user_id, status);

-- -----------------------------------------------------------------------------
-- savings contributions (deposits & withdrawals)
-- -----------------------------------------------------------------------------
create table public.savings_contributions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id         uuid not null,
  kind            text not null default 'deposit' check (kind in ('deposit', 'withdrawal')),
  amount          numeric(14,2) not null check (amount > 0),
  date            date not null default current_date,
  note            text check (note is null or char_length(note) <= 300),
  -- false for money that already existed before the user started tracking
  -- (e.g. onboarding "initial savings"); such deposits do not reduce cash.
  from_balance    boolean not null default true,
  challenge_progress_id uuid,
  created_at      timestamptz not null default now(),
  -- composite FK guarantees a contribution can only point at the owner's goal
  foreign key (goal_id, user_id) references public.savings_goals (id, user_id) on delete cascade
);
create index savings_contributions_goal_idx on public.savings_contributions (goal_id, date desc);
create index savings_contributions_user_date_idx on public.savings_contributions (user_id, date);

-- -----------------------------------------------------------------------------
-- budgets (monthly overall) & budget_categories (per-category limits)
-- -----------------------------------------------------------------------------
create table public.budgets (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month           date not null check (extract(day from month) = 1),
  total_amount    numeric(14,2) not null check (total_amount >= 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (user_id, month),
  unique (id, user_id)
);

create table public.budget_categories (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  budget_id       uuid not null,
  category        text not null check (char_length(category) between 1 and 60),
  amount_limit    numeric(14,2) not null check (amount_limit >= 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (budget_id, category),
  foreign key (budget_id, user_id) references public.budgets (id, user_id) on delete cascade
);
create index budget_categories_user_idx on public.budget_categories (user_id);

-- -----------------------------------------------------------------------------
-- bills & bill payments
-- -----------------------------------------------------------------------------
create table public.bills (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 80),
  amount          numeric(14,2) not null check (amount > 0),
  category        text not null default 'Bills and Utilities',
  due_date        date not null,
  recurrence      text not null default 'monthly'
                  check (recurrence in ('once', 'weekly', 'monthly', 'yearly', 'custom')),
  interval_days   integer check (interval_days is null or interval_days between 1 and 366),
  notes           text check (notes is null or char_length(notes) <= 500),
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, user_id),
  check (recurrence <> 'custom' or interval_days is not null)
);
create index bills_user_due_idx on public.bills (user_id, is_active, due_date);

create table public.bill_payments (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bill_id         uuid not null,
  amount          numeric(14,2) not null check (amount > 0),
  due_date        date not null,
  paid_on         date not null default current_date,
  transaction_id  uuid references public.transactions (id) on delete set null,
  created_at      timestamptz not null default now(),
  foreign key (bill_id, user_id) references public.bills (id, user_id) on delete cascade
);
create index bill_payments_user_idx on public.bill_payments (user_id, paid_on desc);

alter table public.transactions
  add constraint transactions_bill_fk foreign key (bill_id) references public.bills (id) on delete set null;

-- -----------------------------------------------------------------------------
-- income schedules (allowance / salary tracker)
-- -----------------------------------------------------------------------------
create table public.income_schedules (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 80),
  amount          numeric(14,2) not null check (amount > 0),
  category        text not null default 'Allowance',
  frequency       text not null default 'weekly' check (frequency in ('once', 'daily', 'weekly', 'monthly')),
  next_date       date not null default current_date,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, user_id)
);
create index income_schedules_user_idx on public.income_schedules (user_id, is_active);

alter table public.transactions
  add constraint transactions_income_schedule_fk foreign key (income_schedule_id)
  references public.income_schedules (id) on delete set null;

-- -----------------------------------------------------------------------------
-- savings challenges & progress
-- -----------------------------------------------------------------------------
create table public.savings_challenges (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind            text not null check (kind in ('30_day', '52_week', 'no_spend', 'custom')),
  title           text not null check (char_length(title) between 1 and 80),
  description     text check (description is null or char_length(description) <= 500),
  cadence         text not null check (cadence in ('daily', 'weekly')),
  total_periods   integer not null check (total_periods between 1 and 366),
  base_amount     numeric(14,2) not null default 0 check (base_amount >= 0),
  -- 52-week challenge: 'fixed' saves base_amount every week,
  -- 'incremental' saves base_amount * week_number.
  amount_mode     text not null default 'fixed' check (amount_mode in ('fixed', 'incremental')),
  start_date      date not null default current_date,
  status          text not null default 'active' check (status in ('active', 'paused', 'completed', 'abandoned')),
  goal_id         uuid references public.savings_goals (id) on delete set null,
  completed_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, user_id)
);
create index savings_challenges_user_idx on public.savings_challenges (user_id, status);

create table public.challenge_progress (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  challenge_id    uuid not null,
  period_index    integer not null check (period_index >= 1),
  date            date not null default current_date,
  amount          numeric(14,2) not null default 0 check (amount >= 0),
  created_at      timestamptz not null default now(),
  unique (challenge_id, period_index),
  foreign key (challenge_id, user_id) references public.savings_challenges (id, user_id) on delete cascade
);
create index challenge_progress_user_idx on public.challenge_progress (user_id, date);

alter table public.savings_contributions
  add constraint savings_contributions_challenge_fk foreign key (challenge_progress_id)
  references public.challenge_progress (id) on delete set null;

-- -----------------------------------------------------------------------------
-- notifications
-- -----------------------------------------------------------------------------
create table public.notifications (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type            text not null check (type in (
                    'budget_warning', 'budget_exceeded', 'bill_due', 'goal_milestone',
                    'goal_completed', 'challenge_completed', 'challenge_milestone',
                    'monthly_summary', 'system')),
  title           text not null,
  body            text not null default '',
  link            text,
  dedupe_key      text,
  read_at         timestamptz,
  created_at      timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);

-- -----------------------------------------------------------------------------
-- updated_at triggers
-- -----------------------------------------------------------------------------
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger user_preferences_updated_at before update on public.user_preferences
  for each row execute function public.set_updated_at();
create trigger transactions_updated_at before update on public.transactions
  for each row execute function public.set_updated_at();
create trigger savings_goals_updated_at before update on public.savings_goals
  for each row execute function public.set_updated_at();
create trigger budgets_updated_at before update on public.budgets
  for each row execute function public.set_updated_at();
create trigger budget_categories_updated_at before update on public.budget_categories
  for each row execute function public.set_updated_at();
create trigger bills_updated_at before update on public.bills
  for each row execute function public.set_updated_at();
create trigger income_schedules_updated_at before update on public.income_schedules
  for each row execute function public.set_updated_at();
create trigger savings_challenges_updated_at before update on public.savings_challenges
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- New user bootstrap: create profile + preferences rows on sign-up
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;

  insert into public.user_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Notification helper (respects user preferences, de-duplicates)
-- -----------------------------------------------------------------------------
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
    if p_type in ('goal_milestone', 'goal_completed') and not prefs.notify_goals then return; end if;
    if p_type in ('challenge_completed', 'challenge_milestone') and not prefs.notify_challenges then return; end if;
    if p_type = 'monthly_summary' and not prefs.notify_summary then return; end if;
  end if;

  insert into public.notifications (user_id, type, title, body, link, dedupe_key)
  values (p_user_id, p_type, p_title, p_body, p_link, p_dedupe_key)
  on conflict (user_id, dedupe_key) do nothing;
end;
$$;

-- -----------------------------------------------------------------------------
-- Keep savings_goals.current_amount consistent with contributions.
-- Uses delta updates (current_amount = current_amount + delta) so concurrent
-- contributions serialise on the goal row lock and never lose updates.
-- The CHECK (current_amount >= 0) rejects over-withdrawals atomically.
-- -----------------------------------------------------------------------------
create or replace function public.apply_contribution()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  delta numeric(14,2);
  g public.savings_goals;
  old_pct numeric;
  new_pct numeric;
  milestone int;
begin
  if tg_op = 'INSERT' then
    delta := case when new.kind = 'deposit' then new.amount else -new.amount end;
    update public.savings_goals
       set current_amount = current_amount + delta
     where id = new.goal_id and user_id = new.user_id
     returning * into g;
  elsif tg_op = 'DELETE' then
    delta := case when old.kind = 'deposit' then -old.amount else old.amount end;
    update public.savings_goals
       set current_amount = current_amount + delta
     where id = old.goal_id and user_id = old.user_id
     returning * into g;
  end if;

  if g.id is null then
    return coalesce(new, old);
  end if;

  -- completion / re-opening
  if g.current_amount >= g.target_amount and g.status = 'active' then
    update public.savings_goals set status = 'completed', completed_at = now() where id = g.id;
    perform public.push_notification(
      g.user_id, 'goal_completed',
      'Goal completed: ' || g.name,
      'Amazing! You reached your ' || g.name || ' target. PIPO is so proud of you!',
      '/goals/' || g.id, 'goal_completed:' || g.id);
  elsif g.current_amount < g.target_amount and g.status = 'completed' then
    update public.savings_goals set status = 'active', completed_at = null where id = g.id;
  elsif tg_op = 'INSERT' and delta > 0 and g.status = 'active' then
    -- 25 / 50 / 75 % milestones
    old_pct := ((g.current_amount - delta) / g.target_amount) * 100;
    new_pct := (g.current_amount / g.target_amount) * 100;
    foreach milestone in array array[75, 50, 25] loop
      if old_pct < milestone and new_pct >= milestone then
        perform public.push_notification(
          g.user_id, 'goal_milestone',
          g.name || ' is ' || milestone || '% funded',
          'You''re getting closer to your goal! Keep it up.',
          '/goals/' || g.id, 'goal_milestone:' || g.id || ':' || milestone);
        exit;
      end if;
    end loop;
  end if;

  return coalesce(new, old);
end;
$$;

create trigger savings_contributions_apply
  after insert or delete on public.savings_contributions
  for each row execute function public.apply_contribution();

-- Contributions are immutable (edit = delete + re-add) so the cached
-- current_amount can never drift.
create or replace function public.block_contribution_update()
returns trigger language plpgsql as $$
begin
  -- only the challenge link may change (set null when a challenge is deleted)
  if new.amount is distinct from old.amount or new.kind is distinct from old.kind
     or new.goal_id is distinct from old.goal_id or new.user_id is distinct from old.user_id
     or new.from_balance is distinct from old.from_balance or new.date is distinct from old.date then
    raise exception 'Savings contributions cannot be edited. Delete it and add a new one instead.';
  end if;
  return new;
end;
$$;
create trigger savings_contributions_no_update
  before update on public.savings_contributions
  for each row execute function public.block_contribution_update();

-- When a goal's target changes, re-evaluate completion.
create or replace function public.goal_target_changed()
returns trigger
language plpgsql
as $$
begin
  if new.target_amount is distinct from old.target_amount then
    if new.current_amount >= new.target_amount and new.status = 'active' then
      new.status := 'completed';
      new.completed_at := now();
    elsif new.current_amount < new.target_amount and new.status = 'completed' then
      new.status := 'active';
      new.completed_at := null;
    end if;
  end if;
  return new;
end;
$$;
create trigger savings_goals_target_changed
  before update on public.savings_goals
  for each row execute function public.goal_target_changed();

-- Users may not tamper with the cached balance directly.
create or replace function public.protect_goal_amount()
returns trigger
language plpgsql
as $$
begin
  if new.current_amount is distinct from old.current_amount
     and pg_trigger_depth() = 1 then
    raise exception 'current_amount is managed by savings contributions';
  end if;
  return new;
end;
$$;
create trigger savings_goals_protect_amount
  before update on public.savings_goals
  for each row execute function public.protect_goal_amount();

create or replace function public.protect_goal_amount_insert()
returns trigger
language plpgsql
as $$
begin
  new.current_amount := 0;
  new.status := 'active';
  new.completed_at := null;
  return new;
end;
$$;
create trigger savings_goals_insert_defaults
  before insert on public.savings_goals
  for each row execute function public.protect_goal_amount_insert();

-- -----------------------------------------------------------------------------
-- Budget notifications on new / changed expenses
-- -----------------------------------------------------------------------------
create or replace function public.check_budget_after_expense()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  m date;
  b public.budgets;
  cat_limit numeric(14,2);
  spent numeric(14,2);
  pct numeric;
  label text;
begin
  if new.type <> 'expense' then
    return new;
  end if;

  m := date_trunc('month', new.date)::date;
  select * into b from public.budgets where user_id = new.user_id and month = m;
  if not found then
    return new;
  end if;

  -- category budget
  select amount_limit into cat_limit
    from public.budget_categories
   where budget_id = b.id and category = new.category;

  if found and cat_limit > 0 then
    select coalesce(sum(amount), 0) into spent
      from public.transactions
     where user_id = new.user_id and type = 'expense' and category = new.category
       and date >= m and date < (m + interval '1 month');
    pct := spent / cat_limit * 100;
    label := lower(new.category);
    if pct >= 100 then
      perform public.push_notification(new.user_id, 'budget_exceeded',
        'You''ve exceeded your ' || label || ' budget',
        'You''ve spent ' || round(pct) || '% of this month''s ' || label || ' budget. Let''s plan the rest of the month together.',
        '/budgets', 'budget:' || b.id || ':' || new.category || ':100');
    elsif pct >= 90 then
      perform public.push_notification(new.user_id, 'budget_warning',
        'Your ' || label || ' budget is almost exhausted',
        'You''ve used ' || round(pct) || '% of your ' || label || ' budget this month.',
        '/budgets', 'budget:' || b.id || ':' || new.category || ':90');
    elsif pct >= 70 then
      perform public.push_notification(new.user_id, 'budget_warning',
        'You''ve used 70% of your ' || label || ' budget',
        'Heads up — ' || round(pct) || '% of your ' || label || ' budget is used.',
        '/budgets', 'budget:' || b.id || ':' || new.category || ':70');
    end if;
  end if;

  -- overall budget
  if b.total_amount > 0 then
    select coalesce(sum(amount), 0) into spent
      from public.transactions
     where user_id = new.user_id and type = 'expense'
       and date >= m and date < (m + interval '1 month');
    pct := spent / b.total_amount * 100;
    if pct >= 100 then
      perform public.push_notification(new.user_id, 'budget_exceeded',
        'Monthly budget exceeded',
        'Your spending this month has passed your overall budget.',
        '/budgets', 'budget:' || b.id || ':total:100');
    elsif pct >= 90 then
      perform public.push_notification(new.user_id, 'budget_warning',
        'Monthly budget almost used up',
        'You''ve used ' || round(pct) || '% of this month''s budget.',
        '/budgets', 'budget:' || b.id || ':total:90');
    elsif pct >= 70 then
      perform public.push_notification(new.user_id, 'budget_warning',
        'You''ve used 70% of your monthly budget',
        'You''ve used ' || round(pct) || '% of this month''s budget.',
        '/budgets', 'budget:' || b.id || ':total:70');
    end if;
  end if;

  return new;
end;
$$;

create trigger transactions_budget_check
  after insert or update of amount, category, date, type on public.transactions
  for each row execute function public.check_budget_after_expense();

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.profiles              enable row level security;
alter table public.user_preferences      enable row level security;
alter table public.transactions          enable row level security;
alter table public.savings_goals         enable row level security;
alter table public.savings_contributions enable row level security;
alter table public.budgets               enable row level security;
alter table public.budget_categories     enable row level security;
alter table public.bills                 enable row level security;
alter table public.bill_payments         enable row level security;
alter table public.income_schedules      enable row level security;
alter table public.savings_challenges    enable row level security;
alter table public.challenge_progress    enable row level security;
alter table public.notifications         enable row level security;

-- profiles: id is the user id
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "prefs_select_own" on public.user_preferences
  for select to authenticated using (user_id = (select auth.uid()));
create policy "prefs_insert_own" on public.user_preferences
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "prefs_update_own" on public.user_preferences
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Generic owner-only CRUD policies for the remaining tables
do $$
declare
  t text;
begin
  foreach t in array array[
    'transactions', 'savings_goals', 'savings_contributions', 'budgets',
    'budget_categories', 'bills', 'bill_payments', 'income_schedules',
    'savings_challenges', 'challenge_progress', 'notifications'
  ] loop
    execute format(
      'create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))',
      t || '_select_own', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))',
      t || '_insert_own', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_update_own', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))',
      t || '_delete_own', t);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: dashboard summary (all security invoker => RLS applies)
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
    -- cash balance now
    coalesce((select sum(case when type = 'income' then amount else -amount end) from tx), 0)
      - coalesce((select sum(case when kind = 'deposit' then amount else -amount end) from sc where from_balance), 0)
      as balance,
    -- cash balance at the end of the previous month
    coalesce((select sum(case when type = 'income' then amount else -amount end) from tx, bounds where tx.date < bounds.m_start), 0)
      - coalesce((select sum(case when kind = 'deposit' then amount else -amount end) from sc, bounds where from_balance and sc.date < bounds.m_start), 0)
      as balance_prev,
    coalesce((select sum(amount) from tx, bounds where type = 'income' and date >= m_start and date < m_next), 0),
    coalesce((select sum(amount) from tx, bounds where type = 'income' and date >= p_start and date < m_start), 0),
    coalesce((select sum(amount) from tx, bounds where type = 'expense' and date >= m_start and date < m_next), 0),
    coalesce((select sum(amount) from tx, bounds where type = 'expense' and date >= p_start and date < m_start), 0),
    coalesce((select sum(current_amount) from public.savings_goals g, uid where g.user_id = uid.id), 0),
    coalesce((select sum(case when kind = 'deposit' then amount else -amount end) from sc, bounds where sc.date < bounds.m_start), 0),
    coalesce((select sum(case when kind = 'deposit' then amount else -amount end) from sc, bounds where sc.date >= bounds.m_start and sc.date < bounds.m_next), 0)
$$;

-- RPC: cash flow buckets
create or replace function public.get_cashflow(p_from date, p_to date, p_bucket text default 'day')
returns table (bucket date, income numeric, expense numeric)
language sql
stable
security invoker
set search_path = public
as $$
  with series as (
    select generate_series(
      date_trunc(p_bucket, p_from::timestamp),
      date_trunc(p_bucket, p_to::timestamp),
      ('1 ' || p_bucket)::interval
    )::date as bucket
  ),
  agg as (
    select date_trunc(p_bucket, t.date::timestamp)::date as bucket,
           sum(case when t.type = 'income' then t.amount else 0 end) as income,
           sum(case when t.type = 'expense' then t.amount else 0 end) as expense
      from public.transactions t
     where t.user_id = auth.uid() and t.date between p_from and p_to
     group by 1
  )
  select s.bucket, coalesce(a.income, 0), coalesce(a.expense, 0)
    from series s left join agg a using (bucket)
   where p_bucket in ('day', 'week', 'month')
   order by s.bucket
$$;

-- RPC: category totals
create or replace function public.get_category_totals(p_from date, p_to date, p_type text default 'expense')
returns table (category text, total numeric, tx_count bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select category, sum(amount), count(*)
    from public.transactions
   where user_id = auth.uid() and type = p_type and date between p_from and p_to
   group by category
   order by 2 desc
$$;

-- RPC: savings flow per month (for growth charts)
create or replace function public.get_savings_flow(p_from date, p_to date)
returns table (bucket date, deposits numeric, withdrawals numeric, cumulative numeric)
language sql
stable
security invoker
set search_path = public
as $$
  with series as (
    select generate_series(date_trunc('month', p_from::timestamp), date_trunc('month', p_to::timestamp), interval '1 month')::date as bucket
  ),
  agg as (
    select date_trunc('month', date::timestamp)::date as bucket,
           sum(case when kind = 'deposit' then amount else 0 end) as deposits,
           sum(case when kind = 'withdrawal' then amount else 0 end) as withdrawals
      from public.savings_contributions
     where user_id = auth.uid() and date <= p_to
     group by 1
  ),
  opening as (
    select coalesce(sum(case when kind = 'deposit' then amount else -amount end), 0) as v
      from public.savings_contributions
     where user_id = auth.uid() and date < date_trunc('month', p_from::timestamp)::date
  )
  select s.bucket,
         coalesce(a.deposits, 0),
         coalesce(a.withdrawals, 0),
         (select v from opening) + sum(coalesce(a.deposits, 0) - coalesce(a.withdrawals, 0)) over (order by s.bucket)
    from series s left join agg a using (bucket)
   order by s.bucket
$$;

-- -----------------------------------------------------------------------------
-- RPC: pay a bill (atomic: payment history + optional expense + next due date)
-- -----------------------------------------------------------------------------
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
            'Bill payment (due ' || to_char(b.due_date, 'Mon DD, YYYY') || ')', b.id)
    returning id into tx_id;
  end if;

  insert into public.bill_payments (user_id, bill_id, amount, due_date, paid_on, transaction_id)
  values (b.user_id, b.id, amt, b.due_date, p_paid_on, tx_id);

  update public.bills
     set due_date = case recurrence
                      when 'weekly'  then (due_date + interval '7 days')::date
                      when 'monthly' then (due_date + interval '1 month')::date
                      when 'yearly'  then (due_date + interval '1 year')::date
                      when 'custom'  then (due_date + make_interval(days => interval_days))::date
                      else due_date
                    end,
         is_active = (recurrence <> 'once')
   where id = b.id
  returning * into b;

  return b;
end;
$$;

-- RPC: undo the most recent bill payment
create or replace function public.undo_bill_payment(p_payment_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  p public.bill_payments;
begin
  select * into p from public.bill_payments where id = p_payment_id and user_id = auth.uid() for update;
  if not found then
    raise exception 'Payment not found';
  end if;
  if exists (select 1 from public.bill_payments
              where bill_id = p.bill_id and user_id = p.user_id and created_at > p.created_at) then
    raise exception 'Only the most recent payment of a bill can be undone';
  end if;
  update public.bills set due_date = p.due_date, is_active = true where id = p.bill_id;
  if p.transaction_id is not null then
    delete from public.transactions where id = p.transaction_id;
  end if;
  delete from public.bill_payments where id = p.id;
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: receive scheduled income (allowance / salary). Never automatic —
-- the user confirms receipt, then the next date advances.
-- -----------------------------------------------------------------------------
create or replace function public.receive_income(
  p_schedule_id uuid,
  p_date date default current_date,
  p_amount numeric default null,
  p_payment_method text default 'cash'
) returns public.income_schedules
language plpgsql
security invoker
set search_path = public
as $$
declare
  s public.income_schedules;
begin
  select * into s from public.income_schedules where id = p_schedule_id and user_id = auth.uid() for update;
  if not found then
    raise exception 'Income schedule not found';
  end if;
  if not s.is_active then
    raise exception 'This income schedule is inactive';
  end if;

  insert into public.transactions (user_id, title, amount, type, category, date, payment_method, income_schedule_id)
  values (s.user_id, s.name, coalesce(p_amount, s.amount), 'income', s.category, p_date, p_payment_method, s.id);

  update public.income_schedules
     set next_date = case frequency
                       when 'daily'   then (greatest(next_date, p_date) + interval '1 day')::date
                       when 'weekly'  then (next_date + interval '7 days')::date
                       when 'monthly' then (next_date + interval '1 month')::date
                       else next_date
                     end,
         is_active = (frequency <> 'once')
   where id = s.id
  returning * into s;

  return s;
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: challenge check-in / undo (atomic, optionally funds a linked goal)
-- -----------------------------------------------------------------------------
create or replace function public.challenge_check_in(
  p_challenge_id uuid,
  p_period_index integer,
  p_amount numeric default 0,
  p_date date default current_date
) returns public.challenge_progress
language plpgsql
security invoker
set search_path = public
as $$
declare
  c public.savings_challenges;
  p public.challenge_progress;
  done_count integer;
  goal_ok boolean;
begin
  select * into c from public.savings_challenges where id = p_challenge_id and user_id = auth.uid() for update;
  if not found then
    raise exception 'Challenge not found';
  end if;
  if c.status <> 'active' then
    raise exception 'Resume the challenge before checking in';
  end if;
  if p_period_index < 1 or p_period_index > c.total_periods then
    raise exception 'Invalid period';
  end if;
  if p_amount < 0 then
    raise exception 'Amount cannot be negative';
  end if;

  insert into public.challenge_progress (user_id, challenge_id, period_index, date, amount)
  values (c.user_id, c.id, p_period_index, p_date, p_amount)
  returning * into p;

  if c.goal_id is not null and p_amount > 0 then
    select exists (select 1 from public.savings_goals where id = c.goal_id and user_id = c.user_id and status <> 'archived')
      into goal_ok;
    if goal_ok then
      insert into public.savings_contributions (user_id, goal_id, kind, amount, date, note, challenge_progress_id)
      values (c.user_id, c.goal_id, 'deposit', p_amount, p_date,
              c.title || ' — ' || case when c.cadence = 'daily' then 'Day ' else 'Week ' end || p_period_index, p.id);
    end if;
  end if;

  select count(*) into done_count from public.challenge_progress where challenge_id = c.id;

  if done_count >= c.total_periods then
    update public.savings_challenges set status = 'completed', completed_at = now() where id = c.id;
    perform public.push_notification(c.user_id, 'challenge_completed',
      'Challenge completed: ' || c.title,
      'You finished every ' || case when c.cadence = 'daily' then 'day' else 'week' end || '. What a habit!',
      '/challenges', 'challenge_completed:' || c.id);
  elsif done_count in (7, 14, 21, 26, 30, 40) or done_count * 2 = c.total_periods then
    perform public.push_notification(c.user_id, 'challenge_milestone',
      c.title || ': ' || done_count || ' check-ins',
      'You''re ' || round(done_count::numeric / c.total_periods * 100) || '% of the way there. Keep going!',
      '/challenges', 'challenge_milestone:' || c.id || ':' || done_count);
  end if;

  return p;
end;
$$;

create or replace function public.challenge_undo(p_progress_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  p public.challenge_progress;
begin
  select * into p from public.challenge_progress where id = p_progress_id and user_id = auth.uid();
  if not found then
    raise exception 'Check-in not found';
  end if;
  -- remove the linked goal deposit first (its trigger reverses the goal amount)
  delete from public.savings_contributions where challenge_progress_id = p.id;
  delete from public.challenge_progress where id = p.id;
  update public.savings_challenges
     set status = 'active', completed_at = null
   where id = p.challenge_id and status = 'completed';
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: generate time-based notifications (bills due soon, monthly summary).
-- Called by the app on load; idempotent thanks to dedupe keys.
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
    perform public.push_notification(uid, 'bill_due',
      case when b.due_date < p_today then b.name || ' is overdue'
           when b.due_date = p_today then b.name || ' is due today'
           else b.name || ' is due ' || to_char(b.due_date, 'Mon DD') end,
      'Amount due: ' || to_char(b.amount, 'FM999,999,999,990.00') || '. Mark it as paid once settled.',
      '/bills', 'bill_due:' || b.id || ':' || b.due_date);
  end loop;

  -- monthly summary for last month, only if there was activity
  select coalesce(sum(amount) filter (where type = 'income'), 0),
         coalesce(sum(amount) filter (where type = 'expense'), 0)
    into inc, exp
    from public.transactions
   where user_id = uid and date >= prev_start and date < this_start;
  if inc > 0 or exp > 0 then
    perform public.push_notification(uid, 'monthly_summary',
      'Your ' || trim(to_char(prev_start, 'Month')) || ' summary is ready',
      'Income ' || to_char(inc, 'FM999,999,999,990.00') || ' · Expenses ' || to_char(exp, 'FM999,999,999,990.00')
        || ' · Net ' || to_char(inc - exp, 'FM999,999,999,990.00'),
      '/reports', 'summary:' || to_char(prev_start, 'YYYY-MM'));
  end if;

  select count(*) into after_count from public.notifications where user_id = uid;
  return after_count - before_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: delete my account (cascades to every table through auth.users FKs)
-- -----------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;
  -- avatar files are removed by the app through the Storage API beforehand
  delete from auth.users where id = uid;
end;
$$;

-- Lock down function execution to signed-in users only.
revoke execute on function public.delete_my_account() from public, anon;
revoke execute on function public.push_notification(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.push_notification(uuid, text, text, text, text, text) to authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.get_financial_summary(date) to authenticated;
grant execute on function public.get_cashflow(date, date, text) to authenticated;
grant execute on function public.get_category_totals(date, date, text) to authenticated;
grant execute on function public.get_savings_flow(date, date) to authenticated;
grant execute on function public.pay_bill(uuid, date, numeric, boolean, text) to authenticated;
grant execute on function public.undo_bill_payment(uuid) to authenticated;
grant execute on function public.receive_income(uuid, date, numeric, text) to authenticated;
grant execute on function public.challenge_check_in(uuid, integer, numeric, date) to authenticated;
grant execute on function public.challenge_undo(uuid) to authenticated;
grant execute on function public.refresh_notifications(date) to authenticated;

-- -----------------------------------------------------------------------------
-- Storage: avatars bucket (public read, owner-only write under <uid>/...)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

create policy "avatars_public_read" on storage.objects
  for select using (bucket_id = 'avatars');
create policy "avatars_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
