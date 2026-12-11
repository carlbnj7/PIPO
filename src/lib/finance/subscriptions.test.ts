import { describe, expect, it } from "vitest";
import { chargesPerYear, guessIcon, monthlyCostCents, perLabel, renewsLabel, subscriptionTotals, yearlyCostCents } from "./subscriptions";

describe("subscription costs", () => {
  it("counts charges per year", () => {
    expect(chargesPerYear({ recurrence: "monthly" })).toBe(12);
    expect(chargesPerYear({ recurrence: "monthly", interval_count: 3 })).toBe(4);
    expect(chargesPerYear({ recurrence: "weekly" })).toBe(52);
    expect(chargesPerYear({ recurrence: "yearly" })).toBe(1);
    expect(chargesPerYear({ recurrence: "custom", interval_days: 30 })).toBeCloseTo(12.1667, 3);
    expect(chargesPerYear({ recurrence: "once" })).toBe(0);
  });

  it("works out monthly and yearly costs in centavos", () => {
    expect(monthlyCostCents({ recurrence: "monthly", amount: 549 })).toBe(54900);
    expect(yearlyCostCents({ recurrence: "monthly", amount: 549 })).toBe(658800);
    expect(monthlyCostCents({ recurrence: "yearly", amount: "1200.00" })).toBe(10000);
    expect(monthlyCostCents({ recurrence: "weekly", amount: 100 })).toBe(43333); // ₱100 load every week ≈ ₱433.33 a month
    expect(monthlyCostCents({ recurrence: "monthly", interval_count: 6, amount: 1500 })).toBe(25000);
  });

  it("totals only running subscriptions", () => {
    const t = subscriptionTotals([
      { amount: 549, recurrence: "monthly", interval_count: 1, interval_days: null, is_active: true },
      { amount: 1200, recurrence: "yearly", interval_count: 1, interval_days: null, is_active: true },
      { amount: 999, recurrence: "monthly", interval_count: 1, interval_days: null, is_active: false },
    ]);
    expect(t.count).toBe(2);
    expect(t.yearlyCents).toBe(658800 + 120000);
    expect(t.monthlyCents).toBe(64900);
  });

  it("labels renewals and periods", () => {
    const now = new Date(2026, 11, 11);
    expect(renewsLabel("2026-12-11", now)).toBe("Renews today");
    expect(renewsLabel("2026-12-12", now)).toBe("Renews tomorrow");
    expect(renewsLabel("2026-12-16", now)).toBe("Renews in 5 days");
    expect(renewsLabel("2026-12-09", now)).toBe("2 days overdue");
    expect(perLabel({ recurrence: "monthly" })).toBe("a month");
    expect(perLabel({ recurrence: "monthly", interval_count: 3 })).toBe("every 3 months");
    expect(perLabel({ recurrence: "custom", interval_days: 30 })).toBe("every 30 days");
  });

  it("guesses icons from names", () => {
    expect(guessIcon("Netflix")).toBe("tv");
    expect(guessIcon("Spotify Family")).toBe("music");
    expect(guessIcon("Globe load")).toBe("phone");
    expect(guessIcon("PLDT Fiber")).toBe("wifi");
    expect(guessIcon("Something else")).toBe("app");
  });
});
