"use client";

import * as React from "react";
import { CalendarClock, Repeat } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AmountInput } from "@/components/finance/amount-input";
import { Amount } from "@/components/finance/amount";
import { useDateFormat } from "@/components/session-provider";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { CUSTOM_LIMITS, SCHEDULE_PRESETS, describeSchedule, upcomingDates, type CustomUnit, type Schedule } from "@/lib/finance/recurrence";
import { SUBSCRIPTION_ICONS, SUBSCRIPTION_PRESETS, guessIcon, monthlyCostCents, subscriptionIcon, yearlyCostCents } from "@/lib/finance/subscriptions";
import { fromCents, parseAmount } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import { cn } from "@/lib/utils";
import type { Bill, Recurrence } from "@/lib/types";

const PRESETS = SCHEDULE_PRESETS.filter((p) => p.recurrence !== "once");
const UNIT_TO_RECURRENCE: Record<CustomUnit, Recurrence> = {
  days: "custom",
  weeks: "weekly",
  months: "monthly",
  years: "yearly",
};

function scheduleFormOf(bill: Bill) {
  const preset = PRESETS.find((p) => p.recurrence === bill.recurrence && p.count === (bill.interval_count ?? 1));
  if (preset)
    return {
      schedule: preset.key,
      customN: "2",
      customUnit: "months" as CustomUnit,
    };
  const unit: CustomUnit = bill.recurrence === "weekly" ? "weeks" : bill.recurrence === "monthly" ? "months" : bill.recurrence === "yearly" ? "years" : "days";
  return {
    schedule: "custom",
    customN: String(bill.recurrence === "custom" ? (bill.interval_days ?? 30) : (bill.interval_count ?? 1)),
    customUnit: unit,
  };
}

