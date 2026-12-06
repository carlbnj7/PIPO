import { addDays, getDate, parseISO, startOfMonth, subMonths, isWithinInterval, startOfWeek, subWeeks, endOfMonth, setDate, getDaysInMonth } from "date-fns";
import { fromCents, percentChange, toCents } from "../money";
import type { SavingsContribution, SavingsGoal, Transaction } from "../types";

export type InsightTone = "positive" | "neutral" | "attention";

export interface Insight {
  id: string;
  tone: InsightTone;
  title: string;
  detail: string;
  /** Plain-language explanation of exactly how the insight was calculated. */
  how: string;
}

export interface InsightInput {
  transactions: Pick<Transaction, "amount" | "type" | "category" | "date">[];
  contributions: Pick<SavingsContribution, "amount" | "kind" | "date">[];
  goals: Pick<SavingsGoal, "name" | "target_amount" | "current_amount" | "status">[];
  today?: Date;
  format: (n: number) => string;
}

function sumWhere<T extends { amount: number | string }>(rows: T[], pred: (r: T) => boolean) {
  return fromCents(rows.reduce((acc, r) => (pred(r) ? acc + toCents(r.amount) : acc), 0));
}

/**
 * Rule-based insights computed from the user's own records. No AI, no
 * guesses: every insight carries the calculation behind it.
 * Month comparisons are like-for-like: this month to date vs. the same days
 * of last month.
 */
