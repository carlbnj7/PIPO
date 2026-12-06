"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useNotifications } from "@/lib/queries/finance";
import { useMarkNotifications } from "@/components/notifications/use-notification-actions";
import { NotificationIcon } from "@/components/notifications/notification-icon";
import { cn } from "@/lib/utils";

export function NotificationBell() {
  const { data = [] } = useNotifications();
  const { markAllRead, markRead } = useMarkNotifications();
  const unread = data.filter((n) => !n.read_at).length;
  const latest = data.slice(0, 6);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(22rem,calc(100vw-1.5rem))]">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="font-semibold">Notifications</p>
          {unread > 0 && (
            <button className="text-xs font-semibold text-primary hover:underline" onClick={() => markAllRead.mutate()}>
              Mark all as read
            </button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto">
          {latest.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>
          ) : (
            latest.map((n) => (
              <Link
                key={n.id}
                href={n.link ?? "/notifications"}
                onClick={() => !n.read_at && markRead.mutate(n.id)}
                className={cn("flex gap-3 border-b px-4 py-3 text-sm transition-colors last:border-0 hover:bg-muted/60", !n.read_at && "bg-primary/[0.04]")}
              >
                <NotificationIcon type={n.type} />
                <div className="min-w-0 flex-1">
                  <p className={cn("leading-snug", !n.read_at ? "font-semibold" : "font-medium")}>{n.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.body}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">{formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}</p>
                </div>
                {!n.read_at && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
              </Link>
            ))
          )}
        </div>
        <Link href="/notifications" className="block border-t px-4 py-2.5 text-center text-sm font-semibold text-primary hover:bg-muted/60">
          View all
        </Link>
      </PopoverContent>
    </Popover>
  );
}
