"use client";

import * as React from "react";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AmountInput } from "@/components/finance/amount-input";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS } from "@/lib/constants";
import { parseAmount } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import { cn } from "@/lib/utils";
import type { PaymentMethod, Transaction, TransactionType } from "@/lib/types";

interface FormState {
  type: TransactionType;
  title: string;
  amount: string;
  category: string;
  date: string;
  payment_method: PaymentMethod;
  notes: string;
}

const empty = (type: TransactionType, category?: string): FormState => ({
  type,
  title: "",
  amount: "",
  category: category ?? (type === "income" ? "Salary" : "Food and Dining"),
  date: todayISO(),
  payment_method: "cash",
  notes: "",
});

export function TransactionDialog({
  open,
  onOpenChange,
  transaction,
  defaultType = "expense",
  defaultCategory,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction?: Transaction | null;
  defaultType?: TransactionType;
  defaultCategory?: string;
}) {
  const editing = !!transaction;
  const [form, setForm] = React.useState<FormState>(empty(defaultType));
  const [errors, setErrors] = React.useState<Partial<Record<keyof FormState, string>>>({});

  React.useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      transaction
        ? {
            type: transaction.type,
            title: transaction.title,
            amount: String(Number(transaction.amount)),
            category: transaction.category,
            date: transaction.date,
            payment_method: transaction.payment_method,
            notes: transaction.notes ?? "",
          }
        : empty(defaultType, defaultCategory),
    );
  }, [open, transaction, defaultType, defaultCategory]);

  const save = useFinanceAction(
    async (payload: Omit<FormState, "amount"> & { amount: number }) => {
      const row = { ...payload, title: payload.title.trim(), notes: payload.notes.trim() || null };
      if (editing && transaction) {
        return unwrap(await supabase().from("transactions").update(row).eq("id", transaction.id).select().single());
      }
      return unwrap(await supabase().from("transactions").insert(row).select().single());
    },
    {
      success: (_r, a) => (editing ? "Transaction updated" : a.type === "income" ? "Income added" : "Expense added"),
      onSuccess: () => onOpenChange(false),
    },
  );

  const categories = form.type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const setType = (type: TransactionType) =>
    setForm((f) => ({
      ...f,
      type,
      category: (type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).some((c) => c.name === f.category)
        ? f.category
        : type === "income"
          ? "Salary"
          : "Food and Dining",
    }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: typeof errors = {};
    if (!form.title.trim()) errs.title = "Add a short title.";
    else if (form.title.trim().length > 120) errs.title = "Keep the title under 120 characters.";
    const amount = parseAmount(form.amount);
    if (amount === null) errs.amount = "Enter an amount greater than zero (up to 2 decimals).";
    if (!form.date) errs.date = "Pick a date.";
    if (form.notes.length > 1000) errs.notes = "Notes are limited to 1,000 characters.";
    setErrors(errs);
    if (Object.keys(errs).length || amount === null) return;
    save.mutate({ ...form, amount });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !save.isPending && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Edit transaction" : form.type === "income" ? "Add income" : "Add expense"}</DialogTitle>
          <DialogDescription>{editing ? "Update the details below." : "Record money coming in or going out."}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="radiogroup" aria-label="Transaction type">
            {(["expense", "income"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={form.type === t}
                onClick={() => setType(t)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition-all",
                  form.type === t ? "bg-card shadow-sm" : "text-muted-foreground",
                  form.type === t && t === "income" && "text-income",
                  form.type === t && t === "expense" && "text-expense",
                )}
              >
                {t === "income" ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                {t === "income" ? "Income" : "Expense"}
              </button>
            ))}
          </div>

          <Field label="Amount" htmlFor="tx-amount" error={errors.amount}>
            <AmountInput id="tx-amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} aria-invalid={!!errors.amount} autoFocus={!editing} className="h-12 text-lg" />
          </Field>
          <Field label="Title" htmlFor="tx-title" error={errors.title}>
            <Input
              id="tx-title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder={form.type === "income" ? "e.g. Weekly allowance" : "e.g. Lunch at Jollibee"}
              aria-invalid={!!errors.title}
              maxLength={120}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category" htmlFor="tx-category">
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                <SelectTrigger id="tx-category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.name} value={c.name}>
                      <span className="flex items-center gap-2">
                        <c.icon className="h-4 w-4" style={{ color: c.color }} /> {c.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Date" htmlFor="tx-date" error={errors.date}>
              <Input id="tx-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} aria-invalid={!!errors.date} />
            </Field>
          </div>
          <Field label="Payment method" htmlFor="tx-method">
            <Select value={form.payment_method} onValueChange={(v) => setForm({ ...form, payment_method: v as PaymentMethod })}>
              <SelectTrigger id="tx-method">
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
          <Field label="Notes" htmlFor="tx-notes" optional error={errors.notes}>
            <Textarea id="tx-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} maxLength={1000} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              {editing ? "Save changes" : form.type === "income" ? "Add income" : "Add expense"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
