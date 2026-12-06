import { differenceInCalendarDays, endOfMonth, endOfWeek, startOfMonth, startOfWeek } from "date-fns";
import { fromCents, toCents } from "../money";
import { toISODate } from "../dates";
import type { Transaction } from "../types";

export type AllowancePeriod = "day" | "week" | "month";

export function periodBounds(period: AllowancePeriod, today = new Date()): { from: string; to: string; daysLeft: number } {
  let start: Date;
  let end: Date;
  if (period === "day") {
    start = today;
    end = today;
  } else if (period === "week") {
    start = startOfWeek(today, { weekStartsOn: 1 });
    end = endOfWeek(today, { weekStartsOn: 1 });
  } else {
    start = startOfMonth(today);
    end = endOfMonth(today);
  }
  return { from: toISODate(start), to: toISODate(end), daysLeft: differenceInCalendarDays(end, today) + 1 };
}

export interface AllowanceStatus {
  received: number;
  spent: number;
  remaining: number;
  daysLeft: number;
  /** Suggested max spend per day for the rest of the period (null when nothing left). */
  dailyLimit: number | null;
  spentToday: number;
  usedPercent: number;
}

/**
 * Remaining allowance for the period = income received in the period −
 * expenses in the period. The daily limit spreads what's left evenly over the
 * remaining days, including today.
 */
export function allowanceStatus(
  transactions: Pick<Transaction, "amount" | "type" | "date">[],
  period: AllowancePeriod,
  today = new Date(),
): AllowanceStatus {
  const { from, to, daysLeft } = periodBounds(period, today);
  const todayISO = toISODate(today);
  let received = 0;
  let spent = 0;
  let spentToday = 0;
  let spentBeforeToday = 0;
  for (const t of transactions) {
    if (t.date < from || t.date > to) continue;
    const c = toCents(t.amount);
    if (t.type === "income") received += c;
    else {
      spent += c;
      if (t.date === todayISO) spentToday += c;
      else if (t.date < todayISO) spentBeforeToday += c;
    }
  }
  const remaining = received - spent;
  // daily limit is based on what was available at the start of today
  const availableToday = received - spentBeforeToday;
  return {
    received: fromCents(received),
    spent: fromCents(spent),
    remaining: fromCents(remaining),
    daysLeft,
    dailyLimit: availableToday > 0 ? fromCents(Math.floor(availableToday / daysLeft)) : null,
    spentToday: fromCents(spentToday),
    usedPercent: received > 0 ? (spent / received) * 100 : spent > 0 ? 100 : 0,
  };
}
