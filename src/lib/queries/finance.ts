"use client";

import { useQuery } from "@tanstack/react-query";
import { supabase, unwrap } from "./core";
import { useSession } from "@/components/session-provider";
import type {
  Bill, BillPayment, Budget, BudgetCategory, CashflowPoint, CategoryTotal, ChallengeProgress, FinancialSummary,
  IncomeSchedule, MonthRecap, SavingsChallenge, SavingsContribution, SavingsFlowPoint, SavingsGoal, Transaction, AppNotification,
} from "@/lib/types";
import { todayISO } from "@/lib/dates";

export function useSummary(month: string) {
  return useQuery({
    queryKey: ["summary", month],
    queryFn: async () => {
      const rows = unwrap(await supabase().rpc("get_financial_summary", { p_month: month })) as FinancialSummary[];
      return rows[0];
    },
  });
}

export function useCashflow(from: string, to: string, bucket: "day" | "week" | "month") {
  return useQuery({
    queryKey: ["cashflow", from, to, bucket],
    queryFn: async () => unwrap(await supabase().rpc("get_cashflow", { p_from: from, p_to: to, p_bucket: bucket })) as CashflowPoint[],
  });
}

export function useCategoryTotals(from: string, to: string, type: "income" | "expense" = "expense") {
  return useQuery({
    queryKey: ["category-totals", from, to, type],
    queryFn: async () => unwrap(await supabase().rpc("get_category_totals", { p_from: from, p_to: to, p_type: type })) as CategoryTotal[],
  });
}

export function useSavingsFlow(from: string, to: string) {
  return useQuery({
    queryKey: ["savings-flow", from, to],
    queryFn: async () => unwrap(await supabase().rpc("get_savings_flow", { p_from: from, p_to: to })) as SavingsFlowPoint[],
  });
}

export interface TransactionFilters {
  search?: string;
  type?: "all" | "income" | "expense";
  category?: string;
  from?: string;
  to?: string;
  sort?: "date_desc" | "date_asc" | "amount_desc" | "amount_asc";
  limit?: number;
}

export function useTransactions(filters: TransactionFilters = {}) {
  return useQuery({
    queryKey: ["transactions", filters],
    queryFn: async () => {
      let q = supabase().from("transactions").select("*");
      if (filters.type && filters.type !== "all") q = q.eq("type", filters.type);
      if (filters.category && filters.category !== "all") q = q.eq("category", filters.category);
      if (filters.from) q = q.gte("date", filters.from);
      if (filters.to) q = q.lte("date", filters.to);
      if (filters.search?.trim()) {
        const term = filters.search.trim().replace(/[%,()]/g, " ");
        q = q.or(`title.ilike.%${term}%,notes.ilike.%${term}%,category.ilike.%${term}%`);
      }
      const sort = filters.sort ?? "date_desc";
      if (sort.startsWith("date")) {
        q = q.order("date", { ascending: sort === "date_asc" }).order("created_at", { ascending: sort === "date_asc" });
      } else {
        q = q.order("amount", { ascending: sort === "amount_asc" }).order("date", { ascending: false });
      }
      q = q.limit(filters.limit ?? 1000);
      return unwrap(await q) as Transaction[];
    },
  });
}

export function useGoals() {
  return useQuery({
    queryKey: ["goals"],
    queryFn: async () =>
      unwrap(await supabase().from("savings_goals").select("*").order("status").order("created_at", { ascending: false })) as SavingsGoal[],
  });
}

export function useGoal(id: string) {
  return useQuery({
    queryKey: ["goal", id],
    queryFn: async () => unwrap(await supabase().from("savings_goals").select("*").eq("id", id).maybeSingle()) as SavingsGoal | null,
  });
}

/**
 * One goal's history (everyone's entries for a shared goal), or, without goalId, only
 * your own contributions across goals: friends' money never enters your reports.
 */
export function useContributions(goalId?: string, from?: string) {
  const { userId } = useSession();
  return useQuery({
    queryKey: ["contributions", goalId ?? "all", from ?? ""],
    queryFn: async () => {
      let q = supabase().from("savings_contributions").select("*");
      if (goalId) q = q.eq("goal_id", goalId);
      else q = q.eq("user_id", userId);
      if (from) q = q.gte("date", from);
      return unwrap(await q.order("date", { ascending: false }).order("created_at", { ascending: false }).limit(2000)) as SavingsContribution[];
    },
  });
}

export interface BudgetWithCategories {
  budget: Budget | null;
  categories: BudgetCategory[];
}

