import {
  format, parseISO, startOfMonth, endOfMonth, startOfWeek, endOfWeek, startOfYear, subMonths,
  differenceInCalendarDays, isValid,
} from "date-fns";
import type { DateFormatPref } from "./types";

/** Local calendar date as YYYY-MM-DD (never UTC-shifted). */
export function toISODate(d: Date): string {
  return format(d, "yyyy-MM-dd");
}

export function todayISO(): string {
  return toISODate(new Date());
}

/** Parses a YYYY-MM-DD date as a local date. */
export function parseDate(value: string): Date {
  return parseISO(value);
}

export function formatDate(value: string | Date | null | undefined, pref: DateFormatPref = "MMM d, yyyy"): string {
  if (!value) return "—";
  const d = typeof value === "string" ? parseISO(value) : value;
  if (!isValid(d)) return "—";
  return format(d, pref);
}

export function monthStartISO(d = new Date()): string {
  return toISODate(startOfMonth(d));
}

export type RangePreset = "this_week" | "this_month" | "last_month" | "last_3_months" | "this_year" | "custom";

export const RANGE_PRESETS: { value: RangePreset; label: string }[] = [
  { value: "this_week", label: "This week" },
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "last_3_months", label: "Last 3 months" },
  { value: "this_year", label: "This year" },
  { value: "custom", label: "Custom range" },
];

export function presetRange(preset: RangePreset, now = new Date()): { from: string; to: string } {
  switch (preset) {
    case "this_week":
      return { from: toISODate(startOfWeek(now, { weekStartsOn: 1 })), to: toISODate(endOfWeek(now, { weekStartsOn: 1 })) };
    case "last_month": {
      const lm = subMonths(now, 1);
      return { from: toISODate(startOfMonth(lm)), to: toISODate(endOfMonth(lm)) };
    }
    case "last_3_months":
      return { from: toISODate(startOfMonth(subMonths(now, 2))), to: toISODate(endOfMonth(now)) };
    case "this_year":
      return { from: toISODate(startOfYear(now)), to: toISODate(endOfMonth(now)) };
    case "this_month":
    case "custom":
    default:
      return { from: toISODate(startOfMonth(now)), to: toISODate(endOfMonth(now)) };
  }
}

/** Calendar days from today until a date (negative when in the past). */
export function daysUntil(value: string, now = new Date()): number {
  return differenceInCalendarDays(parseISO(value), now);
}

export function relativeDue(value: string, now = new Date()): string {
  const d = daysUntil(value, now);
  if (d < -1) return `${Math.abs(d)} days overdue`;
  if (d === -1) return "1 day overdue";
  if (d === 0) return "Due today";
  if (d === 1) return "Due tomorrow";
  return `Due in ${d} days`;
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}