export function generateInsights({ transactions, contributions, goals, today = new Date(), format }: InsightInput): Insight[] {
  const out: Insight[] = [];
  const monthStart = startOfMonth(today);
  const dayOfMonth = getDate(today);
  const lastMonthStart = startOfMonth(subMonths(today, 1));
  const lastMonthSameDay = setDate(lastMonthStart, Math.min(dayOfMonth, getDaysInMonth(lastMonthStart)));
  const lastMonthEnd = endOfMonth(lastMonthStart);

  const inThisMonth = (d: string) => isWithinInterval(parseISO(d), { start: monthStart, end: today });
  const inLastMonthToDate = (d: string) => isWithinInterval(parseISO(d), { start: lastMonthStart, end: lastMonthSameDay });
  const inLastMonth = (d: string) => isWithinInterval(parseISO(d), { start: lastMonthStart, end: lastMonthEnd });

  const expThis = transactions.filter((t) => t.type === "expense" && inThisMonth(t.date));
  const expLastTD = transactions.filter((t) => t.type === "expense" && inLastMonthToDate(t.date));
  const spentThis = sumWhere(expThis, () => true);
  const spentLastTD = sumWhere(expLastTD, () => true);
  const incomeThis = sumWhere(transactions, (t) => t.type === "income" && inThisMonth(t.date));

  if (transactions.length === 0) {
    out.push({
      id: "start",
      tone: "neutral",
      title: "Add your first transactions",
      detail: "Once you log some income and expenses, PIPO will start spotting patterns for you.",
      how: "Insights are calculated only from your own records.",
    });
    return out;
  }

  // 1. Month-over-month spending (like-for-like)
  const change = percentChange(spentThis, spentLastTD);
  if (change !== null && spentLastTD > 0 && Math.abs(change) >= 5) {
    const less = change < 0;
    out.push({
      id: "spend-change",
      tone: less ? "positive" : "attention",
      title: less
        ? `You spent ${Math.abs(Math.round(change))}% less than last month`
        : `Spending is up ${Math.round(change)}% from last month`,
      detail: less
        ? "Nice discipline — keep the momentum going."
        : "Worth a quick look at what changed. Small adjustments add up.",
      how: `Days 1–${dayOfMonth} of this month: ${format(spentThis)} vs. the same days last month: ${format(spentLastTD)}.`,
    });
  }

  // 2. Top category this month
  const byCat = new Map<string, number>();
  for (const t of expThis) byCat.set(t.category, (byCat.get(t.category) ?? 0) + toCents(t.amount));
  const sorted = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  if (sorted.length > 0 && spentThis > 0) {
    const [cat, cents] = sorted[0];
    const share = Math.round((cents / toCents(spentThis)) * 100);
    out.push({
      id: "top-category",
      tone: "neutral",
      title: `${cat} is your highest spending category`,
      detail: `${format(fromCents(cents))} so far this month — ${share}% of your expenses.`,
      how: `Sum of this month's expenses grouped by category; ${cat} has the largest total.`,
    });
  }

  // 3. Category with the biggest increase (like-for-like)
  const lastByCat = new Map<string, number>();
  for (const t of expLastTD) lastByCat.set(t.category, (lastByCat.get(t.category) ?? 0) + toCents(t.amount));
  let biggest: { cat: string; pct: number; now: number; before: number } | null = null;
  for (const [cat, now] of byCat) {
    const before = lastByCat.get(cat) ?? 0;
    if (before <= 0 || now - before < 50000 /* ₱500 */) continue;
    const pct = ((now - before) / before) * 100;
    if (pct >= 20 && (!biggest || pct > biggest.pct)) biggest = { cat, pct, now, before };
  }
  if (biggest) {
    out.push({
      id: "category-up",
      tone: "attention",
      title: `Your ${biggest.cat.toLowerCase()} expenses increased this month`,
      detail: `Up ${Math.round(biggest.pct)}% compared with the same period last month.`,
      how: `${biggest.cat}: ${format(fromCents(biggest.now))} this month to date vs. ${format(fromCents(biggest.before))} on the same days last month.`,
    });
  }

  // 4. Savings rate this month
  if (incomeThis > 0) {
    const rate = ((toCents(incomeThis) - toCents(spentThis)) / toCents(incomeThis)) * 100;
    out.push({
      id: "savings-rate",
      tone: rate >= 20 ? "positive" : rate >= 0 ? "neutral" : "attention",
      title: rate >= 0 ? `You're keeping ${Math.round(rate)}% of this month's income` : "Expenses are above income this month",
      detail:
        rate >= 20
          ? "That's at or above the 20% savings guideline. Excellent!"
          : rate >= 0
            ? "Try nudging this toward 20% — even small amounts count."
            : "No stress — review your biggest categories and plan the rest of the month.",
      how: `(Income ${format(incomeThis)} − expenses ${format(spentThis)}) ÷ income, for this month so far.`,
    });
  }

  // 5. Consistent weekly saving (last 4 full weeks + this week)
  const weeksWithDeposit = [0, 1, 2, 3].filter((i) => {
    const ws = startOfWeek(subWeeks(today, i), { weekStartsOn: 1 });
    const we = addDays(ws, 7);
    return contributions.some((c) => {
      const d = parseISO(c.date);
      return c.kind === "deposit" && d >= ws && d < we;
    });
  }).length;
  if (weeksWithDeposit >= 3) {
    out.push({
      id: "consistent",
      tone: "positive",
      title: "You're consistently saving money every week",
      detail: `You made savings deposits in ${weeksWithDeposit} of the last 4 weeks.`,
      how: "Counts weeks (Mon–Sun) with at least one goal deposit.",
    });
  }

  // 6. Goal close to completion
  const near = goals
    .filter((g) => g.status === "active" && toCents(g.target_amount) > 0)
    .map((g) => ({ g, pct: (toCents(g.current_amount) / toCents(g.target_amount)) * 100 }))
    .filter((x) => x.pct >= 75 && x.pct < 100)
    .sort((a, b) => b.pct - a.pct)[0];
  if (near) {
    out.push({
      id: "goal-near",
      tone: "positive",
      title: `You're close to completing your ${near.g.name}`,
      detail: `${Math.round(near.pct)}% funded — only ${format(fromCents(toCents(near.g.target_amount) - toCents(near.g.current_amount)))} to go.`,
      how: "Current savings ÷ target amount for each active goal.",
    });
  }

  // 7. Last month result
  const lastIncome = sumWhere(transactions, (t) => t.type === "income" && inLastMonth(t.date));
  const lastExpense = sumWhere(transactions, (t) => t.type === "expense" && inLastMonth(t.date));
  if (lastIncome > 0 && lastIncome > lastExpense) {
    out.push({
      id: "last-month",
      tone: "positive",
      title: `Last month you ended ${format(lastIncome - lastExpense)} ahead`,
      detail: "Income exceeded expenses. Consider moving part of it into an Ipon Goal.",
      how: `Last month's income ${format(lastIncome)} − expenses ${format(lastExpense)}.`,
    });
  }

  return out;
}
