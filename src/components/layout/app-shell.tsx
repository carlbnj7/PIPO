"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronsLeft, ChevronsRight, LayoutDashboard, ArrowLeftRight, Plus, PiggyBank, Menu, X, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Logo } from "./logo";
import { NAV_ACCOUNT, NAV_MAIN, NAV_TOOLS, isActive, type NavItem } from "./nav";
import { ThemeToggle } from "./theme-toggle";
import { PrivacyToggle } from "./privacy-toggle";
import { NotificationBell } from "./notification-bell";
import { UserMenu, UserAvatar, useSignOut } from "./user-menu";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { todayISO } from "@/lib/dates";
import { OfflinePill } from "@/components/pwa/install-card";
import { enablePush } from "@/lib/push";

function NavLink({ item, collapsed, onNavigate }: { item: NavItem; collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = isActive(pathname, item.href);
  const Icon = item.icon;
  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
        active ? "bg-white/70 text-primary shadow-[inset_0_1px_0_rgba(255,255,255,1),0_2px_10px_-4px_rgba(6,78,59,0.25)] dark:bg-white/[0.08] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground",
        collapsed && "justify-center px-0",
      )}
    >
      {active && <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary" aria-hidden />}
      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );
  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  );
}

function NavSection({ title, items, collapsed, onNavigate }: { title: string; items: NavItem[]; collapsed?: boolean; onNavigate?: () => void }) {
  return (
    <div className="grid gap-0.5">
      {!collapsed && <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">{title}</p>}
      {collapsed && <div className="my-2 h-px bg-border" />}
      {items.map((item) => (
        <NavLink key={item.href} item={item} collapsed={collapsed} onNavigate={onNavigate} />
      ))}
    </div>
  );
}

/** Messages from the service worker: refresh the bell on push, re-subscribe on key rotation. */
function useServiceWorkerMessages() {
  const qc = useQueryClient();
  React.useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === "PIPO_PUSH") qc.invalidateQueries({ queryKey: ["notifications"] });
      if (e.data?.type === "PIPO_PUSH_RESUBSCRIBE") enablePush().catch(() => {});
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [qc]);
}

