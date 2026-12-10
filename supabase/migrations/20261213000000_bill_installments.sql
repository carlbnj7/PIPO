-- =============================================================================
-- PIPO: installment bills (a repeating bill that stops after N payments)
--
--   * payments_total: how many payments the bill has in all, e.g. 2 for a
--     two-month installment due Jan 5 and Feb 5. NULL means it never ends.
--   * payments_made: how many have been marked paid. pay_bill() adds one and
--     undo_bill_payment() takes one back. When the last one is paid the bill
--     is settled (is_active = false) and keeps the date of its last payment.
-- =============================================================================

alter table public.bills
  add column if not exists payments_total smallint,
  add column if not exists payments_made smallint not null default 0;

alter table public.bills
  add constraint bills_payments_total_check check (payments_total is null or payments_total between 1 and 360),
  add constraint bills_payments_made_check check (payments_made >= 0);

-- Count the payments existing bills already have, so "x of y paid" is right if
-- someone later turns an existing bill into an installment.
update public.bills b
   set payments_made = least(32767, (select count(*) from public.bill_payments p where p.bill_id = b.id));

-- Schedule defaults (from 20261212000000_bill_schedules.sql) plus the payment
-- count rules: a one-time bill has no count, a bill with every payment made is
-- settled, and giving a finished plan more payments makes it active again.
create or replace function public.bills_schedule_defaults()
returns trigger
language plpgsql
set search_path = public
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

  if new.recurrence = 'once' then
    new.payments_total := null;
  end if;
  if new.payments_total is not null and new.payments_made >= new.payments_total then
    new.is_active := false;
  elsif tg_op = 'UPDATE' and not old.is_active and new.recurrence <> 'once'
        and new.payments_total is distinct from old.payments_total then
    new.is_active := true;
  end if;
  return new;
end;
$$;

-- pay_bill: as before, but counts the payment and settles the bill after the
-- last one instead of moving it to another due date.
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
            case when b.payments_total is not null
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

-- undo_bill_payment: as before, and takes the payment back off the count.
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
  update public.bills
     set due_date = p.due_date,
         is_active = true,
         payments_made = greatest(payments_made - 1, 0)
   where id = p.bill_id;
  if p.transaction_id is not null then
    delete from public.transactions where id = p.transaction_id;
  end if;
  delete from public.bill_payments where id = p.id;
end;
$$;

revoke execute on function public.pay_bill(uuid, date, numeric, boolean, text) from public, anon;
revoke execute on function public.undo_bill_payment(uuid) from public, anon;
grant execute on function public.pay_bill(uuid, date, numeric, boolean, text) to authenticated;
grant execute on function public.undo_bill_payment(uuid) to authenticated;
