"use client";

import * as React from "react";
import { format, parseISO, subDays, subMonths, subWeeks, startOfMonth, startOfWeek, endOfWeek } from "date-fns";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CashflowChart, type CashflowDatum } from "@/components/charts";
import { ErrorState } from "@/components/finance/error-state";
import { Amount } from "@/components/finance/amount";
import { useCashflow } from "@/lib/queries/finance";
import { toISODate } from "@/lib/dates";
import { sumMoney, subMoney } from "@/lib/money";

type View = "day" | "week" | "month";

function range(view: View, now = new Date()) {
  if (view === "day") return { from: toISODate(subDays(now, 29)), to: toISODate(now) };
  if (view === "week") return { from: toISODate(startOfWeek(subWeeks(now, 11), { weekStartsOn: 1 })), to: toISODate(now) };
  return { from: toISODate(startOfMonth(subMonths(now, 11))), to: toISODate(now) };
}

export function CashflowCard() {
  const [view, setView] = React.useState<View>("day");
  const { from, to } = range(view);
  const { data = [], isLoading, error, refetch } = useCashflow(from, to, view);

  const chart: CashflowDatum[] = data.map((p) => {
    const d = parseISO(p.bucket);
    return {
      label: view === "month" ? format(d, "MMM") : format(d, "MMM d"),
      fullLabel:
        view === "day"
          ? format(d, "EEEE, MMM d")
          : view === "week"
            ? `${format(d, "MMM d")} – ${format(endOfWeek(d, { weekStartsOn: 1 }), "MMM d")}`
            : format(d, "MMMM yyyy"),
      income: Number(p.income),
      expense: Number(p.expense),
    };
  });
  const income = sumMoney(data.map((d) => d.income));
  const expense = sumMoney(data.map((d) => d.expense));

  return (
    <Card>
      <CardHeader className="flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle>Cash flow</CardTitle>
          <CardDescription>
            {view === "day" ? "Last 30 days" : view === "week" ? "Last 12 weeks" : "Last 12 months"} · Net{" "}
            <Amount value={subMoney(income, expense)} signed className="font-semibold text-foreground" />
          </CardDescription>
        </div>
        <Tabs value={view} onValueChange={(v) => setView(v as View)}>
          <TabsList className="h-9">
            <TabsTrigger value="day" className="text-xs">Daily</TabsTrigger>
            <TabsTrigger value="week" className="text-xs">Weekly</TabsTrigger>
            <TabsTrigger value="month" className="text-xs">Monthly</TabsTrigger>
          </TabsList>
        </Tabs>
      </CardHeader>
      <CardContent>
        {error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : isLoading ? (
          <div className="h-[300px] animate-pulse rounded-xl bg-muted" />
        ) : (
          <CashflowChart data={chart} />
        )}
      </CardContent>
    </Card>
  );
}
