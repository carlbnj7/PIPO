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
  className,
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
  className?: string;
}) {
  if (loading) {
    return (
      <Card className={cn("p-4 sm:p-5", className)}>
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
        "relative overflow-hidden p-4 transition-shadow sm:p-5",
        primary && "border-white/10 bg-gradient-to-br from-brand-strong via-brand-dark to-brand-deeper text-white dark:border-brand-strong/40",
        className,
      )}
    >
      {primary && <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-primary/25 blur-2xl" aria-hidden />}
      <div className="flex items-start justify-between gap-2">
        <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl sm:h-10 sm:w-10", primary ? "bg-white/10 text-brand-light shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]" : "bg-primary/10 text-primary")}>
          <Icon className="h-[18px] w-[18px] sm:h-5 sm:w-5" aria-hidden />
        </span>
        {change !== undefined && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold sm:px-2 sm:text-xs",
              primary
                ? "bg-white/10 text-brand-pale"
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
      <p className={cn("mt-3 text-xs font-medium sm:mt-4 sm:text-sm", primary ? "text-brand-pale/80" : "text-muted-foreground")}>{label}</p>
      <p className={cn("mt-1 font-bold tracking-tight tabular", primary ? "text-3xl sm:text-2xl" : "text-lg min-[400px]:text-xl sm:text-2xl")}>
        <Amount value={value} />
      </p>
      {hint && <p className={cn("mt-1.5 text-[11px] leading-snug sm:text-xs", primary ? "text-brand-pale/70" : "text-muted-foreground")}>{hint}</p>}
    </Card>
  );
}
