"use client";

import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { friendlyError } from "@/lib/utils";
import { useInvalidateFinance } from "./core";

/**
 * Wraps a financial write: shows success/error toasts and refreshes every
 * dependent view (dashboard, charts, budgets, notifications…).
 */
export function useFinanceAction<TArgs, TResult = unknown>(
  fn: (args: TArgs) => Promise<TResult>,
  opts: { success?: string | ((r: TResult, a: TArgs) => string | null); onSuccess?: (r: TResult, a: TArgs) => void } = {},
) {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (result, args) => {
      await invalidate();
      const msg = typeof opts.success === "function" ? opts.success(result, args) : opts.success;
      if (msg) toast.success(msg);
      opts.onSuccess?.(result, args);
    },
    onError: (err) => {
      toast.error(friendlyError(err));
    },
  });
}
