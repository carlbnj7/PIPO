"use client";

import * as React from "react";
import { ThemeProvider } from "next-themes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PipoProvider } from "@/components/pipo/pipo-provider";
import { PwaProvider } from "@/components/pwa/pwa-provider";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          // offlineFirst: show cached data offline instead of spinning forever
          queries: { staleTime: 30_000, gcTime: 5 * 60_000, refetchOnWindowFocus: true, retry: 1, networkMode: "offlineFirst" },
          // always: a save attempted offline fails at once with a clear message, never hangs
          mutations: { retry: 0, networkMode: "always" },
        },
      }),
  );

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={200}>
          <PwaProvider>
            <PipoProvider>{children}</PipoProvider>
          </PwaProvider>
          <Toaster position="top-center" richColors closeButton toastOptions={{ className: "!rounded-2xl !backdrop-blur-xl" }} />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
