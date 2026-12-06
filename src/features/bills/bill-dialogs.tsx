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
import { RECURRENCE_LABEL } from "@/lib/finance/recurrence";
import { parseAmount } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import type { Bill, PaymentMethod, Recurrence } from "@/lib/types";

export function BillDialog({ open, onOpenChange, bill }: { open: boolean; onOpenChange: (o: boolean) => void; bill?: Bill | null }) {
  const editing = !!bill;
  const blank = { name: "", amount: "", category: "Bills and Utilities", due_date: todayISO(), recurrence: "monthly" as Recurrence, interval_days: "30", notes: "" };
  const [form, setForm] = React.useState(blank);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      bill
        ? {
            name: bill.name,
            amount: String(Number(bill.amount)),
            category: bill.category,
            due_date: bill.due_date,
            recurrence: bill.recurrence,
            interval_days: String(bill.interval_days ?? 30),
            notes: bill.notes ?? "",
          }
        : blank,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, bill]);

  const save = useFinanceAction(
    async (row: Record<string, unknown>) => {
      if (bill) return unwrap(await supabase().from("bills").update(row).eq("id", bill.id));
      return unwrap(await supabase().from("bills").insert(row));
    },
    { success: editing ? "Bill updated" : "Bill added", onSuccess: () => onOpenChange(false) },
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = "Name this bill.";
    const amount = parseAmount(form.amount);
    if (amount === null) errs.amount = "Enter an amount greater than zero.";
    if (!form.due_date) errs.due_date = "Pick the due date.";
    const interval = Number(form.interval_days);
    if (form.recurrence === "custom" && (!Number.isInteger(interval) || interval < 1 || interval > 366)) errs.interval_days = "Enter 1–366 days.";
    setErrors(errs);
    if (Object.keys(errs).length || amount === null) return;
    save.mutate({
      name: form.name.trim(),
      amount,
      category: form.category,
      due_date: form.due_date,
      recurrence: form.recurrence,
      interval_days: form.recurrence === "custom" ? interval : null,
      notes: form.notes.trim() || null,
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !save.isPending && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Edit bill" : "Add a bill"}</DialogTitle>
          <DialogDescription>Recurring payments like rent, internet or subscriptions.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          {!editing && (
            <div className="flex flex-wrap gap-1.5">
              {BILL_TEMPLATES.map((t) => (
                <button key={t} type="button" onClick={() => setForm((f) => ({ ...f, name: t, category: t === "Tuition" ? "Education" : t.includes("Subscription") ? "Entertainment" : "Bills and Utilities" }))} className="rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted">
                  {t}
                </button>
              ))}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" htmlFor="b-name" error={errors.name}>
              <Input id="b-name" value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-invalid={!!errors.name} />
            </Field>
            <Field label="Amount" htmlFor="b-amount" error={errors.amount}>
              <AmountInput id="b-amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} aria-invalid={!!errors.amount} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={editing ? "Next due date" : "Due date"} htmlFor="b-due" error={errors.due_date}>
              <Input id="b-due" type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} aria-invalid={!!errors.due_date} />
            </Field>
            <Field label="Repeats" htmlFor="b-rec">
              <Select value={form.recurrence} onValueChange={(v) => setForm({ ...form, recurrence: v as Recurrence })}>
                <SelectTrigger id="b-rec">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(RECURRENCE_LABEL) as Recurrence[]).map((r) => (
                    <SelectItem key={r} value={r}>
                      {RECURRENCE_LABEL[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          {form.recurrence === "custom" && (
            <Field label="Repeat every (days)" htmlFor="b-int" error={errors.interval_days}>
              <Input id="b-int" type="number" inputMode="numeric" min={1} max={366} value={form.interval_days} onChange={(e) => setForm({ ...form, interval_days: e.target.value })} />
            </Field>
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
            <Textarea id="b-notes" rows={2} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Account number, provider, etc." />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              {editing ? "Save changes" : "Add bill"}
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
                {bill.recurrence !== "once" && " · the next due date will be scheduled automatically."}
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
