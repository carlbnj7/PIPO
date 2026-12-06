import { percentOf, subMoney } from "../money";
import type { Money } from "../types";

export type BudgetStatus = "healthy" | "warning" | "critical" | "exceeded";

/** Healthy < 70%, Warning 70–89%, Critical 90–99%, Exceeded ≥ 100%. */
export function budgetStatus(percent: number): BudgetStatus {
  if (percent >= 100) return "exceeded";
  if (percent >= 90) return "critical";
  if (percent >= 70) return "warning";
  return "healthy";
}

export const BUDGET_STATUS_META: Record<BudgetStatus, { label: string; className: string; barClass: string }> = {
  healthy: { label: "Healthy", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400", barClass: "bg-emerald-500" },
  warning: { label: "Warning", className: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400", barClass: "bg-amber-500" },
  critical: { label: "Critical", className: "bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-400", barClass: "bg-orange-500" },
  exceeded: { label: "Exceeded", className: "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400", barClass: "bg-red-500" },
};

export interface BudgetLine {
  limit: number;
  spent: number;
  remaining: number;
  percent: number;
  status: BudgetStatus;
}

export function budgetLine(limit: Money, spent: Money): BudgetLine {
  const percent = percentOf(spent, limit);
  const l = Number(limit) || 0;
  return {
    limit: l,
    spent: Number(spent) || 0,
    remaining: subMoney(limit, spent),
    percent: l > 0 ? percent : Number(spent) > 0 ? 100 : 0,
    status: l > 0 ? budgetStatus(percent) : Number(spent) > 0 ? "exceeded" : "healthy",
  };
}

/** Friendly, non-shaming budget message. */
export function budgetMessage(category: string, line: BudgetLine): string | null {
  const name = category.toLowerCase();
  switch (line.status) {
    case "exceeded":
      return `You've gone past your ${name} budget. A small reset this week can help.`;
    case "critical":
      return `Your ${name} budget is almost exhausted.`;
    case "warning":
      return `You've used ${Math.round(line.percent)}% of your ${name} budget.`;
    default:
      return null;
  }
}
