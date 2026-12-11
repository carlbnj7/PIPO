import { describe, expect, it } from "vitest";
import { attachShares, isSplitDone, splitBalances, splitEvenly, splitProgress } from "./splits";
import type { Split, SplitShare } from "../types";

const split = (id: string, by: string, total: number): Split => ({
  id, created_by: by, title: id, total_amount: total, category: "Food and Dining", date: "2026-12-05", notes: null, settled_at: null, created_at: "2026-12-05T00:00:00Z", updated_at: "2026-12-05T00:00:00Z",
});
let n = 0;
const share = (split_id: string, who: { user_id?: string; guest_name?: string }, amount: number, status: SplitShare["status"] = "unpaid"): SplitShare => ({
  id: `sh${++n}`, split_id, user_id: who.user_id ?? null, guest_name: who.guest_name ?? null, amount, status, paid_at: null, received_at: null, reminded_at: null, created_at: `2026-12-05T00:00:0${n % 10}Z`,
});

describe("splitEvenly", () => {
  it("adds up exactly, extra centavos first", () => {
    expect(splitEvenly(100000, 3)).toEqual([33334, 33333, 33333]);
    expect(splitEvenly(100, 4)).toEqual([25, 25, 25, 25]);
    expect(splitEvenly(5, 3)).toEqual([2, 2, 1]);
    expect(splitEvenly(123457, 7).reduce((a, b) => a + b, 0)).toBe(123457);
    expect(splitEvenly(0, 3)).toEqual([]);
    expect(splitEvenly(100, 0)).toEqual([]);
  });
});

describe("splitBalances", () => {
  const me = "me";
  const splits = attachShares(
    [split("dinner", me, 1000), split("grab", "ben", 300), split("movie", "ana", 600)],
    [
      share("dinner", { user_id: me }, 333.34, "received"),
      share("dinner", { user_id: "ben" }, 333.33, "paid"),
      share("dinner", { guest_name: "Jun" }, 333.33),
      share("grab", { user_id: "ben" }, 150, "received"),
      share("grab", { user_id: me }, 150),
      share("movie", { user_id: "ana" }, 300, "received"),
      share("movie", { user_id: me }, 300, "paid"),
    ],
  );
  const people = [
    { user_id: "ben", full_name: "Ben Cruz", username: "ben", avatar_url: null },
    { user_id: "ana", full_name: "Ana Reyes", username: "ana", avatar_url: null },
  ];
  const b = splitBalances(splits, people, me);

  it("totals what you're owed and what you owe", () => {
    expect(b.owedToMe).toBe(66666);
    expect(b.waitingForMe).toBe(33333);
    expect(b.iOwe).toBe(15000); // the movie share is marked paid, so it's not owed any more
  });

  it("lists each person", () => {
    const ben = b.people.find((p) => p.userId === "ben")!;
    expect(ben).toMatchObject({ name: "Ben Cruz", owesYou: 33333, waiting: 33333, youOwe: 15000 });
    const jun = b.people.find((p) => p.key === "guest:jun")!;
    expect(jun).toMatchObject({ name: "Jun", owesYou: 33333, youOwe: 0, userId: null });
    expect(b.people.some((p) => p.userId === "ana")).toBe(false);
  });

  it("tracks progress and done", () => {
    const dinner = splits.find((s) => s.id === "dinner")!;
    expect(splitProgress(dinner)).toEqual({ owed: 66666, received: 0, open: 2, waiting: 1 });
    expect(isSplitDone(dinner, me)).toBe(false);
    expect(isSplitDone(splits.find((s) => s.id === "movie")!, me)).toBe(false);
    const done = attachShares([split("x", "ana", 100)], [share("x", { user_id: me }, 100, "received")])[0];
    expect(isSplitDone(done, me)).toBe(true);
  });
});
