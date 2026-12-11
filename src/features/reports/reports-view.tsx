"use client";

import * as React from "react";
import Link from "next/link";
import { differenceInCalendarDays, endOfMonth, format, parseISO, startOfMonth, subMonths, subWeeks } from "date-fns";
import { CalendarHeart, Download, FileSpreadsheet } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PageHeader } from "@/components/finance/page-header";
import { Amount } from "@/components/finance/amount";
import { EmptyState } from "@/components/finance/empty-state";
import { AreaTrendChart, BudgetBars, CashflowChart, CategoryDonut } from "@/components/charts";
import { useMoney } from "@/components/session-provider";
import { InsightList } from "@/features/dashboard/insights-card";
import { useBudget, useCashflow, useCategoryTotals, useContributions, useGoals, useSavingsFlow, useTransactions } from "@/lib/queries/finance";
import { RANGE_PRESETS, presetRange, toISODate, todayISO, type RangePreset } from "@/lib/dates";
import { generateInsights } from "@/lib/finance/insights";
import { money, sumMoney, subMoney } from "@/lib/money";
import { toCSV } from "@/lib/csv";
import { downloadFile } from "@/lib/utils";
import { paymentLabel } from "@/lib/constants";

function Tile({ label, value, sub, loading }: { label: string; value: React.ReactNode; sub?: React.ReactNode; loading?: boolean }) {
  return (
    <Card className="p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="mt-1 text-2xl font-bold tracking-tight">{loading ? <Skeleton className="h-7 w-28" /> : value}</div>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </Card>
  );
}

