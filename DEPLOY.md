# Deploying PIPO: complete step-by-step guide

This guide takes you from zero to PIPO running on the internet and installed on your Android phone, with sign-up, login and phone notifications working.

- **Time:** about 30–45 minutes the first time.
- **Cost:** ₱0. Everything uses free plans.
- **You need:** a computer, your Android phone, and the GitHub account that owns `carlbnj7/PIPO`.

> Do the parts **in order**. Several later steps need values (URLs, keys) from earlier ones.
> Keep a notes file open: you will copy about 7 values along the way. The [checklist](#your-notes-checklist) at the end lists them.

---

## Contents

1. [Create the accounts](#part-1--create-the-accounts)
2. [Set up the database (Supabase)](#part-2--set-up-the-database-supabase)
3. [Put the app online (Vercel)](#part-3--put-the-app-online-vercel)
4. [Connect Supabase login to your website](#part-4--connect-supabase-login-to-your-website)
5. [Fix the confirmation emails for phones (recommended)](#part-5--fix-the-confirmation-emails-for-phones-recommended)
6. [Turn on phone notifications](#part-6--turn-on-phone-notifications)
7. [Install PIPO on your Android phone and test everything](#part-7--install-pipo-on-your-android-phone-and-test-everything)
8. [Optional: your own email sender, your own domain](#part-8--optional-extras)
9. [Updating PIPO later](#part-9--updating-pipo-later)
10. [Troubleshooting](#part-10--troubleshooting)
11. [Free plan limits and safety rules](#part-11--free-plan-limits-and-safety-rules)

---

## Part 1 — Create the accounts

### 1.1 Supabase (database + login)

1. Go to **https://supabase.com** and click **Start your project**.
2. Choose **Continue with GitHub** and approve.

### 1.2 Vercel (website hosting)

1. Go to **https://vercel.com/signup**.
2. Choose the **Hobby** plan (free), then **Continue with GitHub** and approve.

### 1.3 Node.js (only for making notification keys in Part 6)

1. Go to **https://nodejs.org** and download the **LTS** version for your computer (Windows or Mac).
2. Install it with the default options.
3. Check that it works. Open a terminal:
   - **Windows:** press Start, type `cmd`, open **Command Prompt**.
   - **Mac:** press Cmd + Space, type `Terminal`, press Enter.

   Then type this and press Enter:

   ```bash
   node -v
   ```

   You should see something like `v22.x.x`. If you get "not recognized" or "command not found", restart the computer and try again.

You do **not** need to download the PIPO code. Vercel reads it straight from GitHub.

---

## Part 2 — Set up the database (Supabase)

### 2.1 Create the project

1. Go to **https://supabase.com/dashboard** and click **New project**.
2. Fill in:
   - **Name:** `pipo`
   - **Database Password:** click **Generate a password**, then copy it into your notes. You rarely need it, but keep it.
   - **Region:** **Southeast Asia (Singapore)**, which is closest to the Philippines.
3. Click **Create new project** and wait 1–2 minutes until the dashboard loads.

### 2.2 Run the first database file (tables, security, money logic)

1. In the left menu, click **SQL Editor** (the `>_` icon).
2. Click **+ New query** (or **New SQL snippet**).
3. In another browser tab, open:
   **https://github.com/carlbnj7/PIPO/blob/main/supabase/migrations/20261206000000_initial_schema.sql**
4. Click the **Raw** button (top right of the file).
5. Select everything (Ctrl + A, or Cmd + A on Mac) and copy (Ctrl + C, or Cmd + C).
6. Go back to Supabase and paste into the editor.
7. Click **Run** (or press Ctrl + Enter). The run button may be green.
8. Expected result: **"Success. No rows returned."**

   - If Supabase warns about "destructive operations", click **Run this query** to confirm.
   - If you see `already exists`, you ran this file before. That's fine; continue.

### 2.3 Run the second database file (phone notifications)

1. Click **+ New query** again.
2. Open **https://github.com/carlbnj7/PIPO/blob/main/supabase/migrations/20261206010000_push_notifications.sql**, click **Raw**, then copy everything.
3. Paste it into the new query and click **Run**.
4. Expected result: **"Success"**.

### 2.4 Check the daily reminder job

1. Run this in a **new query**:

   ```sql
   select jobname, schedule from cron.job;
   ```

2. You should see one row: `pipo-daily-notifications | 0 0 * * *`. That means every day at 8:00 AM Philippine time.
3. **If you get an error or no rows:**
   1. In the left menu go to **Database → Extensions**.
   2. Search **pg_cron** and switch it **on**. If it asks for a schema, accept the default.
   3. Also search **pg_net** and make sure it is **on**.
   4. Run the second file again (step 2.3), then repeat this check.

### 2.5 Copy your Supabase keys

1. In the left menu click **Project Settings** (gear icon), then **API Keys** (or **Data API** / **API**, depending on your dashboard version).
2. Copy into your notes:
   - **Project URL**, like `https://abcdefghijklm.supabase.co`. On newer dashboards this is under **Data API**, or shown as the **URL**.
   - **Public key.** Use either one:
     - the **Publishable key** (starts with `sb_publishable_`), or
     - the legacy **anon public** key (a long text starting with `eyJ`).

> **Never** copy or use the **secret** key or the **service_role** key. PIPO does not need it, and it must never go into Vercel.

---

## Part 3 — Put the app online (Vercel)

### 3.1 Import the project

1. Go to **https://vercel.com/new**.
2. Under **Import Git Repository**, find **PIPO** and click **Import**.
   - Not listed? Click **Adjust GitHub App Permissions**, allow access to the **PIPO** repository, and come back.
3. On the configure screen:
   - **Project Name:** `pipo`, or any name. It becomes part of your web address.
   - **Framework Preset:** **Next.js** (detected automatically).
   - **Root Directory**, **Build Command** and **Output Directory:** leave as they are.

### 3.2 Add the first environment variables

Still on the same screen, open **Environment Variables** and add these three. For each one, type the **Key** and the **Value**, then click **Add**.

| Key | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | your **Project URL** from 2.5 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | your **Publishable** or **anon** key from 2.5 |
| `NEXT_PUBLIC_SITE_URL` | `https://pipo.vercel.app`, a temporary placeholder you'll fix in 3.4 |

Check for:
- no spaces before or after the values
- no quotes around them
- no `/` at the end of the URLs

### 3.3 Deploy

1. Click **Deploy**.
2. Wait about 2 minutes. You'll get a "Congratulations" screen.
3. Click **Continue to Dashboard**. Under **Domains**, copy your real address, for example `https://pipo-abc123.vercel.app`. Put it in your notes as **SITE URL**.

> Opening the site now may show login errors. That's expected until Part 4 is done.

### 3.4 Fix the site URL

1. In your Vercel project, click **Settings** (top menu), then **Environment Variables** (left menu).
2. Find `NEXT_PUBLIC_SITE_URL`, click **⋯**, then **Edit**.
3. Replace the value with your **SITE URL**, for example `https://pipo-abc123.vercel.app`, with no `/` at the end. Click **Save**.
4. Don't redeploy yet. You'll redeploy once in Part 6 after adding more variables. If you're skipping phone notifications, redeploy now:
   1. Click **Deployments** (top menu).
   2. On the top deployment, click **⋯ → Redeploy → Redeploy**.

---

## Part 4 — Connect Supabase login to your website

This tells Supabase where to send people after they click email links.

1. In Supabase, go to **Authentication** (left menu), then **URL Configuration**.
2. **Site URL:** replace `http://localhost:3000` with your **SITE URL**. Click **Save**.
3. **Redirect URLs:** click **Add URL** and add:

   ```
   https://pipo-abc123.vercel.app/auth/callback
   ```

   Use your own address. Click **Save URLs**.
4. Optional: also add `https://pipo-abc123.vercel.app/**` so every page on your site is allowed. It also helps if you later add a custom domain.

---

## Part 5 — Fix the confirmation emails for phones (recommended)

By default, the confirmation link only logs you in automatically if you open it **in the same browser** you signed up with. On Android, people often open email in the **Gmail app** or on another device, and then the link says "invalid or expired". Their account *is* confirmed, but it's confusing.

PIPO includes a route that works from any device. Point the email templates at it:

1. In Supabase, go to **Authentication → Emails** (or **Email Templates**).
2. Click **Confirm signup**. In the **Message body**, find the link: the part that says `{{ .ConfirmationURL }}`.
   Replace the whole message body with:

   ```html
   <h2>Welcome to PIPO!</h2>
   <p>Tap the button below to confirm your email and meet PIPO.</p>
   <p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/onboarding">Confirm my email</a></p>
   <p>If you didn't create a PIPO account, you can ignore this email.</p>
   ```

   **Subject:** `Confirm your PIPO account`. Click **Save**.
3. Click **Reset Password** (also called **Reset password** or **Recovery**). Replace the message body with:

   ```html
   <h2>Reset your PIPO password</h2>
   <p>Tap the button below to choose a new password.</p>
   <p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password">Choose a new password</a></p>
   <p>If you didn't ask for this, you can ignore this email.</p>
   ```

   **Subject:** `Reset your PIPO password`. Click **Save**.

`{{ .SiteURL }}` is filled in from the Site URL you set in Part 4, so that must be correct.

---

## Part 6 — Turn on phone notifications

Skip this whole part if you only want in-app notifications. Everything else works without it.

### 6.1 Make the keys (on your computer)

Open the terminal again (see 1.3).

1. **Notification key pair.** Run:

   ```bash
   npx web-push generate-vapid-keys
   ```

   If it asks `Ok to proceed? (y)`, type `y` and press Enter. It prints:

   ```
   Public Key:
   BExampleExampleExample...
   Private Key:
   abcExampleExample...
   ```

   Copy both into your notes as **VAPID PUBLIC** and **VAPID PRIVATE**.

2. **Shared secret.** Run:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   It prints 64 random letters and numbers. Copy them into your notes as **PUSH SECRET**.

> The **private key** and **secret** are passwords. Don't send them to anyone, post them, or put them in GitHub.

### 6.2 Add them to Vercel

1. Go to your Vercel project → **Settings → Environment Variables**.
2. Add these three:

   | Key | Value |
   |---|---|
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | **VAPID PUBLIC** |
   | `VAPID_PRIVATE_KEY` | **VAPID PRIVATE** |
   | `PUSH_DISPATCH_SECRET` | **PUSH SECRET** |

3. Optional: `VAPID_SUBJECT` = `mailto:your-email@example.com`, so push services can contact you about problems.

### 6.3 Redeploy

1. Click **Deployments** (top menu).
2. On the top deployment, click **⋯ → Redeploy**, then confirm **Redeploy**.
3. Wait until the status says **Ready**.

> Variables starting with `NEXT_PUBLIC_` are built into the app, so changes only take effect after a redeploy.

### 6.4 Tell the database where to send notifications

1. In Supabase, open **SQL Editor → + New query**.
2. Paste this. Replace the address with your **SITE URL** (keep `/api/push/dispatch` on the end) and `PASTE-YOUR-PUSH-SECRET-HERE` with your **PUSH SECRET**:

   ```sql
   insert into private.push_config (dispatch_url, secret)
   values ('https://pipo-abc123.vercel.app/api/push/dispatch', 'PASTE-YOUR-PUSH-SECRET-HERE')
   on conflict (id) do update
     set dispatch_url = excluded.dispatch_url,
         secret = excluded.secret;
   ```

3. Click **Run**. Expected result: **"Success. 1 row"** or **"No rows returned"**. Both are fine.

The secret here and `PUSH_DISPATCH_SECRET` in Vercel must be **exactly the same**.

---

## Part 7 — Install PIPO on your Android phone and test everything

### 7.1 Create your account

1. On your phone, open **Chrome** and go to your **SITE URL**.
2. Tap **Get started**. Enter your name, email and a password with at least 8 characters, including a letter and a number.
3. You'll see **"Check your email"**. Open the email from Supabase and tap **Confirm my email**.
4. You land on PIPO's setup screens. Fill them in (or tap **Skip**) and tap **Go to my dashboard**.

### 7.2 Install the app

1. On the dashboard, tap **Install** on the "Get the PIPO app" card.
   - No card? In Chrome, tap **⋮** (top right), then **Install app** or **Add to Home screen**, then **Install**.
2. The PIPO piggy icon appears on your home screen. Open PIPO from there; it runs full screen like a normal app.
3. Long-press the icon to see shortcuts: **Add expense**, **Add income**, **Goals**, **Bills**.

### 7.3 Turn on notifications and test

1. In the PIPO app, tap **More → Settings**, then the **Notifications** tab.
2. Turn on **Phone notifications**. When Android asks, tap **Allow**.
3. Tap **Send a test notification**. Within a few seconds you should see **"PIPO says hi!"** in your phone's notification bar.
4. Close PIPO completely (swipe it away from recent apps) and test a real alert:
   1. Open PIPO.
   2. Go to **Budgets** and set a small monthly budget, such as ₱1,000.
   3. Add an expense bigger than ₱700.
   4. A **"You've used 70% of your monthly budget"** notification arrives.
   5. Delete the test expense afterwards.

### 7.4 Final checklist

- [ ] Sign up works and the email link opens PIPO
- [ ] Log out and log back in works (**More → Log out**)
- [ ] **Forgot password?** sends an email, and the link opens the "new password" screen
- [ ] Adding, editing and deleting a transaction works
- [ ] Test notification arrives
- [ ] Dark mode looks right (sun/moon button at the top)

---

## Part 8 — Optional extras

### 8.1 Your own email sender (strongly recommended before inviting other people)

Supabase's built-in email only sends **a few emails per hour** and is meant for testing. For real users, connect a free email service:

1. Create a free account at **Brevo** (brevo.com, 300 emails/day free) or **Resend** (resend.com, 3,000/month free), and get its **SMTP** details: host, port, username and password.
2. In Supabase, go to **Project Settings → Authentication** (or **Authentication → SMTP Settings / Emails**). Turn on **Enable Custom SMTP** and fill in:
   - the SMTP details from step 1
   - **Sender email**, for example `no-reply@yourdomain.com`
   - **Sender name:** `PIPO`
3. Save, then sign up with a new email to test.

Resend and some others require you to own a domain to send from. Brevo can send from a verified personal email.

### 8.2 Your own web address (like `pipo.ph`)

1. Buy a domain from any registrar.
2. In Vercel, go to **Settings → Domains → Add**, type your domain and follow the DNS instructions it shows.
3. When it says **Valid Configuration**, update these four places:
   1. **Vercel:** set `NEXT_PUBLIC_SITE_URL` = `https://yourdomain`, then **Redeploy**.
   2. **Supabase:** Authentication → URL Configuration → **Site URL** = `https://yourdomain`.
   3. **Supabase:** add `https://yourdomain/auth/callback` to **Redirect URLs**.
   4. **Supabase SQL:** re-run step 6.4 with `https://yourdomain/api/push/dispatch`.
4. On your phone, uninstall the old app and install from the new address. Then turn phone notifications on again.

### 8.3 Allow testing on preview links

Vercel makes a preview link for every branch or pull request. To log in on previews, add this to Supabase **Redirect URLs**, with your Vercel username or team in place of `YOUR-TEAM`:

```
https://*-YOUR-TEAM.vercel.app/**
```

---

## Part 9 — Updating PIPO later

- **Code changes:** every push to the `main` branch on GitHub redeploys automatically in about 2 minutes. People with the app open get a **"A new version of PIPO is ready — Update"** message.
- **New database files:** if a future update adds a new file in `supabase/migrations/`, run **only that new file** in the SQL Editor, the same way as Part 2.
- **Changed a Vercel variable?** Always **Redeploy** afterwards (Part 6.3).

---

## Part 10 — Troubleshooting

### Website and login

| What you see | Cause | Fix |
|---|---|---|
| Error page mentioning **"Missing environment variable"** | A variable is missing or misspelled in Vercel | Compare names letter-by-letter with Part 3.2, fix them, then **Redeploy** |
| Email link opens **localhost** | Supabase Site URL is still localhost | Part 4, step 2 |
| **"Invalid redirect URL"** or the link goes to the homepage | Callback URL not allowed | Part 4, step 3: must be exactly `https://…/auth/callback` |
| **"That link is invalid or has expired"** after tapping the email | Opened in another app or browser, or the link is older than 24 hours | Do Part 5. The account is usually confirmed anyway; just log in |
| **No email arrives** | Supabase's built-in email limit (a few per hour) | Wait an hour, check Spam, or set up Part 8.1. To test quickly, turn off **Authentication → Providers (Sign In / Providers) → Email → Confirm email** |
| **"Invalid login credentials"** | Wrong password, or the email isn't confirmed yet | Use **Forgot password?**, or confirm the email first |
| Pages show **"Can't reach the server"** | Supabase project is paused (free plan, after ~7 days unused) | Supabase dashboard → open the project → **Restore** |
| Build failed on Vercel | — | Vercel → **Deployments** → open the failed one → **Build Logs**, and send me the red error lines |

### Install and app

| What you see | Fix |
|---|---|
| No **Install** button | Use Chrome **⋮ → Install app**. The site must be opened over `https://` (Vercel always is). If PIPO is already installed, the button hides itself |
| App looks old after an update | Close and reopen the app, then tap **Update** when asked |
| Scrolling feels slow on an older phone | **More → Settings → Preferences → Liquid glass effects: off** |

### Phone notifications

| What you see | Fix |
|---|---|
| Switch is greyed out, "Push isn't set up on this server yet" | The VAPID keys are missing in Vercel, or you didn't redeploy (Parts 6.2–6.3) |
| "Blocked" | Phone **Settings → Apps → PIPO** (or **Chrome**) **→ Notifications → Allow**, then reopen PIPO |
| Test appears in PIPO's notification list but **not** on the phone | See the database check below |
| Notifications stop after reinstalling | Turn **Phone notifications** off and on again in Settings |
| iPhone: switch says unsupported | iPhone needs iOS 16.4+, and PIPO must be added with **Share → Add to Home Screen** and opened from there |

**Database check for push.** Run this in the SQL Editor:

```sql
select created, status_code, content, error_msg
from net._http_response
order by created desc
limit 5;
```

Read the latest row:

- `200` with `"sent":1`: the server sent it. Check the phone's notification settings and battery saver.
- `401 Unauthorized`: the secret in 6.4 doesn't match `PUSH_DISPATCH_SECRET` in Vercel. Copy it again exactly.
- `503`: VAPID keys missing in Vercel, or not redeployed.
- `404`: wrong address in 6.4. It must end with `/api/push/dispatch`.
- `"sent":0,"failed":1`: the phone's registration expired. Turn phone notifications off and on again.
- **No rows at all**: step 6.4 wasn't run, or **pg_net** is off (Database → Extensions).

Vercel also shows details: **Project → Logs**, then filter by `/api/push/dispatch`.

---

## Part 11 — Free plan limits and safety rules

**Free plan limits**

- **Supabase Free:** 500 MB database (years of personal records) and 50,000 monthly active users.
  - The project **pauses after about 7 days without activity**. Open the dashboard and click **Restore** if it does.
  - Daily reminders don't run while it's paused.
- **Vercel Hobby:** free for **personal, non-commercial** projects. If PIPO becomes a business, Vercel requires the Pro plan.

**Safety rules**

- ✅ Safe to share: the Supabase **Project URL**, the **Publishable/anon** key and the **VAPID public** key.
- ❌ Never share or commit:
  - the Supabase **secret/service_role** key (PIPO never needs it)
  - `VAPID_PRIVATE_KEY`
  - `PUSH_DISPATCH_SECRET`
  - your database password
- If a secret leaks:
  1. Make a new one (Part 6.1).
  2. Update Vercel and **Redeploy**.
  3. Re-run step 6.4.
  4. If the VAPID keys changed, everyone must turn phone notifications off and on again.
- Back up your data now and then: **Settings → Privacy & security → Export my data**.

---

## Your notes checklist

| Name | Where it comes from | Example |
|---|---|---|
| Database password | Part 2.1 | (keep private) |
| Project URL | Part 2.5 | `https://abcdefghijklm.supabase.co` |
| Publishable / anon key | Part 2.5 | `sb_publishable_…` or `eyJ…` |
| SITE URL | Part 3.3 | `https://pipo-abc123.vercel.app` |
| VAPID PUBLIC | Part 6.1 | `BEx…` |
| VAPID PRIVATE | Part 6.1 | (keep private) |
| PUSH SECRET | Part 6.1 | (keep private) |

If you get stuck, note the **part and step number** and the **exact error message** (a screenshot helps).
