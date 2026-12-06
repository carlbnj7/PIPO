"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartColors } from "./chart-colors";
import { ChartTooltip } from "./chart-tooltip";
import { useMoney } from "@/components/session-provider";

export interface TrendDatum {
  label: string;
  fullLabel?: string;
  value: number;
}

/** Single-series area/line (savings growth, spending trend). Title names the series, so no legend. */
export default function AreaTrendChart({ data, name, tone = "savings", height = 240 }: { data: TrendDatum[]; name: string; tone?: "savings" | "expense" | "income"; height?: number }) {
  const c = useChartColors();
  const { axis } = useMoney();
  const color = c[tone];
  const id = `grad-${tone}`;
  return (
    <div style={{ height }} role="img" aria-label={`${name} chart`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.22} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: c.axis, fontSize: 11 }} interval="preserveStartEnd" minTickGap={12} />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: c.axis, fontSize: 11 }} tickFormatter={axis} width={64} />
          <Tooltip
            cursor={{ stroke: c.axis, strokeDasharray: "3 3" }}
            content={<ChartTooltip />}
            labelFormatter={(_l, p) => String((p?.[0]?.payload as TrendDatum | undefined)?.fullLabel ?? _l)}
          />
          <Area type="monotone" dataKey="value" name={name} stroke={color} strokeWidth={2} fill={`url(#${id})`} dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: c.surface }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
