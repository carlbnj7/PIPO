"use client";

import * as React from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AmountInput } from "@/components/finance/amount-input";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { parseAmount } from "@/lib/money";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import type { Budget, BudgetCategory } from "@/lib/types";

export function BudgetTotalDialog({ open, onOpenChange, month, budget }: { open: boolean; onOpenChange: (o: boolean) => void; month: string; budget: Budget | null }) {
  const [value, setValue] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (open) {
      setValue(budget ? String(Number(budget.total_amount)) : "");
      setError(null);
    }
  }, [open, budget]);

  const save = useFinanceAction(
    async (total: number) => {
      if (budget) return unwrap(await supabase().from("budgets").update({ total_amount: total }).eq("id", budget.id));
      return unwrap(await supabase().from("budgets").insert({ month, total_amount: total }));
    },
    { success: budget ? "Budget updated" : "Budget created", onSuccess: () => onOpenChange(false) },
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !save.isPending && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{budget ? "Edit monthly budget" : "Set monthly budget"}</DialogTitle>
          <DialogDescription>Total amount you plan to spend this month.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const v = parseAmount(value);
            if (v === null) return setError("Enter an amount greater than zero.");
            save.mutate(v);
          }}
        >
          <Field label="Monthly budget" htmlFor="b-total" error={error}>
            <AmountInput id="b-total" value={value} onChange={(e) => setValue(e.target.value)} autoFocus aria-invalid={!!error} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              Save budget
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CategoryLimitDialog({
  open,
  onOpenChange,
  budget,
  existing,
  used,
  presetCategory,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  budget: Budget | null;
  existing: BudgetCategory | null;
  used: string[];
  presetCategory?: string | null;
}) {
  const available = EXPENSE_CATEGORIES.filter((c) => c.name === existing?.category || !used.includes(c.name));
  const [category, setCategory] = React.useState("");
  const [value, setValue] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setCategory(existing?.category ?? presetCategory ?? available[0]?.name ?? "");
    setValue(existing ? String(Number(existing.amount_limit)) : "");
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, existing, presetCategory]);

  const save = useFinanceAction(
    async (limit: number) => {
      if (!budget) throw new Error("Set a monthly budget first.");
      if (existing) return unwrap(await supabase().from("budget_categories").update({ amount_limit: limit, category }).eq("id", existing.id));
      return unwrap(await supabase().from("budget_categories").insert({ budget_id: budget.id, category, amount_limit: limit }));
    },
    { success: existing ? "Limit updated" : "Category limit added", onSuccess: () => onOpenChange(false) },
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !save.isPending && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{existing ? "Edit category limit" : "Add category limit"}</DialogTitle>
          <DialogDescription>Set a spending cap for one category this month.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const v = parseAmount(value);
            if (!category) return setError("Pick a category.");
            if (v === null) return setError("Enter a limit greater than zero.");
            save.mutate(v);
          }}
        >
          <Field label="Category" htmlFor="bc-cat">
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger id="bc-cat">
                <SelectValue placeholder="Choose a category" />
              </SelectTrigger>
              <SelectContent>
                {available.map((c) => (
                  <SelectItem key={c.name} value={c.name}>
                    <span className="flex items-center gap-2">
                      <c.icon className="h-4 w-4" style={{ color: c.color }} /> {c.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Monthly limit" htmlFor="bc-limit" error={error}>
            <AmountInput id="bc-limit" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={!!error} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              Save limit
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
