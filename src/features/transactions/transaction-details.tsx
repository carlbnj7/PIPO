"use client";

import * as React from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CategoryIcon } from "@/components/finance/category-icon";
import { Amount } from "@/components/finance/amount";
import { ConfirmDialog } from "@/components/finance/confirm-dialog";
import { useDateFormat } from "@/components/session-provider";
import { paymentLabel } from "@/lib/constants";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import type { Transaction } from "@/lib/types";

export function TransactionDetails({
  tx,
  onOpenChange,
  onEdit,
}: {
  tx: Transaction | null;
  onOpenChange: (open: boolean) => void;
  onEdit: (tx: Transaction) => void;
}) {
  const fmt = useDateFormat();
  const [confirm, setConfirm] = React.useState(false);
  const remove = useFinanceAction(
    async (id: string) => unwrap(await supabase().from("transactions").delete().eq("id", id)),
    { success: "Transaction deleted", onSuccess: () => onOpenChange(false) },
  );

  return (
    <>
      <Dialog open={!!tx} onOpenChange={onOpenChange}>
        <DialogContent>
          {tx && (
            <>
              <DialogHeader>
                <DialogTitle className="sr-only">Transaction details</DialogTitle>
                <DialogDescription className="sr-only">Details for {tx.title}</DialogDescription>
                <div className="flex items-center gap-3">
                  <CategoryIcon category={tx.category} type={tx.type} size="lg" />
                  <div className="min-w-0">
                    <p className="truncate text-lg font-semibold">{tx.title}</p>
                    <Badge variant={tx.type === "income" ? "success" : "secondary"} className="mt-1 capitalize">
                      {tx.type}
                    </Badge>
                  </div>
                </div>
              </DialogHeader>
              <p className="text-3xl font-bold tracking-tight">
                <Amount value={tx.amount} type={tx.type} />
              </p>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-muted/50 p-4 text-sm">
                <dt className="text-muted-foreground">Category</dt>
                <dd className="text-right font-medium">{tx.category}</dd>
                <dt className="text-muted-foreground">Date</dt>
                <dd className="text-right font-medium">{fmt(tx.date)}</dd>
                <dt className="text-muted-foreground">Payment method</dt>
                <dd className="text-right font-medium">{paymentLabel(tx.payment_method)}</dd>
                {tx.bill_id && (
                  <>
                    <dt className="text-muted-foreground">Source</dt>
                    <dd className="text-right font-medium">Bill payment</dd>
                  </>
                )}
                {tx.income_schedule_id && (
                  <>
                    <dt className="text-muted-foreground">Source</dt>
                    <dd className="text-right font-medium">Scheduled income</dd>
                  </>
                )}
              </dl>
              {tx.notes && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Notes</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm">{tx.notes}</p>
                </div>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setConfirm(true)} className="text-destructive hover:text-destructive">
                  <Trash2 /> Delete
                </Button>
                <Button onClick={() => onEdit(tx)}>
                  <Pencil /> Edit
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete this transaction?"
        description={tx?.bill_id ? "This was recorded from a bill payment. The bill's payment history will keep the record without a linked expense." : "This can't be undone. Your balances and reports will update right away."}
        onConfirm={async () => {
          if (tx) await remove.mutateAsync(tx.id);
        }}
      />
    </>
  );
}
