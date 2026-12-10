"use client";

import * as React from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { AmountInput } from "@/components/finance/amount-input";
import { Amount } from "@/components/finance/amount";
import { usePipo } from "@/components/pipo/pipo-provider";
import { useMoney } from "@/components/session-provider";
import { parseAmount, subMoney } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import { cn } from "@/lib/utils";
import type { SavingsGoal } from "@/lib/types";

export function ContributionDialog({
  goal,
  mode,
  onOpenChange,
  maxWithdraw,
}: {
  goal: SavingsGoal | null;
  mode: "deposit" | "withdrawal";
  onOpenChange: (o: boolean) => void;
  /** Shared goals: you can only take out your own share. */
  maxWithdraw?: number | string;
}) {
  const pipo = usePipo();
  const { format } = useMoney();
  const [amount, setAmount] = React.useState("");
  const [date, setDate] = React.useState(todayISO());
  const [note, setNote] = React.useState("");
  const [fromBalance, setFromBalance] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const open = !!goal;

  React.useEffect(() => {
    if (open) {
      setAmount("");
      setDate(todayISO());
      setNote("");
      setFromBalance(true);
      setError(null);
    }
  }, [open, mode]);

  const save = useFinanceAction(
    async (args: { goal: SavingsGoal; amount: number }) => {
      const wasActive = args.goal.status === "active";
      unwrap(
        await supabase().from("savings_contributions").insert({
          goal_id: args.goal.id,
          kind: mode,
          amount: args.amount,
          date,
          note: note.trim() || null,
          from_balance: mode === "deposit" ? fromBalance : true,
        }),
      );
      const after = unwrap(await supabase().from("savings_goals").select("*").eq("id", args.goal.id).single()) as SavingsGoal;
      return { after, justCompleted: wasActive && after.status === "completed" };
    },
    {
      onSuccess: ({ after, justCompleted }, { amount: a }) => {
        onOpenChange(false);
        if (mode === "withdrawal") return;
        if (justCompleted) {
          pipo.celebrate(`Goal completed: ${after.name}!`, "Amazing! You've reached your target!");
        } else {
          pipo.save("Coin saved!", `${after.name} just got ${format(a)} closer. Every peso counts!`);
        }
      },
      success: (_r, a) => (mode === "withdrawal" ? `Withdrew from ${a.goal.name}` : null),
    },
  );

  if (!goal) return <Dialog open={false} />;
  const shared = maxWithdraw !== undefined;
  const available = Number(maxWithdraw ?? goal.current_amount);
  const remaining = Math.max(0, subMoney(goal.target_amount, goal.current_amount));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const a = parseAmount(amount);
    if (a === null) return setError("Enter an amount greater than zero.");
    if (mode === "withdrawal" && a > available)
      return setError(shared ? "You can only withdraw what you put in." : "You can't withdraw more than what's saved in this goal.");
    if (!date) return setError("Pick a date.");
    setError(null);
    save.mutate({ goal: goal!, amount: a });
  }

  const quick = mode === "deposit" ? [20, 50, 100, 500, 1000] : [];

  return (
    <Dialog open={open} onOpenChange={(o) => !save.isPending && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === "deposit" ? `Add to ${goal.name}` : `Withdraw from ${goal.name}`}</DialogTitle>
          <DialogDescription>
            {mode === "deposit" ? (
              <>
                <Amount value={remaining} /> to go. Savings are tracked separately from expenses.
              </>
            ) : (
              <>
                <Amount value={available} /> {shared ? "of your own savings" : "available"}. Withdrawn money returns to your cash balance.
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <Field label="Amount" htmlFor="c-amount" error={error}>
            <AmountInput id="c-amount" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus aria-invalid={!!error} className="h-12 text-lg" />
          </Field>
          {quick.length > 0 && (
            <div className="-mt-2 flex flex-wrap gap-1.5">
              {quick.map((q) => (
                <button key={q} type="button" onClick={() => setAmount(String(q))} className="rounded-full border px-3 py-1 text-xs font-semibold transition-colors hover:bg-muted">
                  +{q.toLocaleString("en-PH")}
                </button>
              ))}
              {remaining > 0 && (
                <button type="button" onClick={() => setAmount(String(remaining))} className="rounded-full border border-primary/40 px-3 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/10">
                  Complete goal
                </button>
              )}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date" htmlFor="c-date">
              <Input id="c-date" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Note" htmlFor="c-note" optional>
              <Input id="c-note" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Sukli from lunch" />
            </Field>
          </div>
          {mode === "deposit" && (
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm font-medium">Where is this money from?</legend>
              {[
                { v: true, t: "From my cash balance", d: "Moves money from your balance into this goal." },
                { v: false, t: "Money I already saved elsewhere", d: "Adds to savings without reducing your balance." },
              ].map((o) => (
                <label
                  key={String(o.v)}
                  className={cn("flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition-colors", fromBalance === o.v ? "border-primary bg-primary/5" : "hover:bg-muted/60")}
                >
                  <input type="radio" name="source" className="mt-0.5 accent-[hsl(var(--primary))]" checked={fromBalance === o.v} onChange={() => setFromBalance(o.v)} />
                  <span>
                    <span className="block font-medium">{o.t}</span>
                    <span className="text-xs text-muted-foreground">{o.d}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending} variant={mode === "withdrawal" ? "destructive" : "default"}>
              {mode === "deposit" ? "Save it!" : "Withdraw"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
