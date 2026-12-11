"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { format } from "date-fns";
import { Camera, Download, EyeOff, Smartphone, Sparkles, KeyRound, Loader2, Monitor, Moon, ShieldAlert, Sun, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/finance/page-header";
import { AmountInput } from "@/components/finance/amount-input";
import { Pipo } from "@/components/pipo/pipo";
import { PushSettingsCard } from "@/components/pwa/push-controls";
import { useGlassPreference } from "@/components/pwa/glass-preference";
import { ColorThemePicker } from "./color-theme-picker";
import { usePwa } from "@/components/pwa/pwa-provider";
import { useSession } from "@/components/session-provider";
import { createClient } from "@/lib/supabase/client";
import { CURRENCIES, parseAmount, money } from "@/lib/money";
import { formatDate, todayISO } from "@/lib/dates";
import { toCSV } from "@/lib/csv";
import { paymentLabel } from "@/lib/constants";
import { cn, downloadFile, friendlyError, initials } from "@/lib/utils";
import type { DateFormatPref, ThemePref, Transaction, UserPreferences } from "@/lib/types";

const TABS = ["profile", "preferences", "notifications", "privacy"] as const;
type Tab = (typeof TABS)[number];

function Row({ label, description, htmlFor, children }: { label: string; description?: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <Label htmlFor={htmlFor}>{label}</Label>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  );
}

function ProfileTab() {
  const { profile, email, userId, updateProfile } = useSession();
  const [name, setName] = React.useState(profile.full_name);
  const [username, setUsername] = React.useState(profile.username);
  const [income, setIncome] = React.useState(profile.monthly_income ? String(Number(profile.monthly_income)) : "");
  const [saving, setSaving] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return toast.error("Your name can't be empty.");
    const handle = username.trim().replace(/^@/, "").toLowerCase();
    if (!/^[a-z0-9_.]{3,20}$/.test(handle)) return toast.error("Usernames use 3–20 lowercase letters, numbers, dots or underscores.");
    const inc = income.trim() === "" ? null : parseAmount(income);
    if (income.trim() !== "" && inc === null) return toast.error("Enter a valid monthly income or leave it blank.");
    setSaving(true);
    try {
      await updateProfile({ full_name: name.trim(), monthly_income: inc, ...(handle !== profile.username ? { username: handle } : {}) });
      toast.success("Profile saved");
    } finally {
      setSaving(false);
    }
  }

  async function upload(file: File) {
    if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) return toast.error("Use a PNG, JPG, WebP or GIF image.");
    if (file.size > 2 * 1024 * 1024) return toast.error("Images must be 2 MB or smaller.");
    setUploading(true);
    const supabase = createClient();
    try {
      const ext = file.type.split("/")[1]; // png, jpeg, webp or gif (checked above)
      const path = `${userId}/avatar-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true, contentType: file.type, cacheControl: "3600" });
      if (error) throw error;
      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      // remove older avatars
      const { data: existing } = await supabase.storage.from("avatars").list(userId);
      const old = (existing ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== path);
      if (old.length) await supabase.storage.from("avatars").remove(old);
      await updateProfile({ avatar_url: data.publicUrl });
      toast.success("Profile photo updated");
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setUploading(false);
    }
  }

  async function removePhoto() {
    const supabase = createClient();
    const { data: existing } = await supabase.storage.from("avatars").list(userId);
    if (existing?.length) await supabase.storage.from("avatars").remove(existing.map((f) => `${userId}/${f.name}`));
    await updateProfile({ avatar_url: null });
    toast.success("Profile photo removed");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile</CardTitle>
        <CardDescription>How you appear in PIPO.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-6 flex items-center gap-4">
          <div className="relative">
            <Avatar className="h-20 w-20">
              {profile.avatar_url && <AvatarImage src={profile.avatar_url} alt="Profile photo" />}
              <AvatarFallback className="text-xl">{initials(profile.full_name)}</AvatarFallback>
            </Avatar>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-full border bg-card shadow-soft hover:bg-muted"
              aria-label="Change profile photo"
              disabled={uploading}
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
            </button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </div>
          <div>
            <p className="font-semibold">{profile.full_name || "Your name"}</p>
            <p className="text-sm text-muted-foreground">Member since {format(new Date(profile.created_at), "MMMM yyyy")}</p>
            {profile.avatar_url && (
              <button className="mt-1 text-xs font-medium text-destructive hover:underline" onClick={removePhoto}>
                Remove photo
              </button>
            )}
          </div>
        </div>
        <form onSubmit={save} className="grid max-w-lg gap-4">
          <Field label="Full name" htmlFor="pf-name">
            <Input id="pf-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </Field>
          <Field label="Username" htmlFor="pf-username" hint="Friends can find you by this. Letters, numbers, dots and underscores.">
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">@</span>
              <Input
                id="pf-username"
                value={username}
                maxLength={20}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.@]/g, ""))}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="pl-8"
              />
            </div>
          </Field>
          <Field label="Email address" htmlFor="pf-email" hint="Used to sign in. Never shown to friends.">
            <Input id="pf-email" value={email} disabled readOnly />
          </Field>
          <Field label="Monthly income" htmlFor="pf-income" optional hint="Used for tips like the 50/30/20 calculator.">
            <AmountInput id="pf-income" value={income} onChange={(e) => setIncome(e.target.value)} />
          </Field>
          <div>
            <Button type="submit" loading={saving}>
              Save profile
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function PreferencesTab() {
  const { prefs, updatePrefs } = useSession();
  const [glass, setGlass] = useGlassPreference();
  const { canInstall, install, standalone } = usePwa();
  const set = (patch: Partial<UserPreferences>) => updatePrefs(patch).then(() => toast.success("Preferences saved"));
  const themes: { v: ThemePref; label: string; icon: typeof Sun }[] = [
    { v: "light", label: "Light", icon: Sun },
    { v: "dark", label: "Dark", icon: Moon },
    { v: "system", label: "System", icon: Monitor },
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Preferences</CardTitle>
        <CardDescription>Currency, colors, appearance and date format.</CardDescription>
      </CardHeader>
      <CardContent className="grid max-w-lg gap-6">
        <Field label="Preferred currency" htmlFor="pr-cur" hint="Changes how amounts are displayed. Existing amounts are not converted.">
          <Select value={prefs.currency} onValueChange={(v) => set({ currency: v })}>
            <SelectTrigger id="pr-cur">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCIES.map((c) => (
                <SelectItem key={c.code} value={c.code}>
                  {c.symbol} — {c.label} ({c.code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <div className="grid gap-2">
          <p className="text-sm font-medium">Light or dark</p>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Light or dark">
            {themes.map((t) => (
              <button
                key={t.v}
                role="radio"
                aria-checked={prefs.theme === t.v}
                onClick={() => set({ theme: t.v })}
                className={cn("flex flex-col items-center gap-1.5 rounded-xl border p-3 text-sm font-medium transition-colors", prefs.theme === t.v ? "border-primary bg-primary/10 text-primary" : "glass-btn")}
              >
                <t.icon className="h-5 w-5" /> {t.label}
              </button>
            ))}
          </div>
        </div>
        <ColorThemePicker />
        <Row label="Liquid glass effects" description="Frosted, see-through surfaces. Turn off on older phones for smoother scrolling. Saved on this device." htmlFor="pr-glass">
          <Switch id="pr-glass" checked={glass} onCheckedChange={setGlass} />
        </Row>
        {(canInstall || standalone) && (
          <div className="flex items-center gap-3 rounded-2xl border border-foreground/[0.06] p-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">{standalone ? <Sparkles className="h-5 w-5" /> : <Smartphone className="h-5 w-5" />}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{standalone ? "You're using the PIPO app" : "Install the PIPO app"}</p>
              <p className="text-xs text-muted-foreground">{standalone ? "Installed on this device." : "Home screen icon, full screen, faster loading."}</p>
            </div>
            {canInstall && (
              <Button size="sm" onClick={() => install()}>
                <Download /> Install
              </Button>
            )}
          </div>
        )}
        <Field label="Date format" htmlFor="pr-date">
          <Select value={prefs.date_format} onValueChange={(v) => set({ date_format: v as DateFormatPref })}>
            <SelectTrigger id="pr-date">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(["MMM d, yyyy", "dd/MM/yyyy", "MM/dd/yyyy", "yyyy-MM-dd"] as DateFormatPref[]).map((f) => (
                <SelectItem key={f} value={f}>
                  {formatDate(todayISO(), f)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </CardContent>
    </Card>
  );
}

function NotificationsTab() {
  const { prefs, updatePrefs } = useSession();
  const items: { key: keyof UserPreferences; label: string; description: string }[] = [
    { key: "notify_budget", label: "Budget alerts", description: "When a budget reaches 70%, 90% or is exceeded" },
    { key: "notify_bills", label: "Bill and subscription reminders", description: "Upcoming and overdue bills, subscription renewals, installment payments and paid-off alerts" },
    { key: "notify_goals", label: "Goal milestones", description: "25/50/75% milestones and completed goals" },
    { key: "notify_challenges", label: "Challenge updates", description: "Milestones and completed challenges" },
    { key: "notify_splits", label: "Hatian (split bills)", description: "When a friend splits a bill with you, pays you back, confirms your payment or sends a reminder" },
    { key: "notify_summary", label: "Monthly recap", description: "When your recap of last month is ready: where your money went and your wins" },
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Notification preferences</CardTitle>
        <CardDescription>Only the alerts you want: in the app and, if you turn it on, on your phone. No emails or texts.</CardDescription>
      </CardHeader>
      <CardContent className="max-w-lg">
        <PushSettingsCard />
        <p className="mb-1 mt-5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">What to notify me about</p>
        {items.map((i, idx) => (
          <React.Fragment key={i.key}>
            {idx > 0 && <Separator />}
            <Row label={i.label} description={i.description} htmlFor={`n-${i.key}`}>
              <Switch id={`n-${i.key}`} checked={Boolean(prefs[i.key])} onCheckedChange={(v) => updatePrefs({ [i.key]: v } as Partial<UserPreferences>)} />
            </Row>
          </React.Fragment>
        ))}
        <Separator />
        <Row label="Remind me about bills" description="Days before a bill or subscription is due" htmlFor="n-days">
          <Select value={String(prefs.bill_reminder_days)} onValueChange={(v) => updatePrefs({ bill_reminder_days: Number(v) })} disabled={!prefs.notify_bills}>
            <SelectTrigger id="n-days" className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[0, 1, 2, 3, 5, 7].map((d) => (
                <SelectItem key={d} value={String(d)}>
                  {d === 0 ? "On due date" : `${d} day${d === 1 ? "" : "s"}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
      </CardContent>
    </Card>
  );
}

