import { describe, expect, it } from "vitest";
import { formatMoney, parseAmount, percentChange, sumMoney, toCents } from "../money";
import { savingsPlan } from "./goals";
import { budgetLine, budgetStatus } from "./budget";
import { allocateBudget, compoundGrowth } from "./calculators";
import { bestStreak, currentPeriod, currentStreak, periodAmount, targetTotal } from "./challenges";
import { describeInstallment, describeSchedule, installmentEnd, lastDueDate, nextDueAfter, occurrencesBetween, paymentsLeft, upcomingDates } from "./recurrence";
import { allowanceStatus } from "./allowance";
import { generateInsights } from "./insights";

const d = (s: string) => new Date(s + "T12:00:00");

describe("money", () => {
  it("sums without floating point drift", () => {
    expect(sumMoney([0.1, 0.2])).toBe(0.3);
    expect(sumMoney(["150.50", 49.5, "0.01"])).toBe(200.01);
    expect(toCents("1234.56")).toBe(123456);
  });
  it("formats PHP", () => {
    expect(formatMoney(1234.5)).toBe("₱1,234.50");
    expect(formatMoney(-20)).toBe("-₱20.00");
    expect(formatMoney(5, "PHP", { signed: true })).toBe("+₱5.00");
  });
  it("parses user input", () => {
    expect(parseAmount("1,250.50")).toBe(1250.5);
    expect(parseAmount("₱ 99")).toBe(99);
    expect(parseAmount("0")).toBeNull();
    expect(parseAmount("12.345")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
  });
  it("percent change", () => {
    expect(percentChange(85, 100)).toBeCloseTo(-15);
    expect(percentChange(10, 0)).toBeNull();
    expect(percentChange(0, 0)).toBe(0);
  });
});

describe("savingsPlan", () => {
  it("computes required daily / weekly / monthly savings", () => {
    const p = savingsPlan(10000, 4000, "2026-12-31", d("2026-12-01"));
    expect(p.remaining).toBe(6000);
    expect(p.percent).toBe(40);
    expect(p.daysLeft).toBe(30);
    expect(p.perDay).toBe(200);
    expect(p.weeksLeft).toBe(5);
    expect(p.perWeek).toBe(1200);
    expect(p.monthsLeft).toBe(1);
    expect(p.perMonth).toBe(6000);
  });
  it("rounds up to the centavo so the plan reaches the target", () => {
    const p = savingsPlan(100, 0, "2026-12-04", d("2026-12-01"));
    expect(p.perDay).toBe(33.34);
    expect((p.perDay ?? 0) * 3).toBeGreaterThanOrEqual(100);
  });
  it("handles reached and overdue goals", () => {
    expect(savingsPlan(100, 150, null).reached).toBe(true);
    expect(savingsPlan(100, 150, null).percent).toBe(100);
    const o = savingsPlan(100, 10, "2026-11-01", d("2026-12-01"));
    expect(o.overdue).toBe(true);
    expect(o.perDay).toBeNull();
  });
});

describe("budget", () => {
  it("classifies status thresholds", () => {
    expect(budgetStatus(69.9)).toBe("healthy");
    expect(budgetStatus(70)).toBe("warning");
    expect(budgetStatus(89.99)).toBe("warning");
    expect(budgetStatus(90)).toBe("critical");
    expect(budgetStatus(99.9)).toBe("critical");
    expect(budgetStatus(100)).toBe("exceeded");
  });
  it("computes a budget line", () => {
    const l = budgetLine(3000, 2250);
    expect(l.remaining).toBe(750);
    expect(l.percent).toBe(75);
    expect(l.status).toBe("warning");
    expect(budgetLine(0, 10).status).toBe("exceeded");
  });
});

describe("calculators", () => {
  it("allocates 50/30/20 and keeps the total exact", () => {
    const a = allocateBudget(20000, 50, 30, 20);
    expect(a).toMatchObject({ needs: 10000, wants: 6000, savings: 4000, valid: true });
    const b = allocateBudget(333.33, 50, 30, 20);
    expect(sumMoney([b.needs, b.wants, b.savings])).toBe(333.33);
    expect(allocateBudget(1000, 50, 30, 30).valid).toBe(false);
  });
  it("estimates compound growth", () => {
    const rows = compoundGrowth(1000, 0, 12, 1);
    expect(rows).toHaveLength(1);
    expect(rows[0].balance).toBeCloseTo(1126.83, 2); // 1000 * 1.01^12
    const noInterest = compoundGrowth(0, 500, 0, 2);
    expect(noInterest[1].balance).toBe(12000);
    expect(noInterest[1].interest).toBe(0);
  });
});

describe("challenges", () => {
  const c = { cadence: "weekly" as const, total_periods: 52, base_amount: 10, amount_mode: "incremental" as const, start_date: "2026-01-05" };
  it("computes amounts", () => {
    expect(periodAmount(c, 3)).toBe(30);
    expect(targetTotal(c)).toBe(13780);
    expect(targetTotal({ ...c, amount_mode: "fixed" })).toBe(520);
  });
  it("computes current period and streaks", () => {
    expect(currentPeriod(c, d("2026-01-05"))).toBe(1);
    expect(currentPeriod(c, d("2026-01-12"))).toBe(2);
    expect(currentPeriod(c, d("2025-12-31"))).toBe(0);
    expect(currentPeriod(c, d("2030-01-01"))).toBe(52);
    const daily = { ...c, cadence: "daily" as const, total_periods: 30, start_date: "2026-12-01" };
    // today is day 6, not yet checked in → streak counts days 3..5
    expect(currentStreak(daily, [{ period_index: 1 }, { period_index: 3 }, { period_index: 4 }, { period_index: 5 }], d("2026-12-06"))).toBe(3);
    expect(currentStreak(daily, [{ period_index: 6 }, { period_index: 5 }], d("2026-12-06"))).toBe(2);
    expect(currentStreak(daily, [{ period_index: 3 }], d("2026-12-06"))).toBe(0);
    expect(bestStreak([{ period_index: 1 }, { period_index: 2 }, { period_index: 5 }, { period_index: 6 }, { period_index: 7 }])).toBe(3);
  });
});

describe("recurrence", () => {
  it("projects monthly bills, clamping month ends", () => {
    expect(occurrencesBetween("2026-01-31", "monthly", null, "2026-01-01", "2026-04-30")).toEqual([
      "2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30",
    ]);
  });
  it("handles weekly, custom and one-time", () => {
    expect(occurrencesBetween("2026-12-01", "weekly", null, "2026-12-05", "2026-12-20")).toEqual(["2026-12-08", "2026-12-15"]);
    expect(occurrencesBetween("2026-12-01", "custom", 10, "2026-12-01", "2026-12-31")).toEqual(["2026-12-01", "2026-12-11", "2026-12-21", "2026-12-31"]);
    expect(occurrencesBetween("2026-12-10", "once", null, "2026-12-01", "2026-12-31")).toEqual(["2026-12-10"]);
  });
  it("repeats every N months from the anchor without drifting (same as the database)", () => {
    const s = { recurrence: "monthly" as const, interval_count: 3, anchor_date: "2027-01-31" };
    expect(upcomingDates("2027-01-31", s, 5)).toEqual(["2027-01-31", "2027-04-30", "2027-07-31", "2027-10-31", "2028-01-31"]);
    expect(upcomingDates("2027-01-31", { recurrence: "monthly", anchor_date: "2027-01-31" }, 4)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
    expect(upcomingDates("2026-12-05", { recurrence: "monthly", interval_count: 2, anchor_date: "2026-12-05" }, 3)).toEqual(["2026-12-05", "2027-02-05", "2027-04-05"]);
  });
  it("handles yearly (incl. Feb 29), every 2 weeks and custom days", () => {
    expect(upcomingDates("2027-01-05", { recurrence: "yearly", anchor_date: "2027-01-05" }, 3)).toEqual(["2027-01-05", "2028-01-05", "2029-01-05"]);
    expect(upcomingDates("2028-02-29", { recurrence: "yearly", anchor_date: "2028-02-29" }, 5)).toEqual(["2028-02-29", "2029-02-28", "2030-02-28", "2031-02-28", "2032-02-29"]);
    expect(nextDueAfter("2026-12-10", { recurrence: "weekly", interval_count: 2 })).toBe("2026-12-24");
    expect(nextDueAfter("2026-12-10", { recurrence: "custom", interval_days: 10 })).toBe("2026-12-20");
    expect(nextDueAfter("2026-12-10", { recurrence: "once" })).toBeNull();
    expect(occurrencesBetween("2027-01-31", "monthly", null, "2027-01-01", "2027-12-31", 400, { count: 6, anchor: "2027-01-31" })).toEqual(["2027-01-31", "2027-07-31"]);
  });
  it("describes schedules in plain words", () => {
    expect(describeSchedule({ recurrence: "yearly", anchor_date: "2027-01-05" }, "2027-01-05")).toBe("Every year on Jan 5");
    expect(describeSchedule({ recurrence: "monthly", interval_count: 3, anchor_date: "2027-01-05" }, "2027-01-05")).toBe("Every 3 months on the 5th");
    expect(describeSchedule({ recurrence: "monthly", interval_count: 2, anchor_date: "2027-01-22" }, "2027-01-22")).toBe("Every 2 months on the 22nd");
    expect(describeSchedule({ recurrence: "monthly", anchor_date: "2027-01-31" }, "2027-02-28")).toBe("Every month on the last day");
    expect(describeSchedule({ recurrence: "weekly", interval_count: 2 }, "2026-12-14")).toBe("Every 2 weeks on Monday");
    expect(describeSchedule({ recurrence: "custom", interval_days: 10 }, "2026-12-14")).toBe("Every 10 days");
    expect(describeSchedule({ recurrence: "once" }, "2026-12-14")).toBe("One-time");
  });
});

describe("installments", () => {
  const plan = { recurrence: "monthly" as const, interval_count: 1, anchor_date: "2027-01-05" };
  it("lists the payments of a 2-month installment and stops", () => {
    expect(upcomingDates("2027-01-05", plan, 2)).toEqual(["2027-01-05", "2027-02-05"]);
    expect(lastDueDate("2027-01-05", plan, 2)).toBe("2027-02-05");
    expect(lastDueDate("2027-01-05", plan, 12)).toBe("2027-12-05");
    expect(occurrencesBetween("2027-01-05", "monthly", null, "2027-01-01", "2027-12-31", 2, { anchor: "2027-01-05" })).toEqual(["2027-01-05", "2027-02-05"]);
  });
  it("counts what is left and names the payment", () => {
    expect(paymentsLeft({ ...plan, payments_total: 2, payments_made: 0 })).toBe(2);
    expect(paymentsLeft({ ...plan, payments_total: 2, payments_made: 1 })).toBe(1);
    expect(paymentsLeft({ ...plan, payments_total: null, payments_made: 5 })).toBeNull();
    expect(paymentsLeft({ recurrence: "once", payments_total: 2, payments_made: 0 })).toBeNull();
    expect(describeInstallment({ ...plan, payments_total: 2, payments_made: 0 })).toBe("Payment 1 of 2");
    expect(describeInstallment({ ...plan, payments_total: 2, payments_made: 1 })).toBe("Last payment (2 of 2)");
    expect(describeInstallment({ ...plan, payments_total: null, payments_made: 1 })).toBeNull();
  });
  it("works out the completion date", () => {
    expect(installmentEnd({ ...plan, due_date: "2027-01-05", payments_total: 3, payments_made: 0 })).toBe("2027-03-05");
    expect(installmentEnd({ ...plan, due_date: "2027-02-05", payments_total: 3, payments_made: 1 })).toBe("2027-03-05");
    expect(installmentEnd({ ...plan, due_date: "2027-03-05", payments_total: 3, payments_made: 2 })).toBe("2027-03-05");
    expect(installmentEnd({ recurrence: "monthly", anchor_date: "2027-01-31", due_date: "2027-01-31", payments_total: 2, payments_made: 0 })).toBe("2027-02-28");
    expect(installmentEnd({ ...plan, due_date: "2027-01-05", payments_total: null, payments_made: 0 })).toBeNull();
  });
});

describe("allowance", () => {
  it("computes remaining allowance and a daily limit", () => {
    const tx = [
      { amount: 1000, type: "income" as const, date: "2026-12-07" },
      { amount: 200, type: "expense" as const, date: "2026-12-07" },
      { amount: 100, type: "expense" as const, date: "2026-12-09" },
    ];
    // week of Mon Dec 7 – Sun Dec 13; today Wed Dec 9 → 5 days left
    const s = allowanceStatus(tx, "week", d("2026-12-09"));
    expect(s.received).toBe(1000);
    expect(s.spent).toBe(300);
    expect(s.remaining).toBe(700);
    expect(s.daysLeft).toBe(5);
    expect(s.dailyLimit).toBe(160); // (1000 - 200) / 5
    expect(s.spentToday).toBe(100);
  });
});

describe("insights", () => {
  it("compares spending like-for-like and finds the top category", () => {
    const insights = generateInsights({
      today: d("2026-12-10"),
      format: (n) => formatMoney(n),
      contributions: [],
      goals: [{ name: "Emergency Fund", target_amount: 1000, current_amount: 850, status: "active" }],
      transactions: [
        { amount: 1000, type: "expense", category: "Food and Dining", date: "2026-11-05" },
        { amount: 5000, type: "expense", category: "Shopping", date: "2026-11-20" }, // outside like-for-like window
        { amount: 850, type: "expense", category: "Food and Dining", date: "2026-12-04" },
      ],
    });
    const ids = insights.map((i) => i.id);
    expect(insights.find((i) => i.id === "spend-change")?.title).toBe("You spent 15% less than last month");
    expect(insights.find((i) => i.id === "top-category")?.title).toBe("Food and Dining is your highest spending category");
    expect(ids).toContain("goal-near");
  });
});

import { toCSV } from "../csv";
describe("csv", () => {
  it("escapes and neutralises formulas", () => {
    const csv = toCSV([{ a: 'He said "hi", ok', b: 12.5, c: "=SUM(A1)" }], [
      { header: "A", value: (r) => r.a },
      { header: "B", value: (r) => r.b },
      { header: "C", value: (r) => r.c },
    ]);
    expect(csv).toBe('﻿A,B,C\r\n"He said ""hi"", ok",12.5,\'=SUM(A1)');
  });
});

import { friendLink, parseFriendCode } from "../friend-code";
describe("friend codes", () => {
  it("round-trips a friend link", () => {
    const link = friendLink("ana.reyes", "https://pipo-nu.vercel.app/");
    expect(link).toBe("https://pipo-nu.vercel.app/friends/add/ana.reyes");
    expect(parseFriendCode(link)).toBe("ana.reyes");
    expect(parseFriendCode("  https://pipo-nu.vercel.app/friends/add/Ana_R/ ")).toBe("ana_r");
    expect(parseFriendCode("@ben.cruz")).toBe("ben.cruz");
  });
  it("rejects anything else", () => {
    expect(parseFriendCode("https://example.com/")).toBeNull();
    expect(parseFriendCode("https://pipo-nu.vercel.app/friends/add/a")).toBeNull();
    expect(parseFriendCode("https://pipo-nu.vercel.app/friends/add/bad%2Fname")).toBeNull();
    expect(parseFriendCode("javascript:alert(1)")).toBeNull();
    expect(parseFriendCode("ben.cruz")).toBeNull();
    expect(parseFriendCode("WIFI:S:home;T:WPA;P:secret;;")).toBeNull();
  });
});

import { formatWidgetSummary, dueText } from "../widgets/summary";
describe("widget summary", () => {
  const raw = {
    name: "Ana",
    today: "2026-12-10",
    hide_amounts: false,
    balance: "9749.50",
    savings_total: 1200,
    income_month: 10000,
    expense_month: "250.50",
    budget_total: "5000.00",
    bills: [
      { name: "Phone", amount: "2500.00", due_date: "2026-12-10", payments_total: 3, payments_made: 1 },
      { name: "Rent", amount: 8000, due_date: "2026-12-08", payments_total: null, payments_made: 4 },
    ],
  };
  it("formats money, budget and bills", () => {
    const s = formatWidgetSummary(raw, "https://pipo-nu.vercel.app/", new Date("2026-12-10T01:00:00Z"));
    expect(s.balance.text).toBe("₱9,749.50");
    expect(s.headline).toEqual({ label: "Left to spend", text: "₱4,749.50" });
    expect(s.budget).toMatchObject({ left: 4749.5, percent_used: 5, over: false });
    expect(s.bills[0]).toMatchObject({ name: "Phone", amount_text: "₱2,500.00", due_short: "Dec 10", due_text: "Due today", installment: "2 of 3", overdue: false });
    expect(s.bills[1]).toMatchObject({ due_text: "2 days overdue", overdue: true, installment: null });
    expect(s.open_url).toBe("https://pipo-nu.vercel.app/dashboard");
  });
  it("hides amounts and falls back to balance without a budget", () => {
    const s = formatWidgetSummary({ ...raw, hide_amounts: true, budget_total: null }, "https://x.app");
    expect(s.headline).toEqual({ label: "Balance", text: "₱ •••" });
    expect(s.balance.value).toBe(0);
    expect(s.bills[0].amount_text).toBe("₱ •••");
    expect(JSON.stringify(s)).not.toContain("9,749");
  });
  it("says over budget", () => {
    const s = formatWidgetSummary({ ...raw, expense_month: 5200 }, "https://x.app");
    expect(s.headline).toEqual({ label: "Over budget by", text: "₱200.00" });
  });
  it("words due dates", () => {
    expect(dueText("2026-12-10", "2026-12-11")).toBe("Due tomorrow");
    expect(dueText("2026-12-10", "2026-12-09")).toBe("1 day overdue");
    expect(dueText("2026-12-31", "2027-01-05")).toBe("Due in 5 days");
  });
});
