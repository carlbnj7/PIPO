"use client";

import * as React from "react";
import { BellRing, Check, CheckCircle2, Clock, MoreHorizontal, Pencil, Plus, Receipt, RotateCcw, Split as SplitIcon, Trash2, X } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PageHeader } from "@/components/finance/page-header";
import { EmptyState } from "@/components/finance/empty-state";
import { ErrorState } from "@/components/finance/error-state";
import { Amount } from "@/components/finance/amount";
import { CategoryIcon } from "@/components/finance/category-icon";
import { ConfirmDialog } from "@/components/finance/confirm-dialog";
import { PersonAvatar } from "@/components/social/person-avatar";
import { useDateFormat, useSession } from "@/components/session-provider";
import { SplitDialog } from "./split-dialog";
import { EditSplitDialog, PayShareDialog } from "./share-dialogs";
import { useSplits } from "@/lib/queries/splits";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import { isSplitDone, splitBalances, splitProgress, type SplitWithShares } from "@/lib/finance/splits";
import { fromCents } from "@/lib/money";
import { cn, initials } from "@/lib/utils";
import type { SplitPerson, SplitShare } from "@/lib/types";

type People = Map<string, SplitPerson>;

function personName(people: People, userId: string | null, guest: string | null, me: string, short = false) {
  if (userId === me) return "You";
  if (!userId) return guest ?? "Someone";
  const p = people.get(userId);
  if (!p) return "A friend";
  const full = p.full_name || `@${p.username}`;
  return short ? full.split(/\s+/)[0] : full;
}

function ShareAvatar({ share, people, me, avatar }: { share: SplitShare; people: People; me: string; avatar: string | null }) {
  if (!share.user_id) {
    return <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground">{initials(share.guest_name)}</span>;
  }
  const p = share.user_id === me ? null : people.get(share.user_id);
  return (
    <PersonAvatar
      person={{
        full_name: p?.full_name ?? "You",
        avatar_url: share.user_id === me ? avatar : (p?.avatar_url ?? null),
      }}
      className="h-8 w-8 text-[11px]"
    />
  );
}

interface Actions {
  confirm: (share: SplitShare, received: boolean) => void;
  remind: (share: SplitShare) => void;
  undoPaid: (share: SplitShare) => void;
  pay: (split: SplitWithShares, share: SplitShare) => void;
  addExpense: (split: SplitWithShares, share: SplitShare) => void;
  edit: (split: SplitWithShares) => void;
  remove: (split: SplitWithShares) => void;
  busy: string | null;
}

