-- =============================================================================
-- PIPO: home-screen and lock-screen widgets
--
-- A widget can't sign in, so each one gets its own "widget key": a long random
-- secret made in Settings -> Widgets. Only its SHA-256 hash is stored. With the
-- key, widget_summary() returns a small read-only summary (balance, budget left,
-- next bills) for that one user and nothing else. A key can be removed at any
-- time, and can hide amounts (for lock screens).
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

create table public.widget_tokens (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  token_hash    text not null unique,
  label         text not null check (char_length(label) between 1 and 40),
  hide_amounts  boolean not null default false,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);
create index widget_tokens_user_idx on public.widget_tokens (user_id, created_at desc);

alter table public.widget_tokens enable row level security;
create policy "widget_tokens_select_own" on public.widget_tokens
  for select to authenticated using (user_id = (select auth.uid()));
create policy "widget_tokens_update_own" on public.widget_tokens
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "widget_tokens_delete_own" on public.widget_tokens
  for delete to authenticated using (user_id = (select auth.uid()));

-- Keys are made only by create_widget_token(); the hash is never readable.
revoke all on public.widget_tokens from anon, authenticated;
grant select (id, label, hide_amounts, created_at, last_used_at) on public.widget_tokens to authenticated;
grant update (label, hide_amounts) on public.widget_tokens to authenticated;
grant delete on public.widget_tokens to authenticated;

-- Make a key. The key itself is returned once and never stored. -----------------
create or replace function public.create_widget_token(p_label text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  token text;
  lbl text := left(trim(coalesce(p_label, '')), 40);
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  if lbl = '' then lbl := 'My phone'; end if;
  if (select count(*) from public.widget_tokens where user_id = uid) >= 10 then
    raise exception 'You can have up to 10 widgets. Remove one first.';
  end if;
  token := 'pw_' || encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.widget_tokens (user_id, token_hash, label)
  values (uid, encode(extensions.digest(token, 'sha256'), 'hex'), lbl);
  return token;
end;
$$;

-- What a widget shows. Callable without signing in, but only with a valid key. --
create or replace function public.widget_summary(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  w public.widget_tokens;
  today date := (now() at time zone 'Asia/Manila')::date;
  m_start date := date_trunc('month', (now() at time zone 'Asia/Manila'))::date;
  s record;
  budget_total numeric;
  first_name text;
  bills jsonb;
  old_claims text := current_setting('request.jwt.claims', true);
  old_sub text := current_setting('request.jwt.claim.sub', true);
begin
  if p_token is null or p_token !~ '^pw_[0-9a-f]{64}$' then
    raise exception 'Invalid widget key' using errcode = '28000';
  end if;
  select * into w from public.widget_tokens
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if not found then
    raise exception 'Invalid widget key' using errcode = '28000';
  end if;
  if w.last_used_at is null or w.last_used_at < now() - interval '10 minutes' then
    update public.widget_tokens set last_used_at = now() where id = w.id;
  end if;

  -- Same numbers as the dashboard: run its summary as the key's owner.
  perform set_config('request.jwt.claims', json_build_object('sub', w.user_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', w.user_id::text, true);
  select * into s from public.get_financial_summary(today);
  perform set_config('request.jwt.claims', coalesce(old_claims, ''), true);
  perform set_config('request.jwt.claim.sub', coalesce(old_sub, ''), true);

  select total_amount into budget_total from public.budgets where user_id = w.user_id and month = m_start;
  select split_part(coalesce(nullif(trim(full_name), ''), username), ' ', 1) into first_name
    from public.profiles where id = w.user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'name', b.name, 'amount', b.amount, 'due_date', b.due_date,
           'payments_total', b.payments_total, 'payments_made', b.payments_made) order by b.due_date, b.name), '[]'::jsonb)
    into bills
    from (select * from public.bills where user_id = w.user_id and is_active order by due_date, name limit 3) b;

  return jsonb_build_object(
    'name', first_name,
    'today', today,
    'hide_amounts', w.hide_amounts,
    'balance', s.balance,
    'savings_total', s.savings_total,
    'income_month', s.income_month,
    'expense_month', s.expense_month,
    'budget_total', budget_total,
    'bills', bills);
end;
$$;

revoke execute on function public.create_widget_token(text) from public, anon;
grant execute on function public.create_widget_token(text) to authenticated;
revoke execute on function public.widget_summary(text) from public;
grant execute on function public.widget_summary(text) to anon, authenticated;
