"use client";

import { useQuery } from "@tanstack/react-query";
import { supabase, unwrap } from "./core";
import { attachShares } from "@/lib/finance/splits";
import type { Split, SplitPerson, SplitShare } from "@/lib/types";

/** Every split you paid for or are in, with its shares and the people in it (name, @username, photo). */
export function useSplits() {
  return useQuery({
    queryKey: ["splits"],
    queryFn: async () => {
      const sb = supabase();
      const [splits, shares, people, linked] = await Promise.all([
        sb.from("splits").select("*").order("date", { ascending: false }).order("created_at", { ascending: false }).limit(500),
        sb.from("split_shares").select("*").limit(5000),
        sb.rpc("split_people"),
        // which of your shares already have an expense in your transactions
        sb.from("transactions").select("split_share_id").not("split_share_id", "is", null).limit(5000),
      ]);
      return {
        splits: attachShares(unwrap(splits) as Split[], unwrap(shares) as SplitShare[]),
        people: (unwrap(people) as SplitPerson[]) ?? [],
        withExpense: new Set(((unwrap(linked) as { split_share_id: string }[]) ?? []).map((t) => t.split_share_id)),
      };
    },
  });
}
