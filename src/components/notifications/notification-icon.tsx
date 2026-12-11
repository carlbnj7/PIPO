import { AlertTriangle, BadgeCheck, Bell, CalendarClock, HandCoins, Handshake, Split, PartyPopper, PiggyBank, Trophy, FileBarChart, OctagonAlert, UserCheck, UserPlus, UsersRound, type LucideIcon } from "lucide-react";
import type { NotificationType } from "@/lib/types";
import { cn } from "@/lib/utils";

const MAP: Record<NotificationType, { icon: LucideIcon; className: string }> = {
  budget_warning: { icon: AlertTriangle, className: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400" },
  budget_exceeded: { icon: OctagonAlert, className: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400" },
  bill_due: { icon: CalendarClock, className: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400" },
  bill_paid_off: { icon: BadgeCheck, className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400" },
  goal_milestone: { icon: PiggyBank, className: "bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-400" },
  goal_completed: { icon: PartyPopper, className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400" },
  challenge_completed: { icon: Trophy, className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400" },
  challenge_milestone: { icon: Trophy, className: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-400" },
  monthly_summary: { icon: FileBarChart, className: "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300" },
  friend_request: { icon: UserPlus, className: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400" },
  friend_accepted: { icon: UserCheck, className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400" },
  goal_invite: { icon: UsersRound, className: "bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-400" },
  goal_activity: { icon: HandCoins, className: "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-400" },
  split_request: { icon: Split, className: "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-400" },
  split_activity: { icon: Handshake, className: "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-400" },
  system: { icon: Bell, className: "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300" },
};

export function NotificationIcon({ type, className }: { type: NotificationType; className?: string }) {
  const { icon: Icon, className: tone } = MAP[type] ?? MAP.system;
  return (
    <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", tone, className)}>
      <Icon className="h-4 w-4" aria-hidden />
    </span>
  );
}
