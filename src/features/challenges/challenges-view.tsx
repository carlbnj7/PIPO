"use client";

import * as React from "react";
import { CalendarDays, CalendarRange, Ban, Sparkles, Flame, PiggyBank, Trophy } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/finance/page-header";
import { EmptyState } from "@/components/finance/empty-state";
import { ErrorState } from "@/components/finance/error-state";
import { Amount } from "@/components/finance/amount";
import { InteractivePipo } from "@/components/pipo/interactive-pipo";
import { ChallengeCard } from "./challenge-card";
import { StartChallengeDialog } from "./start-dialog";
import { BadgeGrid } from "./badges";
import { useActivityCounts, useChallengeProgress, useChallenges, useGoals } from "@/lib/queries/finance";
import { mySavedIn, peopleByGoal, useGoalPeople } from "@/lib/queries/social";
import { useSession } from "@/components/session-provider";
import { CHALLENGE_TEMPLATES, bestStreak, currentStreak, type ChallengeTemplate } from "@/lib/finance/challenges";
import { computeAchievements } from "@/lib/finance/achievements";
import { sumMoney } from "@/lib/money";
import type { ChallengeKind } from "@/lib/types";

const KIND_ICON: Record<ChallengeKind, typeof CalendarDays> = { "30_day": CalendarDays, "52_week": CalendarRange, no_spend: Ban, custom: Sparkles };

export function ChallengesView() {
  const { data: challenges = [], isLoading, error, refetch } = useChallenges();
  const { data: progress = [] } = useChallengeProgress();
  const { userId } = useSession();
  const { data: goals = [] } = useGoals();
  const { data: people } = useGoalPeople();
  const shared = React.useMemo(() => peopleByGoal(people), [people]);
  const { data: counts } = useActivityCounts();
  const [template, setTemplate] = React.useState<ChallengeTemplate | null>(null);

  const byChallenge = React.useMemo(() => {
    const m = new Map<string, typeof progress>();
    for (const p of progress) m.set(p.challenge_id, [...(m.get(p.challenge_id) ?? []), p]);
    return m;
  }, [progress]);

  const running = challenges.filter((c) => c.status === "active" || c.status === "paused");
  const finished = challenges.filter((c) => c.status === "completed" || c.status === "abandoned");
  const totalSaved = sumMoney(progress.map((p) => p.amount));
  const topStreak = Math.max(0, ...running.map((c) => currentStreak(c, byChallenge.get(c.id) ?? [])));
  const best = Math.max(0, ...challenges.map((c) => bestStreak(byChallenge.get(c.id) ?? [])));

  const achievements = computeAchievements({
    transactionCount: counts?.transactions ?? 0,
    goalCount: goals.length,
    completedGoals: goals.filter((g) => g.status === "completed").length,
    // your own savings only (your share of shared goals)
    depositCount: counts?.deposits ?? 0,
    totalSavings: sumMoney(goals.map((g) => mySavedIn(g, shared, userId))),
    challengesStarted: challenges.length,
    challengesCompleted: challenges.filter((c) => c.status === "completed").length,
    bestStreak: best,
    hasBudget: (counts?.budgets ?? 0) > 0,
    billsPaid: counts?.billPayments ?? 0,
  });

  const message =
    running.length === 0
      ? "Challenges are optional, but super fun! Want to try one?"
      : topStreak >= 3
        ? `${topStreak} in a row! You're on fire — keep it going!`
        : "Keep saving! You've got this!";

  return (
    <>
      <PageHeader title="Savings challenges" description="Build the saving habit, one check-in at a time." />

      <div className="mb-6 grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-5">
            <PiggyBank className="h-5 w-5 text-primary" />
            <p className="mt-3 text-sm text-muted-foreground">Saved via challenges</p>
            <p className="text-2xl font-bold">
              <Amount value={totalSaved} />
            </p>
          </Card>
          <Card className="p-5">
            <Flame className="h-5 w-5 text-orange-500" />
            <p className="mt-3 text-sm text-muted-foreground">Current best streak</p>
            <p className="text-2xl font-bold">{topStreak}</p>
          </Card>
          <Card className="p-5">
            <Trophy className="h-5 w-5 text-primary" />
            <p className="mt-3 text-sm text-muted-foreground">Completed</p>
            <p className="text-2xl font-bold">{challenges.filter((c) => c.status === "completed").length}</p>
          </Card>
        </div>
        <Card className="flex items-center justify-center p-4">
          <InteractivePipo mood={topStreak >= 3 ? "excited" : "happy"} message={message} size={100} bubbleSide="right" />
        </Card>
      </div>

      <h2 className="mb-3 text-lg font-semibold">Start a challenge</h2>
      <div className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {CHALLENGE_TEMPLATES.map((t) => {
          const Icon = KIND_ICON[t.kind];
          return (
            <Card key={t.kind} className="flex flex-col p-5">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary">
                <Icon className="h-5 w-5" />
              </span>
              <p className="mt-3 font-semibold">{t.title}</p>
              <p className="mt-1 flex-1 text-sm text-muted-foreground">{t.description}</p>
              <Button variant="secondary" className="mt-4" onClick={() => setTemplate(t)}>
                Start
              </Button>
            </Card>
          );
        })}
      </div>

      <Tabs defaultValue="active">
        <TabsList>
          <TabsTrigger value="active">In progress ({running.length})</TabsTrigger>
          <TabsTrigger value="done">Finished ({finished.length})</TabsTrigger>
          <TabsTrigger value="badges">Badges</TabsTrigger>
        </TabsList>
        <TabsContent value="active">
          {isLoading ? (
            <div className="grid gap-4 md:grid-cols-2">
              <Skeleton className="h-80 rounded-2xl" />
              <Skeleton className="h-80 rounded-2xl" />
            </div>
          ) : error ? (
            <ErrorState error={error} onRetry={() => refetch()} />
          ) : running.length === 0 ? (
            <Card>
              <EmptyState title="No challenges in progress" description="Pick one above. Challenges are never mandatory — just a fun way to build momentum." />
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {running.map((c) => (
                <ChallengeCard key={c.id} challenge={c} progress={byChallenge.get(c.id) ?? []} goal={goals.find((g) => g.id === c.goal_id)} />
              ))}
            </div>
          )}
        </TabsContent>
        <TabsContent value="done">
          {finished.length === 0 ? (
            <Card>
              <EmptyState compact mood="calm" title="No finished challenges yet" description="Completed challenges show up here with their stats." />
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {finished.map((c) => (
                <ChallengeCard key={c.id} challenge={c} progress={byChallenge.get(c.id) ?? []} goal={goals.find((g) => g.id === c.goal_id)} />
              ))}
            </div>
          )}
        </TabsContent>
        <TabsContent value="badges">
          <BadgeGrid achievements={achievements} />
        </TabsContent>
      </Tabs>

      <StartChallengeDialog template={template} onOpenChange={(o) => !o && setTemplate(null)} />
    </>
  );
}
