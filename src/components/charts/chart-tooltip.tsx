"use client";

import { useMoney } from "@/components/session-provider";

interface Item {
  name?: string | number;
  value?: number | string | (number | string)[];
  color?: string;
  dataKey?: string | number;
  payload?: Record<string, unknown>;
}

/** Shared tooltip: text in text colours, a coloured swatch carries identity; honours privacy mode. */
export function ChartTooltip({ active, payload, label, labelFormatter }: { active?: boolean; payload?: Item[]; label?: string | number; labelFormatter?: (l: string) => string }) {
  const { format } = useMoney();
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[160px] rounded-xl border bg-popover px-3 py-2 text-xs shadow-lift">
      {label !== undefined && <p className="mb-1.5 font-semibold text-foreground">{labelFormatter ? labelFormatter(String(label)) : label}</p>}
      <div className="grid gap-1">
        {payload.map((p) => (
          <div key={String(p.dataKey ?? p.name)} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: p.color }} aria-hidden />
              {p.name}
            </span>
            <span className="tabular font-semibold text-foreground">{format(Number(Array.isArray(p.value) ? p.value[0] : p.value))}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChartLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: i.color }} aria-hidden />
          {i.label}
        </li>
      ))}
    </ul>
  );
}
