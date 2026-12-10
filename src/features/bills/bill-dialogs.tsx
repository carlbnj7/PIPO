"use client";

import * as React from "react";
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
import { useDateFormat } from "@/components/session-provider";
import { BILL_TEMPLATES, EXPENSE_CATEGORIES, PAYMENT_METHODS } from "@/lib/constants";
import { CalendarCheck, CalendarClock, ListChecks, Repeat } from "lucide-react";
import { CUSTOM_LIMITS, SCHEDULE_PRESETS, describeInstallment, describeSchedule, lastDueDate, nextDueAfter, upcomingDates, type CustomUnit, type Schedule } from "@/lib/finance/recurrence";
import { cn } from "@/lib/utils";
import { parseAmount } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import type { Bill, PaymentMethod, Recurrence } from "@/lib/types";

/** Which "Repeats" choice a saved bill corresponds to. */
function scheduleFormOf(bill: Bill) {
  const preset = SCHEDULE_PRESETS.find((p) => p.recurrence === bill.recurrence && p.count === (bill.interval_count ?? 1));
  if (preset) return { schedule: preset.key, customN: "2", customUnit: "months" as CustomUnit };
  const unit: CustomUnit = bill.recurrence === "weekly" ? "weeks" : bill.recurrence === "monthly" ? "months" : bill.recurrence === "yearly" ? "years" : "days";
  return { schedule: "custom", customN: String(bill.recurrence === "custom" ? bill.interval_days ?? 30 : bill.interval_count ?? 1), customUnit: unit };
}

const MAX_MONTHS = 360;
const MONTH_CHOICES = [2, 3, 6, 12, 24];
const UNIT_TO_RECURRENCE: Record<CustomUnit, Recurrence> = { days: "custom", weeks: "weekly", months: "monthly", years: "yearly" };
const MONTHLY: Schedule = { recurrence: "monthly", interval_count: 1, interval_days: null };
const INSTALLMENT_TEMPLATES = [
  { name: "Phone", category: "Shopping" },
  { name: "Laptop", category: "Shopping" },
  { name: "Appliance", category: "Shopping" },
  { name: "Furniture", category: "Shopping" },
  { name: "Motorcycle", category: "Transportation" },
  { name: "Loan", category: "Bills and Utilities" },
];

export type BillKind = "regular" | "installment";

