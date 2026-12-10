"use client";

import { Check, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Amount } from "@/components/finance/amount";
import { PersonAvatar } from "@/components/social/person-avatar";
import { goalIcon } from "@/lib/constants";
import { useGoalInvites } from "@/lib/queries/social";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import type { GoalInvite } from "@/lib/types";

/** "Ana invited you to save for Boracay Trip" cards with Join / Decline. */
export function GoalInvites() {
  const { data: invites = [] } = useGoalInvites();
  const respond = useFinanceAction(
    async (a: { invite: GoalInvite; accept: boolean }) =>
      unwrap(await supabase().rpc("respond_goal_invite", { p_goal_id: a.invite.goal_id, p_accept: a.accept })),
    { success: (_r, a) => (a.accept ? `You joined ${a.invite.name}!` : "Invite declined") },
  );
  if (invites.length === 0) return null;

  return (
    <div className="mb-6 grid gap-3">
      {invites.map((inv) => {
        const Icon = goalIcon(inv.icon);
        const busy = respond.isPending && respond.variables?.invite.goal_id === inv.goal_id;
        return (
          <Card key={inv.goal_id} className="flex flex-col gap-4 border-primary/30 p-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="relative">
                <span className="grid h-12 w-12 place-items-center rounded-2xl" style={{ backgroundColor: `${inv.color}1A`, color: inv.color }}>
                  <Icon className="h-6 w-6" />
                </span>
                <PersonAvatar person={{ full_name: inv.owner_name, avatar_url: inv.owner_avatar }} className="absolute -bottom-1.5 -right-1.5 h-6 w-6 text-[9px] ring-2 ring-card" />
              </div>
              <div className="min-w-0">
                <p className="text-sm">
                  <span className="font-semibold">{inv.owner_name.split(" ")[0] || `@${inv.owner_username}`}</span> invited you to save for
                </p>
                <p className="truncate font-semibold">{inv.name}</p>
                <p className="text-xs text-muted-foreground">
                  <Amount value={inv.current_amount} /> of <Amount value={inv.target_amount} /> saved
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <Button variant="outline" disabled={busy} onClick={() => respond.mutate({ invite: inv, accept: false })}>
                <X /> Decline
              </Button>
              <Button loading={busy && respond.variables?.accept} disabled={busy} onClick={() => respond.mutate({ invite: inv, accept: true })}>
                <Check /> Join
              </Button>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
