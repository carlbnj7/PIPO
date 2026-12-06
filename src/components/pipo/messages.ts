import type { PipoMood } from "./pipo";

export const PIPO_CHEERS = [
  "Every peso counts!",
  "You're getting closer to your goal!",
  "Keep saving! You've got this!",
  "Look at your savings grow!",
  "Small savings, big dreams!",
  "Your future self will thank you!",
  "Oink! Thanks for the visit!",
  "Ipon today, ginhawa tomorrow!",
] as const;

export function randomCheer(exclude?: string): string {
  const pool = PIPO_CHEERS.filter((m) => m !== exclude);
  return pool[Math.floor(Math.random() * pool.length)];
}

export interface PipoContextInput {
  hasData: boolean;
  savingsTotal: number;
  savedThisMonth: number;
  budgetPercent: number | null;
  nearestGoal?: { name: string; percent: number } | null;
  completedGoalRecently?: string | null;
  incomeMonth: number;
  expenseMonth: number;
}

/**
 * Picks PIPO's mood and message from the user's real numbers.
 * Never shames — concerned states are gentle reminders.
 */
export function pipoContext(i: PipoContextInput): { mood: PipoMood; message: string } {
  if (!i.hasData) {
    return { mood: "happy", message: "Hi, I'm PIPO! Add your first income or expense and I'll help you keep track." };
  }
  if (i.completedGoalRecently) {
    return { mood: "excited", message: `Amazing! You've reached your ${i.completedGoalRecently} target!` };
  }
  if (i.budgetPercent !== null && i.budgetPercent >= 100) {
    return { mood: "concerned", message: "We've gone past this month's budget. Let's take it easy on spending for a few days — you can do it." };
  }
  if (i.budgetPercent !== null && i.budgetPercent >= 85) {
    return { mood: "concerned", message: `Heads up: ${Math.round(i.budgetPercent)}% of this month's budget is used. Let's spend mindfully.` };
  }
  if (i.nearestGoal && i.nearestGoal.percent >= 75) {
    return { mood: "excited", message: `You're ${Math.round(i.nearestGoal.percent)}% of the way to ${i.nearestGoal.name}. So close!` };
  }
  if (i.savedThisMonth > 0) {
    return { mood: "happy", message: "Look at your savings grow! Every peso you set aside makes me happier." };
  }
  if (i.savingsTotal <= 0) {
    return { mood: "worried", message: "My tummy's a little empty. Even ₱20 today is a great start!" };
  }
  if (i.incomeMonth > 0 && i.expenseMonth < i.incomeMonth) {
    return { mood: "happy", message: "You're spending less than you earn this month. Keep it up!" };
  }
  return { mood: "calm", message: "Small savings, big dreams. Want to add to a goal today?" };
}
