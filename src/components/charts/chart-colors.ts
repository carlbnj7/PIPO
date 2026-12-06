"use client";

import { useTheme } from "next-themes";

/**
 * Chart palettes validated with the dataviz palette validator (lightness band,
 * chroma, colour-blind ΔE, normal-vision ΔE, contrast) for each surface.
 * Income/expense: green vs orange (not red) so deutan/protan readers can tell them apart.
 */
const LIGHT = {
  income: "#059669",
  expense: "#E8590C",
  budget: "#257de0",
  savings: "#257de0",
  series: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#6a4ce2"],
  other: "#94a3b8",
  grid: "#e2e8f0",
  axis: "#64748b",
  surface: "#ffffff",
};

const DARK = {
  income: "#10B981",
  expense: "#F0661F",
  budget: "#338ced",
  savings: "#338ced",
  series: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#9887ef"],
  other: "#64748b",
  grid: "#1e293b",
  axis: "#94a3b8",
  surface: "#0e1524",
};

export type ChartColors = typeof LIGHT;

export function useChartColors(): ChartColors {
  const { resolvedTheme } = useTheme();
  return resolvedTheme === "dark" ? DARK : LIGHT;
}
