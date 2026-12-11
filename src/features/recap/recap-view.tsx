"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addMonths, format, parseISO, startOfMonth } from "date-fns";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Flag,
  Handshake,
  PiggyBank,
  Receipt,
  Repeat,
  Target,
  Trophy,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/finance/page-header";
import { EmptyState } from "@/components/finance/empty-state";
import { ErrorState } from "@/components/finance/error-state";
import { Amount } from "@/components/finance/amount";
import { CategoryIcon } from "@/components/finance/category-icon";
import { Pipo } from "@/components/pipo/pipo";
import { useDateFormat, useMoney } from "@/components/session-provider";
import { useFirstActivityMonth, useMonthRecap } from "@/lib/queries/finance";
import { categoryShares, compareToLastMonth, recapHeadline, recapWins, type WinIcon } from "@/lib/finance/recap";
import { getCategory } from "@/lib/constants";
import { toCents } from "@/lib/money";
import { toISODate } from "@/lib/dates";
import { cn } from "@/lib/utils";

const WIN_ICONS: Record<WinIcon, LucideIcon> = {
  "no-spend": CalendarOff,
  goal: PiggyBank,
  "goal-done": Trophy,
  budget: Target,
  bills: Receipt,
  challenge: Flag,
  hatian: Handshake,
  kept: Wallet,
};

const thisMonth = () => toISODate(startOfMonth(new Date()));

/** Last month, unless you only started this month (then there's nothing to look back on yet). */
function defaultMonth(first: string | null): string {
  const now = thisMonth();
  if (!first || first >= now) return now;
  return toISODate(addMonths(parseISO(now), -1));
}

export function RecapView({ initialMonth }: { initialMonth: string | null }) {
  const router = useRouter();
  const first = useFirstActivityMonth();
  const [picked, setPicked] = React.useState<string | null>(initialMonth);
  // Opening a recap link (say, from a notification) while this page is open switches to that month.
  const [lastInitial, setLastInitial] = React.useState(initialMonth);
  if (initialMonth !== lastInitial) {
    setLastInitial(initialMonth);
    setPicked(initialMonth);
  }
  const max = thisMonth();
  const min = first.data && first.data < max ? first.data : max;
  const month = picked ? (picked > max ? max : picked) : first.isLoading ? null : defaultMonth(first.data ?? null);

  function go(m: string) {
    setPicked(m);
    router.replace(`/recap?month=${m.slice(0, 7)}`, { scroll: false });
  }

  return (
    <>
      <PageHeader
        title="Monthly Recap"
        description="A friendly look back at where your money went, and what went well."
        actions={
          month && (
            <div className="flex items-center gap-1 rounded-xl border bg-card p-1 shadow-sm">
              <Button variant="ghost" size="icon-sm" onClick={() => go(toISODate(addMonths(parseISO(month), -1)))} disabled={month <= min} aria-label="Previous month">
                <ChevronLeft />
              </Button>
              <span className="min-w-[120px] text-center text-sm font-semibold" aria-live="polite" data-testid="recap-month">
                {format(parseISO(month), "MMMM yyyy")}
              </span>
              <Button variant="ghost" size="icon-sm" onClick={() => go(toISODate(addMonths(parseISO(month), 1)))} disabled={month >= max} aria-label="Next month">
                <ChevronRight />
              </Button>
            </div>
          )
        }
      />
      {month ? <RecapBody month={month} /> : <Skeleton className="h-96 rounded-2xl" />}
    </>
  );
}