export function ReportsView() {
  const { format: fmtMoney } = useMoney();
  const [preset, setPreset] = React.useState<RangePreset>("this_month");
  const [custom, setCustom] = React.useState(() => presetRange("this_month"));
  const range = preset === "custom" ? custom : presetRange(preset);
  const validRange = range.from && range.to && range.from <= range.to;
  const from = validRange ? range.from : todayISO();
  const to = validRange ? range.to : todayISO();
  const days = differenceInCalendarDays(parseISO(to), parseISO(from)) + 1;
  const bucket: "day" | "week" | "month" = days <= 31 ? "day" : days <= 120 ? "week" : "month";
  const [breakdown, setBreakdown] = React.useState<"expense" | "income">("expense");

  const cashflow = useCashflow(from, to, bucket);
  const categories = useCategoryTotals(from, to, breakdown);
  const expenseCats = useCategoryTotals(from, to, "expense");
  const txs = useTransactions({ from, to, limit: 5000 });
  const yearAgo = toISODate(startOfMonth(subMonths(new Date(), 11)));
  const trend = useCashflow(yearAgo, todayISO(), "month");
  const savingsFlow = useSavingsFlow(yearAgo, todayISO());
  const budgetMonth = toISODate(startOfMonth(parseISO(to)));
  const budget = useBudget(budgetMonth);
  const budgetSpend = useCategoryTotals(budgetMonth, toISODate(endOfMonth(parseISO(budgetMonth))), "expense");
  const goals = useGoals();
  const lastMonthStart = toISODate(startOfMonth(subMonths(new Date(), 1)));
  const insightTx = useTransactions({ from: lastMonthStart });
  const contributions = useContributions(undefined, toISODate(subWeeks(new Date(), 5)));

  const cf = cashflow.data ?? [];
  const income = sumMoney(cf.map((p) => p.income));
  const expense = sumMoney(cf.map((p) => p.expense));
  const net = subMoney(income, expense);
  const rate = income > 0 ? (net / income) * 100 : null;
  const savedInRange = sumMoney(
    (savingsFlow.data ?? []).filter((p) => p.bucket >= toISODate(startOfMonth(parseISO(from))) && p.bucket <= to).map((p) => money(p.deposits) - money(p.withdrawals)),
  );

  const insights = React.useMemo(
    () => generateInsights({ transactions: insightTx.data ?? [], contributions: contributions.data ?? [], goals: goals.data ?? [], format: (n) => fmtMoney(n) }),
    [insightTx.data, contributions.data, goals.data, fmtMoney],
  );

  const budgetRows =
    budget.data?.categories.map((c) => ({
      category: c.category,
      limit: money(c.amount_limit),
      spent: money(budgetSpend.data?.find((s) => s.category === c.category)?.total ?? 0),
    })) ?? [];

  const exportTransactions = () => {
    const rows = txs.data ?? [];
    downloadFile(
      `pipo-transactions-${from}-to-${to}.csv`,
      toCSV(rows, [
        { header: "Date", value: (t) => t.date },
        { header: "Title", value: (t) => t.title },
        { header: "Type", value: (t) => t.type },
        { header: "Category", value: (t) => t.category },
        { header: "Amount", value: (t) => money(t.amount) },
        { header: "Payment method", value: (t) => paymentLabel(t.payment_method) },
        { header: "Notes", value: (t) => t.notes },
      ]),
    );
  };

  const exportReport = () => {
    const lines: string[] = [];
    lines.push(toCSV([{ k: "Period", v: `${from} to ${to}` }, { k: "Total income", v: income }, { k: "Total expenses", v: expense }, { k: "Net", v: net }, { k: "Savings rate %", v: rate === null ? "" : Math.round(rate * 10) / 10 }], [
      { header: "Summary", value: (r) => r.k },
      { header: "Value", value: (r) => r.v },
    ]));
    lines.push(toCSV(expenseCats.data ?? [], [
      { header: "Expense category", value: (r) => r.category },
      { header: "Total", value: (r) => money(r.total) },
      { header: "Transactions", value: (r) => Number(r.tx_count) },
    ]).replace(/^﻿/, ""));
    lines.push(toCSV(cf, [
      { header: `Period start (${bucket})`, value: (r) => r.bucket },
      { header: "Income", value: (r) => money(r.income) },
      { header: "Expenses", value: (r) => money(r.expense) },
      { header: "Net", value: (r) => subMoney(r.income, r.expense) },
    ]).replace(/^﻿/, ""));
    downloadFile(`pipo-report-${from}-to-${to}.csv`, lines.join("\r\n\r\n"));
  };

  const chartData = cf.map((p) => {
    const d = parseISO(p.bucket);
    return {
      label: bucket === "month" ? format(d, "MMM") : format(d, "MMM d"),
      fullLabel: bucket === "month" ? format(d, "MMMM yyyy") : bucket === "week" ? `Week of ${format(d, "MMM d")}` : format(d, "EEE, MMM d"),
      income: money(p.income),
      expense: money(p.expense),
    };
  });

  return (
    <>
      <PageHeader
        title="Reports & analytics"
        description="Understand where your money goes."
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" asChild>
              <Link href="/recap">
                <CalendarHeart /> Monthly recap
              </Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <Download /> Export CSV
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={exportTransactions} disabled={!txs.data?.length}>
                  <FileSpreadsheet /> Transactions in range
                </DropdownMenuItem>
                <DropdownMenuItem onClick={exportReport} disabled={cashflow.isLoading}>
                  <FileSpreadsheet /> Report summary
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
      />

      <Card className="mb-4">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-4">
          <Select value={preset} onValueChange={(v) => setPreset(v as RangePreset)}>
            <SelectTrigger className="sm:w-48" aria-label="Date range">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANGE_PRESETS.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {preset === "custom" ? (
            <div className="flex items-center gap-2">
              <Input type="date" value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} aria-label="From" />
              <span className="text-muted-foreground">to</span>
              <Input type="date" value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} aria-label="To" />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {format(parseISO(from), "MMM d, yyyy")} – {format(parseISO(to), "MMM d, yyyy")}
            </p>
          )}
          {!validRange && <p className="text-sm text-destructive">The start date must be before the end date.</p>}
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Income" value={<Amount value={income} className="text-income" />} loading={cashflow.isLoading} />
        <Tile label="Expenses" value={<Amount value={expense} />} loading={cashflow.isLoading} />
        <Tile label="Net cash flow" value={<Amount value={net} signed />} sub={rate !== null ? `Savings rate ${Math.round(rate)}% of income` : "No income in this period"} loading={cashflow.isLoading} />
        <Tile label="Moved into savings" value={<Amount value={savedInRange} signed />} sub="Goal deposits minus withdrawals (by month)" loading={savingsFlow.isLoading} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader>
            <CardTitle>Income vs. expenses</CardTitle>
            <CardDescription>Grouped by {bucket === "day" ? "day" : bucket === "week" ? "week" : "month"}</CardDescription>
          </CardHeader>
          <CardContent>{cashflow.isLoading ? <Skeleton className="h-[300px]" /> : <CashflowChart data={chartData} />}</CardContent>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-start justify-between space-y-0">
            <div>
              <CardTitle>Category breakdown</CardTitle>
              <CardDescription>Where it {breakdown === "expense" ? "went" : "came from"}</CardDescription>
            </div>
            <Tabs value={breakdown} onValueChange={(v) => setBreakdown(v as "expense" | "income")}>
              <TabsList className="h-9">
                <TabsTrigger value="expense" className="text-xs">Expenses</TabsTrigger>
                <TabsTrigger value="income" className="text-xs">Income</TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>
          <CardContent>
            {categories.isLoading ? (
              <Skeleton className="h-56" />
            ) : (categories.data ?? []).length === 0 ? (
              <EmptyState compact mood="calm" title="Nothing here yet" description="No transactions in this period." />
            ) : (
              <CategoryDonut data={(categories.data ?? []).map((c) => ({ category: c.category, total: money(c.total) }))} />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Spending trend</CardTitle>
            <CardDescription>Monthly expenses, last 12 months</CardDescription>
          </CardHeader>
          <CardContent>
            {trend.isLoading ? (
              <Skeleton className="h-60" />
            ) : (
              <AreaTrendChart
                name="Expenses"
                tone="expense"
                data={(trend.data ?? []).map((p) => ({ label: format(parseISO(p.bucket), "MMM"), fullLabel: format(parseISO(p.bucket), "MMMM yyyy"), value: money(p.expense) }))}
              />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Savings growth</CardTitle>
            <CardDescription>Total saved in goals at the end of each month</CardDescription>
          </CardHeader>
          <CardContent>
            {savingsFlow.isLoading ? (
              <Skeleton className="h-60" />
            ) : (
              <AreaTrendChart
                name="Total savings"
                data={(savingsFlow.data ?? []).map((p) => ({ label: format(parseISO(p.bucket), "MMM"), fullLabel: format(parseISO(p.bucket), "MMMM yyyy"), value: money(p.cumulative) }))}
              />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Budget performance</CardTitle>
            <CardDescription>{format(parseISO(budgetMonth), "MMMM yyyy")} — planned vs. actual by category</CardDescription>
          </CardHeader>
          <CardContent>
            {budget.isLoading ? (
              <Skeleton className="h-48" />
            ) : !budget.data?.budget ? (
              <EmptyState compact mood="calm" title="No budget for this month" description="Set one on the Budgets page to compare plan vs. actual." />
            ) : budgetRows.length === 0 ? (
              <div className="grid gap-2 text-sm">
                <p>
                  Budget <Amount value={budget.data.budget.total_amount} className="font-semibold" /> · Spent{" "}
                  <Amount value={sumMoney((budgetSpend.data ?? []).map((s) => s.total))} className="font-semibold" />
                </p>
                <p className="text-muted-foreground">Add category limits to see a per-category comparison.</p>
              </div>
            ) : (
              <BudgetBars data={budgetRows} />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Smart insights</CardTitle>
            <CardDescription>Rule-based observations — hover the info icon to see each calculation</CardDescription>
          </CardHeader>
          <CardContent>{insightTx.isLoading ? <Skeleton className="h-48" /> : <InsightList insights={insights} />}</CardContent>
        </Card>
      </div>
    </>
  );
}