function SplitCard({
  split,
  people,
  me,
  avatar,
  withExpense,
  actions,
}: {
  split: SplitWithShares;
  people: People;
  me: string;
  avatar: string | null;
  withExpense: Set<string>;
  actions: Actions;
}) {
  const fmt = useDateFormat();
  const mine = split.created_by === me;
  const payer = personName(people, split.created_by, null, me, true);
  const progress = splitProgress(split);
  const myShare = split.shares.find((s) => s.user_id === me);

  return (
    <li>
      <Card className="p-4 sm:p-5" data-testid="split-card">
        <div className="flex items-start gap-3">
          <CategoryIcon category={split.category} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{split.title}</p>
            <p className="text-xs text-muted-foreground">
              {mine ? "You paid" : `${payer} paid`} · {fmt(split.date)} · {split.shares.length} people
            </p>
          </div>
          <div className="text-right">
            <Amount value={split.total_amount} className="font-semibold" />
            <p className="text-[11px] text-muted-foreground">total</p>
          </div>
          {mine && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`${split.title} actions`}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => actions.edit(split)}>
                  <Pencil /> Edit
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem destructive onClick={() => actions.remove(split)}>
                  <Trash2 /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        {mine && progress.owed > 0 && (
          <div className="mt-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                <Amount value={fromCents(progress.received)} className="font-semibold text-foreground" /> of <Amount value={fromCents(progress.owed)} /> paid back
              </span>
              {progress.waiting > 0 && <span className="font-semibold text-amber-700 dark:text-amber-400">{progress.waiting} to confirm</span>}
            </div>
            <Progress value={(progress.received / progress.owed) * 100} className="mt-1.5 h-1.5 bg-foreground/10" aria-label={`${split.title}: paid back so far`} />
          </div>
        )}

        <ul className="mt-3 grid gap-1">
          {split.shares.map((sh) => {
            const isMe = sh.user_id === me;
            const isPayer = sh.user_id === split.created_by;
            const name = personName(people, sh.user_id, sh.guest_name, me);
            const busy = actions.busy === sh.id;
            return (
              <li key={sh.id} className={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl px-2 py-2", isMe && !mine && "bg-primary/[0.06]")} data-testid="split-share">
                <ShareAvatar share={sh} people={people} me={me} avatar={avatar} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {name}
                    {!sh.user_id && <span className="ml-1.5 text-xs font-normal text-muted-foreground">not on PIPO</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    <Amount value={sh.amount} />
                  </p>
                </div>

                {/* Status */}
                {isPayer ? (
                  <Badge variant="secondary">Paid the bill</Badge>
                ) : sh.status === "received" ? (
                  <Badge variant="success">
                    <Check /> {mine ? "Received" : "Paid"}
                  </Badge>
                ) : sh.status === "paid" ? (
                  <Badge variant="warning">
                    <Clock /> {mine ? "Says paid" : isMe ? `Waiting for ${payer}` : "Paid, to confirm"}
                  </Badge>
                ) : (
                  <Badge variant="secondary">Not paid yet</Badge>
                )}

                {/* What you can do */}
                {mine && !isPayer && (
                  <div className="flex w-full justify-end gap-1.5 sm:w-auto">
                    {sh.status === "unpaid" && sh.user_id && (
                      <Button size="sm" variant="ghost" onClick={() => actions.remind(sh)} disabled={busy} aria-label={`Remind ${name}`}>
                        <BellRing /> Remind
                      </Button>
                    )}
                    {sh.status === "unpaid" && (
                      <Button size="sm" variant="secondary" onClick={() => actions.confirm(sh, true)} loading={busy}>
                        <Check /> Got it
                      </Button>
                    )}
                    {sh.status === "paid" && (
                      <>
                        <Button size="sm" variant="ghost" onClick={() => actions.confirm(sh, false)} disabled={busy}>
                          <X /> Not yet
                        </Button>
                        <Button size="sm" onClick={() => actions.confirm(sh, true)} loading={busy}>
                          <CheckCircle2 /> Confirm
                        </Button>
                      </>
                    )}
                    {sh.status === "received" && (
                      <Button size="icon-sm" variant="ghost" onClick={() => actions.confirm(sh, false)} disabled={busy} aria-label={`Mark ${name}'s share as not received`}>
                        <RotateCcw />
                      </Button>
                    )}
                  </div>
                )}
                {!mine && isMe && (
                  <div className="flex w-full justify-end gap-1.5 sm:w-auto">
                    {sh.status === "unpaid" && (
                      <Button size="sm" onClick={() => actions.pay(split, sh)}>
                        <CheckCircle2 /> I paid
                      </Button>
                    )}
                    {sh.status === "paid" && (
                      <Button size="sm" variant="ghost" onClick={() => actions.undoPaid(sh)} loading={busy}>
                        <RotateCcw /> Undo
                      </Button>
                    )}
                    {sh.status === "received" && !withExpense.has(sh.id) && (
                      <Button size="sm" variant="ghost" onClick={() => actions.addExpense(split, sh)}>
                        <Receipt /> Add to expenses
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {split.notes && <p className="mt-2 whitespace-pre-line rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground">{split.notes}</p>}
        {!mine && myShare && myShare.status === "unpaid" && (
          <p className="mt-2 text-xs text-muted-foreground">Pay {payer} your share however you usually do (cash, GCash, Maya), then tap &ldquo;I paid&rdquo;.</p>
        )}
      </Card>
    </li>
  );
}

export function HatianView() {
  const { userId, profile } = useSession();
  const { data, isLoading, error, refetch } = useSplits();
  const [creating, setCreating] = React.useState(false);
  const [paying, setPaying] = React.useState<{
    split: SplitWithShares;
    share: SplitShare;
    expenseOnly?: boolean;
  } | null>(null);
  const [editing, setEditing] = React.useState<SplitWithShares | null>(null);
  const [deleting, setDeleting] = React.useState<SplitWithShares | null>(null);
  const [unconfirming, setUnconfirming] = React.useState<SplitShare | null>(null);

  const splits = React.useMemo(() => data?.splits ?? [], [data]);
  const people: People = React.useMemo(() => new Map((data?.people ?? []).map((p) => [p.user_id, p])), [data]);
  const balances = React.useMemo(() => splitBalances(splits, data?.people ?? [], userId), [splits, data, userId]);
  const open = splits.filter((s) => !isSplitDone(s, userId));
  const done = splits.filter((s) => isSplitDone(s, userId));

  const confirm = useFinanceAction(
    async (a: { share: SplitShare; received: boolean }) =>
      unwrap(
        await supabase().rpc("confirm_split_share", {
          p_share_id: a.share.id,
          p_received: a.received,
        }),
      ),
    {
      success: (_r, a) => (a.received ? "Marked as received" : "Marked as not received"),
    },
  );
  const remind = useFinanceAction(async (a: { share: SplitShare }) => unwrap(await supabase().rpc("remind_split_share", { p_share_id: a.share.id })), {
    success: (_r, a) => `Reminder sent to ${personName(people, a.share.user_id, a.share.guest_name, userId, true)}`,
  });
  const undoPaid = useFinanceAction(
    async (a: { share: SplitShare }) =>
      unwrap(
        await supabase().rpc("undo_split_share_paid", {
          p_share_id: a.share.id,
        }),
      ),
    {
      success: "Back to not paid",
    },
  );
  const del = useFinanceAction(async (id: string) => unwrap(await supabase().from("splits").delete().eq("id", id)), { success: "Split deleted" });
  const pendingShare = (m: { isPending: boolean; variables?: { share: SplitShare } }) => (m.isPending ? (m.variables?.share.id ?? null) : null);
  const busy = pendingShare(confirm) ?? pendingShare(remind) ?? pendingShare(undoPaid);

  const actions: Actions = {
    busy,
    confirm: (share, received) => {
      if (!received && share.status === "received") return setUnconfirming(share);
      confirm.mutate({ share, received });
    },
    remind: (share) => remind.mutate({ share }),
    undoPaid: (share) => undoPaid.mutate({ share }),
    pay: (split, share) => setPaying({ split, share }),
    addExpense: (split, share) => setPaying({ split, share, expenseOnly: true }),
    edit: setEditing,
    remove: setDeleting,
  };

  const list = (items: SplitWithShares[]) => (
    <ul className="grid gap-3 lg:grid-cols-2">
      {items.map((s) => (
        <SplitCard key={s.id} split={s} people={people} me={userId} avatar={profile.avatar_url} withExpense={data?.withExpense ?? new Set()} actions={actions} />
      ))}
    </ul>
  );

  return (
    <>
      <PageHeader
        title="Hatian"
        description="Split bills with friends and see who owes whom."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> Split a bill
          </Button>
        }
      />

      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Friends owe you</p>
          <p className="mt-1 text-2xl font-bold" data-testid="owed-to-me">
            <Amount value={fromCents(balances.owedToMe)} />
          </p>
          {balances.waitingForMe > 0 && (
            <p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
              <Amount value={fromCents(balances.waitingForMe)} /> says paid. Confirm when you get it.
            </p>
          )}
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">You owe</p>
          <p className="mt-1 text-2xl font-bold" data-testid="i-owe">
            <Amount value={fromCents(balances.iOwe)} />
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Open splits</p>
          <p className="mt-1 text-2xl font-bold">{open.length}</p>
        </Card>
      </div>

      {isLoading ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : splits.length === 0 ? (
        <Card>
          <EmptyState
            title="No splits yet"
            description="Paid for dinner, a Grab ride or groceries? Split it with friends and PIPO keeps track of who has paid you back."
            action={
              <Button onClick={() => setCreating(true)}>
                <SplitIcon /> Split your first bill
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4">
          {balances.people.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Who owes whom</CardTitle>
                <CardDescription>Across all your open splits.</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="grid gap-1 sm:grid-cols-2" data-testid="balances">
                  {balances.people.map((p) => (
                    <li key={p.key} className="flex items-center gap-3 rounded-xl px-1 py-2">
                      {p.person ? (
                        <PersonAvatar person={p.person} className="h-9 w-9" />
                      ) : (
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">{initials(p.name)}</span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{p.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {p.owesYou > 0 && (
                            <span>
                              Owes you <Amount value={fromCents(p.owesYou)} className="font-semibold text-income" />
                              {p.waiting > 0 && (
                                <span>
                                  {" "}
                                  (<Amount value={fromCents(p.waiting)} /> says paid)
                                </span>
                              )}
                            </span>
                          )}
                          {p.owesYou > 0 && p.youOwe > 0 && " · "}
                          {p.youOwe > 0 && (
                            <span>
                              You owe <Amount value={fromCents(p.youOwe)} className="font-semibold text-foreground" />
                            </span>
                          )}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <Tabs defaultValue="open">
            <TabsList>
              <TabsTrigger value="open">Open ({open.length})</TabsTrigger>
              <TabsTrigger value="settled">Settled ({done.length})</TabsTrigger>
            </TabsList>
            <TabsContent value="open">
              {open.length ? (
                list(open)
              ) : (
                <Card>
                  <EmptyState compact mood="calm" title="All settled" description="Nobody owes anybody. Nice!" />
                </Card>
              )}
            </TabsContent>
            <TabsContent value="settled">
              {done.length ? (
                list(done)
              ) : (
                <Card>
                  <EmptyState compact mood="calm" title="Nothing settled yet" description="Splits move here once everyone has paid." />
                </Card>
              )}
            </TabsContent>
          </Tabs>
        </div>
      )}

      <SplitDialog open={creating} onOpenChange={setCreating} />
      <PayShareDialog
        target={paying}
        expenseOnly={paying?.expenseOnly}
        payerName={paying ? personName(people, paying.split.created_by, null, userId, true) : ""}
        onOpenChange={(o) => !o && setPaying(null)}
      />
      <EditSplitDialog split={editing} onOpenChange={(o) => !o && setEditing(null)} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.title ?? "split"}?`}
        description="Everyone in it is told, and it's removed from Hatian. Expenses already added stay in each person's transactions."
        destructive
        confirmLabel="Delete split"
        onConfirm={async () => {
          if (deleting) await del.mutateAsync(deleting.id);
        }}
      />
      <ConfirmDialog
        open={!!unconfirming}
        onOpenChange={(o) => !o && setUnconfirming(null)}
        title="Mark as not received?"
        description="Their share goes back to unpaid. If PIPO added an expense for it on their side, it's removed, and they're told."
        confirmLabel="Not received"
        onConfirm={async () => {
          if (unconfirming) await confirm.mutateAsync({ share: unconfirming, received: false });
        }}
      />
    </>
  );
}
