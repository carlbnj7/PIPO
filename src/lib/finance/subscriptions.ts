import { BookOpen, Clapperboard, Cloud, Dumbbell, Gamepad2, Headphones, Newspaper, Repeat, Smartphone, Sparkles, Tv, Wifi, type LucideIcon } from "lucide-react";
import { daysUntil } from "../dates";
import { toCents } from "../money";
import type { Bill, Money, Recurrence } from "../types";

/** Icons a subscription can have. The key is what's saved in bills.icon. */
export const SUBSCRIPTION_ICONS: Record<string, { icon: LucideIcon; label: string; tone: string }> = {
  tv: { icon: Tv, label: "Streaming", tone: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" },
  music: { icon: Headphones, label: "Music", tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  video: { icon: Clapperboard, label: "Video", tone: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
  cloud: { icon: Cloud, label: "Cloud storage", tone: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300" },
  phone: { icon: Smartphone, label: "Mobile load or plan", tone: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" },
  wifi: { icon: Wifi, label: "Internet", tone: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" },
  gym: { icon: Dumbbell, label: "Fitness", tone: "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300" },
  game: { icon: Gamepad2, label: "Games", tone: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300" },
  news: { icon: Newspaper, label: "News", tone: "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300" },
  book: { icon: BookOpen, label: "Learning", tone: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
  app: { icon: Sparkles, label: "App", tone: "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-500/15 dark:text-fuchsia-300" },
  other: { icon: Repeat, label: "Other", tone: "bg-muted text-muted-foreground" },
};

export function subscriptionIcon(key: string | null | undefined) {
  return SUBSCRIPTION_ICONS[key ?? ""] ?? SUBSCRIPTION_ICONS.other;
}

/** Quick picks. No prices: plans differ, so you type what you actually pay. */
export const SUBSCRIPTION_PRESETS: { name: string; icon: keyof typeof SUBSCRIPTION_ICONS; category: string }[] = [
  { name: "Netflix", icon: "tv", category: "Entertainment" },
  { name: "Spotify", icon: "music", category: "Entertainment" },
  { name: "YouTube Premium", icon: "video", category: "Entertainment" },
  { name: "Disney+", icon: "tv", category: "Entertainment" },
  { name: "iCloud+", icon: "cloud", category: "Bills and Utilities" },
  { name: "Google One", icon: "cloud", category: "Bills and Utilities" },
  { name: "Mobile load", icon: "phone", category: "Bills and Utilities" },
  { name: "Postpaid plan", icon: "phone", category: "Bills and Utilities" },
  { name: "Home internet", icon: "wifi", category: "Bills and Utilities" },
  { name: "Gym", icon: "gym", category: "Health" },
  { name: "Games", icon: "game", category: "Entertainment" },
];

/** Guess an icon from a name the person typed (used when they don't pick one). */
export function guessIcon(name: string): string {
  const n = name.toLowerCase();
  const preset = SUBSCRIPTION_PRESETS.find((p) => p.name.toLowerCase() === n);
  if (preset) return preset.icon;
  if (/netflix|disney|hbo|prime|viu|iwant|vivamax|crunchyroll|max\b/.test(n)) return "tv";
  if (/spotify|music|apple music|deezer/.test(n)) return "music";
  if (/youtube|video/.test(n)) return "video";
  if (/icloud|google one|drive|dropbox|storage/.test(n)) return "cloud";
  if (/load|globe|smart|tnt|dito|tm\b|postpaid|sim|data/.test(n)) return "phone";
  if (/wifi|internet|pldt|converge|fiber|sky/.test(n)) return "wifi";
  if (/gym|fitness|yoga/.test(n)) return "gym";
  if (/game|xbox|playstation|psn|nintendo|steam|mobile legends/.test(n)) return "game";
  if (/news|times|inquirer|magazine/.test(n)) return "news";
  if (/course|class|duolingo|learn|book|kindle/.test(n)) return "book";
  return "app";
}

type Repeats = { recurrence: Recurrence; interval_count?: number | null; interval_days?: number | null };

/** How many times a schedule charges in a year (weekly = 52, every 2 months = 6, every 30 days = 365/30…). */
export function chargesPerYear(s: Repeats): number {
  const n = Math.max(1, s.interval_count ?? 1);
  switch (s.recurrence) {
    case "weekly":
      return 52 / n;
    case "monthly":
      return 12 / n;
    case "yearly":
      return 1 / n;
    case "custom":
      return s.interval_days && s.interval_days > 0 ? 365 / s.interval_days : 0;
    default:
      return 0;
  }
}

/** Yearly cost in centavos. */
export function yearlyCostCents(s: Repeats & { amount: Money }): number {
  return Math.round(toCents(s.amount) * chargesPerYear(s));
}

/** Average monthly cost in centavos (a yearly plan counts as 1/12 a month). */
export function monthlyCostCents(s: Repeats & { amount: Money }): number {
  return Math.round(yearlyCostCents(s) / 12);
}

/** Totals for running subscriptions, in centavos. */
export function subscriptionTotals(subs: Pick<Bill, "amount" | "recurrence" | "interval_count" | "interval_days" | "is_active">[]) {
  const running = subs.filter((s) => s.is_active);
  const yearly = running.reduce((acc, s) => acc + yearlyCostCents(s), 0);
  return { count: running.length, yearlyCents: yearly, monthlyCents: Math.round(yearly / 12) };
}

/** "Renews today", "Renews tomorrow", "Renews in 5 days", "2 days overdue". */
export function renewsLabel(due: string, now = new Date()): string {
  const d = daysUntil(due, now);
  if (d < -1) return `${Math.abs(d)} days overdue`;
  if (d === -1) return "1 day overdue";
  if (d === 0) return "Renews today";
  if (d === 1) return "Renews tomorrow";
  return `Renews in ${d} days`;
}

/** Short "per" label for a list: "/mo", "/wk", "every 3 mo", "/yr", "every 30 days". */
export function perLabel(s: Repeats): string {
  const n = Math.max(1, s.interval_count ?? 1);
  switch (s.recurrence) {
    case "weekly":
      return n === 1 ? "a week" : `every ${n} weeks`;
    case "monthly":
      return n === 1 ? "a month" : `every ${n} months`;
    case "yearly":
      return n === 1 ? "a year" : `every ${n} years`;
    case "custom":
      return s.interval_days === 1 ? "a day" : `every ${s.interval_days} days`;
    default:
      return "";
  }
}
