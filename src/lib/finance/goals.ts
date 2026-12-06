import { differenceInCalendarDays, parseISO } from "date-fns";
import { fromCents, toCents } from "../money";
import type { Money } from "../types";

export interface SavingsPlan {
  target: number;
  saved: number;
  remaining: number;
  percent: number;
  /** Calendar days left until the target date (null when no date). */
  daysLeft: number | null;
  weeksLeft: number | null;
  monthsLeft: number | null;
  perDay: number | null;
  perWeek: number | null;
  perMonth: number | null;
  overdue: boolean;
  reached: boolean;
}

const AVG_DAYS_PER_MONTH = 365.25 / 12;

/** Rounds up to the next centavo so following the plan always reaches the target. */
function ceilDiv(cents: number, periods: number) {
  return fromCents(Math.ceil(cents / periods));
}

/**
 * Required savings per day / week / month to reach `target` by `targetDate`.
 * Periods are counted inclusively of today, e.g. 10 days left → 10 daily
 * deposits, 2 weekly deposits, 1 monthly deposit.
 */
export function savingsPlan(target: Money, saved: Money, targetDate: string | null, today = new Date()): SavingsPlan {
  const targetC = toCents(target);
  const savedC = toCents(saved);
  const remainingC = Math.max(0, targetC - savedC);
  const percent = targetC > 0 ? Math.min(100, (savedC / targetC) * 100) : 0;
  const reached = targetC > 0 && savedC >= targetC;

  let daysLeft: number | null = null;
  let weeksLeft: number | null = null;
  let monthsLeft: number | null = null;
  let perDay: number | null = null;
  let perWeek: number | null = null;
  let perMonth: number | null = null;
  let overdue = false;

  if (targetDate) {
    daysLeft = differenceInCalendarDays(parseISO(targetDate), today);
    if (daysLeft < 0) {
      overdue = !reached;
    } else {
      const days = Math.max(1, daysLeft);
      weeksLeft = Math.max(1, Math.ceil(days / 7));
      monthsLeft = Math.max(1, Math.ceil(days / AVG_DAYS_PER_MONTH));
      perDay = ceilDiv(remainingC, days);
      perWeek = ceilDiv(remainingC, weeksLeft);
      perMonth = ceilDiv(remainingC, monthsLeft);
    }
  }

  return {
    target: fromCents(targetC),
    saved: fromCents(savedC),
    remaining: fromCents(remainingC),
    percent,
    daysLeft,
    weeksLeft,
    monthsLeft,
    perDay,
    perWeek,
    perMonth,
    overdue,
    reached,
  };
}
