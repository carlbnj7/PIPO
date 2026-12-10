"use client";

import * as React from "react";
import Link from "next/link";
import { formatDistanceToNow, format } from "date-fns";
import { CheckCheck, Mail, MailOpen, Settings, Trash2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/finance/page-header";
import { EmptyState } from "@/components/finance/empty-state";
import { ErrorState } from "@/components/finance/error-state";
import { ConfirmDialog } from "@/components/finance/confirm-dialog";
import { PushNudge } from "@/components/pwa/push-controls";
import { NotificationIcon } from "@/components/notifications/notification-icon";
import { useMarkNotifications } from "@/components/notifications/use-notification-actions";
import { useNotifications } from "@/lib/queries/finance";
import { cn } from "@/lib/utils";

export default function NotificationsPage() {
  const { data = [], isLoading, error, refetch } = useNotifications();
  const { markRead, markUnread, markAllRead, remove, clearAll } = useMarkNotifications();
  const [filter, setFilter] = React.useState<"all" | "unread">("all");
  const [confirmClear, setConfirmClear] = React.useState(false);
  const list = filter === "unread" ? data.filter((n) => !n.read_at) : data;
  const unread = data.filter((n) => !n.read_at).length;

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Budget alerts, bill reminders, goals, friends and summaries."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/settings?tab=notifications">
                <Settings /> Preferences
              </Link>
            </Button>
            <Button variant="outline" onClick={() => markAllRead.mutate()} disabled={unread === 0}>
              <CheckCheck /> Mark all read
            </Button>
            <Button variant="outline" onClick={() => setConfirmClear(true)} disabled={data.length === 0} className="text-destructive hover:text-destructive">
              <Trash2 /> Clear all
            </Button>
          </>
        }
      />
      <PushNudge />
      <Tabs value={filter} onValueChange={(v) => setFilter(v as "all" | "unread")} className="mb-4">
        <TabsList>
          <TabsTrigger value="all">All ({data.length})</TabsTrigger>
          <TabsTrigger value="unread">Unread ({unread})</TabsTrigger>
        </TabsList>
      </Tabs>
      <Card>
        <CardContent className="p-2 sm:p-3">
          {isLoading ? (
            <div className="grid gap-2 p-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          ) : error ? (
            <ErrorState error={error} onRetry={() => refetch()} />
          ) : list.length === 0 ? (
            <EmptyState compact mood="calm" title={filter === "unread" ? "No unread notifications" : "No notifications"} description="PIPO will let you know when something needs your attention." />
          ) : (
            <ul>
              {list.map((n) => (
                <li key={n.id} className={cn("flex gap-3 rounded-xl px-3 py-3", !n.read_at && "bg-primary/[0.04]")}>
                  <NotificationIcon type={n.type} />
                  <div className="min-w-0 flex-1">
                    {n.link ? (
                      <Link href={n.link} onClick={() => !n.read_at && markRead.mutate(n.id)} className={cn("hover:underline", !n.read_at ? "font-semibold" : "font-medium")}>
                        {n.title}
                      </Link>
                    ) : (
                      <p className={cn(!n.read_at ? "font-semibold" : "font-medium")}>{n.title}</p>
                    )}
                    <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>
                    <p className="mt-1 text-xs text-muted-foreground" title={format(new Date(n.created_at), "PPpp")}>
                      {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-start gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => (n.read_at ? markUnread.mutate(n.id) : markRead.mutate(n.id))}
                      aria-label={n.read_at ? "Mark as unread" : "Mark as read"}
                    >
                      {n.read_at ? <Mail /> : <MailOpen />}
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => remove.mutate(n.id)} aria-label="Delete notification">
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Clear all notifications?"
        description="This removes every notification. New ones will still arrive based on your preferences."
        confirmLabel="Clear all"
        onConfirm={() => clearAll.mutateAsync()}
      />
    </>
  );
}
