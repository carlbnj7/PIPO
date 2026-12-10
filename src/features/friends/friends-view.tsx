"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AtSign, Check, Copy, MoreHorizontal, PiggyBank, QrCode, ScanLine, UserMinus, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PageHeader } from "@/components/finance/page-header";
import { EmptyState } from "@/components/finance/empty-state";
import { ErrorState } from "@/components/finance/error-state";
import { ConfirmDialog } from "@/components/finance/confirm-dialog";
import { PeopleSearch } from "@/components/social/people-search";
import { PersonAvatar, PersonName } from "@/components/social/person-avatar";
import { useSession } from "@/components/session-provider";
import { useFriends } from "@/lib/queries/social";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import type { FriendRow } from "@/lib/types";
import { MyQrDialog, ScanQrDialog } from "./friend-qr";

const firstName = (f: { full_name: string; username: string }) => f.full_name.split(" ")[0] || `@${f.username}`;

export function FriendsView() {
  const { profile } = useSession();
  const { data: rows = [], isLoading, error, refetch } = useFriends();
  const [unfriend, setUnfriend] = React.useState<FriendRow | null>(null);
  const [qr, setQr] = React.useState<"mine" | "scan" | null>(null);

  const incoming = rows.filter((r) => r.status === "incoming");
  const outgoing = rows.filter((r) => r.status === "outgoing");
  const friends = rows.filter((r) => r.status === "friend");

  const respond = useFinanceAction(
    async (a: { row: FriendRow; accept: boolean }) =>
      unwrap(await supabase().rpc("respond_friend_request", { p_friendship_id: a.row.friendship_id, p_accept: a.accept })),
    { success: (_r, a) => (a.accept ? `You and ${firstName(a.row)} are now friends!` : "Request declined") },
  );
  const remove = useFinanceAction(async (row: FriendRow) => unwrap(await supabase().rpc("remove_friend", { p_user_id: row.user_id })), {
    success: (_r, row) => (row.status === "outgoing" ? "Request cancelled" : `Removed ${firstName(row)} from friends`),
  });

  async function copyUsername() {
    try {
      await navigator.clipboard.writeText(`@${profile.username}`);
      toast.success("Username copied");
    } catch {
      toast.message(`Your username is @${profile.username}`);
    }
  }

  return (
    <>
      <PageHeader title="Friends" description="Add friends and save for goals together." />

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="grid content-start gap-4">
          <Card className="relative z-20 overflow-visible">
            <CardHeader className="pb-3">
              <CardTitle>Find friends</CardTitle>
              <CardDescription>Type a name or @username, or scan their QR code.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              <PeopleSearch />
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => setQr("scan")}>
                  <ScanLine /> Scan QR code
                </Button>
                <Button variant="outline" onClick={() => setQr("mine")}>
                  <QrCode /> My QR code
                </Button>
              </div>
            </CardContent>
          </Card>

          {incoming.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>Friend requests ({incoming.length})</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="grid gap-1">
                  {incoming.map((r) => {
                    const busy = respond.isPending && respond.variables?.row.friendship_id === r.friendship_id;
                    return (
                      <li key={r.friendship_id} className="flex items-center gap-3 rounded-xl py-2">
                        <PersonAvatar person={r} />
                        <PersonName person={r} className="flex-1" />
                        <Button size="sm" className="h-9 rounded-full" loading={busy && respond.variables?.accept} disabled={busy} onClick={() => respond.mutate({ row: r, accept: true })}>
                          <Check /> Accept
                        </Button>
                        <Button size="icon-sm" variant="outline" className="rounded-full" disabled={busy} onClick={() => respond.mutate({ row: r, accept: false })} aria-label={`Decline ${r.full_name}`}>
                          <X />
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-2">
              <CardTitle>Your friends{friends.length ? ` (${friends.length})` : ""}</CardTitle>
              <CardDescription>Invite them to a goal from the goal&apos;s page.</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="grid gap-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 rounded-xl" />
                  ))}
                </div>
              ) : error ? (
                <ErrorState error={error} onRetry={() => refetch()} />
              ) : friends.length === 0 ? (
                <EmptyState
                  compact
                  title="No friends yet"
                  description="Search for your barkada above, scan their QR code, or show them yours so they can add you."
                />
              ) : (
                <ul className="grid gap-1">
                  {friends.map((r) => (
                    <li key={r.friendship_id} className="flex items-center gap-3 rounded-xl py-2">
                      <PersonAvatar person={r} />
                      <PersonName person={r} className="flex-1" />
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={`Options for ${r.full_name}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem asChild>
                            <Link href="/goals">
                              <PiggyBank /> Invite to a goal
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem destructive onClick={() => setUnfriend(r)}>
                            <UserMinus /> Remove friend
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2">
                <AtSign className="h-4 w-4 text-primary" /> Your username
              </CardTitle>
              <CardDescription>Share it so friends can find you fast.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2 rounded-2xl bg-foreground/[0.04] p-2 pl-4">
                <p className="min-w-0 flex-1 truncate font-semibold">@{profile.username}</p>
                <Button size="sm" variant="outline" onClick={copyUsername}>
                  <Copy /> Copy
                </Button>
                <Button size="icon-sm" variant="outline" onClick={() => setQr("mine")} aria-label="Show my QR code">
                  <QrCode />
                </Button>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Change it, or hide yourself from search, in{" "}
                <Link href="/settings" className="font-medium text-primary hover:underline">
                  Settings
                </Link>
                .
              </p>
            </CardContent>
          </Card>

          {outgoing.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>Sent requests</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="grid gap-1">
                  {outgoing.map((r) => (
                    <li key={r.friendship_id} className="flex items-center gap-3 py-1.5">
                      <PersonAvatar person={r} className="h-9 w-9" />
                      <PersonName person={r} className="flex-1" />
                      <Button size="sm" variant="ghost" loading={remove.isPending && remove.variables?.friendship_id === r.friendship_id} onClick={() => remove.mutate(r)}>
                        Cancel
                      </Button>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <Card className="p-5">
            <Users className="h-5 w-5 text-primary" />
            <p className="mt-3 text-sm font-semibold">How saving together works</p>
            <ul className="mt-2 grid gap-1.5 text-sm text-muted-foreground">
              <li>Friends only see goals you invite them to, never your balance or other records.</li>
              <li>Everyone&apos;s savings count in their own balance.</li>
              <li>You can only withdraw what you put in.</li>
            </ul>
          </Card>
        </div>
      </div>

      <MyQrDialog open={qr === "mine"} onOpenChange={(o) => setQr(o ? "mine" : null)} />
      <ScanQrDialog open={qr === "scan"} onOpenChange={(o) => setQr(o ? "scan" : null)} />
      <ConfirmDialog
        open={!!unfriend}
        onOpenChange={(o) => !o && setUnfriend(null)}
        title={`Remove ${unfriend ? firstName(unfriend) : ""} from friends?`}
        description="Goals you already share stay shared. You can add each other again anytime."
        confirmLabel="Remove"
        onConfirm={async () => {
          if (unfriend) await remove.mutateAsync(unfriend);
        }}
      />
    </>
  );
}
