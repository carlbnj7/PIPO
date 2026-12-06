"use client";

import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";

export function SpeechBubble({ message, className, side = "top" }: { message: string | null; className?: string; side?: "top" | "right" }) {
  return (
    <div aria-live="polite" className={cn("pointer-events-none", className)}>
      <AnimatePresence mode="wait">
        {message && (
          <motion.div
            key={message}
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.22 }}
            className={cn(
              "relative rounded-2xl border bg-card px-3.5 py-2 text-sm font-medium text-foreground shadow-soft",
              side === "top"
                ? "after:absolute after:-bottom-[7px] after:left-1/2 after:h-3 after:w-3 after:-translate-x-1/2 after:rotate-45 after:border-b after:border-r after:bg-card"
                : "after:absolute after:-left-[7px] after:top-1/2 after:h-3 after:w-3 after:-translate-y-1/2 after:rotate-45 after:border-b after:border-l after:bg-card",
            )}
          >
            {message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
