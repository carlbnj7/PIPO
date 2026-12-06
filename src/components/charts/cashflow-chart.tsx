"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartColors } from "./chart-colors";
import { ChartLegend, ChartTooltip } from "./chart-tooltip";
import { useMoney } from "@/components/session-provider";

export interface CashflowDatum {
  label: string;
  fullLabel: string;
  income: number;
  expense: number;
}

/** Grouped bars: income vs expenses per bucket. One y-axis, shared scale. */
export default function CashflowChart({ data, height = 280 }: { data: CashflowDatum[]; height?: number }) {
  const c = useChartColors();
  const { axis } = useMoney();
  const many = data.length > 16;
  return (
    <div>
      <ChartLegend items={[{ label: "Income", color: c.income }, { label: "Expenses", color: c.expense }]} />
      <div style={{ height }} className="mt-3" role="img" aria-label="Income versus expenses chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={2} barCategoryGap={many ? "18%" : "28%"} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={c.grid} strokeDasharray="0" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: c.axis, fontSize: 11 }} interval="preserveStartEnd" minTickGap={12} />
            <YAxis tickLine={false} axisLine={false} tick={{ fill: c.axis, fontSize: 11 }} tickFormatter={axis} width={64} />
            <Tooltip
              cursor={{ fill: c.grid, opacity: 0.5 }}
              content={<ChartTooltip />}
              labelFormatter={(_l, p) => String((p?.[0]?.payload as CashflowDatum | undefined)?.fullLabel ?? _l)}
            />
            <Bar dataKey="income" name="Income" fill={c.income} radius={[4, 4, 0, 0]} maxBarSize={22} />
            <Bar dataKey="expense" name="Expenses" fill={c.expense} radius={[4, 4, 0, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