function PrivacyTab() {
  const { prefs, updatePrefs, userId, email, profile, updateProfile } = useSession();
  const router = useRouter();
  const qc = useQueryClient();
  const [pw, setPw] = React.useState({ current: "", next: "", confirm: "" });
  const [pwError, setPwError] = React.useState<string | null>(null);
  const [pwSaving, setPwSaving] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [confirmText, setConfirmText] = React.useState("");
  const [deleting, setDeleting] = React.useState(false);

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!pw.current) return setPwError("Enter your current password.");
    if (pw.next.length < 8 || !/[A-Za-z]/.test(pw.next) || !/\d/.test(pw.next)) return setPwError("Use at least 8 characters with a letter and a number.");
    if (pw.next !== pw.confirm) return setPwError("Passwords don't match.");
    if (pw.next === pw.current) return setPwError("Choose a new password that's different from your current one.");
    setPwError(null);
    setPwSaving(true);
    const supabase = createClient();
    try {
      // Supabase checks the current password, so someone using a phone left signed in can't lock you out.
      const { error } = await supabase.auth.updateUser({ password: pw.next, current_password: pw.current });
      if (error) {
        return setPwError(error.code === "current_password_invalid" || error.code === "current_password_required" ? "Your current password is incorrect." : friendlyError(error));
      }
      // Sign out every other device, so an old session on a lost or shared phone stops working.
      await supabase.auth.signOut({ scope: "others" });
      setPw({ current: "", next: "", confirm: "" });
      toast.success("Password changed. You were signed out on your other devices.");
    } finally {
      setPwSaving(false);
    }
  }

  async function exportData() {
    setExporting(true);
    try {
      const sb = createClient();
      const tables = [
        "profiles", "user_preferences", "transactions", "savings_goals", "savings_contributions", "budgets", "budget_categories",
        "bills", "bill_payments", "income_schedules", "savings_challenges", "challenge_progress", "notifications",
        "splits", "split_shares",
      ] as const;
      // Your own rows only: shared goals also make friends' goal entries readable.
      // Splits and their shares are the ones you're in (yours and the ones friends added you to).
      const results = await Promise.all(
        tables.map((t) =>
          t === "savings_goals" || t === "savings_contributions" ? sb.from(t).select("*").eq("user_id", userId) : t === "profiles" ? sb.from(t).select("*").eq("id", userId) : sb.from(t).select("*"),
        ),
      );
      const data: Record<string, unknown> = { exported_at: new Date().toISOString(), account: { id: userId, email } };
      results.forEach((r, i) => {
        if (r.error) throw r.error;
        data[tables[i]] = r.data;
      });
      downloadFile(`pipo-data-${todayISO()}.json`, JSON.stringify(data, null, 2), "application/json");
      const txs = (data.transactions as Transaction[]) ?? [];
      downloadFile(
        `pipo-transactions-${todayISO()}.csv`,
        toCSV(txs, [
          { header: "Date", value: (t) => t.date },
          { header: "Title", value: (t) => t.title },
          { header: "Type", value: (t) => t.type },
          { header: "Category", value: (t) => t.category },
          { header: "Amount", value: (t) => money(t.amount) },
          { header: "Payment method", value: (t) => paymentLabel(t.payment_method) },
          { header: "Notes", value: (t) => t.notes },
        ]),
      );
      toast.success("Your data was downloaded");
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setExporting(false);
    }
  }

  async function deleteAccount() {
    setDeleting(true);
    const sb = createClient();
    try {
      const { data: files } = await sb.storage.from("avatars").list(userId);
      if (files?.length) await sb.storage.from("avatars").remove(files.map((f) => `${userId}/${f.name}`));
      const { error } = await sb.rpc("delete_my_account");
      if (error) throw error;
      await sb.auth.signOut();
      qc.clear();
      toast.success("Your account and data were deleted. Paalam, from PIPO!");
      router.replace("/");
      router.refresh();
    } catch (e) {
      toast.error(friendlyError(e));
      setDeleting(false);
    }
  }

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Privacy</CardTitle>
          <CardDescription>Control what&apos;s visible on screen.</CardDescription>
        </CardHeader>
        <CardContent className="max-w-lg">
          <Row label="Hide financial amounts" description="Masks amounts on cards, lists and charts — handy in public." htmlFor="pv-hide">
            <Switch id="pv-hide" checked={prefs.hide_amounts} onCheckedChange={(v) => updatePrefs({ hide_amounts: v })} />
          </Row>
          <Row label="Let people find me by name" description="When off, only your friends can find you. People can still add you with your exact @username." htmlFor="pv-discoverable">
            <Switch
              id="pv-discoverable"
              checked={profile.discoverable}
              onCheckedChange={(v) => updateProfile({ discoverable: v }).then(() => toast.success(v ? "People can find you by name" : "Hidden from name search"))}
            />
          </Row>
          {prefs.hide_amounts && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <EyeOff className="h-3.5 w-3.5" /> Amounts are hidden. Use the eye icon in the top bar to toggle quickly.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4" /> Change password
          </CardTitle>
          <CardDescription>Use a strong password you don&apos;t use anywhere else. Changing it signs you out on your other devices.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={changePassword} className="grid max-w-lg gap-4">
            <Field label="Current password" htmlFor="pw-current">
              <Input id="pw-current" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
            </Field>
            <Field label="New password" htmlFor="pw-next" hint="At least 8 characters with a letter and a number.">
              <Input id="pw-next" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
            </Field>
            <Field label="Confirm new password" htmlFor="pw-confirm" error={pwError}>
              <Input id="pw-confirm" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
            </Field>
            <div>
              <Button type="submit" loading={pwSaving}>
                Update password
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your data</CardTitle>
          <CardDescription>Download everything PIPO stores about you (JSON + transactions CSV).</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={exportData} loading={exporting}>
            <Download /> Export my data
          </Button>
        </CardContent>
      </Card>

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <ShieldAlert className="h-4 w-4" /> Delete account
          </CardTitle>
          <CardDescription>Permanently deletes your account and all financial data. This cannot be undone.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
            <Trash2 /> Delete my account
          </Button>
        </CardContent>
      </Card>

      <Dialog open={deleteOpen} onOpenChange={(o) => !deleting && setDeleteOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <div className="mb-2 flex justify-center">
              <Pipo mood="worried" size={90} />
            </div>
            <DialogTitle>Delete your PIPO account?</DialogTitle>
            <DialogDescription>
              All transactions, goals, budgets, bills, challenges and notifications will be permanently deleted. Consider exporting your data first.
            </DialogDescription>
          </DialogHeader>
          <Field label='Type "DELETE" to confirm' htmlFor="del-confirm">
            <Input id="del-confirm" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)} disabled={deleting}>
              Keep my account
            </Button>
            <Button variant="destructive" disabled={confirmText !== "DELETE"} loading={deleting} onClick={deleteAccount}>
              Delete forever
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function SettingsView() {
  const params = useSearchParams();
  const router = useRouter();
  const initial = (TABS as readonly string[]).includes(params.get("tab") ?? "") ? (params.get("tab") as Tab) : "profile";
  const [tab, setTab] = React.useState<Tab>(initial);
  React.useEffect(() => setTab(initial), [initial]);

  return (
    <>
      <PageHeader title="Settings" description="Manage your profile, preferences and privacy." />
      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v as Tab);
          router.replace(`/settings?tab=${v}`, { scroll: false });
        }}
      >
        <TabsList className="scrollbar-none max-w-full justify-start overflow-x-auto">
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="preferences">Preferences</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="privacy">Privacy & security</TabsTrigger>
        </TabsList>
        <TabsContent value="profile">
          <ProfileTab />
        </TabsContent>
        <TabsContent value="preferences">
          <PreferencesTab />
        </TabsContent>
        <TabsContent value="notifications">
          <NotificationsTab />
        </TabsContent>
        <TabsContent value="privacy">
          <PrivacyTab />
        </TabsContent>
      </Tabs>
    </>
  );
}
