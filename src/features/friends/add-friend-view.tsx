"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, Clock, QrCode, UserPlus, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/finance/error-state";
import { PersonAvatar } from "@/components/social/person-avatar";
import { useSession } from "@/components/session-provider";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import { USERNAME_RE } from "@/lib/friend-code";
import type { PersonSearchResult } from "@/lib/types";
import { MyQrDialog } from "./friend-qr";

/** Opened from a friend QR code: shows who it is, then adds them on tap. */
export function AddFriendView({ username }: { username: string }) {
  const { profile } = useSession();
  const u = username.trim().toLowerCase();
  const isMe = profile.username === u;
  const valid = USERNAME_RE.test(u);
  const [showQr, setShowQr] = React.useState(false);

  const person = useQuery({
    queryKey: ["people-search", "exact", u],
    enabled: valid && !isMe,
    queryFn: async () => {
      const rows = unwrap(await supabase().rpc("search_people", { p_query: u })) as PersonSearchResult[];
      return rows.find((p) => p.username === u) ?? null;
    },
  });

  const add = useFinanceAction(
    async (p: PersonSearchResult) => unwrap(await supabase().rpc("send_friend_request", { p_user_id: p.id })) as string,
    {
      success: (r, p) => {
        const first = p.full_name.split(" ")[0] || `@${p.username}`;
        return r === "friend" ? `You and ${first} are now friends!` : `Friend request sent to ${first}`;
      },
      onSuccess: () => person.refetch(),
    },
  );

  const p = person.data;
  const first = p ? p.full_name.split(" ")[0] || `@${p.username}` : "";

  return (
    <div className="mx-auto grid max-w-md gap-4">
      <Link href="/friends" className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Friends
      </Link>
      <Card className="flex flex-col items-center p-6 text-center">
        {isMe ? (
          <>
            <span className="grid h-16 w-16 place-items-center rounded-full bg-primary/10 text-primary">
              <QrCode className="h-8 w-8" />
            </span>
            <h1 className="mt-4 text-xl font-bold">That&apos;s your own code</h1>
            <p className="mt-1 text-sm text-muted-foreground">Show it to a friend so they can scan it and add you.</p>
            <Button className="mt-5" onClick={() => setShowQr(true)}>
              <QrCode /> Show my QR code
            </Button>
          </>
        ) : !valid || (person.isSuccess && !p) ? (
          <>
            <span className="grid h-16 w-16 place-items-center rounded-full bg-muted text-muted-foreground">
              <UserX className="h-8 w-8" />
            </span>
            <h1 className="mt-4 text-xl font-bold">Person not found</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              No one uses @{u} on PIPO. They may have changed their username; ask them for a new code.
            </p>
            <Button asChild variant="outline" className="mt-5">
              <Link href="/friends">Go to Friends</Link>
            </Button>
          </>
        ) : person.isLoading ? (
          <>
            <Skeleton className="h-20 w-20 rounded-full" />
            <Skeleton className="mt-4 h-6 w-40" />
            <Skeleton className="mt-2 h-4 w-24" />
            <Skeleton className="mt-6 h-11 w-40 rounded-xl" />
          </>
        ) : person.error ? (
          <ErrorState error={person.error} onRetry={() => person.refetch()} />
        ) : p ? (
          <>
            <PersonAvatar person={p} className="h-20 w-20 text-2xl" />
            <h1 className="mt-4 text-xl font-bold">{p.full_name || `@${p.username}`}</h1>
            <p className="text-sm text-muted-foreground">@{p.username}</p>
            {p.relation === "friend" ? (
              <>
                <p className="mt-5 flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary">
                  <Check className="h-4 w-4" /> You&apos;re friends
                </p>
                <Button asChild variant="outline" className="mt-4">
                  <Link href="/goals">Invite {first} to a goal</Link>
                </Button>
              </>
            ) : p.relation === "requested" ? (
              <>
                <p className="mt-5 flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-sm font-semibold text-muted-foreground">
                  <Clock className="h-4 w-4" /> Request sent
                </p>
                <p className="mt-2 text-xs text-muted-foreground">You&apos;ll be friends once {first} accepts.</p>
              </>
            ) : (
              <Button size="lg" className="mt-6 min-w-44" loading={add.isPending} onClick={() => add.mutate(p)}>
                {p.relation === "incoming" ? (
                  <>
                    <Check /> Accept request
                  </>
                ) : (
                  <>
                    <UserPlus /> Add friend
                  </>
                )}
              </Button>
            )}
          </>
        ) : null}
      </Card>
      <MyQrDialog open={showQr} onOpenChange={setShowQr} />
    </div>
  );
}
