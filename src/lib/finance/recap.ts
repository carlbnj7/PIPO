import { formatMoney, fromCents, toCents } from "../money";
import type { Money } from "../types";
import type { MonthRecap } from "../types";

/**
 * Words for the monthly recap. Plain facts, said kindly: no "overspent",
 * no "bad", no warnings. A tough month is described, not judged.
 */

export type RecapMood = "happy" | "excited" | "calm";

/** Formats an amount in pesos. Pass useMoney().format so the currency and "hide amounts" settings apply. */
export type MoneyFormat = (value: Money) => string;
const plain: MoneyFormat = (v) => formatMoney(v);

/** PIPO's one-line take on the month. */
export function recapHeadline(r: MonthRecap, monthName: string, fmt: MoneyFormat = plain): { mood: RecapMood; title: string; body: string } {
  const income = toCents(r.income);
  const expense = toCents(r.expense);
  const net = income - expense;
  const soFar = r.is_complete ? "" : " so far";
  if (r.tx_count === 0) {
    return {
      mood: "calm",
      title: r.is_complete ? `Nothing logged in ${monthName}` : `${monthName} is just getting started`,
      body: "Add your income and expenses and PIPO will show where your money went.",
    };
  }
  if (income === 0) {
    return {
      mood: "calm",
      title: `You logged ${fmt(fromCents(expense))} in spending${soFar}`,
      body: "Add the money that came in too, and your recap will show the full picture.",
    };
  }
  if (net > 0) {
    const share = Math.round((net / income) * 100);
    return {
      mood: share >= 20 || recapWins(r, fmt).length >= 3 ? "excited" : "happy",
      title: `You kept ${fmt(fromCents(net))} in ${monthName}${soFar}`,
      body: share >= 1 ? `That's ${share}% of what came in. Nice work, every peso counts.` : "Every peso you keep counts.",
    };
  }
  if (net === 0) {
    return {
      mood: "happy",
      title: `Everything that came in${soFar} went to good use`,
      body: "Income and spending matched exactly this month.",
    };
  }
  return {
    mood: "calm",
    title: `${monthName} was a big month`,
    body: `Spending${soFar} was ${fmt(fromCents(-net))} more than what came in. Some months are like that. Here's where it went, to help you plan the next one.`,
  };
}

/** "Up ₱1,200 from October", "Down ₱300 from October", "Same as October". null if there's nothing to compare. */
export function compareToLastMonth(current: Money, previous: Money, prevMonthName: string, fmt: MoneyFormat = plain): string | null {
  const cur = toCents(current);
  const prev = toCents(previous);
  if (prev === 0) return null;
  const diff = cur - prev;
  if (diff === 0) return `Same as ${prevMonthName}`;
  return `${diff > 0 ? "Up" : "Down"} ${fmt(fromCents(Math.abs(diff)))} from ${prevMonthName}`;
}

export interface CategoryShare {
  category: string;
  cents: number;
  percent: number;
  txCount: number;
}

/** Top categories with their share of all spending, plus "Everything else" for the rest. */
export function categoryShares(r: MonthRecap): CategoryShare[] {
  const total = toCents(r.expense);
  if (total <= 0) return [];
  const rows = r.top_categories.map((c) => ({
    category: c.category,
    cents: toCents(c.total),
    percent: 0,
    txCount: c.tx_count,
  }));
  const rest = total - rows.reduce((acc, c) => acc + c.cents, 0);
  if (rest > 0)
    rows.push({
      category: "Everything else",
      cents: rest,
      percent: 0,
      txCount: 0,
    });
  return rows.map((c) => ({
    ...c,
    percent: Math.round((c.cents / total) * 1000) / 10,
  }));
}

export type WinIcon = "no-spend" | "goal" | "goal-done" | "budget" | "bills" | "challenge" | "hatian" | "kept";

/** Good things from the month, biggest first. Only real numbers; nothing is made up. */
export function recapWins(r: MonthRecap, fmt: MoneyFormat = plain): { icon: WinIcon; text: string }[] {
  const wins: { icon: WinIcon; text: string }[] = [];
  for (const name of r.goals_completed) wins.push({ icon: "goal-done", text: `You reached your ${name} goal` });
  const saved = toCents(r.goal_deposits);
  if (saved > 0)
    wins.push({
      icon: "goal",
      text: `You put ${fmt(fromCents(saved))} into your savings goals`,
    });
  if (r.budget && r.budget.categories > 0 && r.budget.categories_within > 0) {
    wins.push({
      icon: "budget",
      text:
        r.budget.categories_within === r.budget.categories
          ? `You stayed within budget in all ${r.budget.categories === 1 ? "1 category" : `${r.budget.categories} categories`}`
          : `You stayed within budget in ${r.budget.categories_within} of ${r.budget.categories} categories`,
    });
  }
  if (r.bills_on_time > 0) {
    wins.push({
      icon: "bills",
      text:
        r.bills_on_time === r.bills_paid
          ? `You paid ${r.bills_paid === 1 ? "your bill" : `all ${r.bills_paid} bills`} on time`
          : `You paid ${r.bills_on_time} of ${r.bills_paid} bills on time`,
    });
  }
  if (r.no_spend_days > 0 && r.tx_count > 0) {
    wins.push({
      icon: "no-spend",
      text: `${r.no_spend_days === 1 ? "1 day" : `${r.no_spend_days} days`} with no spending logged`,
    });
  }
  if (r.challenge_checkins > 0) {
    const amt = toCents(r.challenge_saved);
    wins.push({
      icon: "challenge",
      text: `${r.challenge_checkins === 1 ? "1 challenge check-in" : `${r.challenge_checkins} challenge check-ins`}${amt > 0 ? `, ${fmt(fromCents(amt))} saved` : ""}`,
    });
  }
  const back = toCents(r.split_paid);
  if (back > 0)
    wins.push({
      icon: "hatian",
      text: `You paid friends back ${fmt(fromCents(back))}`,
    });
  return wins;
}
