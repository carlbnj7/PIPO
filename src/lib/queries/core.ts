"use client";

import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";

export const supabase = () => createClient();

/** Throws Supabase errors so React Query surfaces them. */
export function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

/**
 * Any financial change can affect balances, charts, budgets, goals,
 * notifications and insights — refresh everything except profile/prefs.
 */
export function invalidateFinance(qc: QueryClient) {
  return qc.invalidateQueries({ predicate: (q) => !["profile", "prefs"].includes(String(q.queryKey[0])) });
}

export function useInvalidateFinance() {
  const qc = useQueryClient();
  return () => invalidateFinance(qc);
}
