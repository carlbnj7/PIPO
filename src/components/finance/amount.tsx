"use client";

import { useMoney } from "@/components/session-provider";
import { cn } from "@/lib/utils";
import type { Money } from "@/lib/types";

export function Amount({
  value,
  type,
  signed,
  compact,
  className,
}: {
  value: Money | null | undefined;
  type?: "income" | "expense";
  signed?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const { format, hidden } = useMoney();
  const n = Number(value ?? 0);
  const text = type
    ? `${hidden ? "" : type === "income" ? "+" : "−"}${format(Math.abs(n), { compact })}`
    : format(n, { compact, signed });
  return (
    <span
      className={cn("tabular whitespace-nowrap", type === "income" && "text-income", type === "expense" && "text-foreground", className)}
      aria-label={hidden ? "Amount hidden" : undefined}
    >
      {text}
    </span>
  );
}
