"use client";

import * as React from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { CalendarCheck, CheckCircle2, ChevronRight, ListChecks, MoreHorizontal, Pencil, Plus, Repeat, RotateCcw, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PageHeader } from "@/components/finance/page-header";
import { EmptyState } from "@/components/finance/empty-state";
import { ErrorState } from "@/components/finance/error-state";
import { Amount } from "@/components/finance/amount";
import { ConfirmDialog } from "@/components/finance/confirm-dialog";
import { useDateFormat } from "@/components/session-provider";
import { BillDialog, PayBillDialog, type BillKind } from "./bill-dialogs";
import { useBillPayments, useBills } from "@/lib/queries/finance";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import { describeInstallment, describeSchedule, installmentEnd } from "@/lib/finance/recurrence";
import { Progress } from "@/components/ui/progress";
import { daysUntil, relativeDue } from "@/lib/dates";
import { fromCents, sumMoney } from "@/lib/money";
import { subscriptionTotals } from "@/lib/finance/subscriptions";
import { cn } from "@/lib/utils";
import type { Bill, BillPayment } from "@/lib/types";

function BillRow({ bill, onPay, onEdit, onDelete }: { bill: Bill; onPay: () => void; onEdit: () => void; onDelete: () => void }) {
  const fmt = useDateFormat();
  const d = daysUntil(bill.due_date);
  const due = parseISO(bill.due_date);
  const plan = describeInstallment(bill);
  const end = installmentEnd(bill);
  return (
    <li className="flex items-center gap-3 rounded-2xl border p-3 sm:p-4">
      <div className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-center leading-none", d < 0 ? "bg-destructive/10 text-destructive" : d <= 3 ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400" : "bg-muted")}>
        <span className="text-[10px] font-semibold uppercase opacity-80">{format(due, "MMM")}</span>
        <span className="text-base font-bold">{format(due, "d")}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{bill.name}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <span className={cn(d < 0 && "font-semibold text-destructive", d >= 0 && d <= 3 && "font-semibold text-amber-700 dark:text-amber-400")}>{bill.is_active ? relativeDue(bill.due_date) : "Settled"}</span>
          {plan ? (
            <>
              <span className="flex items-center gap-1">
                <ListChecks className="h-3 w-3" />
                {plan}
              </span>
              {end && (
                <span className="flex items-center gap-1">
                  <CalendarCheck className="h-3 w-3" />
                  Completes {fmt(end)}
                </span>
              )}
            </>
          ) : (
            <span className="flex items-center gap-1">
              <Repeat className="h-3 w-3" />
              {describeSchedule(bill, bill.due_date)}
            </span>
          )}
        </p>
        {bill.payments_total != null && (
          <Progress
            value={(Math.min(bill.payments_made, bill.payments_total) / bill.payments_total) * 100}
            className="mt-1.5 h-1.5 max-w-[220px] bg-foreground/10"
            aria-label={`${bill.name}: ${Math.min(bill.payments_made, bill.payments_total)} of ${bill.payments_total} paid`}
          />
        )}
      </div>
      <Amount value={bill.amount} className="hidden text-sm font-semibold sm:inline" />
      {bill.is_active && (
        <Button size="sm" variant={d <= 3 ? "default" : "secondary"} onClick={onPay}>
          <CheckCircle2 /> <span className="hidden sm:inline">Mark paid</span>
          <span className="sm:hidden">Paid</span>
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`${bill.name} actions`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={onEdit}>
            <Pencil /> Edit
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onClick={onDelete}>
            <Trash2 /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

export function BillsView() {
  const fmt = useDateFormat();
  const { data: allBills = [], isLoading, error, refetch } = useBills();
  const { data: allPayments = [] } = useBillPayments();
  // Subscriptions live on their own page.
  const subs = allBills.filter((b) => b.kind === "subscription");
  const bills = allBills.filter((b) => b.kind !== "subscription");
  const billIds = new Set(bills.map((b) => b.id));
  const payments = allPayments.filter((p) => billIds.has(p.bill_id));
  const subTotals = subscriptionTotals(subs);
  const [editor, setEditor] = React.useState<{ open: boolean; bill: Bill | null; kind?: BillKind }>({ open: false, bill: null });
  const [paying, setPaying] = React.useState<Bill | null>(null);
  const [deleting, setDeleting] = React.useState<Bill | null>(null);
  const [undoing, setUndoing] = React.useState<BillPayment | null>(null);

  const active = bills.filter((b) => b.is_active);
  const overdue = active.filter((b) => daysUntil(b.due_date) < 0);
  const upcoming = active.filter((b) => daysUntil(b.due_date) >= 0);
  const settled = bills.filter((b) => !b.is_active);
  const dueThisMonth = sumMoney(
    active.filter((b) => b.due_date.slice(0, 7) === format(new Date(), "yyyy-MM") || daysUntil(b.due_date) < 0).map((b) => b.amount),
  );
  const billName = (id: string) => bills.find((b) => b.id === id)?.name ?? "Deleted bill";
  const lastPaidOn = new Map<string, string>();
  for (const p of payments) if ((lastPaidOn.get(p.bill_id) ?? "") < p.paid_on) lastPaidOn.set(p.bill_id, p.paid_on);
  const latestPaymentByBill = new Map<string, string>();
  for (const p of [...payments].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    if (!latestPaymentByBill.has(p.bill_id)) latestPaymentByBill.set(p.bill_id, p.id);
  }

  const del = useFinanceAction(async (id: string) => unwrap(await supabase().from("bills").delete().eq("id", id)), { success: "Bill deleted" });
  const undo = useFinanceAction(async (id: string) => unwrap(await supabase().rpc("undo_bill_payment", { p_payment_id: id })), { success: "Payment undone" });

  const list = (items: Bill[], empty: React.ReactNode) =>
    items.length === 0 ? (
      empty
    ) : (
      <ul className="grid gap-2">
        {items.map((b) => (
          <BillRow key={b.id} bill={b} onPay={() => setPaying(b)} onEdit={() => setEditor({ open: true, bill: b })} onDelete={() => setDeleting(b)} />
        ))}
      </ul>
    );

  return (
    <>
      <PageHeader
        title="Bills & payments"
        description="Never miss a due date again."
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setEditor({ open: true, bill: null, kind: "installment" })}>
              <ListChecks /> Add installment
            </Button>
            <Button onClick={() => setEditor({ open: true, bill: null, kind: "regular" })}>
              <Plus /> Add bill
            </Button>
          </div>
        }
      />

      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Due this month</p>
          <p className="mt-1 text-2xl font-bold">
            <Amount value={dueThisMonth} />
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Upcoming bills</p>
          <p className="mt-1 text-2xl font-bold">{upcoming.length}</p>
        </Card>
        <Card className={cn("p-5", overdue.length > 0 && "border-destructive/40")}>
          <p className="text-sm text-muted-foreground">Overdue</p>
          <p className={cn("mt-1 text-2xl font-bold", overdue.length > 0 && "text-destructive")}>{overdue.length}</p>
        </Card>
      </div>

      <Link href="/subscriptions" className="mb-4 flex items-center gap-3 rounded-2xl border bg-card p-4 transition-colors hover:bg-muted/60" data-testid="subs-link">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Repeat className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Subscriptions</span>
          <span className="block text-xs text-muted-foreground">
            {subTotals.count > 0 ? (
              <>
                {subTotals.count} running · about <Amount value={fromCents(subTotals.monthlyCents)} /> a month
              </>
            ) : (
              "Netflix, Spotify, load and other repeating costs have their own page"
            )}
          </span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
      </Link>

      {isLoading ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : bills.length === 0 ? (
        <Card>
          <EmptyState
            title="No bills yet"
            description="Add your electricity, water, internet, rent or tuition. PIPO will remind you before they're due."
            action={
              <Button onClick={() => setEditor({ open: true, bill: null })}>
                <Plus /> Add your first bill
              </Button>
            }
          />
        </Card>
      ) : (
        <Tabs defaultValue={overdue.length ? "overdue" : "upcoming"}>
          <TabsList>
            <TabsTrigger value="upcoming">Upcoming ({upcoming.length})</TabsTrigger>
            <TabsTrigger value="overdue">Overdue ({overdue.length})</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
          </TabsList>
          <TabsContent value="upcoming">
            {list(upcoming, <Card><EmptyState compact mood="calm" title="Nothing upcoming" description="All bills are settled." /></Card>)}
          </TabsContent>
          <TabsContent value="overdue">
            {list(overdue, <Card><EmptyState compact title="No overdue bills" description="You're all caught up. Great job!" /></Card>)}
          </TabsContent>
          <TabsContent value="history">
            <Card>
              <CardHeader>
                <CardTitle>Payment history</CardTitle>
                <CardDescription>Only the most recent payment of each bill can be undone.</CardDescription>
              </CardHeader>
              <CardContent>
                {payments.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">No payments recorded yet.</p>
                ) : (
                  <ul className="grid gap-1">
                    {payments.map((p) => (
                      <li key={p.id} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-muted/60">
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{billName(p.bill_id)}</p>
                          <p className="text-xs text-muted-foreground">
                            Paid {fmt(p.paid_on)} · due {fmt(p.due_date)}
                            {!p.transaction_id && " · not recorded as expense"}
                          </p>
                        </div>
                        <Amount value={p.amount} className="text-sm font-semibold" />
                        {latestPaymentByBill.get(p.bill_id) === p.id && (
                          <Button variant="ghost" size="icon-sm" onClick={() => setUndoing(p)} aria-label="Undo payment">
                            <RotateCcw />
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {settled.length > 0 && (
                  <div className="mt-6">
                    <p className="mb-2 text-sm font-semibold">Settled bills</p>
                    <ul className="grid gap-2">
                      {settled.map((b) => (
                        <li key={b.id} className="flex items-center gap-2 text-sm">
                          <Badge variant="success">{b.payments_total != null ? "Paid off" : "Paid"}</Badge>
                          <span className="min-w-0 truncate">
                            {b.name}
                            {b.payments_total != null && (
                              <span className="text-muted-foreground">
                                {" "}
                                · {b.payments_total} {b.payments_total === 1 ? "payment" : "payments"}
                                {lastPaidOn.has(b.id) && ` · completed ${fmt(lastPaidOn.get(b.id)!)}`}
                              </span>
                            )}
                          </span>
                          <Amount value={b.amount} className="ml-auto text-muted-foreground" />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      <BillDialog open={editor.open} onOpenChange={(o) => setEditor((e) => ({ ...e, open: o }))} bill={editor.bill} kind={editor.kind} />
      <PayBillDialog bill={paying} onOpenChange={(o) => !o && setPaying(null)} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name ?? "bill"}?`}
        description="Its payment history will be removed. Expenses already recorded from past payments stay in your transactions."
        onConfirm={async () => {
          if (deleting) await del.mutateAsync(deleting.id);
        }}
      />
      <ConfirmDialog
        open={!!undoing}
        onOpenChange={(o) => !o && setUndoing(null)}
        title="Undo this payment?"
        description="The bill goes back to its previous due date and the linked expense (if any) is deleted."
        confirmLabel="Undo payment"
        onConfirm={async () => {
          if (undoing) await undo.mutateAsync(undoing.id);
        }}
      />
    </>
  );
}