export function useBudget(month: string) {
  return useQuery({
    queryKey: ["budget", month],
    queryFn: async (): Promise<BudgetWithCategories> => {
      const budget = unwrap(await supabase().from("budgets").select("*").eq("month", month).maybeSingle()) as Budget | null;
      if (!budget) return { budget: null, categories: [] };
      const categories = unwrap(
        await supabase().from("budget_categories").select("*").eq("budget_id", budget.id).order("category"),
      ) as BudgetCategory[];
      return { budget, categories };
    },
  });
}

export function useLatestBudgetBefore(month: string, enabled: boolean) {
  return useQuery({
    queryKey: ["budget-before", month],
    enabled,
    queryFn: async (): Promise<BudgetWithCategories> => {
      const budget = unwrap(
        await supabase().from("budgets").select("*").lt("month", month).order("month", { ascending: false }).limit(1).maybeSingle(),
      ) as Budget | null;
      if (!budget) return { budget: null, categories: [] };
      const categories = unwrap(await supabase().from("budget_categories").select("*").eq("budget_id", budget.id)) as BudgetCategory[];
      return { budget, categories };
    },
  });
}

export function useBills() {
  return useQuery({
    queryKey: ["bills"],
    queryFn: async () => unwrap(await supabase().from("bills").select("*").order("is_active", { ascending: false }).order("due_date")) as Bill[],
  });
}

export function useBillPayments(billId?: string) {
  return useQuery({
    queryKey: ["bill-payments", billId ?? "all"],
    queryFn: async () => {
      let q = supabase().from("bill_payments").select("*");
      if (billId) q = q.eq("bill_id", billId);
      return unwrap(await q.order("paid_on", { ascending: false }).order("created_at", { ascending: false }).limit(500)) as BillPayment[];
    },
  });
}

export function useIncomeSchedules() {
  return useQuery({
    queryKey: ["income-schedules"],
    queryFn: async () =>
      unwrap(await supabase().from("income_schedules").select("*").order("is_active", { ascending: false }).order("next_date")) as IncomeSchedule[],
  });
}

export function useChallenges() {
  return useQuery({
    queryKey: ["challenges"],
    queryFn: async () => unwrap(await supabase().from("savings_challenges").select("*").order("created_at", { ascending: false })) as SavingsChallenge[],
  });
}

export function useChallengeProgress() {
  return useQuery({
    queryKey: ["challenge-progress"],
    queryFn: async () => unwrap(await supabase().from("challenge_progress").select("*").order("period_index")) as ChallengeProgress[],
  });
}

export function useNotifications() {
  return useQuery({
    queryKey: ["notifications"],
    queryFn: async () =>
      unwrap(await supabase().from("notifications").select("*").order("created_at", { ascending: false }).limit(100)) as AppNotification[],
    refetchInterval: 120_000,
  });
}

export function useActivityCounts() {
  const { userId } = useSession();
  return useQuery({
    queryKey: ["activity-counts"],
    queryFn: async () => {
      const sb = supabase();
      const [tx, deposits, budgets, payments] = await Promise.all([
        sb.from("transactions").select("id", { count: "exact", head: true }),
        sb.from("savings_contributions").select("id", { count: "exact", head: true }).eq("kind", "deposit").eq("user_id", userId),
        sb.from("budgets").select("id", { count: "exact", head: true }),
        sb.from("bill_payments").select("id", { count: "exact", head: true }),
      ]);
      for (const r of [tx, deposits, budgets, payments]) if (r.error) throw new Error(r.error.message);
      return { transactions: tx.count ?? 0, deposits: deposits.count ?? 0, budgets: budgets.count ?? 0, billPayments: payments.count ?? 0 };
    },
  });
}

/** Numbers for the monthly recap (your own data only). */
export function useMonthRecap(month: string) {
  return useQuery({
    queryKey: ["recap", month],
    queryFn: async () => unwrap(await supabase().rpc("get_month_recap", { p_month: month, p_today: todayISO() })) as MonthRecap,
  });
}

/** The month of your first transaction, so the recap knows how far back to go. */
export function useFirstActivityMonth() {
  return useQuery({
    queryKey: ["first-activity"],
    queryFn: async () => {
      const rows = unwrap(await supabase().from("transactions").select("date").order("date", { ascending: true }).limit(1)) as { date: string }[];
      return rows[0] ? `${rows[0].date.slice(0, 7)}-01` : null;
    },
  });
}
