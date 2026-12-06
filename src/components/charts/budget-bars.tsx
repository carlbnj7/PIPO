"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartColors } from "./chart-colors";
import { ChartLegend, ChartTooltip } from "./chart-tooltip";
import { useMoney } from "@/components/session-provider";

export interface BudgetDatum {
  category: string;
  limit: number;
  spent: number;
}

/** Planned vs actual per category (horizontal grouped bars). */
export default function BudgetBars({ data }: { data: BudgetDatum[] }) {
  const c = useChartColors();
  const { axis } = useMoney();
  const height = Math.max(160, data.length * 46 + 30);
  return (
    <div>
      <ChartLegend items={[{ label: "Budget", color: c.budget }, { label: "Spent", color: c.expense }]} />
      <div style={{ height }} className="mt-3" role="img" aria-label="Budget versus actual spending by category">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" barGap={2} barCategoryGap="24%" margin={{ top: 0, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid horizontal={false} stroke={c.grid} />
            <XAxis type="number" tickLine={false} axisLine={false} tick={{ fill: c.axis, fontSize: 11 }} tickFormatter={axis} />
            <YAxis type="category" dataKey="category" tickLine={false} axisLine={false} tick={{ fill: c.axis, fontSize: 11 }} width={110} />
            <Tooltip cursor={{ fill: c.grid, opacity: 0.5 }} content={<ChartTooltip />} />
            <Bar dataKey="limit" name="Budget" fill={c.budget} radius={[0, 4, 4, 0]} maxBarSize={14} />
            <Bar dataKey="spent" name="Spent" fill={c.expense} radius={[0, 4, 4, 0]} maxBarSize={14} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
