import type { Metadata } from "next";
import { IncomeView } from "@/features/income/income-view";

export const metadata: Metadata = { title: "Allowance & Income" };

export default function IncomePage() {
  return <IncomeView />;
}