export function BillDialog({ open, onOpenChange, bill, kind = "regular" }: { open: boolean; onOpenChange: (o: boolean) => void; bill?: Bill | null; kind?: BillKind }) {
  const editing = !!bill;
  const fmt = useDateFormat();
  const blank = {
    kind: kind as BillKind,
    category: kind === "installment" ? "Shopping" : "Bills and Utilities",
    name: "",
    amount: "",
    due_date: todayISO(),
    schedule: "monthly",
    customN: "2",
    customUnit: "months" as CustomUnit,
    months: "3",
    notes: "",
  };
  const [form, setForm] = React.useState(blank);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      bill
        ? {
            kind: bill.payments_total != null ? "installment" : "regular",
            name: bill.name,
            amount: String(Number(bill.amount)),
            category: bill.category,
            due_date: bill.due_date,
            ...scheduleFormOf(bill),
            months: String(bill.payments_total ?? 3),
            notes: bill.notes ?? "",
          }
        : blank,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, bill, kind]);

  const installment = form.kind === "installment";

  const save = useFinanceAction(
    async (row: Record<string, unknown>) => {
      if (bill) return unwrap(await supabase().from("bills").update(row).eq("id", bill.id));
      return unwrap(await supabase().from("bills").insert(row));
    },
    {
      success: editing ? (installment ? "Installment updated" : "Bill updated") : installment ? "Installment added" : "Bill added",
      onSuccess: () => onOpenChange(false),
    },
  );

  // What the chosen schedule means. An installment is always monthly.
  const customN = Number(form.customN);
  const customValid = Number.isInteger(customN) && customN >= 1 && customN <= CUSTOM_LIMITS[form.customUnit];
  const preset = installment ? null : SCHEDULE_PRESETS.find((p) => p.key === form.schedule);
  const chosen: Schedule = installment
    ? MONTHLY
    : preset
      ? { recurrence: preset.recurrence, interval_count: preset.count, interval_days: null }
      : {
          recurrence: UNIT_TO_RECURRENCE[form.customUnit],
          interval_count: form.customUnit === "days" ? 1 : customN,
          interval_days: form.customUnit === "days" ? customN : null,
        };
  const scheduleChanged =
    !bill ||
    bill.due_date !== form.due_date ||
    bill.recurrence !== chosen.recurrence ||
    (bill.interval_count ?? 1) !== (chosen.interval_count ?? 1) ||
    (bill.interval_days ?? null) !== (chosen.interval_days ?? null);
  // A new or rescheduled bill counts from the due date picked here.
  const anchor = scheduleChanged ? form.due_date : bill!.anchor_date;
  const schedule: Schedule = { ...chosen, anchor_date: anchor };

  // Installments: how many months in all, how many are paid, when it ends.
  const made = bill?.payments_made ?? 0;
  const months = Number(form.months);
  const monthsValid = Number.isInteger(months) && months >= Math.max(1, made) && months <= MAX_MONTHS;
  const left = installment && monthsValid ? months - made : null;
  const completion = form.due_date && left ? lastDueDate(form.due_date, schedule, left) : null;
  const perMonth = parseAmount(form.amount);
  const total = perMonth !== null && monthsValid ? (Math.round(perMonth * 100) * months) / 100 : null;
  const monthsHint =
    left === null || made === 0
      ? undefined
      : left === 0
        ? `All ${made} are paid. Saving marks this installment as finished.`
        : `${made} paid so far · ${left} left`;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = installment ? "Name this installment." : "Name this bill.";
    const amount = parseAmount(form.amount);
    if (amount === null) errs.amount = installment ? "Enter the monthly payment." : "Enter an amount greater than zero.";
    if (!form.due_date) errs.due_date = "Pick the due date.";
    if (!installment && !preset && !customValid) errs.custom = `Enter a whole number from 1 to ${CUSTOM_LIMITS[form.customUnit]}.`;
    if (installment && !monthsValid)
      errs.months = made > 0 ? `You've already paid ${made}. Enter ${made} to ${MAX_MONTHS}.` : `Enter a whole number from 1 to ${MAX_MONTHS}.`;
    setErrors(errs);
    if (Object.keys(errs).length || amount === null) return;
    save.mutate({
      name: form.name.trim(),
      amount,
      category: form.category,
      due_date: form.due_date,
      recurrence: chosen.recurrence,
      interval_count: chosen.interval_count ?? 1,
      interval_days: chosen.interval_days ?? null,
      ...(scheduleChanged ? { anchor_date: form.due_date } : {}),
      payments_total: installment ? months : null,
      notes: form.notes.trim() || null,
    });
  }

  const dates = (n: number) =>
    upcomingDates(form.due_date, schedule, n)
      .map((d) => fmt(d))
      .join(" · ");

  return (
    <Dialog open={open} onOpenChange={(o) => !save.isPending && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? (installment ? "Edit installment" : "Edit bill") : installment ? "Add an installment" : "Add a bill"}</DialogTitle>
          <DialogDescription>
            {installment ? "A fixed monthly payment that ends after a number of months." : "Rent, internet, subscriptions and other payments."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="radiogroup" aria-label="Bill type">
            {(
              [
                ["regular", "Regular bill", Repeat],
                ["installment", "Installment", ListChecks],
              ] as const
            ).map(([k, label, Icon]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={form.kind === k}
                onClick={() => {
                  setErrors({});
                  setForm({ ...form, kind: k });
                }}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition-all",
                  form.kind === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
                )}
              >
                <Icon className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>
          {!editing && (
            <div className="flex flex-wrap gap-1.5">
              {installment
                ? INSTALLMENT_TEMPLATES.map((t) => (
                    <button key={t.name} type="button" onClick={() => setForm((f) => ({ ...f, name: t.name, category: t.category }))} className="rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted">
                      {t.name}
                    </button>
                  ))
                : BILL_TEMPLATES.map((t) => (
                    <button key={t} type="button" onClick={() => setForm((f) => ({ ...f, name: t, category: t === "Tuition" ? "Education" : t.includes("Subscription") ? "Entertainment" : "Bills and Utilities" }))} className="rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted">
                      {t}
                    </button>
                  ))}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" htmlFor="b-name" error={errors.name}>
              <Input id="b-name" value={form.name} maxLength={80} placeholder={installment ? "e.g. Phone, Laptop, Motorcycle" : undefined} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-invalid={!!errors.name} />
            </Field>
            <Field label={installment ? "Monthly payment" : "Amount"} htmlFor="b-amount" error={errors.amount}>
              <AmountInput id="b-amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} aria-invalid={!!errors.amount} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={editing ? "Next due date" : installment ? "First payment due" : chosen.recurrence === "once" ? "Due date" : "First due date"}
              htmlFor="b-due"
              error={errors.due_date}
            >
              <Input id="b-due" type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} aria-invalid={!!errors.due_date} />
            </Field>
            {!installment && (
              <Field label="Repeats" htmlFor="b-rec">
                <Select value={form.schedule} onValueChange={(v) => setForm({ ...form, schedule: v })}>
                  <SelectTrigger id="b-rec">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SCHEDULE_PRESETS.map((p) => (
                      <SelectItem key={p.key} value={p.key}>
                        {p.label}
                      </SelectItem>
                    ))}
                    <SelectItem value="custom">Custom…</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            )}
          </div>
          {!installment && form.schedule === "custom" && (
            <Field label="Repeat every" htmlFor="b-int" error={errors.custom}>
              <div className="grid grid-cols-[96px_1fr] gap-2">
                <Input
                  id="b-int"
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
          {installment && (
            <Field label="How many months?" htmlFor="b-months" error={errors.months} hint={monthsHint}>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Common terms">
                {MONTH_CHOICES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={months === m}
                    onClick={() => setForm({ ...form, months: String(m) })}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                      months === m ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
                    )}
                  >
                    {m} months
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Input
                  id="b-months"
                  type="number"
                  inputMode="numeric"
                  min={Math.max(1, made)}
                  max={MAX_MONTHS}
                  value={form.months}
                  onChange={(e) => setForm({ ...form, months: e.target.value })}
                  aria-invalid={!!errors.months}
                  className="w-24"
                />
                <span className="text-sm text-muted-foreground">{months === 1 ? "month" : "months"}</span>
              </div>
            </Field>
          )}
          {form.due_date && (installment ? monthsValid : preset || customValid) && (
            <div className="rounded-2xl bg-primary/[0.07] p-3 text-sm" aria-live="polite" data-testid="bill-preview">
              {installment ? (
                <>
                  <p className="flex flex-wrap items-center gap-x-2 font-semibold text-primary">
                    <ListChecks className="h-4 w-4" />
                    {months} monthly {months === 1 ? "payment" : "payments"}
                    {total !== null && (
                      <span>
                        · <Amount value={total} /> total
                      </span>
                    )}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                    <CalendarClock className="h-3.5 w-3.5" />
                    {left === 0
                      ? "No payments left."
                      : left !== null && left <= 4
                        ? `${made > 0 ? "Left to pay" : left === 1 ? "Due" : "Payments"}: ${dates(left)}`
                        : `Next due: ${dates(3)} …`}
                  </p>
                  {completion && (
                    <p className="mt-1.5 flex items-center gap-1.5 font-semibold text-foreground">
                      <CalendarCheck className="h-4 w-4 text-primary" /> Completion date: {fmt(completion)}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="flex items-center gap-2 font-semibold text-primary">
                    <Repeat className="h-4 w-4" /> {describeSchedule(schedule, form.due_date)}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                    <CalendarClock className="h-3.5 w-3.5" />
                    {chosen.recurrence === "once" ? `Due ${dates(1)}` : `Next due: ${dates(3)} …`}
                  </p>
                </>
              )}
            </div>
          )}
          <Field label="Category" htmlFor="b-cat" hint="Used when the payment is recorded as an expense.">
            <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
              <SelectTrigger id="b-cat">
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
          <Field label="Notes" htmlFor="b-notes" optional>
            <Textarea id="b-notes" rows={2} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder={installment ? "Store, account number, etc." : "Account number, provider, etc."} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              {editing ? "Save changes" : installment ? "Add installment" : "Add bill"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Paying a bill always requires this explicit confirmation — never automatic. */
export function PayBillDialog({ bill, onOpenChange }: { bill: Bill | null; onOpenChange: (o: boolean) => void }) {
  const fmt = useDateFormat();
  const [paidOn, setPaidOn] = React.useState(todayISO());
  const [amount, setAmount] = React.useState("");
  const [record, setRecord] = React.useState(true);
  const [method, setMethod] = React.useState<PaymentMethod>("cash");
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (bill) {
      setPaidOn(todayISO());
      setAmount(String(Number(bill.amount)));
      setRecord(true);
      setMethod("cash");
      setError(null);
    }
  }, [bill]);

  const pay = useFinanceAction(
    async (args: { bill: Bill; amount: number }) =>
      unwrap(
        await supabase().rpc("pay_bill", {
          p_bill_id: args.bill.id,
          p_paid_on: paidOn,
          p_amount: args.amount,
          p_record_expense: record,
          p_payment_method: method,
        }),
      ),
    { success: (_r, a) => `${a.bill.name} marked as paid`, onSuccess: () => onOpenChange(false) },
  );

  return (
    <Dialog open={!!bill} onOpenChange={(o) => !pay.isPending && onOpenChange(o)}>
      <DialogContent>
        {bill && (
          <>
            <DialogHeader>
              <DialogTitle>Mark {bill.name} as paid?</DialogTitle>
              <DialogDescription>
                Due {fmt(bill.due_date)} · <Amount value={bill.amount} />
                {bill.recurrence !== "once" && (() => {
                  const plan = describeInstallment(bill);
                  if (plan && bill.payments_total != null && bill.payments_made + 1 >= bill.payments_total) return ` · ${plan}. After this, your installment is complete.`;
                  const next = nextDueAfter(bill.due_date, bill);
                  return next ? ` · ${plan ? plan + ". " : ""}After this, the next one is due ${fmt(next)}.` : null;
                })()}
              </DialogDescription>
            </DialogHeader>
            <form
              className="grid gap-4"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                const a = parseAmount(amount);
                if (a === null) return setError("Enter the amount you paid.");
                pay.mutate({ bill, amount: a });
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Amount paid" htmlFor="p-amt" error={error}>
                  <AmountInput id="p-amt" value={amount} onChange={(e) => setAmount(e.target.value)} />
                </Field>
                <Field label="Paid on" htmlFor="p-date">
                  <Input id="p-date" type="date" value={paidOn} max={todayISO()} onChange={(e) => setPaidOn(e.target.value)} />
                </Field>
              </div>
              <div className="flex items-start justify-between gap-4 rounded-xl border p-3">
                <div>
                  <Label htmlFor="p-record">Record as an expense</Label>
                  <p className="text-xs text-muted-foreground">Adds a {bill.category} transaction so your balance and budget stay accurate.</p>
                </div>
                <Switch id="p-record" checked={record} onCheckedChange={setRecord} />
              </div>
              {record && (
                <Field label="Payment method" htmlFor="p-method">
                  <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
                    <SelectTrigger id="p-method">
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
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Not yet
                </Button>
                <Button type="submit" loading={pay.isPending}>
                  Confirm payment
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
