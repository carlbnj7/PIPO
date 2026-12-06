"use client";

import * as React from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AmountInput } from "@/components/finance/amount-input";
import { INCOME_CATEGORIES, PAYMENT_METHODS } from "@/lib/constants";
import { parseAmount } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import type { IncomeFrequency, IncomeSchedule, PaymentMethod } from "@/lib/types";

export const FREQUENCY_LABEL: Record<IncomeFrequency, string> = { once: "One-time", daily: "Daily", weekly: "Weekly", monthly: "Monthly" };

export function ScheduleDialog({ open, onOpenChange, schedule }: { open: boolean; onOpenChange: (o: boolean) => void; schedule?: IncomeSchedule | null }) {
  const editing = !!schedule;
  const blank = { name: "Allowance", amount: "", category: "Allowance", frequency: "weekly" as IncomeFrequency, next_date: todayISO() };
  const [form, setForm] = React.useState(blank);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      schedule
        ? { name: schedule.name, amount: String(Number(schedule.amount)), category: schedule.category, frequency: schedule.frequency, next_date: schedule.next_date }
        : blank,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, schedule]);

  const save = useFinanceAction(
    async (row: Record<string, unknown>) => {
      if (schedule) return unwrap(await supabase().from("income_schedules").update(row).eq("id", schedule.id));
      return unwrap(await supabase().from("income_schedules").insert(row));
    },
    { success: editing ? "Schedule updated" : "Income schedule added", onSuccess: () => onOpenChange(false) },
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !save.isPending && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Edit income schedule" : "New income schedule"}</DialogTitle>
          <DialogDescription>Daily/weekly allowance, monthly salary, or any regular income.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const errs: Record<string, string> = {};
            if (!form.name.trim()) errs.name = "Name this income.";
            const amount = parseAmount(form.amount);
            if (amount === null) errs.amount = "Enter an amount greater than zero.";
            if (!form.next_date) errs.next_date = "Pick a date.";
            setErrors(errs);
            if (Object.keys(errs).length || amount === null) return;
            save.mutate({ name: form.name.trim(), amount, category: form.category, frequency: form.frequency, next_date: form.next_date, is_active: true });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" htmlFor="s-name" error={errors.name}>
              <Input id="s-name" value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Amount" htmlFor="s-amount" error={errors.amount}>
              <AmountInput id="s-amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} aria-invalid={!!errors.amount} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Frequency" htmlFor="s-freq">
              <Select value={form.frequency} onValueChange={(v) => setForm({ ...form, frequency: v as IncomeFrequency })}>
                <SelectTrigger id="s-freq">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(FREQUENCY_LABEL) as IncomeFrequency[]).map((f) => (
                    <SelectItem key={f} value={f}>
                      {FREQUENCY_LABEL[f]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Category" htmlFor="s-cat">
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                <SelectTrigger id="s-cat">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INCOME_CATEGORIES.map((c) => (
                    <SelectItem key={c.name} value={c.name}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Next date" htmlFor="s-next" error={errors.next_date}>
              <Input id="s-next" type="date" value={form.next_date} onChange={(e) => setForm({ ...form, next_date: e.target.value })} />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              {editing ? "Save" : "Add schedule"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ReceiveDialog({ schedule, onOpenChange }: { schedule: IncomeSchedule | null; onOpenChange: (o: boolean) => void }) {
  const [amount, setAmount] = React.useState("");
  const [date, setDate] = React.useState(todayISO());
  const [method, setMethod] = React.useState<PaymentMethod>("cash");
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (schedule) {
      setAmount(String(Number(schedule.amount)));
      setDate(todayISO());
      setMethod("cash");
      setError(null);
    }
  }, [schedule]);

  const receive = useFinanceAction(
    async (a: { s: IncomeSchedule; amount: number }) =>
      unwrap(await supabase().rpc("receive_income", { p_schedule_id: a.s.id, p_date: date, p_amount: a.amount, p_payment_method: method })),
    { success: (_r, a) => `${a.s.name} recorded`, onSuccess: () => onOpenChange(false) },
  );

  return (
    <Dialog open={!!schedule} onOpenChange={(o) => !receive.isPending && onOpenChange(o)}>
      <DialogContent>
        {schedule && (
          <>
            <DialogHeader>
              <DialogTitle>Received your {schedule.name.toLowerCase()}?</DialogTitle>
              <DialogDescription>This adds an income transaction and schedules the next one.</DialogDescription>
            </DialogHeader>
            <form
              className="grid gap-4"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                const a = parseAmount(amount);
                if (a === null) return setError("Enter the amount you received.");
                receive.mutate({ s: schedule, amount: a });
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Amount received" htmlFor="r-amt" error={error}>
                  <AmountInput id="r-amt" value={amount} onChange={(e) => setAmount(e.target.value)} />
                </Field>
                <Field label="Date" htmlFor="r-date">
                  <Input id="r-date" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
                </Field>
              </div>
              <Field label="Received via" htmlFor="r-method">
                <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
                  <SelectTrigger id="r-method">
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
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button type="submit" loading={receive.isPending}>
                  Confirm received
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
