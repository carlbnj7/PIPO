"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { useChartColors } from "./chart-colors";
import { ChartTooltip } from "./chart-tooltip";
import { Amount } from "@/components/finance/amount";

export interface CategoryDatum {
  category: string;
  total: number;
}

/** Donut of the top categories; everything past six folds into "Other". Legend doubles as the table view. */
export default function CategoryDonut({ data, height = 220 }: { data: CategoryDatum[]; height?: number }) {
  const c = useChartColors();
  const sorted = [...data].sort((a, b) => b.total - a.total);
  const top = sorted.slice(0, 6);
  const rest = sorted.slice(6).reduce((s, d) => s + d.total, 0);
  const rows = rest > 0 ? [...top, { category: "Other", total: Math.round(rest * 100) / 100 }] : top;
  const total = rows.reduce((s, d) => s + d.total, 0);
  const colorFor = (i: number, name: string) => (name === "Other" && i >= 6 ? c.other : c.series[i] ?? c.other);

  return (
    <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,220px)_1fr]">
      <div style={{ height }} role="img" aria-label="Spending by category">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={rows} dataKey="total" nameKey="category" innerRadius="62%" outerRadius="92%" paddingAngle={rows.length > 1 ? 1.5 : 0} stroke={c.surface} strokeWidth={2} isAnimationActive>
              {rows.map((r, i) => (
                <Cell key={r.category} fill={colorFor(i, r.category)} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip />} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="grid gap-2 text-sm">
        {rows.map((r, i) => (
          <li key={r.category} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: colorFor(i, r.category) }} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-muted-foreground">{r.category}</span>
            <span className="tabular text-xs text-muted-foreground">{total > 0 ? Math.round((r.total / total) * 100) : 0}%</span>
            <Amount value={r.total} className="w-28 text-right font-semibold" />
          </li>
        ))}
      </ul>
    </div>
  );
}
