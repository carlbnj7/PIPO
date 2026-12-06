import type { Metadata } from "next";
import { CalculatorView } from "@/features/calculator/calculator-view";

export const metadata: Metadata = { title: "Calculators" };

export default function CalculatorPage() {
  return <CalculatorView />;
}
