"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format as fmtD, parseISO } from "date-fns";
import { Archive, ArchiveRestore, ArrowLeft, CalendarClock, LogOut, Minus, MoreHorizontal, Pencil, Plus, Trash2, Trophy, UserMinus, UserPlus, UsersRound, X } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Amount } from "@/components/finance/amount";
import { EmptyState } from "@/components/finance/empty-state";
import { ErrorState } from "@/components/finance/error-state";
import { ConfirmDialog } from "@/components/finance/confirm-dialog";
import { ProgressRing } from "@/components/finance/progress-ring";
import { InteractivePipo } from "@/components/pipo/interactive-pipo";
import { AreaTrendChart } from "@/components/charts";
import { useDateFormat, useSession } from "@/components/session-provider";
import { AvatarStack, PersonAvatar } from "@/components/social/person-avatar";
import { GoalDialog } from "./goal-dialog";
import { ContributionDialog } from "./contribution-dialog";
import { InviteDialog } from "./invite-dialog";
import { useContributions, useGoal } from "@/lib/queries/finance";
import { useGoalPeople } from "@/lib/queries/social";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import { goalIcon } from "@/lib/constants";
import { savingsPlan } from "@/lib/finance/goals";
import { fromCents, percentOf, toCents } from "@/lib/money";
import type { GoalPerson, SavingsContribution } from "@/lib/types";

