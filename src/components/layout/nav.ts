import {
  LayoutDashboard, ArrowLeftRight, PiggyBank, Wallet, Trophy, HandCoins, Receipt, CalendarDays, BarChart3,
  Calculator, Bell, Settings, UsersRound, Split, Repeat, CalendarHeart, type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_MAIN: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/goals", label: "Ipon Goals", icon: PiggyBank },
  { href: "/friends", label: "Friends", icon: UsersRound },
  { href: "/hatian", label: "Hatian (Split bills)", icon: Split },
  { href: "/budgets", label: "Budgets", icon: Wallet },
  { href: "/challenges", label: "Challenges", icon: Trophy },
  { href: "/income", label: "Allowance & Income", icon: HandCoins },
  { href: "/bills", label: "Bills", icon: Receipt },
  { href: "/subscriptions", label: "Subscriptions", icon: Repeat },
];

export const NAV_TOOLS: NavItem[] = [
  { href: "/calendar", label: "Money Calendar", icon: CalendarDays },
  { href: "/recap", label: "Monthly Recap", icon: CalendarHeart },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/calculator", label: "Calculators", icon: Calculator },
];

export const NAV_ACCOUNT: NavItem[] = [
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
