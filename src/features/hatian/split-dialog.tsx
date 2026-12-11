"use client";

import * as React from "react";
import Link from "next/link";
import { Check, Plus, Search, UserPlus, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AmountInput } from "@/components/finance/amount-input";
import { Amount } from "@/components/finance/amount";
import { PersonAvatar } from "@/components/social/person-avatar";
import { useSession } from "@/components/session-provider";
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from "@/lib/constants";
import { useFriends } from "@/lib/queries/social";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import { splitEvenly } from "@/lib/finance/splits";
import { fromCents, parseAmount, toCents } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { cn, initials } from "@/lib/utils";
import type { PaymentMethod } from "@/lib/types";

const TITLES = [
  { title: "Dinner", category: "Food and Dining" },
  { title: "Lunch", category: "Food and Dining" },
  { title: "Groceries", category: "Food and Dining" },
  { title: "Grab", category: "Transportation" },
  { title: "Movie", category: "Entertainment" },
  { title: "Trip", category: "Entertainment" },
  { title: "Rent", category: "Bills and Utilities" },
  { title: "Gift", category: "Family" },
];

/** Someone in the split: you, a PIPO friend, or a person added by name. */
interface Member {
  key: string;
  userId: string | null;
  guestName: string | null;
  name: string;
  avatarUrl: string | null;
}