function RecapBody({ month }: { month: string }) {
  const { data: r, isLoading, error, refetch } = useMonthRecap(month);
  const money = useMoney();
  const fmtDate = useDateFormat();
  const fmt = (v: number | string) => money.format(v);

  if (isLoading) return <Skeleton className="h-96 rounded-2xl" />;
  if (error || !r) return <ErrorState error={error} onRetry={() => refetch()} />;

  const d = parseISO(month);
  const monthName = format(d, "MMMM");
  const prevName = format(addMonths(d, -1), "MMMM");
  const head = recapHeadline(r, monthName, fmt);
  const wins = recapWins(r, fmt);
  const shares = categoryShares(r);
  const net = toCents(r.income) - toCents(r.expense);
  const incomeCmp = compareToLastMonth(r.income, r.prev_income, prevName, fmt);
  const expenseCmp = compareToLastMonth(r.expense, r.prev_expense, prevName, fmt);
  const hasBills = r.bills_paid > 0 || r.subscriptions_paid > 0;
  const hasHatian = toCents(r.split_received) > 0 || toCents(r.split_paid) > 0;

  return (
    <div className="grid gap-4" data-testid="recap">
      {/* PIPO's take */}
      <Card className="overflow-hidden">
        <div className="flex flex-col items-center gap-4 p-5 text-center sm:flex-row sm:text-left">
          <Pipo mood={head.mood} action={head.mood === "excited" ? "celebrate" : "idle"} size={112} className="shrink-0" />
          <div className="min-w-0">
            <div className="mb-1 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{format(d, "MMMM yyyy")}</span>
              {!r.is_complete && <Badge variant="secondary">So far · {r.days_counted === 1 ? "1 day" : `${r.days_counted} days`}</Badge>}
            </div>
            <h2 className="text-xl font-bold leading-tight sm:text-2xl" data-testid="recap-headline">
              {head.title}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{head.body}</p>
          </div>
        </div>
      </Card>

      {r.tx_count === 0 ? (
        <Card>
          <EmptyState
            compact
            mood="calm"
            title={`No income or expenses in ${monthName}`}
            description="Your recap fills in as you add transactions."
            action={
              <Button asChild>
                <Link href="/transactions">Add a transaction</Link>
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          {/* Money in / out */}
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="p-5">
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <ArrowDownLeft className="h-4 w-4 text-income" /> Money in
              </p>
              <p className="mt-1 text-2xl font-bold" data-testid="recap-income">
                <Amount value={r.income} />
              </p>
              {incomeCmp && <p className="mt-1 text-xs text-muted-foreground">{incomeCmp}</p>}
            </Card>
            <Card className="p-5">
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <ArrowUpRight className="h-4 w-4" /> Money out
              </p>
              <p className="mt-1 text-2xl font-bold" data-testid="recap-expense">
                <Amount value={r.expense} />
              </p>
              {expenseCmp && <p className="mt-1 text-xs text-muted-foreground">{expenseCmp}</p>}
            </Card>
            <Card className="p-5">
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Wallet className="h-4 w-4" /> {net >= 0 ? "Kept" : "Difference"}
              </p>
              <p className={cn("mt-1 text-2xl font-bold", net > 0 && "text-income")} data-testid="recap-net">
                <Amount value={net / 100} />
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Money in minus money out</p>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Where it went */}
            <Card>
              <CardHeader>
                <CardTitle>Where your money went</CardTitle>
                <CardDescription>
                  {r.expense_count === 1 ? "1 expense" : `${r.expense_count} expenses`} in {monthName}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {shares.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">No expenses logged this month.</p>
                ) : (
                  <ul className="grid gap-3" data-testid="recap-categories">
                    {shares.map((c) => {
                      const other = c.category === "Everything else";
                      const color = other ? "hsl(var(--muted-foreground))" : getCategory(c.category, "expense").color;
                      return (
                        <li key={c.category} className="flex items-center gap-3" title={`${c.category}: ${fmt(c.cents / 100)} (${c.percent}%)`}>
                          {other ? (
                            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground" aria-hidden>
                              <Receipt className="h-4 w-4" />
                            </span>
                          ) : (
                            <CategoryIcon category={c.category} size="sm" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2 text-sm">
                              <span className="truncate font-medium">{c.category}</span>
                              <span className="shrink-0 font-semibold">
                                <Amount value={c.cents / 100} /> <span className="font-normal text-muted-foreground">· {c.percent}%</span>
                              </span>
                            </div>
                            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.max(c.percent, 1.5)}%`,
                                  backgroundColor: color,
                                }}
                              />
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {r.biggest_expense && (
                  <div className="mt-5 rounded-xl bg-muted/60 p-3 text-sm">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Biggest expense</p>
                    <p className="mt-1 flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate font-medium">
                        {r.biggest_expense.title} <span className="text-muted-foreground">· {fmtDate(r.biggest_expense.date)}</span>
                      </span>
                      <Amount value={r.biggest_expense.amount} className="font-semibold" />
                    </p>
                  </div>
                )}
                {r.busiest_day && r.expense_count >= 5 && (
                  <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                    <CalendarDays className="h-4 w-4 shrink-0" />
                    <span>
                      Most of your spending happened on <span className="font-semibold text-foreground">{r.busiest_day.day}s</span> (<Amount value={r.busiest_day.total} />
                      ).
                    </span>
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Wins */}
            <Card>
              <CardHeader>
                <CardTitle>Your wins</CardTitle>
                <CardDescription>Good things from {monthName}</CardDescription>
              </CardHeader>
              <CardContent>
                {wins.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Logging your money is already a win. Try a savings goal or a challenge next month, and PIPO will cheer you on here.
                  </p>
                ) : (
                  <ul className="grid gap-2" data-testid="recap-wins">
                    {wins.map((w) => {
                      const I = WIN_ICONS[w.icon];
                      return (
                        <li key={w.text} className="flex items-center gap-3 rounded-xl border p-3 text-sm">
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                            <I className="h-4 w-4" />
                          </span>
                          <span className="font-medium">{w.text}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          {(hasBills || hasHatian || r.biggest_income) && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {r.biggest_income && (
                <Card className="p-5">
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <ArrowDownLeft className="h-4 w-4 text-income" /> Biggest money in
                  </p>
                  <p className="mt-1 truncate font-semibold">{r.biggest_income.title}</p>
                  <p className="text-sm">
                    <Amount value={r.biggest_income.amount} className="font-semibold text-income" />{" "}
                    <span className="text-muted-foreground">· {fmtDate(r.biggest_income.date)}</span>
                  </p>
                </Card>
              )}
              {hasBills && (
                <Card className="p-5">
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Receipt className="h-4 w-4" /> Bills and subscriptions
                  </p>
                  {r.bills_paid > 0 && (
                    <p className="mt-1 text-sm">
                      <span className="font-semibold">{r.bills_paid === 1 ? "1 bill" : `${r.bills_paid} bills`}</span> paid · <Amount value={r.bills_total} />
                    </p>
                  )}
                  {r.subscriptions_paid > 0 && (
                    <p className="mt-1 flex items-center gap-1 text-sm">
                      <Repeat className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="font-semibold">{r.subscriptions_paid === 1 ? "1 subscription" : `${r.subscriptions_paid} subscriptions`}</span> ·{" "}
                      <Amount value={r.subscriptions_total} />
                    </p>
                  )}
                  <Link href="/subscriptions" className="mt-2 inline-block text-xs font-semibold text-primary hover:underline">
                    See your subscriptions
                  </Link>
                </Card>
              )}
              {hasHatian && (
                <Card className="p-5">
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Handshake className="h-4 w-4" /> Hatian
                  </p>
                  {toCents(r.split_received) > 0 && (
                    <p className="mt-1 text-sm">
                      Friends paid you back <Amount value={r.split_received} className="font-semibold" />
                    </p>
                  )}
                  {toCents(r.split_paid) > 0 && (
                    <p className="mt-1 text-sm">
                      You paid friends back <Amount value={r.split_paid} className="font-semibold" />
                    </p>
                  )}
                  <Link href="/hatian" className="mt-2 inline-block text-xs font-semibold text-primary hover:underline">
                    Open Hatian
                  </Link>
                </Card>
              )}
            </div>
          )}

          <p className="text-center text-xs text-muted-foreground">Your recap is worked out from what you&apos;ve logged in PIPO. It&apos;s private to you.</p>
        </>
      )}
    </div>
  );
}
