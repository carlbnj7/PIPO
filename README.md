# PIPO — Save Smart. Spend Wisely. Live Better.

PIPO is a personal finance, budgeting and savings app made for Filipinos, installable on Android as an app (PWA). It uses PHP (₱) by default. It is named after its mascot **PIPO**, an original animated piggy bank who cheers you on and never shames you for spending.

The app is complete and runs on a real backend. Your data lives in your own Supabase Postgres database, and Row Level Security keeps each user's data separate. Every button saves, updates or deletes real records.

> **Deploying?** Follow the step-by-step guide in [DEPLOY.md](DEPLOY.md): Supabase, Vercel, email links, phone notifications and installing on Android.

## Features

| Module | What it does |
|---|---|
| **Dashboard** | Shows your cash balance, total savings, income and expenses for the month, and budget status. Also shows cash-flow and spending charts, goal progress, upcoming bills, insights and recent transactions. |
| **Transactions** | Add, edit and delete income and expenses with categories, payment methods (Cash, GCash, Maya, bank, card…), notes and dates. Includes search, filters, sorting and CSV export. |
| **Ipon Goals** | Savings goals with deposits and withdrawals. Calculates how much to save per day, week or month to hit a deadline, celebrates milestones (25/50/75/100%), and keeps a full contribution history. |
| **Friends & shared goals** | Find people by name or @username (results drop down as you type) or by **QR code**: show your code, or scan a friend's with PIPO's scanner, a photo of the code, or any phone camera. Send and accept friend requests, and invite friends to a goal so everyone adds to the same ipon. Each person sees who saved what; everyone is notified when someone adds or withdraws. |
| **Hatian (split bills)** | Split a bill with friends, and with people who aren't on PIPO by name. Split it equally (PIPO handles the extra centavos) or type each person's amount. Friends are told their share. When they pay you back they tap **I paid**, and you tap **Confirm** once you've got it. PIPO never marks anyone as paid on its own. "Who owes whom" adds up every open split per person. You can send a friendly reminder (once a day), and each person can add their own share to their expenses. Deleting a split keeps everyone's expenses. |
| **Subscriptions** | Netflix, Spotify, load, internet, gym and other repeating costs, on their own page with quick picks and icons. Shows what they add up to each month and each year (a yearly plan counts as 1/12 a month), the next payment, and reminders before each one. **Mark paid** always asks you first and can add the expense. **Stop** a subscription after you cancel it: the reminders stop and it leaves the totals, but its history stays, and you can restart it. |
| **Monthly recap** | A friendly look back at any month, from PIPO: money in and out (compared with the month before, in plain up or down words), what you kept, where your money went by category, the biggest expense and income, and your wins: goals reached, savings, budgets kept, bills paid on time, days with no spending, challenge check-ins and friends paid back. A tough month is described, never judged. A notification and a dashboard card point to it at the start of each month. Everything is worked out by the database from your own records. |
| **Budgets** | Monthly budget with per-category limits. Notifies you at 70%, 90% and 100%, and can copy last month's budget. |
| **Savings challenges** | 30-day, 52-week, no-spend and custom challenges with check-ins, streaks and badges. Check-ins can fund a linked goal. |
| **Allowance & income** | Recurring income schedules (allowance, salary, sideline), a "receive" flow, and a safe daily spending amount. |
| **Bills** | One-time or repeating bills with due-date reminders. Repeat every week, every 2 weeks, every month, every 2, 3 or 6 months, every year on a date (e.g. every Jan 5), or a custom every N days, weeks, months or years. **Installments** have their own tab: enter the monthly payment, the first due date and how many months, and PIPO shows the payment dates, the total and the **completion date**. The list shows "Payment 1 of 3" with a progress bar, reminders say which payment is due and how many are left, and a "fully paid" alert arrives after the last one. The form previews the due dates, and a bill on the 31st stays on the last day of shorter months instead of drifting. A bill is marked paid only when you confirm it, the payment can create the expense for you, and the latest payment can be undone. |
| **Reports** | Any date range: cash-flow trend, spending by category, savings flow, top expenses, and CSV export. |
| **Money calendar** | A monthly view of income, spending, savings and bill due dates, day by day. |
| **Calculators** | 50/30/20 budget split, savings goal planner and compound-growth estimator. |
| **Smart insights** | Rule-based insights computed from your own data. Each one explains how it was calculated. No AI service is used or implied. |
| **Notifications** | Budget alerts, bill and subscription reminders, goal milestones, challenge updates, Hatian updates and the monthly recap, in the app and as **real phone notifications** (Web Push), even when PIPO is closed. A daily job sends bill reminders at 8 AM Manila time. |
| **Settings** | Profile and avatar, currency, date format, light, dark or system mode, five color themes (Ipon Green, Boracay Blue, Ube, Mango and Piggy Pink), hide-amounts privacy mode, notification preferences, password change, full data export (JSON and CSV), and account deletion. |

