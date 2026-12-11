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
import { Amount } from "@/components/finance/amount";
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from "@/lib/constants";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import { todayISO } from "@/lib/dates";
import type { PaymentMethod, SplitShare } from "@/lib/types";
import type { SplitWithShares } from "@/lib/finance/splits";

/**
 * You paid your share of a friend's split. Nothing is marked paid until you confirm here.
 * expenseOnly: the friend already confirmed it, so this only adds it to your expenses.
 */
export function PayShareDialog({
  target,
  payerName,
  expenseOnly,
  onOpenChange,
}: {
  target: { split: SplitWithShares; share: SplitShare } | null;
  payerName: string;
  expenseOnly?: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [paidOn, setPaidOn] = React.useState(todayISO());
  const [record, setRecord] = React.useState(true);
  const [category, setCategory] = React.useState("Food and Dining");
  const [method, setMethod] = React.useState<PaymentMethod>("cash");

  React.useEffect(() => {
    if (!target) return;
    setPaidOn(todayISO());
    setRecord(true);
    setCategory(EXPENSE_CATEGORIES.some((c) => c.name === target.split.category) ? target.split.category : "Other");
    setMethod("gcash");
  }, [target]);

  const pay = useFinanceAction(
    async (t: { split: SplitWithShares; share: SplitShare }) =>
      unwrap(
        await supabase().rpc("mark_split_share_paid", {
          p_share_id: t.share.id,
          p_record_expense: expenseOnly ? true : record,
          p_category: category,
          p_payment_method: method,
          p_paid_on: paidOn,
        }),
      ),
    {
      success: () => (expenseOnly ? "Added to your expenses" : `Marked as paid. ${payerName} will confirm.`),
      onSuccess: () => onOpenChange(false),
    },
  );

  return (
    <Dialog open={!!target} onOpenChange={(o) => !pay.isPending && onOpenChange(o)}>
      <DialogContent>
        {target && (
          <>
            <DialogHeader>
              <DialogTitle>{expenseOnly ? "Add your share to your expenses?" : "Mark your share as paid?"}</DialogTitle>
              <DialogDescription>
                <Amount value={target.share.amount} /> to {payerName} for {target.split.title}.{!expenseOnly && ` ${payerName} gets a notice to confirm they received it.`}
              </DialogDescription>
            </DialogHeader>
            <form
              className="grid gap-4"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                pay.mutate(target);
              }}
            >
              {!expenseOnly && (
                <div className="flex items-start justify-between gap-4 rounded-xl border p-3">
                  <div>
                    <Label htmlFor="ps-record">Add to my expenses</Label>
                    <p className="text-xs text-muted-foreground">Adds your share as a transaction so your balance and budget stay right.</p>
                  </div>
                  <Switch id="ps-record" checked={record} onCheckedChange={setRecord} />
                </div>
              )}
              {(expenseOnly || record) && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Category" htmlFor="ps-cat">
                    <Select value={category} onValueChange={setCategory}>
                      <SelectTrigger id="ps-cat">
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
                  <Field label="Paid with" htmlFor="ps-method">
                    <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
                      <SelectTrigger id="ps-method">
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
                  <Field label="Paid on" htmlFor="ps-date">
                    <Input id="ps-date" type="date" value={paidOn} max={todayISO()} onChange={(e) => setPaidOn(e.target.value)} />
                  </Field>
                </div>
              )}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Not yet
                </Button>
                <Button type="submit" loading={pay.isPending}>
                  {expenseOnly ? "Add expense" : "I paid"}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The person who paid can fix the name, category, date or notes. Amounts stay as split. */
export function EditSplitDialog({ split, onOpenChange }: { split: SplitWithShares | null; onOpenChange: (o: boolean) => void }) {
  const [form, setForm] = React.useState({
    title: "",
    category: "Food and Dining",
    date: todayISO(),
    notes: "",
  });
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!split) return;
    setForm({
      title: split.title,
      category: split.category,
      date: split.date,
      notes: split.notes ?? "",
    });
    setError(null);
  }, [split]);

  const save = useFinanceAction(
    async (s: SplitWithShares) =>
      unwrap(
        await supabase()
          .from("splits")
          .update({
            title: form.title.trim(),
            category: form.category,
            date: form.date,
            notes: form.notes.trim() || null,
          })
          .eq("id", s.id),
      ),
    { success: "Split updated", onSuccess: () => onOpenChange(false) },
  );

  return (
    <Dialog open={!!split} onOpenChange={(o) => !save.isPending && onOpenChange(o)}>
      <DialogContent>
        {split && (
          <>
            <DialogHeader>
              <DialogTitle>Edit split</DialogTitle>
              <DialogDescription>To change amounts or people, delete this split and make a new one.</DialogDescription>
            </DialogHeader>
            <form
              className="grid gap-4"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                if (!form.title.trim()) return setError("Name this split.");
                save.mutate(split);
              }}
            >
              <Field label="What was it for?" htmlFor="es-title" error={error}>
                <Input id="es-title" value={form.title} maxLength={80} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Date" htmlFor="es-date">
                  <Input id="es-date" type="date" value={form.date} max={todayISO()} onChange={(e) => setForm({ ...form, date: e.target.value })} />
                </Field>
                <Field label="Category" htmlFor="es-cat">
                  <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                    <SelectTrigger id="es-cat">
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
              <Field label="Notes" htmlFor="es-notes" optional>
                <Textarea id="es-notes" rows={2} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </Field>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button type="submit" loading={save.isPending}>
                  Save changes
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
