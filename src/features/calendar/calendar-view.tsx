"use client";

import * as React from "react";
import { eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, parseISO, startOfMonth, startOfWeek } from "date-fns";
import { ArrowDownLeft, ArrowUpRight, CalendarClock, CheckCircle2, PiggyBank } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/finance/page-header";
import { Amount } from "@/components/finance/amount";
import { MonthSwitcher } from "@/features/budgets/month-switcher";
import { useBillPayments, useBills, useContributions, useGoals, useTransactions } from "@/lib/queries/finance";
import { occurrencesBetween, paymentsLeft } from "@/lib/finance/recurrence";
import { monthStartISO, toISODate, todayISO } from "@/lib/dates";
import { sumMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

type Activity =
  | { kind: "income" | "expense"; id: string; title: string; sub: string; amount: number }
  | { kind: "saving"; id: string; title: string; sub: string; amount: number; withdrawal: boolean }
  | { kind: "bill_due"; id: string; title: string; sub: string; amount: number }
  | { kind: "bill_paid"; id: string; title: string; sub: string; amount: number };

const LEGEND = [
  { kind: "income", label: "Income", icon: ArrowDownLeft, cls: "text-income" },
  { kind: "expense", label: "Expense", icon: ArrowUpRight, cls: "text-[#E8590C] dark:text-[#F0661F]" },
  { kind: "saving", label: "Savings", icon: PiggyBank, cls: "text-[#257de0] dark:text-[#338ced]" },
  { kind: "bill_due", label: "Bill due", icon: CalendarClock, cls: "text-amber-600 dark:text-amber-400" },
  { kind: "bill_paid", label: "Bill paid", icon: CheckCircle2, cls: "text-muted-foreground" },
] as const;

export function CalendarView() {
  const [month, setMonth] = React.useState(monthStartISO());
  const monthDate = parseISO(month);
  const gridStart = startOfWeek(startOfMonth(monthDate), { weekStartsOn: 0 });
  const gridEnd = endOfWeek(endOfMonth(monthDate), { weekStartsOn: 0 });
  const from = toISODate(gridStart);
  const to = toISODate(gridEnd);
  const [selected, setSelected] = React.useState<string>(todayISO());

  React.useEffect(() => {
    setSelected(isSameMonth(new Date(), monthDate) ? todayISO() : month);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  const txs = useTransactions({ from, to, limit: 3000 });
  const contributions = useContributions(undefined, from);
  const bills = useBills();
  const payments = useBillPayments();
  const goals = useGoals();
  const loading = txs.isLoading || contributions.isLoading || bills.isLoading;

  const byDay = React.useMemo(() => {
    const map = new Map<string, Activity[]>();
    const push = (d: string, a: Activity) => {
      if (d < from || d > to) return;
      map.set(d, [...(map.get(d) ?? []), a]);
    };
    const goalName = (id: string) => goals.data?.find((g) => g.id === id)?.name ?? "Goal";
    const billName = (id: string) => bills.data?.find((b) => b.id === id)?.name ?? "Bill";
    for (const t of txs.data ?? []) push(t.date, { kind: t.type, id: t.id, title: t.title, sub: t.category, amount: Number(t.amount) });
    for (const c of contributions.data ?? [])
      push(c.date, { kind: "saving", id: c.id, title: goalName(c.goal_id), sub: c.kind === "deposit" ? "Savings deposit" : "Savings withdrawal", amount: Number(c.amount), withdrawal: c.kind === "withdrawal" });
    for (const p of payments.data ?? []) push(p.paid_on, { kind: "bill_paid", id: p.id, title: billName(p.bill_id), sub: "Bill paid", amount: Number(p.amount) });
    for (const b of bills.data ?? []) {
      if (!b.is_active) continue;
      for (const d of occurrencesBetween(b.due_date, b.recurrence, b.interval_days, from, to, paymentsLeft(b) ?? 400, { count: b.interval_count, anchor: b.anchor_date })) {
        push(d, { kind: "bill_due", id: `${b.id}:${d}`, title: b.name, sub: d < todayISO() ? "Overdue" : "Due", amount: Number(b.amount) });
      }
    }
    return map;
  }, [txs.data, contributions.data, bills.data, payments.data, goals.data, from, to]);

  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });
  const monthTx = (txs.data ?? []).filter((t) => t.date.slice(0, 7) === month.slice(0, 7));
  const income = sumMoney(monthTx.filter((t) => t.type === "income").map((t) => t.amount));
  const expense = sumMoney(monthTx.filter((t) => t.type === "expense").map((t) => t.amount));
  const selectedItems = byDay.get(selected) ?? [];

  return (
    <>
      <PageHeader title="Money calendar" description="See your money day by day." actions={<MonthSwitcher month={month} onChange={setMonth} />} />

      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <Card>
          <CardContent className="p-3 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Legend">
                {LEGEND.map((l) => (
                  <li key={l.kind} className="flex items-center gap-1">
                    <l.icon className={cn("h-3.5 w-3.5", l.cls)} aria-hidden /> {l.label}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                In <Amount value={income} className="font-semibold text-income" /> · Out <Amount value={expense} className="font-semibold text-foreground" />
              </p>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase text-muted-foreground">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            {loading ? (
              <Skeleton className="h-[420px]" />
            ) : (
              <div className="grid grid-cols-7 gap-1" role="grid" aria-label={format(monthDate, "MMMM yyyy")}>
                {days.map((d) => {
                  const iso = toISODate(d);
                  const items = byDay.get(iso) ?? [];
                  const inMonth = isSameMonth(d, monthDate);
                  const kinds = new Set(items.map((i) => i.kind));
                  const dayIncome = sumMoney(items.filter((i) => i.kind === "income").map((i) => i.amount));
                  const dayExpense = sumMoney(items.filter((i) => i.kind === "expense").map((i) => i.amount));
                  const isToday = iso === todayISO();
                  return (
                    <button
                      key={iso}
                      role="gridcell"
                      aria-selected={selected === iso}
                      aria-label={`${format(d, "EEEE, MMMM d")}: ${items.length} item${items.length === 1 ? "" : "s"}`}
                      onClick={() => setSelected(iso)}
                      className={cn(
                        "flex min-h-[64px] flex-col items-stretch rounded-xl border p-1.5 text-left transition-colors sm:min-h-[84px]",
                        inMonth ? "bg-card" : "bg-muted/30 text-muted-foreground/60",
                        selected === iso ? "border-primary ring-1 ring-primary" : "border-transparent hover:border-border hover:bg-muted/40",
                      )}
                    >
                      <span className={cn("grid h-6 w-6 place-items-center rounded-full text-xs font-semibold", isToday && "bg-primary text-primary-foreground")}>{format(d, "d")}</span>
                      <span className="mt-auto flex flex-wrap gap-0.5">
                        {LEGEND.filter((l) => kinds.has(l.kind)).map((l) => (
                          <l.icon key={l.kind} className={cn("h-3 w-3", l.cls)} aria-hidden />
                        ))}
                      </span>
                      {(dayIncome > 0 || dayExpense > 0) && (
                        <span className="mt-0.5 hidden truncate text-[10px] leading-tight sm:block">
                          {dayIncome > 0 && <Amount value={dayIncome} compact className="block text-income" />}
                          {dayExpense > 0 && <Amount value={dayExpense} compact className="block text-muted-foreground" />}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="h-fit xl:sticky xl:top-20">
          <CardHeader>
            <CardTitle>{format(parseISO(selected), "EEEE, MMMM d")}</CardTitle>
            <CardDescription>
              {selectedItems.length} activit{selectedItems.length === 1 ? "y" : "ies"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {selectedItems.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No money activity on this day.</p>
            ) : (
              <ul className="grid gap-1">
                {selectedItems.map((a) => {
                  const meta = LEGEND.find((l) => l.kind === a.kind)!;
                  return (
                    <li key={`${a.kind}-${a.id}`} className="flex items-center gap-3 rounded-xl px-2 py-2">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-muted">
                        <meta.icon className={cn("h-4 w-4", meta.cls)} aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{a.title}</p>
                        <p className="text-xs text-muted-foreground">{a.sub}</p>
                      </div>
                      <Amount
                        value={a.amount}
                        type={a.kind === "income" ? "income" : a.kind === "expense" ? "expense" : undefined}
                        className="text-sm font-semibold"
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
