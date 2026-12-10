"use client";

import * as React from "react";
import Link from "next/link";
import { Check, Search, UserPlus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PersonAvatar, PersonName } from "@/components/social/person-avatar";
import { useFriends } from "@/lib/queries/social";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import type { GoalPerson, SavingsGoal } from "@/lib/types";

/** Owner picks friends to invite. Typing filters the list as you go. */
export function InviteDialog({
  goal,
  people,
  open,
  onOpenChange,
}: {
  goal: SavingsGoal;
  people: GoalPerson[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { data: rows = [], isLoading } = useFriends();
  const [text, setText] = React.useState("");
  React.useEffect(() => {
    if (open) setText("");
  }, [open]);

  const inGoal = new Map(people.map((p) => [p.user_id, p.role]));
  const q = text.trim().replace(/^@/, "").toLowerCase();
  const friends = rows
    .filter((r) => r.status === "friend")
    .filter((r) => !q || r.username.startsWith(q) || r.full_name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q)) || r.full_name.toLowerCase().startsWith(q));

  const invite = useFinanceAction(
    async (userId: string) => unwrap(await supabase().rpc("invite_to_goal", { p_goal_id: goal.id, p_user_id: userId })),
    { success: () => "Invite sent" },
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Save {goal.name} together</DialogTitle>
          <DialogDescription>Friends you invite can see this goal and add to it. They never see your balance or other records.</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a friend's name" aria-label="Filter friends" className="pl-10" autoComplete="off" />
        </div>
        <ul className="-mx-1 grid max-h-[46dvh] gap-0.5 overflow-y-auto px-1">
          {isLoading ? (
            <li className="py-6 text-center text-sm text-muted-foreground">Loading friends…</li>
          ) : rows.every((r) => r.status !== "friend") ? (
            <li className="grid justify-items-center gap-3 py-6 text-center text-sm text-muted-foreground">
              You don&apos;t have friends in PIPO yet.
              <Button asChild size="sm" variant="outline">
                <Link href="/friends">
                  <UserPlus /> Find friends
                </Link>
              </Button>
            </li>
          ) : friends.length === 0 ? (
            <li className="py-6 text-center text-sm text-muted-foreground">No friend matches &ldquo;{text}&rdquo;.</li>
          ) : (
            friends.map((f) => {
              const role = inGoal.get(f.user_id);
              return (
                <li key={f.user_id} className="flex items-center gap-3 rounded-xl px-1 py-2">
                  <PersonAvatar person={f} />
                  <PersonName person={f} className="flex-1" />
                  {role === "member" ? (
                    <span className="flex items-center gap-1 text-xs font-semibold text-primary">
                      <Check className="h-3.5 w-3.5" /> Joined
                    </span>
                  ) : role === "invited" ? (
                    <span className="text-xs font-semibold text-muted-foreground">Invited</span>
                  ) : (
                    <Button
                      size="sm"
                      className="h-9 rounded-full"
                      loading={invite.isPending && invite.variables === f.user_id}
                      disabled={invite.isPending}
                      onClick={() => invite.mutate(f.user_id)}
                    >
                      Invite
                    </Button>
                  )}
                </li>
              );
            })
          )}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
