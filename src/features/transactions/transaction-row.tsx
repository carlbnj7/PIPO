"use client";

import { CategoryIcon } from "@/components/finance/category-icon";
import { Amount } from "@/components/finance/amount";
import { useDateFormat } from "@/components/session-provider";
import { paymentLabel } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { Transaction } from "@/lib/types";

export function TransactionRow({ tx, onClick, showMethod = true, className }: { tx: Transaction; onClick?: () => void; showMethod?: boolean; className?: string }) {
  const fmt = useDateFormat();
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors",
        onClick && "hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <CategoryIcon category={tx.category} type={tx.type} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{tx.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {tx.category} · {fmt(tx.date)}
          {showMethod && <span className="hidden sm:inline"> · {paymentLabel(tx.payment_method)}</span>}
        </p>
      </div>
      <Amount value={tx.amount} type={tx.type} className="text-sm font-semibold" />
    </Comp>
  );
}
