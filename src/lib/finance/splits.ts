import { toCents } from "../money";
import type { Split, SplitPerson, SplitShare } from "../types";

/**
 * Split a total (in centavos) into n shares that add up exactly. The extra centavos go to the
 * first shares, so put the person who paid first: ₱1,000 / 3 = 333.34 + 333.33 + 333.33.
 */
export function splitEvenly(totalCents: number, n: number): number[] {
  if (n <= 0 || totalCents <= 0) return [];
  const base = Math.floor(totalCents / n);
  const extra = totalCents - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));
}

export interface SplitWithShares extends Split {
  shares: SplitShare[];
}

export function attachShares(splits: Split[], shares: SplitShare[]): SplitWithShares[] {
  const by = new Map<string, SplitShare[]>();
  for (const s of shares) by.set(s.split_id, [...(by.get(s.split_id) ?? []), s]);
  return splits.map((s) => ({ ...s, shares: (by.get(s.id) ?? []).sort((a, b) => a.created_at.localeCompare(b.created_at)) }));
}

/** Shares other people owe on a split you paid for (yourself left out). */
export function othersShares(split: SplitWithShares) {
  return split.shares.filter((s) => s.user_id !== split.created_by);
}

/** Received so far / total owed by others, in centavos. */
export function splitProgress(split: SplitWithShares) {
  const others = othersShares(split);
  const owed = others.reduce((a, s) => a + toCents(s.amount), 0);
  const received = others.filter((s) => s.status === "received").reduce((a, s) => a + toCents(s.amount), 0);
  return { owed, received, open: others.filter((s) => s.status !== "received").length, waiting: others.filter((s) => s.status === "paid").length };
}

export interface PersonBalance {
  key: string;
  userId: string | null;
  name: string;
  person: SplitPerson | null;
  /** they owe you, in centavos (not yet received) */
  owesYou: number;
  /** of that, they say they've paid and you haven't confirmed */
  waiting: number;
  /** you owe them, in centavos (not yet marked paid) */
  youOwe: number;
}

/**
 * Who owes whom across all your splits. Someone added by name is grouped by that name.
 * "You owe" counts only shares you haven't marked paid yet.
 */
export function splitBalances(splits: SplitWithShares[], people: SplitPerson[], me: string) {
  const byId = new Map(people.map((p) => [p.user_id, p]));
  const map = new Map<string, PersonBalance>();
  const entry = (userId: string | null, guest: string | null) => {
    const key = userId ?? `guest:${(guest ?? "").trim().toLowerCase()}`;
    let e = map.get(key);
    if (!e) {
      const person = userId ? byId.get(userId) ?? null : null;
      e = { key, userId, name: person ? person.full_name || `@${person.username}` : (guest ?? "").trim(), person, owesYou: 0, waiting: 0, youOwe: 0 };
      map.set(key, e);
    }
    return e;
  };
  let owedToMe = 0;
  let waitingForMe = 0;
  let iOwe = 0;
  for (const sp of splits) {
    if (sp.created_by === me) {
      for (const sh of othersShares(sp)) {
        if (sh.status === "received") continue;
        const c = toCents(sh.amount);
        const e = entry(sh.user_id, sh.guest_name);
        e.owesYou += c;
        owedToMe += c;
        if (sh.status === "paid") {
          e.waiting += c;
          waitingForMe += c;
        }
      }
    } else {
      const mine = sp.shares.find((s) => s.user_id === me);
      if (mine && mine.status === "unpaid") {
        const c = toCents(mine.amount);
        entry(sp.created_by, null).youOwe += c;
        iOwe += c;
      }
    }
  }
  const list = [...map.values()].filter((e) => e.owesYou > 0 || e.youOwe > 0).sort((a, b) => b.owesYou + b.youOwe - (a.owesYou + a.youOwe) || a.name.localeCompare(b.name));
  return { owedToMe, waitingForMe, iOwe, people: list };
}

/** Is the split finished from your point of view? */
export function isSplitDone(split: SplitWithShares, me: string): boolean {
  if (split.created_by === me) return othersShares(split).every((s) => s.status === "received");
  const mine = split.shares.find((s) => s.user_id === me);
  return !mine || mine.status === "received";
}
