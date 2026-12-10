-- =============================================================================
-- PIPO: flexible bill schedules
--
--   * interval_count: every N weeks / months / years (e.g. every 2 months,
--     every 3 months, every 6 months, every 2 weeks). 'custom' stays "every N days".
--   * anchor_date: the date the schedule is counted from (the due date the user
--     picked). Monthly and yearly bills are always computed from it, so a bill
--     due on the 31st comes back to the 31st after a short month (Jan 31 ->
--     Feb 28 -> Mar 31) instead of drifting to the 28th forever.
-- =============================================================================

alter table public.bills
  add column if not exists interval_count smallint not null default 1,
  add column if not exists anchor_date date;

alter table public.bills
  add constraint bills_interval_count_check check (interval_count between 1 and 52);

update public.bills set anchor_date = due_date where anchor_date is null;

-- Fill the anchor on insert (and keep it if an update leaves it out); counts only
-- apply to weekly / monthly / yearly bills.
create or replace function public.bills_schedule_defaults()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    new.anchor_date := coalesce(new.anchor_date, new.due_date);
  else
    new.anchor_date := coalesce(new.anchor_date, old.anchor_date, new.due_date);
  end if;
  if new.recurrence not in ('weekly', 'monthly', 'yearly') then
    new.interval_count := 1;
  end if;
  return new;
end;
$$;
create trigger bills_schedule_defaults
  before insert or update on public.bills
  for each row execute function public.bills_schedule_defaults();

alter table public.bills alter column anchor_date set not null;

-- Next due date after p_due for a schedule. Pure date math, no table access.
create or replace function public.bill_next_due(
  p_recurrence text,
  p_count integer,
  p_interval_days integer,
  p_anchor date,
  p_due date
) returns date
language plpgsql
immutable
set search_path = public
as $$
declare
  n integer := greatest(coalesce(p_count, 1), 1);
  a date := coalesce(p_anchor, p_due);
  steps integer;
  nxt date;
begin
  if p_recurrence = 'weekly' then
    return p_due + 7 * n;
  elsif p_recurrence = 'custom' then
    return p_due + greatest(coalesce(p_interval_days, 1), 1);
  elsif p_recurrence = 'monthly' then
    -- whole months from the anchor to the current due date, then N more
    steps := (extract(year from p_due)::int - extract(year from a)::int) * 12
           + (extract(month from p_due)::int - extract(month from a)::int);
    nxt := (a + make_interval(months => steps + n))::date;
    if nxt <= p_due then
      nxt := (p_due + make_interval(months => n))::date;
    end if;
    return nxt;
  elsif p_recurrence = 'yearly' then
    steps := extract(year from p_due)::int - extract(year from a)::int;
    nxt := (a + make_interval(years => steps + n))::date;
    if nxt <= p_due then
      nxt := (p_due + make_interval(years => n))::date;
    end if;
    return nxt;
  end if;
  return p_due;
end;
$$;

-- pay_bill: same as before, with the next due date from bill_next_due().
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
     set due_date = public.bill_next_due(recurrence, interval_count, interval_days, anchor_date, due_date),
         is_active = (recurrence <> 'once')
   where id = b.id
  returning * into b;

  return b;
end;
$$;

revoke execute on function public.bill_next_due(text, integer, integer, date, date) from public, anon;
grant execute on function public.bill_next_due(text, integer, integer, date, date) to authenticated;
grant execute on function public.pay_bill(uuid, date, numeric, boolean, text) to authenticated;