/** Generates time-based notifications (bills due, monthly summary) once per day per session. */
function useNotificationRefresh() {
  const qc = useQueryClient();
  React.useEffect(() => {
    const key = `pipo:notif-refresh:${todayISO()}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    createClient()
      .rpc("refresh_notifications", { p_today: todayISO() })
      .then(({ data, error }) => {
        if (!error && typeof data === "number" && data > 0) qc.invalidateQueries({ queryKey: ["notifications"] });
      });
  }, [qc]);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const pathname = usePathname();
  const signOut = useSignOut();
  useNotificationRefresh();
  useServiceWorkerMessages();

  React.useEffect(() => {
    setCollapsed(localStorage.getItem("pipo:sidebar") === "collapsed");
  }, []);
  React.useEffect(() => setMobileOpen(false), [pathname]);

  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem("pipo:sidebar", c ? "expanded" : "collapsed");
      return !c;
    });
  };

  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only z-[100] rounded-lg bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>

      <OfflinePill />

      {/* Desktop sidebar */}
      <aside
        className={cn(
          "glass fixed inset-y-3 left-3 z-40 hidden flex-col rounded-[28px] transition-[width] duration-200 lg:flex",
          collapsed ? "w-[76px]" : "w-60",
        )}
        aria-label="Main navigation"
      >
        <div className={cn("flex h-16 items-center px-4", collapsed && "justify-center px-0")}>
          <Logo collapsed={collapsed} />
        </div>
        <nav className="scrollbar-thin flex-1 overflow-y-auto px-3 pb-4">
          <NavSection title="Money" items={NAV_MAIN} collapsed={collapsed} />
          <NavSection title="Insights & tools" items={NAV_TOOLS} collapsed={collapsed} />
          <NavSection title="Account" items={NAV_ACCOUNT} collapsed={collapsed} />
        </nav>
        <div className={cn("border-t border-foreground/[0.06] p-3", collapsed && "flex flex-col items-center gap-2")}>
          <UserMenu compact={collapsed} />
          <Button
            variant="ghost"
            size="sm"
            onClick={toggle}
            className={cn("mt-1 w-full justify-start text-muted-foreground", collapsed && "w-auto justify-center")}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronsRight /> : <ChevronsLeft />}
            {!collapsed && "Collapse"}
          </Button>
        </div>
      </aside>

      <div className={cn("transition-[padding] duration-200", collapsed ? "lg:pl-[100px]" : "lg:pl-[264px]")}>
        {/* Top bar */}
        <header className="sticky top-0 z-30 px-3 pt-safe sm:px-6 lg:px-8">
          <div className="glass mx-auto mt-2 flex h-14 max-w-7xl items-center gap-2 rounded-[22px] pl-3 pr-1.5 sm:pl-4 lg:mt-3">
          <div className="lg:hidden">
            <Logo />
          </div>
          <div className="ml-auto flex items-center gap-0.5">
            <PrivacyToggle />
            <ThemeToggle />
            <NotificationBell />
            <Link href="/settings" className="ml-1 hidden rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:block lg:hidden" aria-label="Profile">
              <UserAvatar />
            </Link>
          </div>
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-7xl px-4 pb-32 pt-5 sm:px-6 lg:px-8 lg:pb-12">
          {children}
        </main>
      </div>

      {/* Mobile bottom navigation: floating liquid-glass bar */}
      <nav className="no-callout fixed inset-x-3 bottom-safe z-40 lg:hidden" aria-label="Primary">
        <div className="glass-liquid mx-auto grid h-[68px] max-w-md grid-cols-5 items-center rounded-[30px] px-1.5">
          <BottomLink href="/dashboard" label="Home" icon={LayoutDashboard} />
          <BottomLink href="/transactions" label="Activity" icon={ArrowLeftRight} />
          <div className="flex justify-center">
            <Link
              href="/transactions?new=expense"
              className="liquid-btn grid h-[52px] w-[52px] place-items-center rounded-full bg-primary text-primary-foreground ring-4 ring-white/50 transition-transform active:scale-90 dark:ring-white/10"
              aria-label="Add transaction"
            >
              <Plus className="h-6 w-6" strokeWidth={2.5} />
            </Link>
          </div>
          <BottomLink href="/goals" label="Goals" icon={PiggyBank} />
          <button
            onClick={() => setMobileOpen(true)}
            className="relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-[22px] text-[11px] font-semibold text-muted-foreground"
            aria-label="Open menu"
            aria-expanded={mobileOpen}
          >
            <Menu className="h-[22px] w-[22px]" />
            More
          </button>
        </div>
      </nav>

      {/* Mobile full menu */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              className="fixed inset-0 z-50 bg-slate-950/30 backdrop-blur-[3px] lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
              className="glass-strong fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] overflow-y-auto rounded-t-[28px] p-4 pb-safe lg:hidden"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
            >
              <div className="mb-2 flex items-center justify-between">
                <Logo />
                <Button variant="ghost" size="icon" onClick={() => setMobileOpen(false)} aria-label="Close menu">
                  <X className="h-5 w-5" />
                </Button>
              </div>
              <div className="grid grid-cols-3 gap-2 py-2">
                {[...NAV_MAIN, ...NAV_TOOLS, ...NAV_ACCOUNT].map((item) => {
                  const Icon = item.icon;
                  const active = isActive(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl p-3 text-center text-xs font-semibold transition-colors",
                        active ? "bg-primary/15 text-primary shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.3)]" : "glass-btn active:scale-[0.97]",
                      )}
                    >
                      <Icon className="h-5 w-5" />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
              <Button variant="outline" className="mt-2 w-full" onClick={signOut}>
                <LogOut /> Log out
              </Button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

function BottomLink({ href, label, icon: Icon }: { href: string; label: string; icon: NavItem["icon"] }) {
  const pathname = usePathname();
  const active = isActive(pathname, href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-[22px] text-[11px] font-semibold transition-colors",
        active ? "text-primary" : "text-muted-foreground active:text-foreground",
      )}
    >
      {active && (
        <motion.span
          layoutId="bottom-nav-lens"
          className="absolute inset-x-0.5 inset-y-0 -z-10 rounded-[22px] bg-white/65 shadow-[inset_0_1px_0_rgba(255,255,255,1),inset_0_-1px_0_rgba(255,255,255,0.4),0_4px_14px_-6px_rgba(6,78,59,0.35)] dark:bg-white/10 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
          transition={{ type: "spring", stiffness: 420, damping: 34 }}
          aria-hidden
        />
      )}
      <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.4 : 2} />
      {label}
    </Link>
  );
}
