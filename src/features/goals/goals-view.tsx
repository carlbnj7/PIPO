"use client";

import * as React from "react";
import { Plus, Target, PiggyBank, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/finance/page-header";
import { EmptyState } from "@/components/finance/empty-state";
import { ErrorState } from "@/components/finance/error-state";
import { Amount } from "@/components/finance/amount";
import { InteractivePipo } from "@/components/pipo/interactive-pipo";
import { GoalCard } from "./goal-card";
import { GoalDialog } from "./goal-dialog";
import { ContributionDialog } from "./contribution-dialog";
import { GoalInvites } from "./goal-invites";
import { useGoals } from "@/lib/queries/finance";
import { mySavedIn, peopleByGoal, useGoalPeople } from "@/lib/queries/social";
import { useSession } from "@/components/session-provider";
import { sumMoney, percentOf } from "@/lib/money";
import type { SavingsGoal } from "@/lib/types";

export function GoalsView() {
  const { userId } = useSession();
  const { data: goals = [], isLoading, error, refetch } = useGoals();
  const { data: people } = useGoalPeople();
  const shared = React.useMemo(() => peopleByGoal(people), [people]);
  const [tab, setTab] = React.useState<"active" | "completed" | "archived">("active");
  const [creating, setCreating] = React.useState(false);
  const [contributeTo, setContributeTo] = React.useState<SavingsGoal | null>(null);

  const list = goals.filter((g) => g.status === tab);
  const active = goals.filter((g) => g.status === "active");
  // Only your own money: your share of shared goals, never friends' deposits.
  const totalSaved = sumMoney(goals.map((g) => mySavedIn(g, shared, userId)));
  const activeTarget = sumMoney(active.map((g) => g.target_amount));
  const activeSaved = sumMoney(active.map((g) => g.current_amount));
  const overall = percentOf(activeSaved, activeTarget);

  const pipoMessage =
    goals.length === 0
      ? "What are we saving for? Create your first goal!"
      : overall >= 75
        ? "You're getting closer to your goals! So exciting!"
        : activeSaved > 0
          ? "Look at your savings grow! Tap me for a boost."
          : "Small savings, big dreams. Let's add the first coin!";

  return (
    <>
      <PageHeader
        title="Ipon Goals"
        description="Save for the things that matter to you, alone or with friends."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> New goal
          </Button>
        }
      />

      <GoalInvites />

      <div className="mb-6 grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-5">
            <PiggyBank className="h-5 w-5 text-primary" />
            <p className="mt-3 text-sm text-muted-foreground">You&apos;ve saved</p>
            <p className="text-2xl font-bold tracking-tight">{isLoading ? <Skeleton className="h-7 w-28" /> : <Amount value={totalSaved} />}</p>
          </Card>
          <Card className="p-5">
            <Target className="h-5 w-5 text-primary" />
            <p className="mt-3 text-sm text-muted-foreground">Active goals progress</p>
            <p className="text-2xl font-bold tracking-tight">{isLoading ? <Skeleton className="h-7 w-16" /> : `${Math.floor(Math.min(overall, 100))}%`}</p>
          </Card>
          <Card className="p-5">
            <Trophy className="h-5 w-5 text-primary" />
            <p className="mt-3 text-sm text-muted-foreground">Goals completed</p>
            <p className="text-2xl font-bold tracking-tight">{isLoading ? <Skeleton className="h-7 w-10" /> : goals.filter((g) => g.status === "completed").length}</p>
          </Card>
        </div>
        <Card className="flex items-center justify-center p-4">
          <InteractivePipo mood={overall >= 75 ? "excited" : "happy"} message={pipoMessage} size={110} holdingCoin bubbleSide="right" />
        </Card>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="mb-4">
        <TabsList>
          <TabsTrigger value="active">Active ({active.length})</TabsTrigger>
          <TabsTrigger value="completed">Completed ({goals.filter((g) => g.status === "completed").length})</TabsTrigger>
          <TabsTrigger value="archived">Archived</TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-56 rounded-2xl" />
          ))}
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : list.length === 0 ? (
        <Card>
          {tab === "active" ? (
            <EmptyState
              title={goals.length === 0 ? "No goals yet" : "No active goals"}
              description="A new phone, an emergency fund, a trip home — give your ipon a purpose."
              action={
                <Button onClick={() => setCreating(true)}>
                  <Plus /> Create a goal
                </Button>
              }
            />
          ) : (
            <EmptyState compact mood="calm" title={tab === "completed" ? "No completed goals yet" : "No archived goals"} description={tab === "completed" ? "Your finished goals will be celebrated here." : "Archive goals you want to keep but not track."} />
          )}
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((g) => (
            <GoalCard key={g.id} goal={g} people={shared.get(g.id)} onContribute={setContributeTo} />
          ))}
        </div>
      )}

      <GoalDialog open={creating} onOpenChange={setCreating} />
      <ContributionDialog goal={contributeTo} mode="deposit" onOpenChange={(o) => !o && setContributeTo(null)} />
    </>
  );
}
