"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { toast } from "sonner";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

interface PwaState {
  /** The browser offered installation (Android Chrome, Edge, Samsung Internet, desktop Chrome). */
  canInstall: boolean;
  /** Running as the installed app. */
  standalone: boolean;
  /** iPhone/iPad Safari: no install prompt API, users use Share → Add to Home Screen. */
  isIOS: boolean;
  online: boolean;
  install: () => Promise<boolean>;
}

const PwaContext = React.createContext<PwaState>({ canInstall: false, standalone: false, isIOS: false, online: true, install: async () => false });

export const usePwa = () => React.useContext(PwaContext);

const THEME_COLORS = { light: "#F8FAFC", dark: "#0B1120" };

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [deferred, setDeferred] = React.useState<InstallPromptEvent | null>(null);
  const [standalone, setStandalone] = React.useState(false);
  const [isIOS, setIsIOS] = React.useState(false);
  const [online, setOnline] = React.useState(true);
  const { resolvedTheme } = useTheme();

  // Keep the Android status bar / task switcher colour in step with the in-app theme.
  React.useEffect(() => {
    if (!resolvedTheme) return;
    const color = resolvedTheme === "dark" ? THEME_COLORS.dark : THEME_COLORS.light;
    // Our own tag, placed first so browsers prefer it over the media-query tags React renders.
    // Never touch React-owned <meta> elements: removing them crashes React's head reconciliation.
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][data-pipo]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      meta.setAttribute("data-pipo", "");
      document.head.prepend(meta);
    }
    meta.content = color;
  }, [resolvedTheme]);

  React.useEffect(() => {
    const mq = window.matchMedia("(display-mode: standalone)");
    const updateStandalone = () => setStandalone(mq.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    updateStandalone();
    mq.addEventListener("change", updateStandalone);
    setIsIOS(/iphone|ipad|ipod/i.test(navigator.userAgent));
    setOnline(navigator.onLine);

    const onPrompt = (e: Event) => {
      e.preventDefault(); // show our own install button instead of the mini-infobar
      setDeferred(e as InstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferred(null);
      toast.success("PIPO is installed! Open it from your home screen.");
    };
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      mq.removeEventListener("change", updateStandalone);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  // Service worker: production only, so development never serves stale bundles.
  React.useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let reloadOnUpdate = false;
    const onControllerChange = () => {
      if (reloadOnUpdate) window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    const offerUpdate = (worker: ServiceWorker) =>
      toast("A new version of PIPO is ready", {
        duration: Infinity,
        action: {
          label: "Update",
          onClick: () => {
            reloadOnUpdate = true;
            worker.postMessage({ type: "SKIP_WAITING" });
          },
        },
      });

    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          worker?.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) offerUpdate(worker);
          });
        });
        // Check for a new version whenever the app comes back to the foreground.
        const onVisible = () => document.visibilityState === "visible" && reg.update().catch(() => {});
        document.addEventListener("visibilitychange", onVisible);
      })
      .catch(() => {
        /* the app works fine without a service worker */
      });
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
  }, []);

  const install = React.useCallback(async () => {
    if (!deferred) return false;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    return outcome === "accepted";
  }, [deferred]);

  const value = React.useMemo(() => ({ canInstall: !!deferred && !standalone, standalone, isIOS, online, install }), [deferred, standalone, isIOS, online, install]);
  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}
