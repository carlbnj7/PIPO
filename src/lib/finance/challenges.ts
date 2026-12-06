import { addDays, differenceInCalendarDays, parseISO } from "date-fns";
import { fromCents, toCents } from "../money";
import { toISODate } from "../dates";
import type { ChallengeKind, ChallengeProgress, SavingsChallenge } from "../types";

export interface ChallengeTemplate {
  kind: ChallengeKind;
  title: string;
  description: string;
  cadence: "daily" | "weekly";
  total_periods: number;
  base_amount: number;
  amount_mode: "fixed" | "incremental";
}

export const CHALLENGE_TEMPLATES: ChallengeTemplate[] = [
  {
    kind: "30_day",
    title: "30-Day Savings Challenge",
    description: "Set aside the same amount every day for 30 days.",
    cadence: "daily",
    total_periods: 30,
    base_amount: 20,
    amount_mode: "fixed",
  },
  {
    kind: "52_week",
    title: "52-Week Savings Challenge",
    description: "Save weekly for a whole year — a fixed amount, or a little more each week.",
    cadence: "weekly",
    total_periods: 52,
    base_amount: 10,
    amount_mode: "incremental",
  },
  {
    kind: "no_spend",
    title: "No-Spend Challenge",
    description: "Pick a number of days to skip unnecessary spending. Check in each day you stick to it.",
    cadence: "daily",
    total_periods: 7,
    base_amount: 0,
    amount_mode: "fixed",
  },
  {
    kind: "custom",
    title: "Custom Challenge",
    description: "Your rules: choose the cadence, duration and amount.",
    cadence: "daily",
    total_periods: 14,
    base_amount: 50,
    amount_mode: "fixed",
  },
];

type ChallengeShape = Pick<SavingsChallenge, "cadence" | "total_periods" | "base_amount" | "amount_mode" | "start_date">;

export function periodAmount(c: Pick<ChallengeShape, "base_amount" | "amount_mode">, index: number): number {
  const base = toCents(c.base_amount);
  return fromCents(c.amount_mode === "incremental" ? base * index : base);
}

export function targetTotal(c: Pick<ChallengeShape, "base_amount" | "amount_mode" | "total_periods">): number {
  const base = toCents(c.base_amount);
  const n = c.total_periods;
  return fromCents(c.amount_mode === "incremental" ? (base * n * (n + 1)) / 2 : base * n);
}

/** 1-based index of the period containing `today`, capped to total; 0 if not started. */
export function currentPeriod(c: ChallengeShape, today = new Date()): number {
  const diff = differenceInCalendarDays(today, parseISO(c.start_date));
  if (diff < 0) return 0;
  const idx = Math.floor(diff / (c.cadence === "weekly" ? 7 : 1)) + 1;
  return Math.min(idx, c.total_periods);
}

export function periodStart(c: Pick<ChallengeShape, "start_date" | "cadence">, index: number): string {
  return toISODate(addDays(parseISO(c.start_date), (index - 1) * (c.cadence === "weekly" ? 7 : 1)));
}

/**
 * Current streak: consecutive completed periods ending at the current period,
 * or at the previous one if today's period isn't done yet (a streak isn't
 * broken until the period actually passes).
 */
export function currentStreak(c: ChallengeShape, progress: Pick<ChallengeProgress, "period_index">[], today = new Date()): number {
  const done = new Set(progress.map((p) => p.period_index));
  let i = currentPeriod(c, today);
  if (i === 0) return 0;
  if (!done.has(i)) i -= 1;
  let streak = 0;
  while (i >= 1 && done.has(i)) {
    streak++;
    i--;
  }
  return streak;
}

export function bestStreak(progress: Pick<ChallengeProgress, "period_index">[]): number {
  const idx = [...new Set(progress.map((p) => p.period_index))].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev = -1;
  for (const i of idx) {
    run = i === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = i;
  }
  return best;
}

export const CHALLENGE_KIND_LABEL: Record<ChallengeKind, string> = {
  "30_day": "30-Day",
  "52_week": "52-Week",
  no_spend: "No-Spend",
  custom: "Custom",
};
