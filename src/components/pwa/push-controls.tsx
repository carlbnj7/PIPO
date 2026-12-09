"use client";

import * as React from "react";
import Link from "next/link";
import { BellRing, Send, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useSession } from "@/components/session-provider";
import { createClient } from "@/lib/supabase/client";
import { disablePush, enablePush, getPushStatus, type PushStatus } from "@/lib/push";
import { friendlyError } from "@/lib/utils";
import { usePwa } from "./pwa-provider";

export function usePushStatus() {
  const [status, setStatus] = React.useState<PushStatus | null>(null);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    getPushStatus().then(setStatus).catch(() => setStatus("unsupported"));
  }, []);

  const toggle = React.useCallback(async (on: boolean) => {
    setBusy(true);
    try {
      if (on) {
        const next = await enablePush();
        setStatus(next);
        if (next === "on") toast.success("Phone notifications are on");
        else if (next === "denied") toast.error("Notifications are blocked. Allow them for PIPO in your phone's settings, then try again.");
      } else {
        await disablePush();
        setStatus("off");
        toast.success("Phone notifications turned off for this device");
      }
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }, []);

  return { status, busy, toggle };
}

const STATUS_TEXT: Record<PushStatus, string> = {
  on: "On for this device. Alerts arrive even when PIPO is closed.",
  off: "Get bill reminders, budget alerts and goal milestones as phone notifications.",
  denied: "Blocked. Allow notifications for PIPO in your browser or phone settings, then reload.",
  unsupported: "This browser can't show push notifications.",
  unconfigured: "Phone notifications aren't set up on this server yet (PUSH_DISPATCH_SECRET is missing in Vercel).",
};

/** Settings card: switch push on/off for this device and send a real test notification. */
export function PushSettingsCard() {
  const { status, busy, toggle } = usePushStatus();
  const { isIOS, standalone } = usePwa();
  const { profile } = useSession();
  const qc = useQueryClient();
  const [sending, setSending] = React.useState(false);

  const iosNeedsInstall = isIOS && !standalone && status === "unsupported";

  async function sendTest() {
    setSending(true);
    // Creates a real notification row: the same database → push pipeline as every alert.
    const { error } = await createClient().rpc("push_notification", {
      p_user_id: profile.id,
      p_type: "system",
      p_title: "PIPO says hi!",
      p_body: "Notifications are working. PIPO will remind you about bills and cheer your savings.",
      p_link: "/notifications",
      p_dedupe_key: null,
    });
    setSending(false);
    if (error) return toast.error(friendlyError(error));
    qc.invalidateQueries({ queryKey: ["notifications"] });
    toast.success("Test sent. It should pop up on this device in a few seconds.");
  }

  return (
    <div className="glass-card rounded-2xl p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Smartphone className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <label htmlFor="push-toggle" className="text-sm font-semibold">
            Phone notifications
          </label>
          <p className="text-xs text-muted-foreground">
            {status === null ? "Checking…" : iosNeedsInstall ? "On iPhone, add PIPO to your Home Screen first (Share → Add to Home Screen), then open it from there." : STATUS_TEXT[status]}
          </p>
        </div>
        <Switch
          id="push-toggle"
          checked={status === "on"}
          disabled={busy || status === null || status === "unsupported" || status === "unconfigured" || status === "denied"}
          onCheckedChange={toggle}
        />
      </div>
      {status === "on" && (
        <Button variant="outline" size="sm" className="mt-3 w-full sm:w-auto" onClick={sendTest} loading={sending}>
          <Send /> Send a test notification
        </Button>
      )}
    </div>
  );
}

/** Inline suggestion on the Notifications page while push is off. */
export function PushNudge() {
  const { status, busy, toggle } = usePushStatus();
  if (status !== "off") return null;
  return (
    <div className="glass-card mb-4 flex items-center gap-3 rounded-2xl p-3 sm:p-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
        <BellRing className="h-5 w-5" />
      </span>
      <p className="min-w-0 flex-1 text-sm">
        <span className="font-semibold">Get these on your phone.</span>{" "}
        <span className="text-muted-foreground">
          Bill reminders and alerts, even when PIPO is closed.{" "}
          <Link href="/settings?tab=notifications" className="font-medium text-primary hover:underline">
            Settings
          </Link>
        </span>
      </p>
      <Button size="sm" onClick={() => toggle(true)} loading={busy}>
        Turn on
      </Button>
    </div>
  );
}
