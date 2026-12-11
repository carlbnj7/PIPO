"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { format, startOfMonth, subMonths, subWeeks } from "date-fns";
import { ArrowDownLeft, ArrowRight, CalendarClock, CalendarHeart, Landmark, PiggyBank, Plus, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/finance/stat-card";
import { Amount } from "@/components/finance/amount";
import { EmptyState } from "@/components/finance/empty-state";
import { InteractivePipo } from "@/components/pipo/interactive-pipo";
import { InstallCard } from "@/components/pwa/install-card";
import { pipoContext } from "@/components/pipo/messages";
import { useDateFormat, useMoney, useSession } from "@/components/session-provider";
import { TransactionRow } from "@/features/transactions/transaction-row";
import { TransactionDialog } from "@/features/transactions/transaction-dialog";
import { TransactionDetails } from "@/features/transactions/transaction-details";
import { goalIcon } from "@/lib/constants";
import { CashflowCard } from "./cashflow-card";
import { InsightsCard } from "./insights-card";
import { useBills, useBudget, useContributions, useGoals, useSummary, useTransactions } from "@/lib/queries/finance";
import { budgetLine, BUDGET_STATUS_META } from "@/lib/finance/budget";
import { generateInsights } from "@/lib/finance/insights";
import { savingsPlan } from "@/lib/finance/goals";
import { greeting, monthStartISO, relativeDue, toISODate, daysUntil } from "@/lib/dates";
import { money, percentChange } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Transaction, TransactionType } from "@/lib/types";

