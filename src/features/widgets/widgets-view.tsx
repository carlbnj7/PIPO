"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { Check, Copy, Download, ExternalLink, EyeOff, LayoutGrid, Lock, Plus, Smartphone, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/finance/page-header";
import { ErrorState } from "@/components/finance/error-state";
import { ConfirmDialog } from "@/components/finance/confirm-dialog";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import { scriptableScript } from "@/lib/widgets/scriptable";
import { ANDROID_WIDGET_APK, androidConnectLink } from "@/lib/widgets/android";
import { cn } from "@/lib/utils";

interface WidgetKey {
  id: string;
  label: string;
  hide_amounts: boolean;
  created_at: string;
  last_used_at: string | null;
}
type Platform = "iphone" | "android";

const SCRIPTABLE_APP_STORE = "https://apps.apple.com/app/scriptable/id1405459188";

function useWidgetKeys() {
  return useQuery({
    queryKey: ["widget-keys"],
    queryFn: async () =>
      unwrap(await supabase().from("widget_tokens").select("id,label,hide_amounts,created_at,last_used_at").order("created_at", { ascending: false })) as WidgetKey[],
  });
}

export function WidgetsView() {
  const keys = useWidgetKeys();
  const [setup, setSetup] = React.useState<{ platform: Platform; key: string } | null>(null);
  const [removing, setRemoving] = React.useState<WidgetKey | null>(null);

  const create = useFinanceAction(
    async (platform: Platform) => {
      const key = unwrap(await supabase().rpc("create_widget_token", { p_label: platform === "iphone" ? "iPhone" : "Android phone" })) as string;
      return { platform, key };
    },
    { onSuccess: (r) => setSetup(r) },
  );
  const update = useFinanceAction(async (a: { id: string; hide: boolean }) => unwrap(await supabase().from("widget_tokens").update({ hide_amounts: a.hide }).eq("id", a.id)), {
    success: (_r, a) => (a.hide ? "Amounts hidden on this widget" : "Amounts shown on this widget"),
  });
  const remove = useFinanceAction(async (id: string) => unwrap(await supabase().from("widget_tokens").delete().eq("id", id)), { success: "Widget removed" });

  return (
    <>
      <PageHeader title="Widgets" description="See your budget and next bills on your home screen and lock screen." />

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="grid content-start gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Add a widget</CardTitle>
              <CardDescription>Pick your phone. PIPO walks you through it.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <PlatformButton
                title="iPhone"
                lines={["Home screen: small, medium, large", "Lock screen: rectangle, circle, inline"]}
                loading={create.isPending && create.variables === "iphone"}
                onClick={() => create.mutate("iphone")}
              />
              <PlatformButton
                title="Android"
                lines={ANDROID_WIDGET_APK ? ["Home screen widget", "Lock screen: always-on summary"] : ["The Android app is being prepared"]}
                disabled={!ANDROID_WIDGET_APK}
                loading={create.isPending && create.variables === "android"}
                onClick={() => create.mutate("android")}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle>Your widgets</CardTitle>
              <CardDescription>Each phone has its own key. Remove one and that widget stops showing your data.</CardDescription>
            </CardHeader>
            <CardContent>
              {keys.isLoading ? (
                <Skeleton className="h-16 rounded-xl" />
              ) : keys.error ? (
                <ErrorState error={keys.error} onRetry={() => keys.refetch()} />
              ) : !keys.data?.length ? (
                <p className="py-4 text-center text-sm text-muted-foreground">No widgets yet.</p>
              ) : (
                <ul className="grid gap-2">
                  {keys.data.map((k) => (
                    <li key={k.id} className="flex flex-wrap items-center gap-3 rounded-2xl border p-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                        <Smartphone className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{k.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {k.last_used_at ? `Updated ${formatDistanceToNow(new Date(k.last_used_at), { addSuffix: true })}` : "Waiting for the widget to connect"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Label htmlFor={`hide-${k.id}`} className="text-xs font-medium text-muted-foreground">
                          Hide amounts
                        </Label>
                        <Switch id={`hide-${k.id}`} checked={k.hide_amounts} onCheckedChange={(v) => update.mutate({ id: k.id, hide: v })} />
                      </div>
                      <Button variant="ghost" size="icon-sm" onClick={() => setRemoving(k)} aria-label={`Remove ${k.label} widget`}>
                        <Trash2 />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-4">
          <Card className="p-5">
            <LayoutGrid className="h-5 w-5 text-primary" />
            <p className="mt-3 text-sm font-semibold">What the widget shows</p>
            <ul className="mt-2 grid gap-1.5 text-sm text-muted-foreground">
              <li>How much is left in this month&apos;s budget (or your balance if you have no budget).</li>
              <li>Your next bills and installments, with how many days are left.</li>
              <li>It refreshes about every 30 minutes. Tap it to open PIPO.</li>
            </ul>
          </Card>
          <Card className="p-5">
            <Lock className="h-5 w-5 text-primary" />
            <p className="mt-3 text-sm font-semibold">Privacy</p>
            <ul className="mt-2 grid gap-1.5 text-sm text-muted-foreground">
              <li>A widget can only read this summary. It can&apos;t change anything or see your transactions.</li>
              <li>
                Turn on <EyeOff className="inline h-3.5 w-3.5" /> <span className="font-medium">Hide amounts</span> if others can see your lock screen.
              </li>
            </ul>
          </Card>
        </div>
      </div>

      <SetupDialog setup={setup} onOpenChange={(o) => !o && setSetup(null)} />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove the ${removing?.label ?? ""} widget?`}
        description="It will stop showing your PIPO data. You can add a new one anytime."
        confirmLabel="Remove"
        onConfirm={async () => {
          if (removing) await remove.mutateAsync(removing.id);
        }}
      />
    </>
  );
}

function PlatformButton({ title, lines, onClick, loading, disabled }: { title: string; lines: string[]; onClick: () => void; loading?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className={cn(
        "flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors",
        disabled ? "cursor-not-allowed opacity-60" : "hover:border-primary/50 hover:bg-primary/[0.04]",
      )}
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
        {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Plus className="h-5 w-5" />}
      </span>
      <span className="min-w-0">
        <span className="block font-semibold">{title}</span>
        {lines.map((l) => (
          <span key={l} className="block text-xs text-muted-foreground">
            {l}
          </span>
        ))}
      </span>
    </button>
  );
}

function Step({ n, title, children }: { n: number; title: string; children?: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{n}</span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-sm font-semibold">{title}</p>
        {children && <div className="mt-1 grid gap-2 text-sm text-muted-foreground">{children}</div>}
      </div>
    </li>
  );
}

function SetupDialog({ setup, onOpenChange }: { setup: { platform: Platform; key: string } | null; onOpenChange: (o: boolean) => void }) {
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => setCopied(false), [setup]);
  const origin = typeof window === "undefined" ? "" : window.location.origin;

  async function copyScript() {
    if (!setup) return;
    try {
      await navigator.clipboard.writeText(scriptableScript({ url: origin, key: setup.key }));
      setCopied(true);
      toast.success("Widget script copied");
    } catch {
      toast.error("Couldn't copy. Allow clipboard access and try again.");
    }
  }

  return (
    <Dialog open={!!setup} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {setup?.platform === "iphone" && (
          <>
            <DialogHeader>
              <DialogTitle>Set up the iPhone widget</DialogTitle>
              <DialogDescription>It uses Scriptable, a free app that lets PIPO draw widgets. About 2 minutes.</DialogDescription>
            </DialogHeader>
            <ol className="grid gap-4">
              <Step n={1} title="Get Scriptable (free)">
                <Button asChild variant="outline" size="sm" className="w-fit">
                  <a href={SCRIPTABLE_APP_STORE} target="_blank" rel="noreferrer">
                    <ExternalLink /> Open the App Store
                  </a>
                </Button>
              </Step>
              <Step n={2} title="Copy your widget script">
                <Button size="sm" className="w-fit" onClick={copyScript} data-testid="copy-script">
                  {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy script"}
                </Button>
                <p className="text-xs">You can copy it only now. Keep it private: it can read your PIPO summary.</p>
              </Step>
              <Step n={3} title="Paste it into Scriptable">
                <p>Open Scriptable, tap +, and paste. Tap the title at the top, name it PIPO, then tap Done.</p>
              </Step>
              <Step n={4} title="Add it to your home screen">
                <p>Touch and hold an empty spot, tap Edit, then Add Widget. Pick Scriptable and a size. Touch and hold the new widget, tap Edit Widget, and set Script to PIPO.</p>
              </Step>
              <Step n={5} title="Add it to your lock screen (optional)">
                <p>Touch and hold the lock screen, tap Customize, then Lock Screen. Tap the widget area, pick Scriptable, tap the widget and set Script to PIPO.</p>
              </Step>
            </ol>
          </>
        )}
        {setup?.platform === "android" && ANDROID_WIDGET_APK && (
          <>
            <DialogHeader>
              <DialogTitle>Set up the Android widget</DialogTitle>
              <DialogDescription>Do these steps on the phone you want the widget on.</DialogDescription>
            </DialogHeader>
            <ol className="grid gap-4">
              <Step n={1} title="Install the PIPO Widgets app">
                <Button asChild variant="outline" size="sm" className="w-fit">
                  <a href={ANDROID_WIDGET_APK} download>
                    <Download /> Download the app
                  </a>
                </Button>
                <p className="text-xs">Open the downloaded file. If Android asks, allow Chrome to install apps, then tap Install.</p>
              </Step>
              <Step n={2} title="Connect it to your PIPO">
                <Button asChild size="sm" className="w-fit">
                  <a href={androidConnectLink(origin, setup.key)}>
                    <Smartphone /> Connect the widget app
                  </a>
                </Button>
                <p className="text-xs">This opens the PIPO Widgets app with your key. You can do it only now.</p>
              </Step>
              <Step n={3} title="Add it to your home screen">
                <p>Touch and hold an empty spot, tap Widgets, find PIPO, and drag it to your home screen.</p>
              </Step>
              <Step n={4} title="Lock screen (optional)">
                <p>In the PIPO Widgets app, turn on Show on lock screen. Your budget and next bill then stay on the lock screen.</p>
              </Step>
            </ol>
          </>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