**Installable app (PWA), built mainly for Android.** Install from Chrome for a home-screen icon, full-screen launch with a short PIPO intro while the app loads, app shortcuts (long-press the icon: Add expense, Add income, Goals, Bills), an offline screen and in-app update prompts.

**Liquid glass design.** Frosted, translucent surfaces over soft ambient light. The floating bottom bar bends what scrolls under it like a glass lens (Chromium/Android). Glass can be turned off per device in Settings → Preferences, and it switches off automatically when the OS asks for reduced transparency.

Responsive layout: a collapsible floating sidebar on desktop, and a floating bottom navigation bar with a quick-add button on mobile. The app is accessible (keyboard navigation, labelled controls, color is never the only signal) and respects reduced-motion settings.

## Tech stack

- **Next.js 15** (App Router) with **TypeScript**
- **Tailwind CSS**, shadcn/ui-style components on Radix primitives, **Lucide** icons
- **Recharts** for charts, **Framer Motion** for PIPO and other animations
- **Supabase**: Auth, Postgres, Row Level Security, Storage (avatars)
- TanStack Query, date-fns, sonner and next-themes
- Vitest for unit tests of the finance logic

Everything runs on the **free tiers** of Vercel and Supabase. No paid APIs are used.

## How the money is counted

Money is stored as `NUMERIC(14,2)` and never as a floating-point number. Calculations in the browser use integer centavos.

- **Cash balance** = income − expenses − goal deposits taken from your balance + goal withdrawals.
- **Total savings** = the sum of your own deposits minus your own withdrawals, across every goal. In a shared goal only your share counts; friends' money never enters your balance, savings or reports.
- A goal's `current_amount` is kept up to date by a database trigger on `savings_contributions`, which are immutable rows. It cannot be edited directly, and a constraint stops it from going below zero.
- A goal deposit is **not** an expense, so savings are never counted twice as spending. When you add savings that weren't part of your tracked balance (for example, money already in a piggy bank), choose "not from my balance".
- Deleting a goal returns its money to your cash balance.
- Paying a bill records an expense only if you choose to, and only after you confirm.

## Getting started (local)

Requirements: **Node.js 20+** and a free **Supabase** account.

```bash
git clone https://github.com/carlbnj7/PIPO.git pipo
cd pipo
npm install
cp .env.example .env.local   # then fill in the values (see below)
npm run dev                  # http://localhost:3000
```

Other scripts:

```bash
npm run build      # production build
npm run start      # run the production build
npm run lint       # ESLint
npm run typecheck  # TypeScript
npm test           # unit tests
```

## Supabase setup

1. **Create a project** at <https://supabase.com/dashboard> (free tier).
2. **Run the migrations, in order.** Open **SQL Editor → New query**, paste the full contents of `supabase/migrations/20261206000000_initial_schema.sql` and click **Run**. Then do the same with `supabase/migrations/20261206010000_push_notifications.sql`, `supabase/migrations/20261211000000_friends_shared_goals.sql`, `supabase/migrations/20261212000000_bill_schedules.sql`, `supabase/migrations/20261213000000_bill_installments.sql`, `supabase/migrations/20261214000000_installment_alerts.sql`, `supabase/migrations/20261216000000_security_hardening.sql` and `supabase/migrations/20261217000000_hatian_subscriptions_recap.sql`.
   This creates all tables, RLS policies, triggers, RPC functions and the `avatars` storage bucket.
   If you use the Supabase CLI, `supabase link` followed by `supabase db push` does the same.
