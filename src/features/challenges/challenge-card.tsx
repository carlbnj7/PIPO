"use client";

import * as React from "react";
import { Check, Flame, MoreHorizontal, Pause, Play, Trash2, Flag, Link2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Field } from "@/components/ui/field";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AmountInput } from "@/components/finance/amount-input";
import { Amount } from "@/components/finance/amount";
import { ConfirmDialog } from "@/components/finance/confirm-dialog";
import { usePipo } from "@/components/pipo/pipo-provider";
import { useDateFormat } from "@/components/session-provider";
import { CHALLENGE_KIND_LABEL, currentPeriod, currentStreak, periodAmount, periodStart, targetTotal } from "@/lib/finance/challenges";
import { money, parseAmount, sumMoney } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import { cn } from "@/lib/utils";
import type { ChallengeProgress, SavingsChallenge, SavingsGoal } from "@/lib/types";

const MILESTONES = new Set([7, 14, 21, 26, 30, 40]);

export function ChallengeCard({ challenge, progress, goal }: { challenge: SavingsChallenge; progress: ChallengeProgress[]; goal?: SavingsGoal }) {
  const pipo = usePipo();
  const fmt = useDateFormat();
  const [checkIn, setCheckIn] = React.useState<number | null>(null);
  const [undo, setUndo] = React.useState<ChallengeProgress | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [amount, setAmount] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  const done = new Map(progress.map((p) => [p.period_index, p]));
  const current = currentPeriod(challenge);
  const streak = currentStreak(challenge, progress);
  const saved = sumMoney(progress.map((p) => p.amount));
  const target = targetTotal(challenge);
  const pct = (progress.length / challenge.total_periods) * 100;
  const unit = challenge.cadence === "daily" ? "Day" : "Week";
  const isActive = challenge.status === "active";
  const isNoSpend = challenge.kind === "no_spend";

  const doCheckIn = useFinanceAction(
    async (a: { index: number; amount: number }) =>
      unwrap(await supabase().rpc("challenge_check_in", { p_challenge_id: challenge.id, p_period_index: a.index, p_amount: a.amount, p_date: todayISO() })),
    {
      onSuccess: (_r, a) => {
        setCheckIn(null);
        const count = progress.length + 1;
        if (count >= challenge.total_periods) pipo.celebrate(`${challenge.title} complete!`, "You finished every check-in. What a habit!");
        else if (MILESTONES.has(count) || count * 2 === challenge.total_periods) pipo.celebrate(`${count} check-ins!`, "Milestone reached — keep the streak going!");
        else if (a.amount > 0) pipo.save(`${unit} ${a.index} done!`, "Every peso counts!");
        else pipo.save(`${unit} ${a.index} done!`, isNoSpend ? "A no-spend day — your wallet says thanks!" : "Nice consistency!");
      },
    },
  );
  const doUndo = useFinanceAction(async (id: string) => unwrap(await supabase().rpc("challenge_undo", { p_progress_id: id })), { success: "Check-in removed" });
  const setStatus = useFinanceAction(
    async (status: SavingsChallenge["status"]) => unwrap(await supabase().from("savings_challenges").update({ status }).eq("id", challenge.id)),
    { success: (_r, s) => (s === "paused" ? "Challenge paused" : s === "active" ? "Challenge resumed" : "Challenge ended") },
  );
  const del = useFinanceAction(async () => unwrap(await supabase().from("savings_challenges").delete().eq("id", challenge.id)), { success: "Challenge deleted" });

  const openCheckIn = (i: number) => {
    setAmount(Number(challenge.base_amount) > 0 ? String(periodAmount(challenge, i)) : "");
    setError(null);
    setCheckIn(i);
  };

  const cols = challenge.total_periods > 40 ? "grid-cols-[repeat(13,minmax(0,1fr))]" : "grid-cols-10";

  return (
    <Card className="p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate font-semibold">{challenge.title}</p>
            <Badge variant="secondary">{CHALLENGE_KIND_LABEL[challenge.kind]}</Badge>
            {challenge.status === "paused" && <Badge variant="warning">Paused</Badge>}
            {challenge.status === "completed" && <Badge variant="success">Completed</Badge>}
            {challenge.status === "abandoned" && <Badge variant="secondary">Ended</Badge>}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Started {fmt(challenge.start_date)}
            {goal && (
              <span className="inline-flex items-center gap-1">
                {" "}
                · <Link2 className="h-3 w-3" /> {goal.name}
              </span>
            )}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Challenge actions">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {challenge.status === "active" && (
              <DropdownMenuItem onClick={() => setStatus.mutate("paused")}>
                <Pause /> Pause
              </DropdownMenuItem>
            )}
            {(challenge.status === "paused" || challenge.status === "abandoned") && (
              <DropdownMenuItem onClick={() => setStatus.mutate("active")}>
                <Play /> Resume
              </DropdownMenuItem>
            )}
            {(challenge.status === "active" || challenge.status === "paused") && (
              <DropdownMenuItem onClick={() => setStatus.mutate("abandoned")}>
                <Flag /> End challenge
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onClick={() => setConfirmDelete(true)}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-muted/60 p-2">
          <p className="text-[11px] text-muted-foreground">Progress</p>
          <p className="font-bold">
            {progress.length}/{challenge.total_periods}
          </p>
        </div>
        <div className="rounded-xl bg-muted/60 p-2">
          <p className="text-[11px] text-muted-foreground">Streak</p>
          <p className="flex items-center justify-center gap-1 font-bold">
            <Flame className={cn("h-4 w-4", streak > 0 ? "text-orange-500" : "text-muted-foreground")} /> {streak}
          </p>
        </div>
        <div className="rounded-xl bg-muted/60 p-2">
          <p className="text-[11px] text-muted-foreground">Saved</p>
          <p className="truncate font-bold">
            <Amount value={saved} compact />
          </p>
        </div>
      </div>

      <Progress value={pct} className="mt-4 h-2" aria-label="Challenge progress" />
      {target > 0 && (
        <p className="mt-1.5 text-xs text-muted-foreground">
          <Amount value={saved} /> of <Amount value={target} /> target
        </p>
      )}

      <div className={cn("mt-4 grid gap-1", cols)} role="list" aria-label={`${challenge.title} check-ins`}>
        {Array.from({ length: challenge.total_periods }, (_, k) => k + 1).map((i) => {
          const entry = done.get(i);
          const future = i > current;
          const isCurrent = i === current && !entry;
          const label = `${unit} ${i}${entry ? ", done" : future ? ", upcoming" : ", not done"} (${fmt(periodStart(challenge, i))})`;
          return (
            <button
              key={i}
              role="listitem"
              type="button"
              disabled={future || (!entry && !isActive) || (!!entry && challenge.status === "abandoned")}
              onClick={() => (entry ? setUndo(entry) : openCheckIn(i))}
              title={label}
              aria-label={label}
              className={cn(
                "grid aspect-square place-items-center rounded-md text-[10px] font-semibold transition-colors",
                entry && "bg-primary text-primary-foreground hover:bg-primary/85",
                !entry && !future && "bg-muted text-muted-foreground hover:bg-primary/20",
                isCurrent && "ring-2 ring-primary ring-offset-1 ring-offset-card",
                future && "bg-muted/40 text-muted-foreground/50",
              )}
            >
              {entry ? <Check className="h-3 w-3" /> : i}
            </button>
          );
        })}
      </div>

      {isActive && current > 0 && !done.has(current) && (
        <Button className="mt-4 w-full" onClick={() => openCheckIn(current)}>
          <Check /> Check in for {unit.toLowerCase()} {current}
        </Button>
      )}
      {isActive && current === 0 && <p className="mt-4 text-center text-xs text-muted-foreground">Starts {fmt(challenge.start_date)}</p>}

      <Dialog open={checkIn !== null} onOpenChange={(o) => !o && !doCheckIn.isPending && setCheckIn(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {unit} {checkIn} check-in
            </DialogTitle>
            <DialogDescription>
              {isNoSpend ? "Confirm you skipped unnecessary spending." : "Confirm you set this amount aside."}
              {goal && ` It will be added to ${goal.name}.`}
            </DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              const a = amount.trim() === "" ? 0 : parseAmount(amount);
              if (a === null) return setError("Enter a valid amount.");
              if (!isNoSpend && a === 0) return setError("Enter the amount you saved.");
              doCheckIn.mutate({ index: checkIn!, amount: money(a) });
            }}
          >
            <Field label={isNoSpend ? "Money not spent" : "Amount saved"} htmlFor="ci-amount" optional={isNoSpend} error={error}>
              <AmountInput id="ci-amount" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCheckIn(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={doCheckIn.isPending}>
                Check in
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!undo}
        onOpenChange={(o) => !o && setUndo(null)}
        title={`Undo ${unit.toLowerCase()} ${undo?.period_index}?`}
        description={goal && undo && Number(undo.amount) > 0 ? `The ${Number(undo.amount).toLocaleString("en-PH")} added to ${goal.name} will be removed too.` : "This check-in will be removed."}
        confirmLabel="Undo"
        onConfirm={async () => {
          if (undo) await doUndo.mutateAsync(undo.id);
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${challenge.title}?`}
        description="Its check-in history will be removed. Money already saved into a linked goal stays in that goal."
        onConfirm={async () => {
          await del.mutateAsync(undefined);
        }}
      />
    </Card>
  );
}
