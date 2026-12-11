import { describe, expect, it } from "vitest";
import { categoryShares, compareToLastMonth, recapHeadline, recapWins } from "./recap";
import type { MonthRecap } from "../types";

const base: MonthRecap = {
  month: "2026-11-01",
  is_complete: true,
  days_counted: 30,
  income: 0,
  expense: 0,
  tx_count: 0,
  expense_count: 0,
  prev_income: 0,
  prev_expense: 0,
  top_categories: [],
  biggest_expense: null,
  biggest_income: null,
  no_spend_days: 30,
  busiest_day: null,
  goal_deposits: 0,
  goal_withdrawals: 0,
  goals_completed: [],
  budget: null,
  bills_paid: 0,
  bills_total: 0,
  bills_on_time: 0,
  subscriptions_paid: 0,
  subscriptions_total: 0,
  split_received: 0,
  split_paid: 0,
  challenge_checkins: 0,
  challenge_saved: 0,
};

const fmt = (v: number | string) => `P${Number(v).toFixed(2)}`;
const SHAMING = /overspen|bad|too much|warning|careful|failed|lost|waste/i;

describe("recapHeadline", () => {
  it("says nothing was logged on an empty month", () => {
    expect(recapHeadline(base, "November", fmt)).toMatchObject({
      mood: "calm",
      title: "Nothing logged in November",
    });
    expect(recapHeadline({ ...base, is_complete: false }, "December", fmt).title).toBe("December is just getting started");
  });

  it("celebrates money kept with the real amount and share", () => {
    const h = recapHeadline({ ...base, income: "20000.00", expense: "15000.50", tx_count: 5 }, "November", fmt);
    expect(h.title).toBe("You kept P4999.50 in November");
    expect(h.body).toContain("25%");
    expect(h.mood).toBe("excited");
  });

  it("describes a month where spending was higher without judging it", () => {
    const h = recapHeadline({ ...base, income: 10000, expense: 12500, tx_count: 4 }, "November", fmt);
    expect(h.mood).toBe("calm");
    expect(h.body).toContain("P2500.00 more than what came in");
    expect(`${h.title} ${h.body}`).not.toMatch(SHAMING);
  });

  it("asks for income when only spending was logged, and says 'so far' for this month", () => {
    const h = recapHeadline({ ...base, expense: 800, tx_count: 2, is_complete: false }, "December", fmt);
    expect(h.title).toBe("You logged P800.00 in spending so far");
  });
});

describe("compareToLastMonth", () => {
  it("uses neutral up/down wording", () => {
    expect(compareToLastMonth(1500, 1000, "October", fmt)).toBe("Up P500.00 from October");
    expect(compareToLastMonth("900.25", "1000", "October", fmt)).toBe("Down P99.75 from October");
    expect(compareToLastMonth(1000, 1000, "October", fmt)).toBe("Same as October");
    expect(compareToLastMonth(1000, 0, "October", fmt)).toBeNull();
  });
});

describe("categoryShares", () => {
  it("adds an 'Everything else' row so shares cover all spending", () => {
    const rows = categoryShares({
      ...base,
      expense: "1000.00",
      top_categories: [
        { category: "Food and Dining", total: "600.00", tx_count: 6 },
        { category: "Transportation", total: "300.00", tx_count: 3 },
      ],
    });
    expect(rows.map((r) => [r.category, r.cents, r.percent])).toEqual([
      ["Food and Dining", 60000, 60],
      ["Transportation", 30000, 30],
      ["Everything else", 10000, 10],
    ]);
    expect(categoryShares(base)).toEqual([]);
  });
});

describe("recapWins", () => {
  it("lists only real wins, from the recap's own numbers", () => {
    const wins = recapWins(
      {
        ...base,
        tx_count: 10,
        no_spend_days: 4,
        goal_deposits: "2500.00",
        goals_completed: ["Laptop"],
        budget: { total: 10000, categories: 3, categories_within: 2 },
        bills_paid: 2,
        bills_on_time: 2,
        challenge_checkins: 1,
        challenge_saved: 50,
        split_paid: 300,
      },
      fmt,
    ).map((w) => w.text);
    expect(wins).toEqual([
      "You reached your Laptop goal",
      "You put P2500.00 into your savings goals",
      "You stayed within budget in 2 of 3 categories",
      "You paid all 2 bills on time",
      "4 days with no spending logged",
      "1 challenge check-in, P50.00 saved",
      "You paid friends back P300.00",
    ]);
    expect(wins.join(" ")).not.toMatch(SHAMING);
  });

  it("has no wins on an empty month (no-spend days don't count when nothing was logged)", () => {
    expect(recapWins(base, fmt)).toEqual([]);
  });
});
