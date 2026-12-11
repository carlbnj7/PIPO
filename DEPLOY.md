# Put PIPO online in 5 steps

This takes about 20 minutes. Everything is free, and you only need a web browser. You don't need a terminal or Node.js.

Keep a notes app open. You'll write down **4 things** along the way:

| | What | Looks like |
|---|---|---|
| **A** | Supabase Project URL | `https://abcdxyz.supabase.co` |
| **B** | Supabase anon key | long text starting with `eyJ` or `sb_publishable_` |
| **C** | Notification password: **you make this up** | at least 32 letters and numbers |
| **D** | Your app's address | `https://pipo-xyz.vercel.app` |

For **C**, type any long random mix, like `pipo7Kq2mZ9xW4vT8nR3bL6yH1cF5dJ0sA`. Don't reuse a real password.

---

## Step 1 — Database (Supabase)

1. Go to **supabase.com**, sign up, and click **New project**.
2. Give it any name, set any database password, and choose the **Singapore** region. Click **Create**, then wait about 2 minutes.
3. In the left menu, open **SQL Editor** and click **New query**.
4. On GitHub, open `supabase/migrations/20261206000000_initial_schema.sql`. Click **Copy raw file**, paste it into the editor, and click **Run**. You should see "Success".
5. Click **New query** again and do the same with `supabase/migrations/20261206010000_push_notifications.sql`.
6. Do the same with `supabase/migrations/20261211000000_friends_shared_goals.sql` (friends and shared goals).
7. Then `supabase/migrations/20261212000000_bill_schedules.sql` (bill repeat options).
8. Then `supabase/migrations/20261213000000_bill_installments.sql` (installment bills).
9. Then `supabase/migrations/20261214000000_installment_alerts.sql` (installment reminders).
10. Then `supabase/migrations/20261216000000_security_hardening.sql` (extra safety locks).
11. And last, `supabase/migrations/20261217000000_hatian_subscriptions_recap.sql` (split bills, subscriptions and the monthly recap).
12. Go to **Authentication**, then **Providers**, then **Email**. Set **Minimum password length** to `8` and **Password requirements** to **Letters and digits**. Turn on **Require current password when updating**, then click **Save**.
13. Go to **Project Settings** (the gear icon), then **API**. Write down the **Project URL** as **A** and the **anon public** key as **B**.

## Step 2 — Website (Vercel)

1. Go to **vercel.com** and sign up with GitHub.
2. Click **Add New**, then **Project**, and **Import** the `PIPO` repository.
3. Open **Environment Variables** and add these 3 rows:

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | A |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | B |
   | `PUSH_DISPATCH_SECRET` | C |

4. Click **Deploy** and wait for the confetti.
5. Click **Continue to Dashboard**. Under **Domains**, find your address ending in `.vercel.app` and write it down as **D**.

## Step 3 — Connect login to your website

In Supabase, go to **Authentication**, then **URL Configuration**.

1. **Site URL**: paste **D**, then click **Save**.
2. **Redirect URLs**: click **Add URL** and paste **D** followed by `/**`, for example `https://pipo-xyz.vercel.app/**`. Click **Save**.

## Step 4 — Connect phone notifications

In Supabase, open **SQL Editor** and click **New query**. Paste the following, put in your own **D** and **C**, and click **Run**:

```sql
insert into private.push_config (dispatch_url, secret)
values ('D/api/push/dispatch', 'C')
on conflict (id) do update set dispatch_url = excluded.dispatch_url, secret = excluded.secret;
```

For example, the first value becomes `'https://pipo-xyz.vercel.app/api/push/dispatch'`. Keep the quotes.

## Step 5 — Use it on your Android phone

1. Open **D** in **Chrome**. Tap **Create account** and confirm your email.
2. Tap **Install** on the dashboard card. If there's no card, open the **⋮** menu and tap **Add to Home screen**.
3. Open PIPO from your home screen. Go to **Settings**, then **Notifications**. Turn on **Phone notifications** and tap **Allow**.
4. Tap **Send a test notification**. A notification should pop up.

Done! Bill reminders arrive every morning at 8 AM.

---

## If something goes wrong

| Problem | Fix |
|---|---|
| Vercel build failed | Check that the 3 names in Step 2 are spelled exactly. Then click **Redeploy**. |
| Email link says "invalid" or "expired" | Check Step 3, then sign up again. If the link opens in a different browser, PIPO says your email is confirmed: just log in. |
| No confirmation email | Check your spam folder. Supabase's free email sends only a few per hour, so wait and try again. |
| Settings says "Phone notifications aren't set up" | `PUSH_DISPATCH_SECRET` is missing in Vercel or is shorter than 32 characters. Fix it under **Settings**, then **Environment Variables**. Then go to **Deployments**, tap **⋮** on the latest deployment, and choose **Redeploy**. |
| Test notification never shows | Check that Step 4 uses exactly **D** and **C**. In your phone's settings, allow notifications for Chrome and turn off battery saver for it. |
| No 8 AM reminders | In Supabase, go to **Database**, then **Extensions**, and turn on **pg_cron**. Then run the file from Step 1.5 again. |
| You changed **C** | Run Step 4 again with the new **C**. Then, on the phone, turn Phone notifications off and on again. |

**Updates:** Vercel rebuilds the site by itself whenever new code is pushed to GitHub. The phone app then shows an **Update** button.

**Keep these private:** **C** and your Supabase database password. **B** is safe to share. Never put Supabase's **service_role** key in this app.
