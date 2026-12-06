"use client";

import * as React from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/field";
import { AmountInput } from "@/components/finance/amount-input";
import { GOAL_COLORS, GOAL_ICONS, GOAL_TEMPLATES, goalIcon } from "@/lib/constants";
import { parseAmount } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import { cn } from "@/lib/utils";
import type { SavingsGoal } from "@/lib/types";

export function GoalDialog({ open, onOpenChange, goal }: { open: boolean; onOpenChange: (o: boolean) => void; goal?: SavingsGoal | null }) {
  const editing = !!goal;
  const [form, setForm] = React.useState({ name: "", target: "", date: "", description: "", icon: "piggy-bank", color: GOAL_COLORS[0] });
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      goal
        ? {
            name: goal.name,
            target: String(Number(goal.target_amount)),
            date: goal.target_date ?? "",
            description: goal.description ?? "",
            icon: goal.icon,
            color: goal.color,
          }
        : { name: "", target: "", date: "", description: "", icon: "piggy-bank", color: GOAL_COLORS[0] },
    );
  }, [open, goal]);

  const save = useFinanceAction(
    async (row: { name: string; target_amount: number; target_date: string | null; description: string | null; icon: string; color: string }) => {
      if (goal) return unwrap(await supabase().from("savings_goals").update(row).eq("id", goal.id).select().single());
      return unwrap(await supabase().from("savings_goals").insert(row).select().single());
    },
    { success: editing ? "Goal updated" : "Goal created — let's start saving!", onSuccess: () => onOpenChange(false) },
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = "Give your goal a name.";
    const target = parseAmount(form.target);
    if (target === null) errs.target = "Enter a target amount greater than zero.";
    if (form.date && !editing && form.date < todayISO()) errs.date = "Pick a date in the future.";
    setErrors(errs);
    if (Object.keys(errs).length || target === null) return;
    save.mutate({
      name: form.name.trim(),
      target_amount: target,
      target_date: form.date || null,
      description: form.description.trim() || null,
      icon: form.icon,
      color: form.color,
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !save.isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit goal" : "New Ipon Goal"}</DialogTitle>
          <DialogDescription>What are you saving for?</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          {!editing && (
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
              {GOAL_TEMPLATES.map((t) => {
                const Icon = goalIcon(t.icon);
                return (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, name: t.name, target: f.target || String(t.target), icon: t.icon, color: t.color }))}
                    className="flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-muted"
                  >
                    <Icon className="h-3.5 w-3.5" style={{ color: t.color }} /> {t.name}
                  </button>
                );
              })}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Goal name" htmlFor="g-name" error={errors.name}>
              <Input id="g-name" value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-invalid={!!errors.name} placeholder="e.g. New Phone" />
            </Field>
            <Field label="Target amount" htmlFor="g-target" error={errors.target}>
              <AmountInput id="g-target" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} aria-invalid={!!errors.target} />
            </Field>
          </div>
          <Field label="Target date" htmlFor="g-date" optional error={errors.date} hint="Used to calculate how much to save per day, week and month.">
            <Input id="g-date" type="date" value={form.date} min={editing ? undefined : todayISO()} onChange={(e) => setForm({ ...form, date: e.target.value })} aria-invalid={!!errors.date} />
          </Field>
          <Field label="Description" htmlFor="g-desc" optional>
            <Textarea id="g-desc" rows={2} maxLength={500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <div className="grid gap-2">
            <p className="text-sm font-medium">Icon</p>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Goal icon">
              {Object.entries(GOAL_ICONS).map(([key, Icon]) => (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={form.icon === key}
                  aria-label={key}
                  onClick={() => setForm({ ...form, icon: key })}
                  className={cn("grid h-9 w-9 place-items-center rounded-xl border transition-colors", form.icon === key ? "border-transparent text-white" : "hover:bg-muted")}
                  style={form.icon === key ? { backgroundColor: form.color } : undefined}
                >
                  <Icon className="h-4 w-4" />
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-2">
            <p className="text-sm font-medium">Color</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Goal color">
              {GOAL_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={form.color === c}
                  aria-label={c}
                  onClick={() => setForm({ ...form, color: c })}
                  className={cn("h-8 w-8 rounded-full ring-offset-2 ring-offset-card transition", form.color === c && "ring-2")}
                  style={{ backgroundColor: c, ["--tw-ring-color" as string]: c }}
                />
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              {editing ? "Save changes" : "Create goal"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
