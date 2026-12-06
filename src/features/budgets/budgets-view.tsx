"use client";

import * as React from "react";
import { endOfMonth, parseISO } from "date-fns";
import { Copy, MoreHorizontal, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PageHeader } from "@/components/finance/page-header";
import { EmptyState } from "@/components/finance/empty-state";
import { ErrorState } from "@/components/finance/error-state";
import { Amount } from "@/components/finance/amount";
import { CategoryIcon } from "@/components/finance/category-icon";
import { ConfirmDialog } from "@/components/finance/confirm-dialog";
import { InteractivePipo } from "@/components/pipo/interactive-pipo";
import { MonthSwitcher } from "./month-switcher";
import { BudgetTotalDialog, CategoryLimitDialog } from "./budget-dialogs";
import { useBudget, useCategoryTotals, useLatestBudgetBefore } from "@/lib/queries/finance";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import { BUDGET_STATUS_META, budgetLine, budgetMessage } from "@/lib/finance/budget";
import { monthStartISO, toISODate } from "@/lib/dates";
import { sumMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { BudgetCategory } from "@/lib/types";

export function StatusPill({ status }: { status: keyof typeof BUDGET_STATUS_META }) {
  const meta = BUDGET_STATUS_META[status];
  return <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", meta.className)}>{meta.label}</span>;
}

export function BudgetsView() {
  const [month, setMonth] = React.useState(monthStartISO());
  const monthEnd = toISODate(endOfMonth(parseISO(month)));
  const { data, isLoading, error, refetch } = useBudget(month);
  const { data: spending = [], isLoading: loadingSpend } = useCategoryTotals(month, monthEnd, "expense");
  const noBudget = !isLoading && !data?.budget;
  const { data: previous } = useLatestBudgetBefore(month, noBudget);

  const [totalOpen, setTotalOpen] = React.useState(false);
  const [limitDialog, setLimitDialog] = React.useState<{ open: boolean; existing: BudgetCategory | null; preset?: string | null }>({ open: false, existing: null });
  const [confirm, setConfirm] = React.useState<{ kind: "budget" } | { kind: "category"; row: BudgetCategory } | null>(null);

  const budget = data?.budget ?? null;
  const categories = data?.categories ?? [];
  const spentBy = new Map(spending.map((s) => [s.category, Number(s.total)]));
  const totalSpent = sumMoney(spending.map((s) => s.total));
  const overall = budget ? budgetLine(budget.total_amount, totalSpent) : null;
  const allocated = sumMoney(categories.map((c) => c.amount_limit));
  const unbudgeted = spending.filter((s) => !categories.some((c) => c.category === s.category));

  const copyPrevious = useFinanceAction(
    async () => {
      if (!previous?.budget) throw new Error("No previous budget to copy.");
      const created = unwrap(await supabase().from("budgets").insert({ month, total_amount: previous.budget.total_amount }).select().single()) as { id: string };
      if (previous.categories.length) {
        unwrap(
          await supabase()
            .from("budget_categories")
            .insert(previous.categories.map((c) => ({ budget_id: created.id, category: c.category, amount_limit: c.amount_limit }))),
        );
      }
    },
    { success: "Copied last budget" },
  );
  const deleteBudget = useFinanceAction(async (id: string) => unwrap(await supabase().from("budgets").delete().eq("id", id)), { success: "Budget deleted" });
  const deleteCategory = useFinanceAction(async (id: string) => unwrap(await supabase().from("budget_categories").delete().eq("id", id)), { success: "Limit removed" });

  const worst = categories
    .map((c) => ({ c, line: budgetLine(c.amount_limit, spentBy.get(c.category) ?? 0) }))
    .sort((a, b) => b.line.percent - a.line.percent)[0];

  const pipo = (() => {
    if (!overall) return { mood: "happy" as const, message: "Let's plan this month together. A budget keeps spending on track!" };
    if (overall.status === "exceeded") return { mood: "concerned" as const, message: "We've gone past this month's budget. It happens — let's slow down a little for the rest of the month." };
    if (overall.status === "critical") return { mood: "concerned" as const, message: "We're close to the limit. Let's spend mindfully until the month ends." };
    if (worst && worst.line.status !== "healthy") return { mood: "concerned" as const, message: budgetMessage(worst.c.category, worst.line) ?? "" };
    if (overall.status === "warning") return { mood: "calm" as const, message: `${Math.round(overall.percent)}% of the budget used. You're doing okay — keep an eye on it.` };
    return { mood: "happy" as const, message: "Budget looks healthy! Every peso counts." };
  })();

  return (
    <>
      <PageHeader title="Budgets" description="Plan your spending and stay on track." actions={<MonthSwitcher month={month} onChange={setMonth} />} />

      {isLoading ? (
        <div className="grid gap-4">
          <Skeleton className="h-48 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : !budget ? (
        <Card>
          <EmptyState
            title="No budget for this month"
            description={totalSpent > 0 ? "You've already logged some spending. Set a budget to see how it compares." : "Set a monthly budget, then add limits for categories like food or transportation."}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => setTotalOpen(true)}>
                  <Plus /> Set budget
                </Button>
                {previous?.budget && (
                  <Button variant="outline" onClick={() => copyPrevious.mutate(undefined)} loading={copyPrevious.isPending}>
                    <Copy /> Copy last budget
                  </Button>
                )}
              </div>
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
            <Card>
              <CardHeader className="flex-row items-start justify-between space-y-0">
                <div>
                  <CardTitle>Monthly budget</CardTitle>
                  <CardDescription>Planned vs. actual spending</CardDescription>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label="Budget actions">
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setTotalOpen(true)}>
                      <Pencil /> Edit budget
                    </DropdownMenuItem>
                    <DropdownMenuItem destructive onClick={() => setConfirm({ kind: "budget" })}>
                      <Trash2 /> Delete budget
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </CardHeader>
              <CardContent>
                {overall && (
                  <>
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <p className="text-xs text-muted-foreground">Budget</p>
                        <p className="text-lg font-bold sm:text-xl">
                          <Amount value={overall.limit} />
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Spent</p>
                        <p className="text-lg font-bold sm:text-xl">{loadingSpend ? <Skeleton className="h-6 w-20" /> : <Amount value={overall.spent} />}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">{overall.remaining >= 0 ? "Remaining" : "Over by"}</p>
                        <p className={cn("text-lg font-bold sm:text-xl", overall.remaining < 0 && "text-destructive")}>
                          <Amount value={Math.abs(overall.remaining)} />
                        </p>
                      </div>
                    </div>
                    <div className="mt-5 flex items-center justify-between text-sm">
                      <StatusPill status={overall.status} />
                      <span className="font-semibold">{Math.round(overall.percent)}% used</span>
                    </div>
                    <Progress value={overall.percent} className="mt-2 h-3" indicatorClassName={BUDGET_STATUS_META[overall.status].barClass} aria-label="Monthly budget used" />
                    {allocated > 0 && (
                      <p className="mt-3 text-xs text-muted-foreground">
                        <Amount value={allocated} /> allocated to category limits
                        {allocated > overall.limit && " — more than your total budget."}
                      </p>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
            <Card className="flex items-center justify-center p-5">
              <InteractivePipo mood={pipo.mood} message={pipo.message} size={110} bubbleSide="top" />
            </Card>
          </div>

          <Card className="mt-4">
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Category limits</CardTitle>
                <CardDescription>Healthy &lt; 70% · Warning 70–89% · Critical 90–99% · Exceeded ≥ 100%</CardDescription>
              </div>
              <Button size="sm" onClick={() => setLimitDialog({ open: true, existing: null })} disabled={categories.length >= 11}>
                <Plus /> Add limit
              </Button>
            </CardHeader>
            <CardContent>
              {categories.length === 0 ? (
                <EmptyState compact mood="calm" title="No category limits yet" description="Example: Food ₱3,000 · Transportation ₱1,500 · Shopping ₱2,000." />
              ) : (
                <ul className="grid gap-2">
                  {categories.map((c) => {
                    const line = budgetLine(c.amount_limit, spentBy.get(c.category) ?? 0);
                    const msg = budgetMessage(c.category, line);
                    return (
                      <li key={c.id} className="rounded-2xl border p-3 sm:p-4">
                        <div className="flex items-center gap-3">
                          <CategoryIcon category={c.category} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="truncate font-semibold">{c.category}</p>
                              <StatusPill status={line.status} />
                            </div>
                            <p className="text-xs text-muted-foreground">
                              <Amount value={line.spent} /> of <Amount value={line.limit} />
                              {" · "}
                              {line.remaining >= 0 ? (
                                <>
                                  <Amount value={line.remaining} /> left
                                </>
                              ) : (
                                <>
                                  <Amount value={Math.abs(line.remaining)} /> over
                                </>
                              )}
                            </p>
                          </div>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon-sm" aria-label={`${c.category} actions`}>
                                <MoreHorizontal />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => setLimitDialog({ open: true, existing: c })}>
                                <Pencil /> Edit limit
                              </DropdownMenuItem>
                              <DropdownMenuItem destructive onClick={() => setConfirm({ kind: "category", row: c })}>
                                <Trash2 /> Remove
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                        <Progress value={line.percent} className="mt-3 h-2" indicatorClassName={BUDGET_STATUS_META[line.status].barClass} aria-label={`${c.category} budget used`} />
                        {msg && <p className="mt-2 text-xs text-muted-foreground">{msg}</p>}
                      </li>
                    );
                  })}
                </ul>
              )}

              {unbudgeted.length > 0 && (
                <div className="mt-6">
                  <p className="mb-2 text-sm font-semibold">Spending without a limit</p>
                  <ul className="grid gap-1">
                    {unbudgeted.map((s) => (
                      <li key={s.category} className="flex items-center gap-3 rounded-xl px-2 py-2">
                        <CategoryIcon category={s.category} size="sm" />
                        <span className="flex-1 text-sm">{s.category}</span>
                        <Amount value={s.total} className="text-sm font-semibold" />
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setLimitDialog({ open: true, existing: null, preset: s.category })}
                          disabled={s.category === "Other" && categories.some((c) => c.category === "Other")}
                        >
                          <Wallet /> Set limit
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <BudgetTotalDialog open={totalOpen} onOpenChange={setTotalOpen} month={month} budget={budget} />
      <CategoryLimitDialog
        open={limitDialog.open}
        onOpenChange={(o) => setLimitDialog((d) => ({ ...d, open: o }))}
        budget={budget}
        existing={limitDialog.existing}
        presetCategory={limitDialog.preset}
        used={categories.map((c) => c.category)}
      />
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm?.kind === "budget" ? "Delete this month's budget?" : `Remove the ${confirm?.kind === "category" ? confirm.row.category : ""} limit?`}
        description={confirm?.kind === "budget" ? "All category limits for this month will be removed. Your transactions stay untouched." : "Your transactions stay untouched."}
        onConfirm={async () => {
          if (confirm?.kind === "budget" && budget) await deleteBudget.mutateAsync(budget.id);
          if (confirm?.kind === "category") await deleteCategory.mutateAsync(confirm.row.id);
        }}
      />
    </>
  );
}