export function DashboardView() {
  const { profile } = useSession();
  const { format: fmtMoney } = useMoney();
  const fmtDate = useDateFormat();
  const router = useRouter();
  const params = useSearchParams();
  const month = monthStartISO();
  const lastMonthStart = toISODate(startOfMonth(subMonths(new Date(), 1)));

  const summary = useSummary(month);
  const budget = useBudget(month);
  const goals = useGoals();
  const bills = useBills();
  const recent = useTransactions({ from: lastMonthStart });
  const contributions = useContributions(undefined, toISODate(subWeeks(new Date(), 5)));

  const [dialog, setDialog] = React.useState<{ open: boolean; type: TransactionType; tx: Transaction | null }>({ open: false, type: "expense", tx: null });
  const [selected, setSelected] = React.useState<Transaction | null>(null);

  // Welcome wave after onboarding or on the first dashboard visit this session.
  const [welcome] = React.useState(() => {
    if (typeof window === "undefined") return false;
    const first = !sessionStorage.getItem("pipo:welcomed");
    sessionStorage.setItem("pipo:welcomed", "1");
    return first || params.get("welcome") === "1";
  });
  React.useEffect(() => {
    if (params.get("welcome")) router.replace("/dashboard", { scroll: false });
  }, [params, router]);

  const s = summary.data;
  const txs = React.useMemo(() => recent.data ?? [], [recent.data]);
  const thisMonthExpenses = s ? money(s.expense_month) : 0;
  const budgetTotal = budget.data?.budget ? budgetLine(budget.data.budget.total_amount, thisMonthExpenses) : null;
  const activeGoals = (goals.data ?? []).filter((g) => g.status === "active");
  const recentlyCompleted = (goals.data ?? []).find((g) => g.status === "completed" && g.completed_at && Date.now() - new Date(g.completed_at).getTime() < 3 * 864e5);
  const nearest = activeGoals
    .map((g) => ({ name: g.name, percent: savingsPlan(g.target_amount, g.current_amount, null).percent }))
    .sort((a, b) => b.percent - a.percent)[0];

  const upcomingBills = (bills.data ?? []).filter((b) => b.is_active && daysUntil(b.due_date) <= 30).slice(0, 5);

  const hasData = txs.length > 0 || (goals.data?.length ?? 0) > 0 || (s ? money(s.balance) !== 0 : false);
  const pipo = pipoContext({
    hasData,
    savingsTotal: s ? money(s.savings_total) : 0,
    savedThisMonth: s ? money(s.saved_month) : 0,
    budgetPercent: budgetTotal ? budgetTotal.percent : null,
    nearestGoal: nearest ?? null,
    completedGoalRecently: recentlyCompleted?.name ?? null,
    incomeMonth: s ? money(s.income_month) : 0,
    expenseMonth: thisMonthExpenses,
  });

  const insights = React.useMemo(
    () =>
      generateInsights({
        transactions: txs,
        contributions: contributions.data ?? [],
        goals: goals.data ?? [],
        format: (n) => fmtMoney(n),
      }),
    [txs, contributions.data, goals.data, fmtMoney],
  );

  const first = profile.full_name.trim().split(/\s+/)[0];

  return (
    <>
      <InstallCard />
      <div className="mb-5 flex flex-col gap-4 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{format(new Date(), "EEEE, MMMM d")}</p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">
            {greeting()}
            {first ? `, ${first}` : ""}!
          </h1>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Button variant="secondary" onClick={() => setDialog({ open: true, type: "income", tx: null })}>
            <ArrowDownLeft /> Add income
          </Button>
          <Button onClick={() => setDialog({ open: true, type: "expense", tx: null })}>
            <Plus /> Add expense
          </Button>
        </div>
      </div>

      {/* In the first week of a month, point to last month's recap (only if there's something in it). */}
      {new Date().getDate() <= 7 && s && (money(s.income_prev_month) > 0 || money(s.expense_prev_month) > 0) && (
        <Link
          href={`/recap?month=${format(subMonths(new Date(), 1), "yyyy-MM")}`}
          className="mb-4 flex items-center gap-3 rounded-2xl border bg-primary/[0.06] p-4 transition-colors hover:bg-primary/10"
          data-testid="recap-banner"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
            <CalendarHeart className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Your {format(subMonths(new Date(), 1), "MMMM")} recap is ready</span>
            <span className="block text-xs text-muted-foreground">See where your money went and your wins for the month.</span>
          </span>
          <ArrowRight className="h-5 w-5 shrink-0 text-primary" />
        </Link>
      )}

      {/* Overview */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          tone="primary"
          className="col-span-2 sm:col-span-1"
          label="Total balance"
          value={s?.balance ?? 0}
          icon={Landmark}
          change={s ? percentChange(s.balance, s.balance_prev) : undefined}
          hint="Cash on hand — savings in goals not included"
          loading={summary.isLoading}
        />
        <StatCard
          label="Income this month"
          value={s?.income_month ?? 0}
          icon={TrendingUp}
          change={s ? percentChange(s.income_month, s.income_prev_month) : undefined}
          hint={s ? `Last month ${fmtMoney(s.income_prev_month)}` : undefined}
          loading={summary.isLoading}
        />
        <StatCard
          label="Expenses this month"
          value={s?.expense_month ?? 0}
          icon={TrendingDown}
          goodWhenUp={false}
          change={s ? percentChange(s.expense_month, s.expense_prev_month) : undefined}
          hint={s ? `Last month ${fmtMoney(s.expense_prev_month)}` : undefined}
          loading={summary.isLoading}
        />
        <StatCard
          className="col-span-2 sm:col-span-1"
          label="Total savings"
          value={s?.savings_total ?? 0}
          icon={PiggyBank}
          change={s ? percentChange(s.savings_total, s.savings_prev) : undefined}
          hint={s ? `${fmtMoney(s.saved_month, { signed: true })} this month` : undefined}
          loading={summary.isLoading}
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <CashflowCard />
        </div>

        {/* PIPO companion */}
        <Card className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-primary/10 to-transparent" aria-hidden />
          <CardHeader className="relative">
            <CardTitle>PIPO says</CardTitle>
            <CardDescription>Your savings companion · tap PIPO!</CardDescription>
          </CardHeader>
          <CardContent className="relative flex flex-col items-center">
            {summary.isLoading ? (
              <Skeleton className="h-52 w-full" />
            ) : (
              <InteractivePipo mood={pipo.mood} message={pipo.message} initialAction={welcome ? "wave" : "idle"} holdingCoin={pipo.mood !== "concerned" && pipo.mood !== "worried"} size={150} />
            )}
            <div className="mt-4 grid w-full grid-cols-2 gap-2 text-center">
              <div className="rounded-2xl bg-muted/60 p-3">
                <p className="text-xs text-muted-foreground">Saved this month</p>
                <p className="font-bold">
                  <Amount value={s?.saved_month ?? 0} />
                </p>
              </div>
              <div className="rounded-2xl bg-muted/60 p-3">
                <p className="text-xs text-muted-foreground">Active goals</p>
                <p className="font-bold">{activeGoals.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {/* Budget overview */}
        <Card>
          <CardHeader className="flex-row items-start justify-between space-y-0">
            <div>
              <CardTitle>Budget</CardTitle>
              <CardDescription>{format(new Date(), "MMMM yyyy")}</CardDescription>
            </div>
            <Link href="/budgets" className="text-sm font-semibold text-primary hover:underline">
              Manage
            </Link>
          </CardHeader>
          <CardContent>
            {budget.isLoading || summary.isLoading ? (
              <Skeleton className="h-28" />
            ) : budgetTotal ? (
              <>
                <div className="flex items-end justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">Spent</p>
                    <p className="text-2xl font-bold">
                      <Amount value={budgetTotal.spent} />
                    </p>
                  </div>
                  <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", BUDGET_STATUS_META[budgetTotal.status].className)}>
                    {BUDGET_STATUS_META[budgetTotal.status].label}
                  </span>
                </div>
                <Progress value={budgetTotal.percent} className="mt-3 h-3" indicatorClassName={BUDGET_STATUS_META[budgetTotal.status].barClass} aria-label="Budget used" />
                <div className="mt-3 grid grid-cols-3 text-xs">
                  <div>
                    <p className="text-muted-foreground">Budget</p>
                    <p className="font-semibold">
                      <Amount value={budgetTotal.limit} />
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-muted-foreground">Used</p>
                    <p className="font-semibold">{Math.round(budgetTotal.percent)}%</p>
                  </div>
                  <div className="text-right">
                    <p className="text-muted-foreground">{budgetTotal.remaining >= 0 ? "Remaining" : "Over"}</p>
                    <p className={cn("font-semibold", budgetTotal.remaining < 0 && "text-destructive")}>
                      <Amount value={Math.abs(budgetTotal.remaining)} />
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center py-4 text-center">
                <Wallet className="h-8 w-8 text-muted-foreground" />
                <p className="mt-2 text-sm text-muted-foreground">No budget set for this month.</p>
                <Button asChild size="sm" className="mt-3">
                  <Link href="/budgets">Set a budget</Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Savings goals */}
        <Card>
          <CardHeader className="flex-row items-start justify-between space-y-0">
            <div>
              <CardTitle>Ipon Goals</CardTitle>
              <CardDescription>Active savings goals</CardDescription>
            </div>
            <Link href="/goals" className="text-sm font-semibold text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {goals.isLoading ? (
              <Skeleton className="h-36" />
            ) : activeGoals.length === 0 ? (
              <div className="flex flex-col items-center py-4 text-center">
                <PiggyBank className="h-8 w-8 text-muted-foreground" />
                <p className="mt-2 text-sm text-muted-foreground">Give your ipon a purpose.</p>
                <Button asChild size="sm" className="mt-3">
                  <Link href="/goals">Create a goal</Link>
                </Button>
              </div>
            ) : (
              <ul className="grid gap-4">
                {activeGoals.slice(0, 4).map((g) => {
                  const plan = savingsPlan(g.target_amount, g.current_amount, g.target_date);
                  const Icon = goalIcon(g.icon);
                  return (
                    <li key={g.id}>
                      <Link href={`/goals/${g.id}`} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <div className="flex items-center gap-2">
                          <span className="grid h-8 w-8 place-items-center rounded-lg" style={{ backgroundColor: `${g.color}1A`, color: g.color }}>
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">{g.name}</p>
                            <p className="text-xs text-muted-foreground">
                              <Amount value={g.current_amount} /> of <Amount value={g.target_amount} />
                              {g.target_date && ` · ${fmtDate(g.target_date)}`}
                            </p>
                          </div>
                          <span className="text-sm font-semibold">{Math.floor(plan.percent)}%</span>
                        </div>
                        <Progress value={plan.percent} className="mt-2 h-2" indicatorStyle={{ backgroundColor: g.color }} aria-label={`${g.name} progress`} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Upcoming bills */}
        <Card className="lg:col-span-2 xl:col-span-1">
          <CardHeader className="flex-row items-start justify-between space-y-0">
            <div>
              <CardTitle>Upcoming bills</CardTitle>
              <CardDescription>Next 30 days</CardDescription>
            </div>
            <Link href="/bills" className="text-sm font-semibold text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {bills.isLoading ? (
              <Skeleton className="h-36" />
            ) : upcomingBills.length === 0 ? (
              <div className="flex flex-col items-center py-4 text-center">
                <CalendarClock className="h-8 w-8 text-muted-foreground" />
                <p className="mt-2 text-sm text-muted-foreground">No bills due soon.</p>
                <Button asChild size="sm" variant="outline" className="mt-3">
                  <Link href="/bills">Add a bill</Link>
                </Button>
              </div>
            ) : (
              <ul className="grid gap-2">
                {upcomingBills.map((b) => {
                  const d = daysUntil(b.due_date);
                  return (
                    <li key={b.id} className="flex items-center gap-3 rounded-xl border px-3 py-2.5">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-muted text-center leading-none">
                        <span className="text-[10px] font-semibold uppercase text-muted-foreground">{format(new Date(b.due_date + "T00:00:00"), "MMM")}</span>
                        <span className="text-sm font-bold">{format(new Date(b.due_date + "T00:00:00"), "d")}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{b.name}</p>
                        <p className={cn("text-xs", d < 0 ? "font-semibold text-destructive" : d <= 3 ? "text-warning" : "text-muted-foreground")}>
                          {relativeDue(b.due_date)}
                          {b.payments_total != null && ` · ${Math.min(b.payments_made + 1, b.payments_total)} of ${b.payments_total}`}
                          {b.kind === "subscription" && " · Subscription"}
                        </p>
                      </div>
                      <Amount value={b.amount} className="text-sm font-semibold" />
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {/* Recent transactions */}
        <Card>
          <CardHeader className="flex-row items-start justify-between space-y-0">
            <div>
              <CardTitle>Recent transactions</CardTitle>
              <CardDescription>Your latest activity</CardDescription>
            </div>
            <Link href="/transactions" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
              See all <ArrowRight className="h-4 w-4" />
            </Link>
          </CardHeader>
          <CardContent className="px-3 sm:px-4">
            {recent.isLoading ? (
              <div className="grid gap-3 px-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-11" />
                ))}
              </div>
            ) : txs.length === 0 ? (
              <EmptyState
                compact
                title="No recent transactions"
                description="Add an income or expense to get started."
                action={
                  <Button size="sm" onClick={() => setDialog({ open: true, type: "expense", tx: null })}>
                    <Plus /> Add transaction
                  </Button>
                }
              />
            ) : (
              <div className="grid">
                {txs.slice(0, 6).map((t) => (
                  <TransactionRow key={t.id} tx={t} onClick={() => setSelected(t)} showMethod={false} />
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <InsightsCard insights={insights} loading={recent.isLoading} />
      </div>

      {s && money(s.balance) < 0 && (
        <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="warning">Note</Badge> Your balance is negative — you may have expenses recorded before their matching income. Add your income to see an accurate balance.
        </p>
      )}

      <TransactionDialog open={dialog.open} onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))} defaultType={dialog.type} transaction={dialog.tx} />
      <TransactionDetails
        tx={selected}
        onOpenChange={(o) => !o && setSelected(null)}
        onEdit={(tx) => {
          setSelected(null);
          setDialog({ open: true, type: tx.type, tx });
        }}
      />
    </>
  );
}
