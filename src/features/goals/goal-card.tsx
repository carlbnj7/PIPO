"use client";

import Link from "next/link";
import { CalendarClock, CheckCircle2, Plus, UsersRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Amount } from "@/components/finance/amount";
import { useDateFormat } from "@/components/session-provider";
import { AvatarStack } from "@/components/social/person-avatar";
import { goalIcon } from "@/lib/constants";
import { savingsPlan } from "@/lib/finance/goals";
import type { GoalPerson, SavingsGoal } from "@/lib/types";

export function GoalCard({ goal, people, onContribute }: { goal: SavingsGoal; people?: GoalPerson[]; onContribute?: (g: SavingsGoal) => void }) {
  const together = (people ?? []).filter((p) => p.role !== "invited");
  const fmt = useDateFormat();
  const Icon = goalIcon(goal.icon);
  const plan = savingsPlan(goal.target_amount, goal.current_amount, goal.target_date);
  const completed = goal.status === "completed";

  return (
    <Card className="group relative flex flex-col overflow-hidden p-5 transition-shadow hover:shadow-lift">
      <Link href={`/goals/${goal.id}`} className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Open ${goal.name}`} />
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ backgroundColor: `${goal.color}1A`, color: goal.color }}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{goal.name}</p>
          <p className="text-xs text-muted-foreground">
            Target <Amount value={goal.target_amount} />
          </p>
        </div>
        {completed ? (
          <Badge variant="success">
            <CheckCircle2 /> Done
          </Badge>
        ) : goal.status === "archived" ? (
          <Badge variant="secondary">Archived</Badge>
        ) : plan.overdue ? (
          <Badge variant="warning">Past date</Badge>
        ) : null}
      </div>
      {together.length > 1 && (
        <div className="mt-3 flex items-center gap-2">
          <AvatarStack people={together} />
          <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
            <UsersRound className="h-3.5 w-3.5" /> Saving together
          </span>
        </div>
      )}
      <div className="mt-5 flex items-end justify-between gap-2">
        <p className="text-xl font-bold tracking-tight">
          <Amount value={goal.current_amount} />
        </p>
        <p className="text-sm font-semibold" style={{ color: goal.color }}>
          {Math.floor(plan.percent)}%
        </p>
      </div>
      <Progress value={plan.percent} className="mt-2 h-2.5" indicatorStyle={{ backgroundColor: goal.color }} aria-label={`${goal.name} progress`} />
      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        {goal.target_date ? (
          <span className="flex items-center gap-1">
            <CalendarClock className="h-3.5 w-3.5" /> {fmt(goal.target_date)}
          </span>
        ) : (
          <span>No target date</span>
        )}
        {!completed && plan.perDay !== null && (
          <span>
            <Amount value={plan.perDay} />/day
          </span>
        )}
        {!completed && plan.perDay === null && (
          <span>
            <Amount value={plan.remaining} /> to go
          </span>
        )}
      </div>
      {onContribute && goal.status !== "archived" && (
        <Button variant="secondary" size="sm" className="relative z-10 mt-4" onClick={() => onContribute(goal)}>
          <Plus /> Add savings
        </Button>
      )}
    </Card>
  );
}
