-- =============================================================================
-- PIPO: installment alerts
--
--   * Bill reminders for installments say which payment it is, how many are
--     left and when the installment completes ("Phone: payment 2 of 3 is due
--     Feb 05 ... 1 payment left after this, completes Mar 05, 2027").
--   * The last payment gets its own wording.
--   * When the last payment is marked paid, a "fully paid" notification is
--     sent (in the app and as a phone notification), under the Bills switch.
-- =============================================================================

-- New notification type -------------------------------------------------------
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'budget_warning', 'budget_exceeded', 'bill_due', 'bill_paid_off', 'goal_milestone',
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
    if p_type in ('bill_due', 'bill_paid_off') and not prefs.notify_bills then return; end if;
    if p_type in ('goal_milestone', 'goal_completed', 'goal_activity') and not prefs.notify_goals then return; end if;
    if p_type in ('challenge_completed', 'challenge_milestone') and not prefs.notify_challenges then return; end if;
    if p_type = 'monthly_summary' and not prefs.notify_summary then return; end if;
  end if;

  insert into public.notifications (user_id, type, title, body, link, dedupe_key)
  values (p_user_id, p_type, p_title, p_body, p_link, p_dedupe_key)
  on conflict (user_id, dedupe_key) do nothing;
end;
$$;

-- Due date of the last of p_left payments, the first being due on p_due ------
create or replace function public.bill_last_due(
  p_recurrence text, p_count integer, p_interval_days integer, p_anchor date, p_due date, p_left integer
) returns date
language plpgsql
immutable
set search_path = public
as $$
declare
  d date := p_due;
begin
  for i in 2 .. least(coalesce(p_left, 1), 400) loop
    d := public.bill_next_due(p_recurrence, p_count, p_interval_days, p_anchor, d);
  end loop;
  return d;
end;
$$;

-- Bill reminders (same as before, with installment wording) + monthly summary --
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

    perform public.push_notification(uid, 'bill_due', title, body,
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

-- "Fully paid" notification when an installment is finished ------------------
create or replace function private.notify_installment_done()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  paid numeric;
begin
  if old.is_active and not new.is_active
     and new.payments_total is not null and new.payments_made >= new.payments_total then
    select coalesce(sum(amount), 0) into paid from public.bill_payments where bill_id = new.id;
    perform public.push_notification(new.user_id, 'bill_paid_off',
      new.name || ' is fully paid',
      'All ' || new.payments_total || case when new.payments_total = 1 then ' payment is' else ' payments are' end
        || ' done' || case when paid > 0 then ' (₱' || to_char(paid, 'FM999,999,999,990.00') || ' in total)' else '' end
        || '. Congratulations on finishing it!',
      '/bills', 'bill_paid_off:' || new.id || ':' || new.payments_total);
  end if;
  return new;
end;
$$;
create trigger bills_installment_done
  after update on public.bills
  for each row when (old.is_active and not new.is_active and new.payments_total is not null)
  execute function private.notify_installment_done();

-- Grants -----------------------------------------------------------------------
revoke execute on function private.notify_installment_done() from public, anon, authenticated;
revoke execute on function public.bill_last_due(text, integer, integer, date, date, integer) from public, anon;
grant execute on function public.bill_last_due(text, integer, integer, date, date, integer) to authenticated;
revoke execute on function public.refresh_notifications(date) from public, anon;
grant execute on function public.refresh_notifications(date) to authenticated;
