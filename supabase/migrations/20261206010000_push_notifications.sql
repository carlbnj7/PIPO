-- =============================================================================
-- PIPO — real phone notifications (Web Push)
--
--   phone subscribes ──► public.push_subscriptions (RLS, owner-only)
--   any new row in public.notifications
--        └─► trigger private.dispatch_push() ──pg_net──► POST {app}/api/push/dispatch
--                                                        (signed with a shared secret)
--                                                        └─► Web Push to each device
--   pg_cron, every day 08:00 Asia/Manila ──► bill reminders + monthly summary for everyone
--
-- Push is optional: until private.push_config has a row, nothing is sent and the app
-- keeps working with in-app notifications only. Free tier friendly (pg_net, pg_cron).
-- =============================================================================

create extension if not exists pg_net with schema extensions;

-- -----------------------------------------------------------------------------
-- Private schema: not exposed through the Data API, no grants to app roles.
-- -----------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.push_config (
  id            boolean primary key default true check (id),
  dispatch_url  text not null check (dispatch_url ~ '^https?://'),
  secret        text not null check (length(secret) >= 32)
);
revoke all on private.push_config from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Device subscriptions
-- -----------------------------------------------------------------------------
create table public.push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint      text not null unique check (endpoint ~ '^https?://'),
  p256dh        text not null,
  auth          text not null,
  user_agent    text,
  created_at    timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()));
-- Inserts go through register_push_subscription() only.

-- A device endpoint belongs to whoever is signed in on that device right now. If another
-- account used this phone before, its old registration is replaced, so notifications never
-- reach the wrong person. Endpoints are unguessable capability URLs known only to the device.
create or replace function public.register_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
) returns void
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
  if p_endpoint !~ '^https?://' or length(p_endpoint) > 2048 or length(p_p256dh) > 256 or length(p_auth) > 256 then
    raise exception 'Invalid push subscription';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (uid, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300));
end;
$$;

create or replace function public.unregister_push_subscription(p_endpoint text)
returns void
language sql
security invoker
set search_path = public
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

-- Called by the dispatch route when a push service reports a subscription as gone (404/410).
-- Requires the shared secret, so the route can use the public anon key: no service-role key.
create or replace function public.prune_push_subscription(p_secret text, p_endpoint text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  cfg private.push_config;
begin
  select * into cfg from private.push_config where id;
  if not found or p_secret is distinct from cfg.secret then
    raise exception 'Not allowed';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
end;
$$;

-- -----------------------------------------------------------------------------
-- New notification → push to the owner's devices
-- -----------------------------------------------------------------------------
create or replace function private.dispatch_push()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cfg private.push_config;
  subs jsonb;
begin
  select * into cfg from private.push_config where id;
  if not found then
    return new;
  end if;

  select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'keys', jsonb_build_object('p256dh', s.p256dh, 'auth', s.auth)))
    into subs
    from public.push_subscriptions s
   where s.user_id = new.user_id;
  if subs is null then
    return new;
  end if;

  perform net.http_post(
    url := cfg.dispatch_url,
    body := jsonb_build_object(
      'notification', jsonb_build_object(
        'id', new.id, 'type', new.type, 'title', new.title, 'body', new.body, 'link', new.link),
      'subscriptions', subs),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || cfg.secret),
    timeout_milliseconds := 8000
  );
  return new;
exception when others then
  -- Push is best-effort: never let it block saving a transaction or a notification.
  raise warning 'PIPO push dispatch skipped: %', sqlerrm;
  return new;
end;
$$;

create trigger notifications_dispatch_push
  after insert on public.notifications
  for each row execute function private.dispatch_push();

-- -----------------------------------------------------------------------------
-- Daily job: time-based notifications (bill reminders, monthly summary) for every user,
-- so reminders arrive even when the app has not been opened.
-- Reuses public.refresh_notifications() unchanged by running it as each user in turn.
-- -----------------------------------------------------------------------------
create or replace function private.daily_notifications()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  u record;
  total integer := 0;
  today date := (now() at time zone 'Asia/Manila')::date;
begin
  for u in
    select p.user_id
      from public.user_preferences p
     where p.notify_bills or p.notify_summary
  loop
    perform set_config('request.jwt.claims', json_build_object('sub', u.user_id, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', u.user_id::text, true);
    total := total + coalesce(public.refresh_notifications(today), 0);
  end loop;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  return total;
end;
$$;

-- Schedule with pg_cron when it is available (Supabase: Database → Extensions → pg_cron).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('pipo-daily-notifications', '0 0 * * *', 'select private.daily_notifications()');
  else
    raise notice 'pg_cron not available: run "select private.daily_notifications();" daily another way.';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Grants
-- -----------------------------------------------------------------------------
revoke execute on function public.register_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.register_push_subscription(text, text, text, text) to authenticated;
revoke execute on function public.unregister_push_subscription(text) from public, anon;
grant execute on function public.unregister_push_subscription(text) to authenticated;
revoke execute on function public.prune_push_subscription(text, text) from public;
grant execute on function public.prune_push_subscription(text, text) to anon, authenticated;
revoke execute on function private.dispatch_push() from public, anon, authenticated;
revoke execute on function private.daily_notifications() from public, anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
