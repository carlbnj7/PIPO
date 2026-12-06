"use client";

import * as React from "react";
import { startOfMonth, subMonths } from "date-fns";
import { CalendarClock, HandCoins, MoreHorizontal, Pause, Pencil, Play, Plus, Trash2, Wallet } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PageHeader } from "@/components/finance/page-header";
import { EmptyState } from "@/components/finance/empty-state";
import { Amount } from "@/components/finance/amount";
import { ConfirmDialog } from "@/components/finance/confirm-dialog";
import { useDateFormat, useSession } from "@/components/session-provider";
import { TransactionRow } from "@/features/transactions/transaction-row";
import { TransactionDialog } from "@/features/transactions/transaction-dialog";
import { FREQUENCY_LABEL, ReceiveDialog, ScheduleDialog } from "./income-dialogs";
import { useIncomeSchedules, useTransactions } from "@/lib/queries/finance";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import { allowanceStatus, type AllowancePeriod } from "@/lib/finance/allowance";
import { daysUntil, toISODate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { IncomeSchedule } from "@/lib/types";

export function IncomeView() {
  const { prefs, updatePrefs } = useSession();
  const fmt = useDateFormat();
  const [period, setPeriod] = React.useState<AllowancePeriod>("week");
  const from = toISODate(startOfMonth(subMonths(new Date(), 2)));
  const { data: txs = [], isLoading } = useTransactions({ from });
  const { data: schedules = [], isLoading: loadingSchedules } = useIncomeSchedules();
  const [editor, setEditor] = React.useState<{ open: boolean; s: IncomeSchedule | null }>({ open: false, s: null });
  const [receiving, setReceiving] = React.useState<IncomeSchedule | null>(null);
  const [deleting, setDeleting] = React.useState<IncomeSchedule | null>(null);
  const [oneTime, setOneTime] = React.useState(false);

  const status = allowanceStatus(txs, period);
  const incomeHistory = txs.filter((t) => t.type === "income");

  const toggle = useFinanceAction(
    async (s: IncomeSchedule) => unwrap(await supabase().from("income_schedules").update({ is_active: !s.is_active }).eq("id", s.id)),
    { success: (_r, s) => (s.is_active ? "Schedule paused" : "Schedule resumed") },
  );
  const del = useFinanceAction(async (id: string) => unwrap(await supabase().from("income_schedules").delete().eq("id", id)), { success: "Schedule deleted" });

  const overLimit = status.dailyLimit !== null && status.spentToday > status.dailyLimit;
  const periodLabel = period === "day" ? "today" : period === "week" ? "this week" : "this month";

  return (
    <>
      <PageHeader
        title="Allowance & Income"
        description="Track what comes in and how long it needs to last."
        actions={
          <>
            <Button variant="outline" onClick={() => setOneTime(true)}>
              <HandCoins /> Record income
            </Button>
            <Button onClick={() => setEditor({ open: true, s: null })}>
              <Plus /> New schedule
            </Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader className="flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle>Remaining allowance</CardTitle>
              <CardDescription>Income received minus expenses, {periodLabel}</CardDescription>
            </div>
            <Tabs value={period} onValueChange={(v) => setPeriod(v as AllowancePeriod)}>
              <TabsList className="h-9">
                <TabsTrigger value="day" className="text-xs">Today</TabsTrigger>
                <TabsTrigger value="week" className="text-xs">Week</TabsTrigger>
                <TabsTrigger value="month" className="text-xs">Month</TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-36" />
            ) : (
              <>
                <p className={cn("text-4xl font-bold tracking-tight", status.remaining < 0 && "text-destructive")}>
                  <Amount value={status.remaining} />
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-2xl bg-muted/60 p-3">
                    <p className="text-xs text-muted-foreground">Received</p>
                    <p className="font-bold text-income">
                      <Amount value={status.received} />
                    </p>
                  </div>
                  <div className="rounded-2xl bg-muted/60 p-3">
                    <p className="text-xs text-muted-foreground">Spent</p>
                    <p className="font-bold">
                      <Amount value={status.spent} />
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex justify-between text-xs text-muted-foreground">
                  <span>{Math.round(status.usedPercent)}% of income spent</span>
                  <span>
                    {status.daysLeft} day{status.daysLeft === 1 ? "" : "s"} left
                  </span>
                </div>
                <Progress
                  value={status.usedPercent}
                  className="mt-1.5 h-2.5"
                  indicatorClassName={status.usedPercent >= 100 ? "bg-red-500" : status.usedPercent >= 80 ? "bg-amber-500" : undefined}
                  aria-label="Share of income spent"
                />
                {status.received === 0 && <p className="mt-3 text-xs text-muted-foreground">No income recorded {periodLabel} yet.</p>}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-4">
              <div>
                <CardTitle>Daily spending limit</CardTitle>
                <CardDescription>Spread what&apos;s left evenly over the remaining days</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor="limit-toggle" className="sr-only">
                  Show daily spending limit
                </Label>
                <Switch id="limit-toggle" checked={prefs.daily_limit_enabled} onCheckedChange={(v) => updatePrefs({ daily_limit_enabled: v })} />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {!prefs.daily_limit_enabled ? (
              <p className="text-sm text-muted-foreground">Turn this on to see a suggested maximum you can spend per day {periodLabel === "today" ? "" : periodLabel} — great for students on an allowance.</p>
            ) : status.dailyLimit === null ? (
              <p className="text-sm text-muted-foreground">Record your allowance or income {periodLabel} to calculate a daily limit.</p>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">You can spend up to</p>
                <p className="text-3xl font-bold tracking-tight">
                  <Amount value={status.dailyLimit} />
                  <span className="text-base font-medium text-muted-foreground"> / day</span>
                </p>
                <div className="mt-4 flex justify-between text-xs">
                  <span className="text-muted-foreground">
                    Spent today: <Amount value={status.spentToday} className="font-semibold text-foreground" />
                  </span>
                  {overLimit ? <Badge variant="warning">Over today&apos;s limit</Badge> : <Badge variant="success">On track</Badge>}
                </div>
                <Progress
                  value={status.dailyLimit > 0 ? (status.spentToday / status.dailyLimit) * 100 : 100}
                  className="mt-2 h-2"
                  indicatorClassName={overLimit ? "bg-amber-500" : undefined}
                  aria-label="Spent today versus daily limit"
                />
                <p className="mt-3 text-xs text-muted-foreground">
                  Calculation: (income {periodLabel} − spending before today) ÷ {status.daysLeft} remaining day{status.daysLeft === 1 ? "" : "s"}.
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Recurring income</CardTitle>
          <CardDescription>Nothing is added automatically — confirm when you actually receive it.</CardDescription>
        </CardHeader>
        <CardContent>
          {loadingSchedules ? (
            <Skeleton className="h-24" />
          ) : schedules.length === 0 ? (
            <EmptyState
              compact
              title="No income schedules"
              description="Add your daily or weekly allowance, salary or freelance retainer."
              action={
                <Button size="sm" onClick={() => setEditor({ open: true, s: null })}>
                  <Plus /> Add schedule
                </Button>
              }
            />
          ) : (
            <ul className="grid gap-2 md:grid-cols-2">
              {schedules.map((s) => {
                const d = daysUntil(s.next_date);
                const due = s.is_active && d <= 0;
                return (
                  <li key={s.id} className={cn("flex items-center gap-3 rounded-2xl border p-3", !s.is_active && "opacity-60")}>
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                      <Wallet className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{s.name}</p>
                      <p className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Amount value={s.amount} /> · {FREQUENCY_LABEL[s.frequency]}
                        {s.is_active ? (
                          <span className={cn("flex items-center gap-1", due && "font-semibold text-primary")}>
                            · <CalendarClock className="h-3 w-3" /> {d === 0 ? "Today" : d < 0 ? "Due" : fmt(s.next_date)}
                          </span>
                        ) : (
                          " · Paused"
                        )}
                      </p>
                    </div>
                    {s.is_active && (
                      <Button size="sm" variant={due ? "default" : "secondary"} onClick={() => setReceiving(s)}>
                        Received
                      </Button>
                    )}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`${s.name} actions`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setEditor({ open: true, s })}>
                          <Pencil /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => toggle.mutate(s)}>
                          {s.is_active ? (
                            <>
                              <Pause /> Pause
                            </>
                          ) : (
                            <>
                              <Play /> Resume
                            </>
                          )}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem destructive onClick={() => setDeleting(s)}>
                          <Trash2 /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Income history</CardTitle>
          <CardDescription>Last 3 months</CardDescription>
        </CardHeader>
        <CardContent className="px-3 sm:px-4">
          {incomeHistory.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No income recorded in the last 3 months.</p>
          ) : (
            incomeHistory.slice(0, 30).map((t) => <TransactionRow key={t.id} tx={t} />)
          )}
        </CardContent>
      </Card>

      <ScheduleDialog open={editor.open} onOpenChange={(o) => setEditor((e) => ({ ...e, open: o }))} schedule={editor.s} />
      <ReceiveDialog schedule={receiving} onOpenChange={(o) => !o && setReceiving(null)} />
      <TransactionDialog open={oneTime} onOpenChange={setOneTime} defaultType="income" defaultCategory="Allowance" />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name ?? "schedule"}?`}
        description="Income already recorded from this schedule stays in your transactions."
        onConfirm={async () => {
          if (deleting) await del.mutateAsync(deleting.id);
        }}
      />
    </>
  );
}
