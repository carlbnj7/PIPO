"use client";

import Link from "next/link";
import { disablePush } from "@/lib/push";
import { useRouter } from "next/navigation";
import { LogOut, Settings, User } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useSession } from "@/components/session-provider";
import { createClient } from "@/lib/supabase/client";
import { cn, initials } from "@/lib/utils";

export function useSignOut() {
  const router = useRouter();
  const qc = useQueryClient();
  return async () => {
    // Stop this device from receiving the signed-out user's alerts (shared phones).
    await disablePush().catch(() => {});
    await createClient().auth.signOut();
    qc.clear();
    router.replace("/login");
    router.refresh();
  };
}

export function UserAvatar({ className }: { className?: string }) {
  const { profile } = useSession();
  return (
    <Avatar className={cn("h-9 w-9", className)}>
      {profile.avatar_url && <AvatarImage src={profile.avatar_url} alt="" />}
      <AvatarFallback>{initials(profile.full_name)}</AvatarFallback>
    </Avatar>
  );
}

export function UserMenu({ compact }: { compact?: boolean }) {
  const { profile, email } = useSession();
  const signOut = useSignOut();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          compact && "w-auto justify-center",
        )}
        aria-label="Account menu"
      >
        <UserAvatar />
        {!compact && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{profile.full_name || "Your account"}</span>
            <span className="block truncate text-xs text-muted-foreground">{email}</span>
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side={compact ? "bottom" : "top"} className="w-56">
        <DropdownMenuLabel className="truncate">{email}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <User /> Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings?tab=preferences">
            <Settings /> Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onClick={signOut}>
          <LogOut /> Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