/** Add, edit or restart a subscription. restart: it was stopped; saving turns it back on. */
export function SubscriptionDialog({ open, onOpenChange, sub, restart }: { open: boolean; onOpenChange: (o: boolean) => void; sub?: Bill | null; restart?: boolean }) {
  const fmt = useDateFormat();
  const blank = {
    name: "",
    amount: "",
    due_date: todayISO(),
    schedule: "monthly",
    customN: "2",
    customUnit: "months" as CustomUnit,
    icon: "",
    category: "Entertainment",
    notes: "",
  };
  const [form, setForm] = React.useState(blank);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      sub
        ? {
            name: sub.name,
            amount: String(Number(sub.amount)),
            due_date: restart ? todayISO() : sub.due_date,
            ...scheduleFormOf(sub),
            icon: sub.icon ?? "",
            category: sub.category,
            notes: sub.notes ?? "",
          }
        : blank,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sub, restart]);

  const customN = Number(form.customN);
  const customValid = Number.isInteger(customN) && customN >= 1 && customN <= CUSTOM_LIMITS[form.customUnit];
  const preset = PRESETS.find((p) => p.key === form.schedule);
  const chosen: Schedule = preset
    ? {
        recurrence: preset.recurrence,
        interval_count: preset.count,
        interval_days: null,
      }
    : {
        recurrence: UNIT_TO_RECURRENCE[form.customUnit],
        interval_count: form.customUnit === "days" ? 1 : customN,
        interval_days: form.customUnit === "days" ? customN : null,
      };
  const scheduleChanged =
    !sub ||
    restart ||
    sub.due_date !== form.due_date ||
    sub.recurrence !== chosen.recurrence ||
    (sub.interval_count ?? 1) !== (chosen.interval_count ?? 1) ||
    (sub.interval_days ?? null) !== (chosen.interval_days ?? null);
  const schedule: Schedule = {
    ...chosen,
    anchor_date: scheduleChanged ? form.due_date : sub!.anchor_date,
  };
  const price = parseAmount(form.amount);
  const icon = form.icon || guessIcon(form.name);
  const Icon = subscriptionIcon(icon).icon;

  const save = useFinanceAction(
    async (row: Record<string, unknown>) => {
      if (sub) return unwrap(await supabase().from("bills").update(row).eq("id", sub.id));
      return unwrap(await supabase().from("bills").insert(row));
    },
    {
      success: restart ? `${form.name.trim()} is back on` : sub ? "Subscription updated" : "Subscription added",
      onSuccess: () => onOpenChange(false),
    },
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = "Name this subscription.";
    if (price === null) errs.amount = "Enter what you pay each time.";
    if (!form.due_date) errs.due_date = "Pick the next payment date.";
    if (!preset && !customValid) errs.custom = `Enter a whole number from 1 to ${CUSTOM_LIMITS[form.customUnit]}.`;
    setErrors(errs);
    if (Object.keys(errs).length || price === null) return;
    save.mutate({
      kind: "subscription",
      name: form.name.trim(),
      amount: price,
      icon,
      category: form.category,
      due_date: form.due_date,
      recurrence: chosen.recurrence,
      interval_count: chosen.interval_count ?? 1,
      interval_days: chosen.interval_days ?? null,
      ...(scheduleChanged ? { anchor_date: form.due_date } : {}),
      payments_total: null,
      notes: form.notes.trim() || null,
      ...(restart ? { is_active: true } : {}),
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !save.isPending && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{restart ? `Restart ${sub?.name ?? "subscription"}` : sub ? "Edit subscription" : "Add a subscription"}</DialogTitle>
          <DialogDescription>
            {restart
              ? "Pick when the next payment is. PIPO will remind you again."
              : "Streaming, music, cloud storage, load, internet, gym… anything that charges you again and again."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          {!sub && (
            <div className="flex flex-wrap gap-1.5">
              {SUBSCRIPTION_PRESETS.map((p) => {
                const PIcon = SUBSCRIPTION_ICONS[p.icon].icon;
                return (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        name: p.name,
                        icon: p.icon,
                        category: p.category,
                      }))
                    }
                    className="flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted"
                  >
                    <PIcon className="h-3.5 w-3.5" /> {p.name}
                  </button>
                );
              })}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" htmlFor="s-name" error={errors.name}>
              <Input
                id="s-name"
                value={form.name}
                maxLength={80}
                placeholder="e.g. Netflix"
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                aria-invalid={!!errors.name}
              />
            </Field>
            <Field label="Price" htmlFor="s-amount" error={errors.amount} hint="What you pay each time">
              <AmountInput id="s-amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} aria-invalid={!!errors.amount} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Next payment" htmlFor="s-due" error={errors.due_date}>
              <Input id="s-due" type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} aria-invalid={!!errors.due_date} />
            </Field>
            <Field label="Repeats" htmlFor="s-rec">
              <Select value={form.schedule} onValueChange={(v) => setForm({ ...form, schedule: v })}>
                <SelectTrigger id="s-rec">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRESETS.map((p) => (
                    <SelectItem key={p.key} value={p.key}>
                      {p.label}
                    </SelectItem>
                  ))}
                  <SelectItem value="custom">Custom…</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>
          {form.schedule === "custom" && (
            <Field label="Repeat every" htmlFor="s-int" error={errors.custom}>
              <div className="grid grid-cols-[96px_1fr] gap-2">
                <Input
                  id="s-int"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={CUSTOM_LIMITS[form.customUnit]}
                  value={form.customN}
                  onChange={(e) => setForm({ ...form, customN: e.target.value })}
                  aria-invalid={!!errors.custom}
                />
                <Select value={form.customUnit} onValueChange={(v) => setForm({ ...form, customUnit: v as CustomUnit })}>
                  <SelectTrigger aria-label="Unit">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(["days", "weeks", "months", "years"] as CustomUnit[]).map((u) => (
                      <SelectItem key={u} value={u}>
                        {customN === 1 ? u.slice(0, -1) : u}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </Field>
          )}
          {form.due_date && (preset || customValid) && (
            <div className="flex items-start gap-3 rounded-2xl bg-primary/[0.07] p-3 text-sm" aria-live="polite" data-testid="sub-preview">
              <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", subscriptionIcon(icon).tone)}>
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-semibold text-primary">
                  <Repeat className="h-4 w-4" /> {describeSchedule(schedule, form.due_date)}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                  <CalendarClock className="h-3.5 w-3.5" /> Next:{" "}
                  {upcomingDates(form.due_date, schedule, 3)
                    .map((d) => fmt(d))
                    .join(" · ")}
                </p>
                {price !== null && (
                  <p className="mt-1 text-xs font-semibold text-foreground">
                    About <Amount value={fromCents(monthlyCostCents({ ...chosen, amount: price }))} /> a month ·{" "}
                    <Amount value={fromCents(yearlyCostCents({ ...chosen, amount: price }))} /> a year
                  </p>
                )}
              </div>
            </div>
          )}
          <Field label="Icon" htmlFor="s-icon-tv" optional>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Icon">
              {Object.entries(SUBSCRIPTION_ICONS).map(([key, def]) => {
                const I = def.icon;
                const on = icon === key;
                return (
                  <button
                    key={key}
                    id={`s-icon-${key}`}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={def.label}
                    title={def.label}
                    onClick={() => setForm({ ...form, icon: key })}
                    className={cn("grid h-10 w-10 place-items-center rounded-xl border-2 transition-colors", def.tone, on ? "border-primary" : "border-transparent")}
                  >
                    <I className="h-5 w-5" />
                  </button>
                );
              })}
            </div>
          </Field>
          <Field label="Category" htmlFor="s-cat" hint="Used when a payment is recorded as an expense.">
            <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
              <SelectTrigger id="s-cat">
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
          <Field label="Notes" htmlFor="s-notes" optional>
            <Textarea
              id="s-notes"
              rows={2}
              maxLength={500}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Plan, account, or the card it's charged to"
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              {restart ? "Restart" : sub ? "Save changes" : "Add subscription"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
