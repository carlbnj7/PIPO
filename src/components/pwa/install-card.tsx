"use client";

import * as React from "react";
import { Download, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Pipo } from "@/components/pipo/pipo";
import { usePwa } from "./pwa-provider";

const DISMISS_KEY = "pipo:install-dismissed";

/** Dismissible "Install PIPO" card for the dashboard. Hidden once installed or dismissed. */
export function InstallCard() {
  const { canInstall, install, standalone, isIOS } = usePwa();
  const [dismissed, setDismissed] = React.useState(true);
  React.useEffect(() => setDismissed(localStorage.getItem(DISMISS_KEY) === "1"), []);

  const showIOSHint = isIOS && !standalone;
  if (dismissed || standalone || (!canInstall && !showIOSHint)) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  };

  return (
    <div className="glass-card mb-4 flex items-center gap-3 rounded-2xl p-3 pr-2 sm:p-4">
      <Pipo still size={52} mood="excited" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">Get the PIPO app</p>
        <p className="text-xs text-muted-foreground">
          {showIOSHint ? (
            <>
              Tap <Share className="inline h-3.5 w-3.5 align-text-bottom" aria-label="Share" /> then &ldquo;Add to Home Screen&rdquo;.
            </>
          ) : (
            "Install it on your phone: opens full screen, loads fast, no app store needed."
          )}
        </p>
      </div>
      {canInstall && (
        <Button size="sm" onClick={() => install().then((ok) => ok && dismiss())}>
          <Download /> Install
        </Button>
      )}
      <Button variant="ghost" size="icon-sm" onClick={dismiss} aria-label="Dismiss install suggestion">
        <X />
      </Button>
    </div>
  );
}

/** Compact install button (landing page). Renders nothing where installing isn't possible. */
export function InstallButton({ className }: { className?: string }) {
  const { canInstall, install } = usePwa();
  if (!canInstall) return null;
  return (
    <Button variant="outline" size="lg" className={className} onClick={() => install()}>
      <Download /> Install app
    </Button>
  );
}

/** Small pill shown while the device is offline. */
export function OfflinePill() {
  const { online } = usePwa();
  if (online) return null;
  return (
    <div role="status" className="glass-strong fixed left-1/2 top-[calc(env(safe-area-inset-top)+4.5rem)] z-50 -translate-x-1/2 rounded-full px-4 py-2 text-xs font-semibold shadow-lift">
      You&apos;re offline. Changes can&apos;t be saved until you reconnect.
    </div>
  );
}
