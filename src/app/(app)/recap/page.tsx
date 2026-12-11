import type { Metadata } from "next";
import { RecapView } from "@/features/recap/recap-view";

export const metadata: Metadata = { title: "Monthly Recap" };

export default async function RecapPage({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  const { month } = await searchParams;
  // Only a real YYYY-MM is used; anything else falls back to the default month.
  const valid = typeof month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? `${month}-01` : null;
  return <RecapView initialMonth={valid} />;
}