3. **Get your keys** from **Project Settings → API**:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` / publishable key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. **Configure Auth URLs** in **Authentication → URL Configuration**:
   - **Site URL**: `http://localhost:3000` for local development, or your Vercel URL in production.
   - **Redirect URLs**: add
     - `http://localhost:3000/auth/callback`
     - `https://YOUR-APP.vercel.app/auth/callback`
     - `https://YOUR-APP.vercel.app/**` (optional, convenient for preview deployments)
5. **Password rules**: in **Authentication → Providers → Email**, set the minimum length to `8`, password requirements to **Letters and digits**, and turn on **Require current password when updating**. The app asks for the same rules, and Settings sends the current password when you change it.
6. **Email confirmation** is optional. With **Authentication → Providers → Email → Confirm email** turned on, new users must click the email link, which goes to `/auth/callback` and then to onboarding. With it off, users go straight to onboarding.
   - The built-in Supabase mailer has a low hourly limit. For real use, add your own SMTP server under **Authentication → SMTP**.
   - If you customise the email templates to use a token hash, point them to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email` (or `type=recovery` for password resets).

### Environment variables

| Variable | Where it's used | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | Safe to expose. RLS protects every table. |
| `PUSH_DISPATCH_SECRET` | server only | For phone notifications: any made-up password, 32+ characters. The Web Push keys are derived from it, and the database uses the same value to call `/api/push/dispatch`. |
| `NEXT_PUBLIC_SITE_URL` | optional | Your app's public URL. Defaults to the address the app is opened from. |
| `VAPID_PUBLIC_KEY` + `VAPID_PRIVATE_KEY` | server only, optional | Advanced: use your own key pair instead of the derived one. |
| `VAPID_SUBJECT` | server only, optional | Contact for push services (`mailto:` or `https:`). Defaults to the site URL. |

PIPO **does not use the service-role key**. Never add it to this app, and never give it a `NEXT_PUBLIC_` prefix. Account deletion runs through a narrowly scoped `security definer` function that can only delete the calling user.

## Phone notifications (optional, free)

PIPO sends real system notifications with the open Web Push standard. No paid service, no Firebase project, no Supabase secret key:

```
new notification row ──trigger──► pg_net ──► POST /api/push/dispatch (shared secret) ──► Web Push ──► phone
pg_cron, daily 08:00 Asia/Manila ──► bill reminders + monthly summary for every user
```

1. Run the second migration (`…_push_notifications.sql`). It enables `pg_net`, creates the `push_subscriptions` table and schedules the daily job with `pg_cron`. If the job isn't created, enable **pg_cron** under **Database → Extensions** and run the migration's last `do $$ … $$` block again.
2. Make up a password of 32+ characters and add it to Vercel as `PUSH_DISPATCH_SECRET`, then **Redeploy**. No key generation is needed: the Web Push keys are derived from it.
3. Tell the database where to send pushes. In the **SQL Editor**, with your own URL and the same secret:
   ```sql
   insert into private.push_config (dispatch_url, secret)
   values ('https://YOUR-APP.vercel.app/api/push/dispatch', 'THE-SAME-SECRET')
   on conflict (id) do update set dispatch_url = excluded.dispatch_url, secret = excluded.secret;
   ```
4. On your phone, open PIPO and go to **Settings → Notifications**. Turn on **Phone notifications** and tap **Send a test notification**.

Notes:
- Android (Chrome, Edge, Samsung Internet) works in the browser and in the installed app. iPhone (iOS 16.4+) works only after **Share → Add to Home Screen**.
- Each category (budget, bills, goals, challenges, monthly summary) follows the switches in Settings.
- Signing out removes the device's registration, so a shared phone never gets the previous user's alerts.
- Dead registrations are cleaned up automatically. Push failures never block saving data.

## Install on Android

1. Open your PIPO URL in **Chrome**.
2. Tap **Install** on the dashboard card (or ⋮ → **Install app** / **Add to Home screen**).
3. Launch PIPO from the home screen: it opens full screen like a native app. Long-press the icon for shortcuts.

New versions install in the background; PIPO shows an **Update** button when one is ready.

## Deploying to Vercel

1. Push this repository to GitHub.
2. In Vercel, choose **Add New → Project** and import the repository. The framework is detected as Next.js.
Follow **[DEPLOY.md](DEPLOY.md)**: five short steps, browser only.

## Security

- **RLS** is enabled on every table, and the policies are owner-only (`auth.uid() = user_id`).
- **Friends and shared goals** open only what's shared: members of a shared goal can read that goal and its contributions, nothing else. Other people's profiles are never readable directly; search returns only name, @username and photo, and people can turn off name search. Friend requests and invites go through `security definer` functions that check friendship and ownership. You can only add contributions in your own name and only withdraw what you put in (enforced in the database, with the goal row locked).
- **Hatian** splits are readable only by the people in them. Nobody can insert or change a split or share directly: creating a split, marking a share paid, confirming, undoing and reminding all go through `security definer` functions that check who you are. Only the person who paid can confirm a payment or send a reminder, only the person who owes can mark their own share as paid, and you can only split with accepted friends. Reminders are limited to one a day per share. The monthly recap runs as the signed-in user, so it only ever sees your own records.
- Composite foreign keys `(id, user_id)` mean a row can never point to another user's goal, bill or budget, even through a crafted request.
- The RPC functions run as `security invoker`, so RLS still applies inside them.
- Signed-out visitors have no table access at all (a second lock behind RLS), and money functions need a signed-in user.
- Storage: users can upload, list and delete only `avatars/<their-user-id>/…`. Nobody can list other people's photos. A profile photo must be your own upload (checked by the database), so it can't point to a tracking image on another site.
- Notification links can only open pages inside PIPO (checked by the database and by the service worker).
- Sign-in redirects (`?next=`) only go to paths on this site, and the login page shows only its own error messages, never text from the link.
- Changing your password needs your current password (checked by Supabase) and signs you out on your other devices. Passwords need 8+ characters with a letter and a number, on the server too.
- CSV exports are protected against spreadsheet formula injection.
- Next.js middleware refreshes the session and protects every app route. The server double-checks access as well.
- Security headers are set: a Content Security Policy (code, images and data only from PIPO and your Supabase project), HSTS, no framing, nosniff, a strict referrer policy and a cross-origin opener policy.
- The service worker never caches financial data or Supabase responses. Only built assets, icons and the offline page are cached on the device.
- Push subscriptions are owner-only (RLS). The dispatch endpoint requires a shared secret, and the database config holding it lives in a private schema that the API can't reach.

## Project structure

```
src/
  app/                 routes (landing, auth, onboarding, (app)/* feature pages)
  components/
    pipo/              PIPO mascot (SVG + Framer Motion), messages, overlay provider
    pwa/               install prompt, service-worker registration, push controls, glass settings
    layout/            app shell, sidebar, bottom nav, notifications bell, user menu
    finance/           shared finance UI (amount, stat card, empty state…)
    charts/            Recharts wrappers with a colorblind-checked palette
    ui/                design-system primitives
  features/            one folder per module (views + dialogs)
  lib/
    finance/           pure finance logic (budgets, goals, challenges, insights…) + tests
    queries/           TanStack Query hooks and mutations
    supabase/          browser / server / middleware clients
supabase/migrations/   database schema, RLS, triggers and RPCs
```

## Meet PIPO

PIPO is an original SVG piggy bank, animated with Framer Motion.

- **Expressions:** happy, excited, calm, concerned and worried.
- **Animations:** idle bounce, blinking, ear wiggle, welcome wave, coin drop when you save, celebration on finished goals, and a loading animation.
- **Tap PIPO** for a playful reaction and an encouraging message.
- With **reduce motion** turned on in the operating system, PIPO stays still.
