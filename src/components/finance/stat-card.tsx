"use client";

import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Amount } from "./amount";
import { cn } from "@/lib/utils";
import type { Money } from "@/lib/types";

export function StatCard({
  label,
  value,
  icon: Icon,
  change,
  goodWhenUp = true,
  hint,
  tone = "default",
  loading,
}: {
  label: string;
  value: Money;
  icon: LucideIcon;
  /** % change vs previous period; null = no baseline */
  change?: number | null;
  goodWhenUp?: boolean;
  hint?: string;
  tone?: "default" | "primary";
  loading?: boolean;
}) {
  if (loading) {
    return (
      <Card className="p-5">
        <Skeleton className="h-10 w-10" />
        <Skeleton className="mt-4 h-4 w-24" />
        <Skeleton className="mt-2 h-7 w-36" />
        <Skeleton className="mt-3 h-4 w-28" />
      </Card>
    );
  }
  const up = (change ?? 0) > 0.05;
  const down = (change ?? 0) < -0.05;
  const good = (up && goodWhenUp) || (down && !goodWhenUp);
  const bad = (up && !goodWhenUp) || (down && goodWhenUp);
  const Arrow = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
  const primary = tone === "primary";

  return (
    <Card
      className={cn(
        "relative overflow-hidden p-5 transition-shadow hover:shadow-lift",
        primary && "border-transparent bg-brand-dark text-white dark:bg-emerald-950 dark:border-emerald-900",
      )}
    >
      {primary && <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-primary/25 blur-2xl" aria-hidden />}
      <div className="flex items-start justify-between">
        <span className={cn("grid h-10 w-10 place-items-center rounded-xl", primary ? "bg-white/10 text-emerald-300" : "bg-primary/10 text-primary")}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        {change !== undefined && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold",
              primary
                ? "bg-white/10 text-emerald-200"
                : good
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                  : bad
                    ? "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400"
                    : "bg-muted text-muted-foreground",
            )}
          >
            <Arrow className="h-3.5 w-3.5" aria-hidden />
            {change === null ? "New" : `${Math.abs(change) >= 1000 ? ">999" : Math.abs(change).toFixed(1)}%`}
          </span>
        )}
      </div>
      <p className={cn("mt-4 text-sm font-medium", primary ? "text-emerald-100/80" : "text-muted-foreground")}>{label}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight">
        <Amount value={value} />
      </p>
      {hint && <p className={cn("mt-1.5 text-xs", primary ? "text-emerald-100/70" : "text-muted-foreground")}>{hint}</p>}
    </Card>
  );
}
