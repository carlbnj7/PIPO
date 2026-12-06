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
        active ? "bg-primary/10 text-primary dark:bg-primary/15" : "text-muted-foreground hover:bg-muted hover:text-foreground",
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

/** Generates time-based notifications (bills due, monthly summary) once per day per session. */
function useNotificationRefresh() {
  const qc = useQueryClient();
  React.useEffect(() => {
    const key = `ipon:notif-refresh:${todayISO()}`;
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

  React.useEffect(() => {
    setCollapsed(localStorage.getItem("ipon:sidebar") === "collapsed");
  }, []);
  React.useEffect(() => setMobileOpen(false), [pathname]);

  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem("ipon:sidebar", c ? "expanded" : "collapsed");
      return !c;
    });
  };

  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only z-[100] rounded-lg bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden flex-col border-r bg-card/80 backdrop-blur transition-[width] duration-200 lg:flex",
          collapsed ? "w-[76px]" : "w-64",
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
        <div className={cn("border-t p-3", collapsed && "flex flex-col items-center gap-2")}>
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

      <div className={cn("transition-[padding] duration-200", collapsed ? "lg:pl-[76px]" : "lg:pl-64")}>
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur-md sm:px-6">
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
        </header>

        <main id="main" className="mx-auto w-full max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12">
          {children}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-safe backdrop-blur-md lg:hidden"
        aria-label="Primary"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-end px-2 pt-1.5">
          <BottomLink href="/dashboard" label="Home" icon={LayoutDashboard} />
          <BottomLink href="/transactions" label="Activity" icon={ArrowLeftRight} />
          <div className="flex justify-center">
            <Link
              href="/transactions?new=expense"
              className="-mt-6 grid h-14 w-14 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lift transition-transform active:scale-95"
              aria-label="Add transaction"
            >
              <Plus className="h-6 w-6" />
            </Link>
          </div>
          <BottomLink href="/goals" label="Goals" icon={PiggyBank} />
          <button
            onClick={() => setMobileOpen(true)}
            className="flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium text-muted-foreground"
            aria-label="Open menu"
            aria-expanded={mobileOpen}
          >
            <Menu className="h-5 w-5" />
            More
          </button>
        </div>
      </nav>

      {/* Mobile full menu */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
              className="fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] overflow-y-auto rounded-t-3xl border-t bg-card p-4 pb-safe lg:hidden"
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
                        "flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-center text-xs font-medium transition-colors",
                        active ? "border-primary/30 bg-primary/10 text-primary" : "hover:bg-muted",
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
      className={cn("flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium", active ? "text-primary" : "text-muted-foreground")}
    >
      <Icon className="h-5 w-5" />
      {label}
    </Link>
  );
}