export function GoalDetail({ id }: { id: string }) {
  const router = useRouter();
  const fmt = useDateFormat();
  const { userId } = useSession();
  const { data: goal, isLoading, error, refetch } = useGoal(id);
  const { data: contributions = [] } = useContributions(id);
  const { data: people = [] } = useGoalPeople(id);
  const [inviting, setInviting] = React.useState(false);
  const [leaving, setLeaving] = React.useState(false);
  const [removeP, setRemoveP] = React.useState<GoalPerson | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [mode, setMode] = React.useState<"deposit" | "withdrawal" | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [removeC, setRemoveC] = React.useState<SavingsContribution | null>(null);

  const archive = useFinanceAction(
    async (status: "archived" | "active") => unwrap(await supabase().from("savings_goals").update({ status }).eq("id", id)),
    { success: (_r, s) => (s === "archived" ? "Goal archived" : "Goal restored") },
  );
  const del = useFinanceAction(async () => unwrap(await supabase().from("savings_goals").delete().eq("id", id)), {
    success: "Goal deleted",
    onSuccess: () => router.replace("/goals"),
  });
  const leave = useFinanceAction(async () => unwrap(await supabase().rpc("leave_goal", { p_goal_id: id })), {
    success: "You left the goal. Your savings are back in your balance.",
    onSuccess: () => router.replace("/goals"),
  });
  const removePerson = useFinanceAction(
    async (p: GoalPerson) => unwrap(await supabase().rpc("remove_goal_member", { p_goal_id: id, p_user_id: p.user_id })),
    { success: (_r, p) => (p.role === "invited" ? "Invite cancelled" : `${p.full_name.split(" ")[0] || "They"} was removed`) },
  );
  const delContribution = useFinanceAction(
    async (cid: string) => unwrap(await supabase().from("savings_contributions").delete().eq("id", cid)),
    { success: "Entry removed" },
  );

  const growth = React.useMemo(() => {
    const asc = [...contributions].sort((a, b) => (a.date === b.date ? a.created_at.localeCompare(b.created_at) : a.date.localeCompare(b.date)));
    let running = 0;
    const byDate = new Map<string, number>();
    for (const c of asc) {
      running += c.kind === "deposit" ? toCents(c.amount) : -toCents(c.amount);
      byDate.set(c.date, running);
    }
    return [...byDate.entries()].map(([d, v]) => ({ label: fmtD(parseISO(d), "MMM d"), fullLabel: fmt(d), value: fromCents(v) }));
  }, [contributions, fmt]);

  if (isLoading) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }
  if (error) return <ErrorState error={error} onRetry={() => refetch()} />;
  if (!goal) {
    return (
      <EmptyState
        mood="worried"
        title="Goal not found"
        description="It may have been deleted."
        action={
          <Button asChild variant="outline">
            <Link href="/goals">Back to goals</Link>
          </Button>
        }
      />
    );
  }

  const Icon = goalIcon(goal.icon);
  const isOwner = goal.user_id === userId;
  const together = people.filter((p) => p.role !== "invited");
  const isShared = together.length > 1;
  const me = people.find((p) => p.user_id === userId);
  const mySaved = isShared ? Number(me?.saved ?? 0) : Number(goal.current_amount);
  const nameOf = (uid: string) => {
    if (uid === userId) return "You";
    const p = people.find((x) => x.user_id === uid);
    return p ? p.full_name.split(" ")[0] || `@${p.username}` : "Former member";
  };
  const plan = savingsPlan(goal.target_amount, goal.current_amount, goal.target_date);
  const completed = goal.status === "completed";
  const archived = goal.status === "archived";
  const pipoMood = completed ? "excited" : plan.percent >= 75 ? "excited" : plan.overdue ? "calm" : "happy";
  const pipoMessage = completed
    ? "Amazing! You've reached your target!"
    : isShared && plan.percent < 75
      ? "Saving together makes it easier. Keep it up!"
    : plan.percent >= 75
      ? "You're getting closer to your goal!"
      : plan.percent > 0
        ? "Keep saving! You've got this!"
        : "Small savings, big dreams. Add the first coin!";

  return (
    <>
      <Link href="/goals" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Ipon Goals
      </Link>

      <div className="mb-6 flex items-start gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={{ backgroundColor: `${goal.color}1A`, color: goal.color }}>
          <Icon className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-bold tracking-tight">{goal.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {completed && (
              <Badge variant="success">
                <Trophy /> Completed {goal.completed_at ? fmt(goal.completed_at.slice(0, 10)) : ""}
              </Badge>
            )}
            {archived && <Badge variant="secondary">Archived</Badge>}
            {isShared && (
              <span className="flex items-center gap-1.5">
                <AvatarStack people={together} max={3} /> Saving together
              </span>
            )}
            {goal.target_date && (
              <span className="flex items-center gap-1">
                <CalendarClock className="h-4 w-4" /> Target {fmt(goal.target_date)}
              </span>
            )}
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label="Goal actions">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {!isOwner ? (
              <DropdownMenuItem destructive onClick={() => setLeaving(true)}>
                <LogOut /> Leave goal
              </DropdownMenuItem>
            ) : (
              <>
            {!archived && (
              <DropdownMenuItem onClick={() => setInviting(true)}>
                <UserPlus /> Invite friends
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => setEditing(true)}>
              <Pencil /> Edit goal
            </DropdownMenuItem>
            {archived ? (
              <DropdownMenuItem onClick={() => archive.mutate("active")}>
                <ArchiveRestore /> Restore
              </DropdownMenuItem>
            ) : (
              !completed && (
                <DropdownMenuItem onClick={() => archive.mutate("archived")}>
                  <Archive /> Archive
                </DropdownMenuItem>
              )
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onClick={() => setConfirmDelete(true)}>
              <Trash2 /> Delete goal
            </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="overflow-hidden">
          <CardContent className="grid items-center gap-6 p-6 sm:grid-cols-[1fr_auto] sm:p-6">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Saved so far</p>
              <p className="mt-1 text-4xl font-bold tracking-tight">
                <Amount value={goal.current_amount} />
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                of <Amount value={goal.target_amount} /> · <Amount value={plan.remaining} /> to go
              </p>
              {isShared && (
                <p className="mt-1 text-sm font-medium text-primary">
                  You saved <Amount value={mySaved} />
                </p>
              )}
              {goal.description && <p className="mt-3 text-sm">{goal.description}</p>}
              <div className="mt-6 flex flex-wrap gap-2">
                {!archived && (
                  <Button onClick={() => setMode("deposit")} size="lg">
                    <Plus /> Add savings
                  </Button>
                )}
                <Button variant="outline" size="lg" onClick={() => setMode("withdrawal")} disabled={mySaved <= 0}>
                  <Minus /> Withdraw
                </Button>
              </div>
            </div>
            <div className="flex flex-col items-center gap-3">
              <ProgressRing value={plan.percent} size={150} stroke={12} color={goal.color}>
                <div className="text-center">
                  <p className="text-3xl font-bold">{Math.floor(plan.percent)}%</p>
                  <p className="text-xs text-muted-foreground">funded</p>
                </div>
              </ProgressRing>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Savings plan</CardTitle>
            <CardDescription>
              {completed
                ? "Goal reached — the plan is complete."
                : plan.overdue
                  ? "The target date has passed. Pick a new date to get a fresh plan."
                  : goal.target_date
                    ? `To reach your target in ${plan.daysLeft === 0 ? "today" : `${plan.daysLeft} day${plan.daysLeft === 1 ? "" : "s"}`}, save about:`
                    : "Add a target date to see how much to save each day, week and month."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!completed && plan.perDay !== null ? (
              <div className="grid grid-cols-3 gap-2">
                {[
                  { l: "Daily", v: plan.perDay, n: plan.daysLeft },
                  { l: "Weekly", v: plan.perWeek, n: plan.weeksLeft },
                  { l: "Monthly", v: plan.perMonth, n: plan.monthsLeft },
                ].map((x) => (
                  <div key={x.l} className="rounded-2xl bg-muted/60 p-3 text-center">
                    <p className="text-xs font-medium text-muted-foreground">{x.l}</p>
                    <p className="mt-1 text-sm font-bold sm:text-base">
                      <Amount value={x.v} />
                    </p>
                    <p className="text-[11px] text-muted-foreground">× {Math.max(1, x.n ?? 1)}</p>
                  </div>
                ))}
              </div>
            ) : (
              !completed && (
                <Button variant="outline" onClick={() => setEditing(true)}>
                  <CalendarClock /> {plan.overdue ? "Update target date" : "Set a target date"}
                </Button>
              )
            )}
            <div className="mt-4 flex justify-center">
              <InteractivePipo mood={pipoMood} message={pipoMessage} size={110} holdingCoin={!completed} bubbleSide="right" />
            </div>
          </CardContent>
        </Card>
      </div>

      {(isShared || isOwner) && (
        <Card className="mt-4">
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <UsersRound className="h-5 w-5 text-primary" /> {isShared ? "Saving together" : "Save with friends"}
              </CardTitle>
              <CardDescription className="mt-1.5">
                {isShared
                  ? "Everyone's savings count in their own balance. You can only withdraw what you put in."
                  : "Invite friends to add to this goal with you. They only see this goal."}
              </CardDescription>
            </div>
            {isOwner && !archived && (
              <Button variant={isShared ? "outline" : "default"} size="sm" onClick={() => setInviting(true)} className="shrink-0">
                <UserPlus /> Invite
              </Button>
            )}
          </CardHeader>
          {people.length > 1 && (
            <CardContent>
              <ul className="grid gap-3 sm:grid-cols-2">
                {people.map((p) => {
                  const share = percentOf(p.saved, goal.current_amount);
                  return (
                    <li key={p.user_id} className="flex items-center gap-3 rounded-2xl bg-foreground/[0.03] p-3">
                      <PersonAvatar person={p} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="truncate text-sm font-semibold">
                            {p.user_id === userId ? "You" : p.full_name || `@${p.username}`}
                            {p.role === "owner" && <span className="ml-1.5 text-xs font-medium text-muted-foreground">Owner</span>}
                          </p>
                          {p.role === "invited" ? (
                            <span className="text-xs font-medium text-muted-foreground">Invited</span>
                          ) : (
                            <span className="tabular text-sm font-semibold">
                              <Amount value={p.saved} />
                            </span>
                          )}
                        </div>
                        {p.role !== "invited" && (
                          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-foreground/[0.06]" role="img" aria-label={`${Math.round(share)}% of the total`}>
                            <div className="h-full rounded-full" style={{ width: `${Math.min(100, share)}%`, backgroundColor: goal.color }} />
                          </div>
                        )}
                      </div>
                      {isOwner && p.role !== "owner" && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="opacity-60 hover:opacity-100"
                          onClick={() => (p.role === "invited" ? removePerson.mutate(p) : setRemoveP(p))}
                          aria-label={p.role === "invited" ? `Cancel invite for ${p.full_name}` : `Remove ${p.full_name}`}
                        >
                          {p.role === "invited" ? <X /> : <UserMinus />}
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          )}
        </Card>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Savings growth</CardTitle>
            <CardDescription>Balance of this goal over time</CardDescription>
          </CardHeader>
          <CardContent>
            {growth.length > 1 ? (
              <AreaTrendChart data={growth} name="Saved" />
            ) : (
              <EmptyState compact mood="calm" title="Not enough history yet" description="Your growth chart appears after a couple of contributions." />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>History</CardTitle>
            <CardDescription>
              {contributions.length} entr{contributions.length === 1 ? "y" : "ies"}
            </CardDescription>
          </CardHeader>
          <CardContent className="max-h-[420px] overflow-y-auto">
            {contributions.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No contributions yet.</p>
            ) : (
              <ul className="grid gap-1">
                {contributions.map((c) => (
                  <li key={c.id} className="group flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-muted/60">
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${c.kind === "deposit" ? "bg-primary/10 text-primary" : "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-400"}`}
                    >
                      {c.kind === "deposit" ? <Plus className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{c.note || (c.kind === "deposit" ? "Deposit" : "Withdrawal")}</p>
                      <p className="text-xs text-muted-foreground">
                        {isShared && <span className="font-medium text-foreground/80">{nameOf(c.user_id)} · </span>}
                        {fmt(c.date)}
                        {!c.from_balance && " · outside savings"}
                        {c.challenge_progress_id && " · challenge"}
                      </p>
                    </div>
                    <span className={`tabular text-sm font-semibold ${c.kind === "deposit" ? "text-income" : ""}`}>
                      {c.kind === "deposit" ? "+" : "−"}
                      <Amount value={c.amount} />
                    </span>
                    {!c.challenge_progress_id && c.user_id === userId && (
                      <Button variant="ghost" size="icon-sm" className="opacity-60 hover:opacity-100" onClick={() => setRemoveC(c)} aria-label="Remove entry">
                        <Trash2 />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <GoalDialog open={editing} onOpenChange={setEditing} goal={goal} />
      <ContributionDialog goal={mode ? goal : null} mode={mode ?? "deposit"} onOpenChange={(o) => !o && setMode(null)} maxWithdraw={isShared ? mySaved : undefined} />
      {isOwner && <InviteDialog goal={goal} people={people} open={inviting} onOpenChange={setInviting} />}
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title={`Leave ${goal.name}?`}
        description={
          <>
            What you saved here (<Amount value={mySaved} />) goes back to your balance, and your entries are removed from the goal.
          </>
        }
        confirmLabel="Leave goal"
        onConfirm={async () => {
          await leave.mutateAsync(undefined);
        }}
      />
      <ConfirmDialog
        open={!!removeP}
        onOpenChange={(o) => !o && setRemoveP(null)}
        title={`Remove ${removeP?.full_name.split(" ")[0] || "this person"} from ${goal.name}?`}
        description={
          <>
            Their savings here (<Amount value={removeP?.saved ?? 0} />) go back to their own balance.
          </>
        }
        confirmLabel="Remove"
        onConfirm={async () => {
          if (removeP) await removePerson.mutateAsync(removeP);
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete "${goal.name}"?`}
        description={
          isShared
            ? "Everyone's savings in it go back to their own balances, and its history is removed. Your friends will be notified."
            : "Its contribution history will be removed too. Money you moved here from your balance returns to your cash balance."
        }
        onConfirm={async () => {
          await del.mutateAsync(undefined);
        }}
      />
      <ConfirmDialog
        open={!!removeC}
        onOpenChange={(o) => !o && setRemoveC(null)}
        title="Remove this entry?"
        description="The goal's saved amount will be recalculated. Removing a deposit that later withdrawals depend on isn't allowed."
        confirmLabel="Remove"
        onConfirm={async () => {
          if (removeC) await delContribution.mutateAsync(removeC.id);
        }}
      />
    </>
  );
}
