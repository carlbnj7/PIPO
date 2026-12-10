import { addDays, addMonths, addWeeks, addYears, format, parseISO } from "date-fns";
import { toISODate } from "../dates";
import type { Recurrence } from "../types";

/** How a bill repeats: every `interval_count` weeks/months/years, or every `interval_days` days for "custom". */
export interface Schedule {
  recurrence: Recurrence;
  interval_count?: number | null;
  interval_days?: number | null;
  /** The date the schedule counts from (the due date the user picked). */
  anchor_date?: string | null;
}

/**
 * The due date after `due`. Mirrors public.bill_next_due() in the database: monthly and
 * yearly bills count from the anchor, so a bill on the 31st returns to the 31st after a
 * short month (Jan 31 -> Feb 28 -> Mar 31) instead of drifting.
 */
export function nextDueAfter(due: string, s: Schedule): string | null {
  const n = Math.max(1, s.interval_count ?? 1);
  const d = parseISO(due);
  const a = parseISO(s.anchor_date ?? due);
  switch (s.recurrence) {
    case "weekly":
      return toISODate(addWeeks(d, n));
    case "custom":
      return s.interval_days && s.interval_days > 0 ? toISODate(addDays(d, s.interval_days)) : null;
    case "monthly": {
      const steps = (d.getFullYear() - a.getFullYear()) * 12 + (d.getMonth() - a.getMonth());
      let next = addMonths(a, steps + n);
      if (next <= d) next = addMonths(d, n);
      return toISODate(next);
    }
    case "yearly": {
      let next = addYears(a, d.getFullYear() - a.getFullYear() + n);
      if (next <= d) next = addYears(d, n);
      return toISODate(next);
    }
    default:
      return null;
  }
}

/**
 * Upcoming occurrences of a bill between `from` and `to` (inclusive), starting from its
 * next due date.
 */
export function occurrencesBetween(
  nextDue: string,
  recurrence: Recurrence,
  intervalDays: number | null,
  from: string,
  to: string,
  limit = 400,
  opts: { count?: number | null; anchor?: string | null } = {},
): string[] {
  const out: string[] = [];
  const schedule: Schedule = { recurrence, interval_days: intervalDays, interval_count: opts.count, anchor_date: opts.anchor ?? nextDue };
  let d: string | null = nextDue;
  for (let i = 0; i < limit && d && d <= to; i++) {
    if (d >= from) out.push(d);
    if (recurrence === "once") break;
    d = nextDueAfter(d, schedule);
  }
  return out;
}

/** The next `count` due dates, starting with `due`. */
export function upcomingDates(due: string, s: Schedule, count = 3): string[] {
  const out: string[] = [];
  let d: string | null = due;
  while (d && out.length < count) {
    out.push(d);
    if (s.recurrence === "once") break;
    d = nextDueAfter(d, s);
  }
  return out;
}

/** Payments still to make on an installment bill, or null when the bill never ends. */
export function paymentsLeft(b: { recurrence: Recurrence; payments_total?: number | null; payments_made?: number | null }): number | null {
  if (b.recurrence === "once" || b.payments_total == null) return null;
  return Math.max(0, b.payments_total - (b.payments_made ?? 0));
}

/** The due date of the last of `left` payments, the first being due on `due`. */
export function lastDueDate(due: string, s: Schedule, left: number): string | null {
  let d: string | null = due;
  for (let i = 1; i < left && d; i++) d = nextDueAfter(d, s);
  return d;
}

/** When an active installment's last payment is due; null for bills that never end. */
export function installmentEnd(b: Schedule & { due_date: string; payments_total?: number | null; payments_made?: number | null }): string | null {
  const left = paymentsLeft(b);
  return left ? lastDueDate(b.due_date, b, left) : null;
}

/** "Payment 1 of 2", "Last payment (2 of 2)" for an installment bill; null otherwise. */
export function describeInstallment(b: { recurrence: Recurrence; payments_total?: number | null; payments_made?: number | null }): string | null {
  if (b.recurrence === "once" || b.payments_total == null) return null;
  const n = Math.min((b.payments_made ?? 0) + 1, b.payments_total);
  return n >= b.payments_total ? `Last payment (${n} of ${b.payments_total})` : `Payment ${n} of ${b.payments_total}`;
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** "Every 3 months on the 5th", "Every year on Jan 5", "Every 2 weeks on Monday"… */
export function describeSchedule(s: Schedule, due: string): string {
  const n = Math.max(1, s.interval_count ?? 1);
  const a = parseISO(s.anchor_date ?? due);
  switch (s.recurrence) {
    case "once":
      return "One-time";
    case "weekly":
      return `${n === 1 ? "Every week" : `Every ${n} weeks`} on ${format(parseISO(due), "EEEE")}`;
    case "monthly": {
      const day = a.getDate();
      const when = day === 31 ? "the last day" : day >= 29 ? `the ${ordinal(day)} (or the last day)` : `the ${ordinal(day)}`;
      return `${n === 1 ? "Every month" : `Every ${n} months`} on ${when}`;
    }
    case "yearly":
      return `${n === 1 ? "Every year" : `Every ${n} years`} on ${format(a, "MMM d")}`;
    case "custom":
      return s.interval_days === 1 ? "Every day" : `Every ${s.interval_days ?? "?"} days`;
    default:
      return "";
  }
}

export const RECURRENCE_LABEL: Record<Recurrence, string> = {
  once: "One-time",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
  custom: "Custom",
};

/** Ready-made choices for the "Repeats" menu. */
export const SCHEDULE_PRESETS: { key: string; label: string; recurrence: Recurrence; count: number }[] = [
  { key: "once", label: "Doesn't repeat", recurrence: "once", count: 1 },
  { key: "weekly", label: "Every week", recurrence: "weekly", count: 1 },
  { key: "weekly-2", label: "Every 2 weeks", recurrence: "weekly", count: 2 },
  { key: "monthly", label: "Every month", recurrence: "monthly", count: 1 },
  { key: "monthly-2", label: "Every 2 months", recurrence: "monthly", count: 2 },
  { key: "monthly-3", label: "Every 3 months (quarterly)", recurrence: "monthly", count: 3 },
  { key: "monthly-6", label: "Every 6 months", recurrence: "monthly", count: 6 },
  { key: "yearly", label: "Every year", recurrence: "yearly", count: 1 },
];

export type CustomUnit = "days" | "weeks" | "months" | "years";
export const CUSTOM_LIMITS: Record<CustomUnit, number> = { days: 366, weeks: 52, months: 36, years: 10 };
