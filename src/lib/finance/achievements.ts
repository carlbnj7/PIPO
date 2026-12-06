import { Award, Flag, Footprints, Medal, PiggyBank, Receipt, Rocket, Target, Trophy, Wallet, Flame, Crown, type LucideIcon } from "lucide-react";

export interface AchievementInput {
  transactionCount: number;
  goalCount: number;
  completedGoals: number;
  depositCount: number;
  totalSavings: number;
  challengesStarted: number;
  challengesCompleted: number;
  bestStreak: number;
  hasBudget: boolean;
  billsPaid: number;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  unlocked: boolean;
  progress: number; // 0–100
}

export function computeAchievements(i: AchievementInput): Achievement[] {
  const p = (value: number, target: number) => Math.min(100, Math.round((value / target) * 100));
  return [
    { id: "first-step", title: "First Step", description: "Record your first transaction", icon: Footprints, unlocked: i.transactionCount >= 1, progress: p(i.transactionCount, 1) },
    { id: "goal-setter", title: "Goal Setter", description: "Create an Ipon Goal", icon: Flag, unlocked: i.goalCount >= 1, progress: p(i.goalCount, 1) },
    { id: "first-coin", title: "First Coin", description: "Make your first savings deposit", icon: PiggyBank, unlocked: i.depositCount >= 1, progress: p(i.depositCount, 1) },
    { id: "budget-boss", title: "Budget Boss", description: "Set a monthly budget", icon: Wallet, unlocked: i.hasBudget, progress: i.hasBudget ? 100 : 0 },
    { id: "saver-1k", title: "₱1K Saver", description: "Save ₱1,000 across your goals", icon: Medal, unlocked: i.totalSavings >= 1000, progress: p(i.totalSavings, 1000) },
    { id: "saver-10k", title: "₱10K Saver", description: "Save ₱10,000 across your goals", icon: Award, unlocked: i.totalSavings >= 10000, progress: p(i.totalSavings, 10000) },
    { id: "saver-50k", title: "₱50K Club", description: "Save ₱50,000 across your goals", icon: Crown, unlocked: i.totalSavings >= 50000, progress: p(i.totalSavings, 50000) },
    { id: "goal-getter", title: "Goal Getter", description: "Complete an Ipon Goal", icon: Target, unlocked: i.completedGoals >= 1, progress: p(i.completedGoals, 1) },
    { id: "challenger", title: "Challenger", description: "Start a savings challenge", icon: Rocket, unlocked: i.challengesStarted >= 1, progress: p(i.challengesStarted, 1) },
    { id: "streak-7", title: "On Fire", description: "Reach a 7-period challenge streak", icon: Flame, unlocked: i.bestStreak >= 7, progress: p(i.bestStreak, 7) },
    { id: "champion", title: "Challenge Champ", description: "Complete a savings challenge", icon: Trophy, unlocked: i.challengesCompleted >= 1, progress: p(i.challengesCompleted, 1) },
    { id: "bill-master", title: "Bill Master", description: "Pay 5 bills on IPON", icon: Receipt, unlocked: i.billsPaid >= 5, progress: p(i.billsPaid, 5) },
  ];
}
