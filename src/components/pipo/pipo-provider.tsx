"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Pipo, type PipoAction } from "./pipo";

type Celebration = { id: number; action: Extract<PipoAction, "save" | "celebrate">; title: string; message?: string };

interface PipoContextValue {
  /** Shows PIPO's coin-drop animation (savings contribution). */
  save: (title: string, message?: string) => void;
  /** Shows PIPO's celebration (goal completed, challenge milestone). */
  celebrate: (title: string, message?: string) => void;
}

const PipoContext = React.createContext<PipoContextValue | null>(null);

export function PipoProvider({ children }: { children: React.ReactNode }) {
  const [current, setCurrent] = React.useState<Celebration | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = React.useCallback((action: Celebration["action"], title: string, message?: string) => {
    if (timer.current) clearTimeout(timer.current);
    setCurrent({ id: Date.now(), action, title, message });
    timer.current = setTimeout(() => setCurrent(null), action === "celebrate" ? 3600 : 2800);
  }, []);

  const value = React.useMemo<PipoContextValue>(
    () => ({ save: (t, m) => show("save", t, m), celebrate: (t, m) => show("celebrate", t, m) }),
    [show],
  );

  return (
    <PipoContext.Provider value={value}>
      {children}
      <AnimatePresence>
        {current && (
          <motion.div
            key={current.id}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            className="fixed inset-x-3 bottom-24 z-[60] mx-auto flex max-w-sm items-center gap-3 rounded-3xl border bg-card/95 p-3 pr-5 shadow-lift backdrop-blur md:bottom-8 md:left-auto md:right-8 md:mx-0"
            onClick={() => setCurrent(null)}
          >
            <Pipo action={current.action} playKey={current.id} mood="happy" size={84} />
            <div className="min-w-0">
              <p className="font-semibold leading-tight">{current.title}</p>
              {current.message && <p className="mt-0.5 text-sm text-muted-foreground">{current.message}</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </PipoContext.Provider>
  );
}

export function usePipo(): PipoContextValue {
  const ctx = React.useContext(PipoContext);
  if (!ctx) throw new Error("usePipo must be used inside <PipoProvider>");
  return ctx;
}
