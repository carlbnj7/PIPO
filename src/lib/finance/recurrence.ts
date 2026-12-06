import { addDays, addMonths, addWeeks, addYears, parseISO } from "date-fns";
import { toISODate } from "../dates";
import type { Recurrence } from "../types";

export function advance(date: Date, recurrence: Recurrence, intervalDays?: number | null): Date | null {
  switch (recurrence) {
    case "weekly":
      return addWeeks(date, 1);
    case "monthly":
      return addMonths(date, 1);
    case "yearly":
      return addYears(date, 1);
    case "custom":
      return intervalDays && intervalDays > 0 ? addDays(date, intervalDays) : null;
    default:
      return null;
  }
}

/**
 * Upcoming occurrences of a recurring bill between `from` and `to`
 * (inclusive), starting from its next due date.
 *
 * Monthly/yearly bills are projected from the original anchor date so a bill
 * due on the 31st lands on Feb 28 and then back on Mar 31 (date-fns clamps).
 */
export function occurrencesBetween(
  nextDue: string,
  recurrence: Recurrence,
  intervalDays: number | null,
  from: string,
  to: string,
  limit = 400,
): string[] {
  const out: string[] = [];
  const anchor = parseISO(nextDue);
  const start = parseISO(from);
  const end = parseISO(to);
  for (let i = 0; i < limit; i++) {
    let d: Date | null;
    if (i === 0) d = anchor;
    else if (recurrence === "monthly") d = addMonths(anchor, i);
    else if (recurrence === "yearly") d = addYears(anchor, i);
    else if (recurrence === "weekly") d = addWeeks(anchor, i);
    else if (recurrence === "custom" && intervalDays) d = addDays(anchor, i * intervalDays);
    else d = null;
    if (!d || d > end) break;
    if (d >= start) out.push(toISODate(d));
    if (recurrence === "once") break;
  }
  return out;
}

export const RECURRENCE_LABEL: Record<Recurrence, string> = {
  once: "One-time",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
  custom: "Custom",
};
