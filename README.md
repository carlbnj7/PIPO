# IPON — Save Smart. Spend Wisely. Live Better.

IPON is a personal finance, budgeting and savings web app made for Filipinos. It uses PHP (₱) by default. Its mascot is **PIPO**, an original animated piggy bank who cheers you on and never shames you for spending.

The app is complete and runs on a real backend. Your data lives in your own Supabase Postgres database, and Row Level Security keeps each user's data separate. Every button saves, updates or deletes real records.

## Features

| Module | What it does |
|---|---|
| **Dashboard** | Shows your cash balance, total savings, income and expenses for the month, and budget status. Also shows cash-flow and spending charts, goal progress, upcoming bills, insights and recent transactions. |
| **Transactions** | Add, edit and delete income and expenses with categories, payment methods (Cash, GCash, Maya, bank, card…), notes and dates. Includes search, filters, sorting and CSV export. |
| **Ipon Goals** | Savings goals with deposits and withdrawals. Calculates how much to save per day, week or month to hit a deadline, celebrates milestones (25/50/75/100%), and keeps a full contribution history. |
| **Budgets** | Monthly budget with per-category limits. Notifies you at 70%, 90% and 100%, and can copy last month's budget. |
| **Savings challenges** | 30-day, 52-week, no-spend and custom challenges with check-ins, streaks and badges. Check-ins can fund a linked goal. |
| **Allowance & income** | Recurring income schedules (allowance, salary, sideline), a "receive" flow, and a safe daily spending amount. |
| **Bills** | Recurring and one-time bills with due-date reminders. A bill is marked paid only when you confirm it, the payment can create the expense for you, and the latest payment can be undone. |
| **Reports** | Any date range: cash-flow trend, spending by category, savings flow, top expenses, and CSV export. |
| **Money calendar** | A monthly view of income, spending, savings and bill due dates, day by day. |
| **Calculators** | 50/30/20 budget split, savings goal planner and compound-growth estimator. |
| **Smart insights** | Rule-based insights computed from your own data. Each one explains how it was calculated. No AI service is used or implied. |
| **Notifications** | Budget alerts, bill reminders, goal milestones and challenge updates. You can mark them read or unread and delete them. |
| **Settings** | Profile and avatar, currency, date format, theme (light, dark or system), hide-amounts privacy mode, notification preferences, password change, full data export (JSON and CSV), and account deletion. |

Responsive layout: a collapsible sidebar on desktop, and a bottom navigation bar with a quick-add button on mobile. The app is accessible (keyboard navigation, labelled controls, color is never the only signal) and respects reduced-motion settings.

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
- **Total savings** = the sum of every goal's `current_amount`.
- A goal's `current_amount` is kept up to date by a database trigger on `savings_contributions`, which are immutable rows. It cannot be edited directly, and a constraint stops it from going below zero.
- A goal deposit is **not** an expense, so savings are never counted twice as spending. When you add savings that weren't part of your tracked balance (for example, money already in a piggy bank), choose "not from my balance".
- Deleting a goal returns its money to your cash balance.
- Paying a bill records an expense only if you choose to, and only after you confirm.

## Getting started (local)

Requirements: **Node.js 20+** and a free **Supabase** account.

```bash
git clone https://github.com/carlbnj7/PIPO.git ipon
cd ipon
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
2. **Run the migration.** Open **SQL Editor → New query**, paste the full contents of `supabase/migrations/20261206000000_initial_schema.sql` and click **Run**.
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
5. **Email confirmation** is optional. With **Authentication → Providers → Email → Confirm email** turned on, new users must click the email link, which goes to `/auth/callback` and then to onboarding. With it off, users go straight to onboarding.
   - The built-in Supabase mailer has a low hourly limit. For real use, add your own SMTP server under **Authentication → SMTP**.
   - If you customise the email templates to use a token hash, point them to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email` (or `type=recovery` for password resets).

### Environment variables

| Variable | Where it's used | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | Safe to expose. RLS protects every table. |
| `NEXT_PUBLIC_SITE_URL` | auth email links | Your app's public URL, with no trailing slash |

IPON **does not use the service-role key**. Never add it to this app, and never give it a `NEXT_PUBLIC_` prefix. Account deletion runs through a narrowly scoped `security definer` function that can only delete the calling user.

## Deploying to Vercel

1. Push this repository to GitHub.
2. In Vercel, choose **Add New → Project** and import the repository. The framework is detected as Next.js.
3. Add the three environment variables above under **Settings → Environment Variables**. Set `NEXT_PUBLIC_SITE_URL` to your Vercel production URL.
4. Click **Deploy**.
5. Back in Supabase, set the **Site URL** to the Vercel URL and add `https://YOUR-APP.vercel.app/auth/callback` to the **Redirect URLs**.

## Security

- **RLS** is enabled on every table, and the policies are owner-only (`auth.uid() = user_id`).
- Composite foreign keys `(id, user_id)` mean a row can never point to another user's goal, bill or budget, even through a crafted request.
- The RPC functions run as `security invoker`, so RLS still applies inside them.
- Storage: users can read and write only `avatars/<their-user-id>/…`.
- CSV exports are protected against spreadsheet formula injection.
- Next.js middleware refreshes the session and protects every app route. The server double-checks access as well.
- Security headers are set: no framing, nosniff and a strict referrer policy.

## Project structure

```
src/
  app/                 routes (landing, auth, onboarding, (app)/* feature pages)
  components/
    pipo/              PIPO mascot (SVG + Framer Motion), messages, overlay provider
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
