"use client";

import * as React from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AmountInput } from "@/components/finance/amount-input";
import { Amount } from "@/components/finance/amount";
import { targetTotal, type ChallengeTemplate } from "@/lib/finance/challenges";
import { money, parseAmount } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import { useGoals } from "@/lib/queries/finance";
import { useSession } from "@/components/session-provider";

export function StartChallengeDialog({ template, onOpenChange }: { template: ChallengeTemplate | null; onOpenChange: (o: boolean) => void }) {
  const { userId } = useSession();
  const { data: goals = [] } = useGoals();
  // Challenges can only feed goals you own.
  const activeGoals = goals.filter((g) => g.status === "active" && g.user_id === userId);
  const [form, setForm] = React.useState({ title: "", amount: "", periods: "30", cadence: "daily" as "daily" | "weekly", mode: "fixed" as "fixed" | "incremental", start: todayISO(), goal: "none" });
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!template) return;
    setError(null);
    setForm({
      title: template.title,
      amount: template.base_amount ? String(template.base_amount) : "",
      periods: String(template.total_periods),
      cadence: template.cadence,
      mode: template.amount_mode,
      start: todayISO(),
      goal: "none",
    });
  }, [template]);

  const start = useFinanceAction(
    async (row: Record<string, unknown>) => unwrap(await supabase().from("savings_challenges").insert(row)),
    { success: "Challenge started! PIPO believes in you.", onSuccess: () => onOpenChange(false) },
  );

  if (!template) return <Dialog open={false} />;
  const isNoSpend = template.kind === "no_spend";
  const fixedPeriods = template.kind === "30_day" || template.kind === "52_week";
  const amount = form.amount.trim() === "" ? 0 : parseAmount(form.amount) ?? -1;
  const periods = Number(form.periods);
  const total = amount > 0 && periods > 0 ? targetTotal({ base_amount: amount, amount_mode: form.mode, total_periods: periods }) : 0;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) return setError("Give your challenge a name.");
    if (amount < 0 || (!isNoSpend && amount === 0)) return setError(isNoSpend ? "Enter a valid amount or leave it blank." : "Enter an amount greater than zero.");
    if (!Number.isInteger(periods) || periods < 1 || periods > 366) return setError("Choose between 1 and 366 periods.");
    setError(null);
    start.mutate({
      kind: template!.kind,
      title: form.title.trim(),
      description: template!.description,
      cadence: form.cadence,
      total_periods: periods,
      base_amount: money(amount),
      amount_mode: form.mode,
      start_date: form.start,
      goal_id: form.goal === "none" ? null : form.goal,
    });
  }

  return (
    <Dialog open={!!template} onOpenChange={(o) => !start.isPending && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Start: {template.title}</DialogTitle>
          <DialogDescription>{template.description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <Field label="Challenge name" htmlFor="ch-title">
            <Input id="ch-title" value={form.title} maxLength={80} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={isNoSpend ? "Estimated savings per day" : template.kind === "52_week" && form.mode === "incremental" ? "Week 1 amount" : `Amount per ${form.cadence === "daily" ? "day" : "week"}`}
              htmlFor="ch-amount"
              optional={isNoSpend}
              hint={isNoSpend ? "Optional — what you'd normally spend." : undefined}
            >
              <AmountInput id="ch-amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </Field>
            {fixedPeriods ? (
              template.kind === "52_week" ? (
                <Field label="Weekly amount" htmlFor="ch-mode">
                  <Select value={form.mode} onValueChange={(v) => setForm({ ...form, mode: v as "fixed" | "incremental" })}>
                    <SelectTrigger id="ch-mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="incremental">Increases each week (×week no.)</SelectItem>
                      <SelectItem value="fixed">Same every week</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              ) : (
                <Field label="Duration" htmlFor="ch-dur">
                  <Input id="ch-dur" value="30 days" disabled />
                </Field>
              )
            ) : (
              <Field label={`Number of ${form.cadence === "daily" ? "days" : "weeks"}`} htmlFor="ch-periods">
                <Input id="ch-periods" type="number" inputMode="numeric" min={1} max={366} value={form.periods} onChange={(e) => setForm({ ...form, periods: e.target.value })} />
              </Field>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {template.kind === "custom" && (
              <Field label="Cadence" htmlFor="ch-cad">
                <Select value={form.cadence} onValueChange={(v) => setForm({ ...form, cadence: v as "daily" | "weekly" })}>
                  <SelectTrigger id="ch-cad">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            )}
            <Field label="Start date" htmlFor="ch-start">
              <Input id="ch-start" type="date" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} />
            </Field>
          </div>
          <Field label="Save into a goal" htmlFor="ch-goal" optional hint="Check-ins with an amount are added to this goal automatically.">
            <Select value={form.goal} onValueChange={(v) => setForm({ ...form, goal: v })}>
              <SelectTrigger id="ch-goal">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Don&apos;t link a goal</SelectItem>
                {activeGoals.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {total > 0 && (
            <p className="rounded-xl bg-primary/10 px-3 py-2 text-sm text-primary">
              Complete it and you&apos;ll save <Amount value={total} className="font-bold" />.
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={start.isPending}>
              Start challenge
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
