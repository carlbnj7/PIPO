"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

const loading = () => <Skeleton className="h-[240px] w-full" />;

// Recharts is heavy; load charts on demand, client-side only.
export const CashflowChart = dynamic(() => import("./cashflow-chart"), { ssr: false, loading });
export const CategoryDonut = dynamic(() => import("./category-donut"), { ssr: false, loading });
export const AreaTrendChart = dynamic(() => import("./area-trend-chart"), { ssr: false, loading });
export const BudgetBars = dynamic(() => import("./budget-bars"), { ssr: false, loading });

export type { CashflowDatum } from "./cashflow-chart";
export type { CategoryDatum } from "./category-donut";
export type { TrendDatum } from "./area-trend-chart";
export type { BudgetDatum } from "./budget-bars";
