"use client";

import Link from "next/link";
import { Info, Lightbulb, TrendingDown, TrendingUp } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Insight } from "@/lib/finance/insights";
import { cn } from "@/lib/utils";

export function InsightList({ insights, limit }: { insights: Insight[]; limit?: number }) {
  return (
    <ul className="grid gap-2">
      {insights.slice(0, limit).map((i) => {
        const Icon = i.tone === "positive" ? TrendingUp : i.tone === "attention" ? TrendingDown : Lightbulb;
        return (
          <li key={i.id} className="flex gap-3 rounded-2xl border p-3">
            <span
              className={cn(
                "grid h-9 w-9 shrink-0 place-items-center rounded-xl",
                i.tone === "positive" && "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
                i.tone === "attention" && "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
                i.tone === "neutral" && "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400",
              )}
            >
              <Icon className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-snug">{i.title}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{i.detail}</p>
            </div>
            <Tooltip>
              <TooltipTrigger className="h-fit rounded-md p-1 text-muted-foreground hover:text-foreground" aria-label={`How this is calculated: ${i.how}`}>
                <Info className="h-3.5 w-3.5" />
              </TooltipTrigger>
              <TooltipContent side="left">{i.how}</TooltipContent>
            </Tooltip>
          </li>
        );
      })}
    </ul>
  );
}

export function InsightsCard({ insights, loading }: { insights: Insight[]; loading?: boolean }) {
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between space-y-0">
        <div>
          <CardTitle>Smart insights</CardTitle>
          <CardDescription>Calculated from your own records</CardDescription>
        </div>
        <Link href="/reports" className="text-sm font-semibold text-primary hover:underline">
          Reports
        </Link>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="grid gap-2">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        ) : (
          <InsightList insights={insights} limit={3} />
        )}
      </CardContent>
    </Card>
  );
}