export function SplitDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { userId, profile } = useSession();
  const { data: rows = [], isLoading: friendsLoading } = useFriends();
  const friends = rows.filter((r) => r.status === "friend");

  const blank = {
    title: "",
    total: "",
    date: todayISO(),
    category: "Food and Dining",
    notes: "",
    includeMe: true,
    mode: "equal" as "equal" | "custom",
    record: true,
    method: "cash" as PaymentMethod,
  };
  const [form, setForm] = React.useState(blank);
  const [picked, setPicked] = React.useState<Member[]>([]);
  const [custom, setCustom] = React.useState<Record<string, string>>({});
  const [filter, setFilter] = React.useState("");
  const [guest, setGuest] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    if (!open) return;
    setForm(blank);
    setPicked([]);
    setCustom({});
    setFilter("");
    setGuest("");
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const me: Member = {
    key: `user:${userId}`,
    userId,
    guestName: null,
    name: "You",
    avatarUrl: profile.avatar_url,
  };
  // You first: if the total doesn't divide evenly, the extra centavo or two is yours.
  const members = [...(form.includeMe ? [me] : []), ...picked];
  const totalCents = toCents(parseAmount(form.total) ?? 0);
  const even = splitEvenly(totalCents, members.length);
  const shareCents = (m: Member, i: number) => (form.mode === "equal" ? (even[i] ?? 0) : toCents(parseAmount(custom[m.key] ?? "") ?? 0));
  const assigned = members.reduce((a, m, i) => a + shareCents(m, i), 0);
  const left = totalCents - assigned;

  const q = filter.trim().replace(/^@/, "").toLowerCase();
  const shownFriends = friends.filter(
    (f) =>
      !q ||
      f.username.startsWith(q) ||
      f.full_name
        .toLowerCase()
        .split(/\s+/)
        .some((w) => w.startsWith(q)),
  );
  const isPicked = (key: string) => picked.some((m) => m.key === key);

  function toggleFriend(f: (typeof friends)[number]) {
    const key = `user:${f.user_id}`;
    setPicked((p) =>
      p.some((m) => m.key === key)
        ? p.filter((m) => m.key !== key)
        : [
            ...p,
            {
              key,
              userId: f.user_id,
              guestName: null,
              name: f.full_name || `@${f.username}`,
              avatarUrl: f.avatar_url,
            },
          ],
    );
  }

  function addGuest() {
    const name = guest.trim().replace(/\s+/g, " ");
    if (!name) return;
    if (name.length > 60) return setErrors((e) => ({ ...e, guest: "Use 60 characters or fewer." }));
    const key = `guest:${name.toLowerCase()}`;
    if (picked.some((m) => m.key === key)) return setErrors((e) => ({ ...e, guest: `${name} is already in.` }));
    setPicked((p) => [...p, { key, userId: null, guestName: name, name, avatarUrl: null }]);
    setGuest("");
    setErrors((e) => ({ ...e, guest: "" }));
  }

  const create = useFinanceAction(async (args: Record<string, unknown>) => unwrap(await supabase().rpc("create_split", args)), {
    success: (_r, a) => `${a.p_title as string} is split`,
    onSuccess: () => onOpenChange(false),
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const total = parseAmount(form.total);
    if (!form.title.trim()) errs.title = "Name this split, like Dinner or Grab.";
    if (total === null) errs.total = "Enter the total amount.";
    if (!form.date) errs.date = "Pick the date.";
    if (picked.length === 0) errs.people = "Pick at least one friend, or add someone by name.";
    if (members.length > 20) errs.people = "A split can have up to 20 people.";
    if (total !== null && picked.length) {
      if (form.mode === "custom") {
        if (members.some((m, i) => shareCents(m, i) <= 0)) errs.shares = "Give everyone an amount more than zero.";
        else if (left !== 0) errs.shares = left > 0 ? `₱${fromCents(left).toFixed(2)} is left to assign.` : `That's ₱${fromCents(-left).toFixed(2)} more than the total.`;
      } else if (even.some((c) => c <= 0)) errs.total = "The total is too small to split this many ways.";
    }
    setErrors(errs);
    if (Object.keys(errs).length || total === null) return;
    create.mutate({
      p_title: form.title.trim(),
      p_total: total,
      p_date: form.date,
      p_category: form.category,
      p_notes: form.notes.trim() || null,
      p_record_my_share: form.includeMe && form.record,
      p_payment_method: form.method,
      p_shares: members.map((m, i) => ({
        ...(m.userId ? { user_id: m.userId } : { guest_name: m.guestName }),
        amount: fromCents(shareCents(m, i)),
      })),
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !create.isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Split a bill</DialogTitle>
          <DialogDescription>You paid, and friends pay you back. Each friend marks their own share as paid, and you confirm when you get it.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <div className="flex flex-wrap gap-1.5">
            {TITLES.map((t) => (
              <button
                key={t.title}
                type="button"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    title: t.title,
                    category: t.category,
                  }))
                }
                className="rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted"
              >
                {t.title}
              </button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="What was it for?" htmlFor="sp-title" error={errors.title}>
              <Input
                id="sp-title"
                value={form.title}
                maxLength={80}
                placeholder="e.g. Dinner at Mang Inasal"
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                aria-invalid={!!errors.title}
              />
            </Field>
            <Field label="Total you paid" htmlFor="sp-total" error={errors.total}>
              <AmountInput id="sp-total" value={form.total} onChange={(e) => setForm({ ...form, total: e.target.value })} aria-invalid={!!errors.total} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date" htmlFor="sp-date" error={errors.date}>
              <Input id="sp-date" type="date" value={form.date} max={todayISO()} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </Field>
            <Field label="Category" htmlFor="sp-cat">
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                <SelectTrigger id="sp-cat">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXPENSE_CATEGORIES.map((c) => (
                    <SelectItem key={c.name} value={c.name}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <fieldset className="grid gap-3 rounded-2xl border p-3" aria-describedby={errors.people ? "sp-people-err" : undefined}>
            <legend className="px-1 text-sm font-semibold">Who&apos;s in?</legend>
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="sp-me" className="font-normal">
                Include me (I had a share too)
              </Label>
              <Switch id="sp-me" checked={form.includeMe} onCheckedChange={(v) => setForm({ ...form, includeMe: v })} />
            </div>
            {friendsLoading ? (
              <p className="text-sm text-muted-foreground">Loading friends…</p>
            ) : friends.length === 0 ? (
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                No friends on PIPO yet. Add people by name below, or
                <Link href="/friends" className="inline-flex items-center gap-1 font-semibold text-primary">
                  <UserPlus className="h-3.5 w-3.5" /> find friends
                </Link>
              </p>
            ) : (
              <>
                {friends.length > 6 && (
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Input
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                      placeholder="Type a friend's name"
                      aria-label="Filter friends"
                      className="pl-10"
                      autoComplete="off"
                    />
                  </div>
                )}
                <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto" role="group" aria-label="Friends">
                  {shownFriends.map((f) => {
                    const on = isPicked(`user:${f.user_id}`);
                    return (
                      <button
                        key={f.user_id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleFriend(f)}
                        className={cn(
                          "flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm font-medium transition-colors",
                          on ? "border-primary bg-primary/10 text-foreground" : "hover:bg-muted",
                        )}
                      >
                        <PersonAvatar person={f} className="h-7 w-7 text-[10px]" />
                        {f.full_name.split(/\s+/)[0] || `@${f.username}`}
                        {on && <Check className="h-3.5 w-3.5 text-primary" />}
                      </button>
                    );
                  })}
                  {shownFriends.length === 0 && <p className="text-sm text-muted-foreground">No friend matches &ldquo;{filter}&rdquo;.</p>}
                </div>
              </>
            )}
            <Field label="Someone not on PIPO?" htmlFor="sp-guest" error={errors.guest} optional>
              <div className="flex gap-2">
                <Input
                  id="sp-guest"
                  value={guest}
                  maxLength={60}
                  placeholder="Their name"
                  onChange={(e) => setGuest(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addGuest();
                    }
                  }}
                />
                <Button type="button" variant="secondary" onClick={addGuest} disabled={!guest.trim()}>
                  <Plus /> Add
                </Button>
              </div>
            </Field>
            {errors.people && (
              <p id="sp-people-err" className="text-sm font-medium text-destructive">
                {errors.people}
              </p>
            )}
          </fieldset>

          {members.length > 0 && (
            <div className="grid gap-3">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="radiogroup" aria-label="How to split">
                {(
                  [
                    ["equal", "Split equally"],
                    ["custom", "Custom amounts"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={form.mode === k}
                    onClick={() => {
                      if (k === "custom" && form.mode === "equal") {
                        // start from the equal amounts
                        setCustom(Object.fromEntries(members.map((m, i) => [m.key, even[i] ? fromCents(even[i]).toFixed(2) : ""])));
                      }
                      setForm({ ...form, mode: k });
                    }}
                    className={cn("rounded-lg py-2 text-sm font-semibold transition-all", form.mode === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <ul className="grid gap-1.5" aria-label="Shares" data-testid="split-shares">
                {members.map((m, i) => (
                  <li key={m.key} className="flex items-center gap-3 rounded-xl border px-3 py-2">
                    {m.userId ? (
                      <PersonAvatar
                        person={{
                          full_name: m.userId === userId ? profile.full_name : m.name,
                          avatar_url: m.avatarUrl,
                        }}
                        className="h-8 w-8 text-[11px]"
                      />
                    ) : (
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground">{initials(m.name)}</span>
                    )}
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                      {m.name}
                      {!m.userId && <span className="ml-1.5 text-xs font-normal text-muted-foreground">not on PIPO</span>}
                    </span>
                    {form.mode === "equal" ? (
                      <Amount value={fromCents(even[i] ?? 0)} className="text-sm font-semibold" />
                    ) : (
                      <AmountInput
                        aria-label={`${m.name}'s share`}
                        value={custom[m.key] ?? ""}
                        onChange={(e) => setCustom((c) => ({ ...c, [m.key]: e.target.value }))}
                        className="h-9 w-32"
                      />
                    )}
                    {m.key !== me.key && (
                      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${m.name}`} onClick={() => setPicked((p) => p.filter((x) => x.key !== m.key))}>
                        <X />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
              {form.mode === "custom" && totalCents > 0 && (
                <p className={cn("text-sm", left === 0 ? "text-muted-foreground" : "font-semibold text-amber-700 dark:text-amber-400")} aria-live="polite">
                  {left === 0 ? "Everything is assigned." : left > 0 ? `₱${fromCents(left).toFixed(2)} left to assign` : `₱${fromCents(-left).toFixed(2)} over the total`}
                </p>
              )}
              {errors.shares && <p className="text-sm font-medium text-destructive">{errors.shares}</p>}
            </div>
          )}

          {form.includeMe && (
            <div className="grid gap-3 rounded-xl border p-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <Label htmlFor="sp-record">Add my share to my expenses</Label>
                  <p className="text-xs text-muted-foreground">Only your part counts as your spending. What friends owe you comes back to you.</p>
                </div>
                <Switch id="sp-record" checked={form.record} onCheckedChange={(v) => setForm({ ...form, record: v })} />
              </div>
              {form.record && (
                <Field label="Paid with" htmlFor="sp-method">
                  <Select value={form.method} onValueChange={(v) => setForm({ ...form, method: v as PaymentMethod })}>
                    <SelectTrigger id="sp-method">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PAYMENT_METHODS.map((m) => (
                        <SelectItem key={m.value} value={m.value}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            </div>
          )}

          <Field label="Notes" htmlFor="sp-notes" optional>
            <Textarea
              id="sp-notes"
              rows={2}
              maxLength={500}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Where, what, or your GCash number for paying back"
            />
          </Field>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={create.isPending}>
              Split it
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
