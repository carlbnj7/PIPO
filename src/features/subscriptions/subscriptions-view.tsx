"use client";

import * as React from "react";
import { format, parseISO } from "date-fns";
import { CheckCircle2, MoreHorizontal, Pause, Pencil, Play, Plus, RotateCcw, Trash2 } from "lucide-react";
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
import { PayBillDialog } from "@/features/bills/bill-dialogs";
import { SubscriptionDialog } from "./subscription-dialog";
import { useBillPayments, useBills } from "@/lib/queries/finance";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import { monthlyCostCents, perLabel, renewsLabel, subscriptionIcon, subscriptionTotals } from "@/lib/finance/subscriptions";
import { daysUntil } from "@/lib/dates";
import { fromCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Bill, BillPayment } from "@/lib/types";

function SubRow({ sub, onPay, onEdit, onToggle, onDelete }: { sub: Bill; onPay: () => void; onEdit: () => void; onToggle: () => void; onDelete: () => void }) {
  const fmt = useDateFormat();
  const def = subscriptionIcon(sub.icon);
  const Icon = def.icon;
  const d = daysUntil(sub.due_date);
  const yearly = sub.recurrence === "yearly" || (sub.recurrence === "monthly" && (sub.interval_count ?? 1) > 1);
  return (
    <li className="flex items-center gap-3 rounded-2xl border p-3 sm:p-4" data-testid="sub-row">
      <span className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-2xl", sub.is_active ? def.tone : "bg-muted text-muted-foreground")}>
        <Icon className="h-6 w-6" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{sub.name}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <span>
            <Amount value={sub.amount} /> {perLabel(sub)}
          </span>
          {sub.is_active ? (
            <span className={cn(d < 0 && "font-semibold text-destructive", d >= 0 && d <= 3 && "font-semibold text-amber-700 dark:text-amber-400")}>
              {renewsLabel(sub.due_date)} · {fmt(sub.due_date)}
            </span>
          ) : (
            <span>Stopped</span>
          )}
        </p>
        {sub.is_active && yearly && (
          <p className="text-xs text-muted-foreground">
            About <Amount value={fromCents(monthlyCostCents(sub))} /> a month
          </p>
        )}
      </div>
      {sub.is_active ? (
        <Button size="sm" variant={d <= 3 ? "default" : "secondary"} onClick={onPay}>
          <CheckCircle2 /> Mark paid
        </Button>
      ) : (
        <Button size="sm" variant="secondary" onClick={onToggle}>
          <Play /> Restart
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`${sub.name} actions`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={onEdit}>
            <Pencil /> Edit
          </DropdownMenuItem>
          {sub.is_active && (
            <DropdownMenuItem onClick={onToggle}>
              <Pause /> Stop (cancelled it)
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onClick={onDelete}>
            <Trash2 /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

export function SubscriptionsView() {
  const fmt = useDateFormat();
  const { data: bills = [], isLoading, error, refetch } = useBills();
  const { data: allPayments = [] } = useBillPayments();
  const subs = bills.filter((b) => b.kind === "subscription");
  const subIds = new Set(subs.map((s) => s.id));
  const payments = allPayments.filter((p) => subIds.has(p.bill_id));

  const [editor, setEditor] = React.useState<{
    open: boolean;
    sub: Bill | null;
    restart?: boolean;
  }>({ open: false, sub: null });
  const [paying, setPaying] = React.useState<Bill | null>(null);
  const [stopping, setStopping] = React.useState<Bill | null>(null);
  const [deleting, setDeleting] = React.useState<Bill | null>(null);
  const [undoing, setUndoing] = React.useState<BillPayment | null>(null);

  const active = subs.filter((s) => s.is_active).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const stopped = subs.filter((s) => !s.is_active);
  const totals = subscriptionTotals(subs);
  const next = active[0];
  const thisMonth = format(new Date(), "yyyy-MM");
  const dueThisMonth = active.filter((s) => s.due_date.slice(0, 7) <= thisMonth);
  const subName = (id: string) => subs.find((s) => s.id === id)?.name ?? "Deleted subscription";
  const latestPayment = new Map<string, string>();
  for (const p of [...payments].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    if (!latestPayment.has(p.bill_id)) latestPayment.set(p.bill_id, p.id);
  }

  const stop = useFinanceAction(async (s: Bill) => unwrap(await supabase().from("bills").update({ is_active: false }).eq("id", s.id)), {
    success: (_r, s) => `${s.name} stopped. PIPO won't remind you about it anymore.`,
  });
  const del = useFinanceAction(async (id: string) => unwrap(await supabase().from("bills").delete().eq("id", id)), { success: "Subscription deleted" });
  const undo = useFinanceAction(async (id: string) => unwrap(await supabase().rpc("undo_bill_payment", { p_payment_id: id })), { success: "Payment undone" });

  const row = (s: Bill) => (
    <SubRow
      key={s.id}
      sub={s}
      onPay={() => setPaying(s)}
      onEdit={() => setEditor({ open: true, sub: s })}
      onToggle={() => (s.is_active ? setStopping(s) : setEditor({ open: true, sub: s, restart: true }))}
      onDelete={() => setDeleting(s)}
    />
  );

  return (
    <>
      <PageHeader
        title="Subscriptions"
        description="Netflix, Spotify, load, internet and other repeating costs in one place."
        actions={
          <Button onClick={() => setEditor({ open: true, sub: null })}>
            <Plus /> Add subscription
          </Button>
        }
      />

      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Each month</p>
          <p className="mt-1 text-2xl font-bold" data-testid="subs-monthly">
            <Amount value={fromCents(totals.monthlyCents)} />
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {totals.count} running
            {totals.count > 0 && " · yearly plans counted as 1/12 a month"}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Each year</p>
          <p className="mt-1 text-2xl font-bold" data-testid="subs-yearly">
            <Amount value={fromCents(totals.yearlyCents)} />
          </p>
          <p className="mt-1 text-xs text-muted-foreground">If everything keeps running for 12 months</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Next payment</p>
          {next ? (
            <>
              <p className="mt-1 truncate text-2xl font-bold">{next.name}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                <Amount value={next.amount} /> · {fmt(next.due_date)}
              </p>
            </>
          ) : (
            <p className="mt-1 text-2xl font-bold">None</p>
          )}
        </Card>
      </div>

      {isLoading ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : subs.length === 0 ? (
        <Card>
          <EmptyState
            title="No subscriptions yet"
            description="Add the services you pay for again and again. PIPO shows what they add up to and reminds you before each payment. Nothing is marked paid unless you say so."
            action={
              <Button onClick={() => setEditor({ open: true, sub: null })}>
                <Plus /> Add your first subscription
              </Button>
            }
          />
        </Card>
      ) : (
        <Tabs defaultValue="active">
          <TabsList>
            <TabsTrigger value="active">Running ({active.length})</TabsTrigger>
            <TabsTrigger value="stopped">Stopped ({stopped.length})</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
          </TabsList>
          <TabsContent value="active">
            {active.length === 0 ? (
              <Card>
                <EmptyState compact mood="calm" title="Nothing running" description="Restart one from Stopped, or add a new one." />
              </Card>
            ) : (
              <>
                {dueThisMonth.length > 0 && (
                  <p className="mb-2 text-sm text-muted-foreground">
                    {dueThisMonth.length === 1 ? "1 payment" : `${dueThisMonth.length} payments`} left this month. Tap{" "}
                    <span className="font-semibold text-foreground">Mark paid</span> once it&apos;s charged.
                  </p>
                )}
                <ul className="grid gap-2">{active.map(row)}</ul>
              </>
            )}
          </TabsContent>
          <TabsContent value="stopped">
            {stopped.length === 0 ? (
              <Card>
                <EmptyState compact mood="calm" title="Nothing stopped" description="When you cancel a service, stop it here so PIPO stops reminding you. Its history stays." />
              </Card>
            ) : (
              <ul className="grid gap-2">{stopped.map(row)}</ul>
            )}
          </TabsContent>
          <TabsContent value="history">
            <Card>
              <CardHeader>
                <CardTitle>Payment history</CardTitle>
                <CardDescription>Only the most recent payment of each subscription can be undone.</CardDescription>
              </CardHeader>
              <CardContent>
                {payments.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">No payments recorded yet.</p>
                ) : (
                  <ul className="grid gap-1">
                    {payments.map((p) => {
                      const s = subs.find((x) => x.id === p.bill_id);
                      const I = subscriptionIcon(s?.icon).icon;
                      return (
                        <li key={p.id} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-muted/60">
                          <I className="h-5 w-5 shrink-0 text-primary" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">{subName(p.bill_id)}</p>
                            <p className="text-xs text-muted-foreground">
                              Paid {fmt(p.paid_on)} · for {format(parseISO(p.due_date), "MMM d")}
                              {!p.transaction_id && " · not recorded as expense"}
                            </p>
                          </div>
                          <Amount value={p.amount} className="text-sm font-semibold" />
                          {latestPayment.get(p.bill_id) === p.id && (
                            <Button variant="ghost" size="icon-sm" onClick={() => setUndoing(p)} aria-label="Undo payment">
                              <RotateCcw />
                            </Button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      {stopped.length > 0 && active.length > 0 && (
        <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="secondary">{stopped.length} stopped</Badge> Stopped subscriptions don&apos;t count toward the totals.
        </p>
      )}

      <SubscriptionDialog open={editor.open} onOpenChange={(o) => setEditor((e) => ({ ...e, open: o }))} sub={editor.sub} restart={editor.restart} />
      <PayBillDialog bill={paying} onOpenChange={(o) => !o && setPaying(null)} />
      <ConfirmDialog
        open={!!stopping}
        onOpenChange={(o) => !o && setStopping(null)}
        title={`Stop ${stopping?.name ?? "subscription"}?`}
        description="Do this after you've cancelled it with the service. PIPO stops the reminders and leaves it out of your totals. Its payment history stays, and you can restart it anytime."
        confirmLabel="Stop"
        destructive={false}
        onConfirm={async () => {
          if (stopping) await stop.mutateAsync(stopping);
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name ?? "subscription"}?`}
        description="Its payment history will be removed. Expenses already recorded from past payments stay in your transactions."
        onConfirm={async () => {
          if (deleting) await del.mutateAsync(deleting.id);
        }}
      />
      <ConfirmDialog
        open={!!undoing}
        onOpenChange={(o) => !o && setUndoing(null)}
        title="Undo this payment?"
        description="The subscription goes back to its previous payment date and the linked expense (if any) is deleted."
        confirmLabel="Undo payment"
        onConfirm={async () => {
          if (undoing) await undo.mutateAsync(undoing.id);
        }}
      />
    </>
  );
}
