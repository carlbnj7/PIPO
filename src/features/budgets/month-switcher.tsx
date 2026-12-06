"use client";

import { addMonths, format, parseISO, startOfMonth } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toISODate } from "@/lib/dates";

export function MonthSwitcher({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const d = parseISO(month);
  const isCurrent = month === toISODate(startOfMonth(new Date()));
  return (
    <div className="flex items-center gap-1 rounded-xl border bg-card p-1 shadow-sm">
      <Button variant="ghost" size="icon-sm" onClick={() => onChange(toISODate(addMonths(d, -1)))} aria-label="Previous month">
        <ChevronLeft />
      </Button>
      <span className="min-w-[120px] text-center text-sm font-semibold" aria-live="polite">
        {format(d, "MMMM yyyy")}
      </span>
      <Button variant="ghost" size="icon-sm" onClick={() => onChange(toISODate(addMonths(d, 1)))} aria-label="Next month">
        <ChevronRight />
      </Button>
      {!isCurrent && (
        <Button variant="ghost" size="sm" onClick={() => onChange(toISODate(startOfMonth(new Date())))}>
          Today
        </Button>
      )}
    </div>
  );
}
