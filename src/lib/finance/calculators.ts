import { fromCents, toCents } from "../money";

export interface Allocation {
  needs: number;
  wants: number;
  savings: number;
  valid: boolean;
  totalPercent: number;
}

/** Customisable 50/30/20 guide. Percentages must add up to 100. */
export function allocateBudget(income: number, needsPct: number, wantsPct: number, savingsPct: number): Allocation {
  const totalPercent = needsPct + wantsPct + savingsPct;
  const incomeC = toCents(income);
  const needsC = Math.round((incomeC * needsPct) / 100);
  const wantsC = Math.round((incomeC * wantsPct) / 100);
  // savings takes the rounding remainder so the three parts always sum to income
  const savingsC = totalPercent === 100 ? incomeC - needsC - wantsC : Math.round((incomeC * savingsPct) / 100);
  return {
    needs: fromCents(needsC),
    wants: fromCents(wantsC),
    savings: fromCents(savingsC),
    valid: Math.abs(totalPercent - 100) < 1e-9,
    totalPercent,
  };
}

export interface CompoundRow {
  year: number;
  contributed: number;
  interest: number;
  balance: number;
}

/**
 * Estimated growth with monthly compounding and end-of-month contributions.
 * This is an ESTIMATE — real returns vary and are not guaranteed.
 */
export function compoundGrowth(initial: number, monthlyContribution: number, annualRatePct: number, years: number): CompoundRow[] {
  const rows: CompoundRow[] = [];
  const r = annualRatePct / 100 / 12;
  let balance = initial;
  let contributed = initial;
  const months = Math.max(0, Math.round(years * 12));
  for (let m = 1; m <= months; m++) {
    balance = balance * (1 + r) + monthlyContribution;
    contributed += monthlyContribution;
    if (m % 12 === 0 || m === months) {
      rows.push({
        year: Math.ceil(m / 12),
        contributed: Math.round(contributed * 100) / 100,
        interest: Math.round((balance - contributed) * 100) / 100,
        balance: Math.round(balance * 100) / 100,
      });
    }
  }
  return rows;
}
