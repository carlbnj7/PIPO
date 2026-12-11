"use client";

import * as React from "react";
import { Check, Plus } from "lucide-react";
import { toast } from "sonner";
import { COLOR_THEMES } from "@/lib/color-themes";
import { useColorTheme } from "@/components/pwa/use-color-theme";
import { cn } from "@/lib/utils";

/** The ambient light, scaled down to fit a small preview. Uses the colors of the theme it sits in. */
const PREVIEW_LIGHT = [
  "radial-gradient(circle at 0% 0%, rgb(var(--amb-1) / 0.45), transparent 62%)",
  "radial-gradient(circle at 100% 0%, rgb(var(--amb-2) / 0.32), transparent 55%)",
  "radial-gradient(circle at 100% 100%, rgb(var(--amb-3) / 0.28), transparent 55%)",
  "radial-gradient(circle at 0% 100%, rgb(var(--amb-4) / 0.22), transparent 55%)",
].join(", ");

/** A tiny PIPO screen drawn in the theme of the nearest data-accent element. */
function ThemePreview() {
  return (
    <div aria-hidden className="relative h-20 overflow-hidden bg-background" style={{ backgroundImage: PREVIEW_LIGHT }}>
      <div className="absolute left-2.5 top-2.5 h-10 w-[48%] rounded-lg bg-gradient-to-br from-brand-strong via-brand-dark to-brand-deeper p-1.5 shadow-sm">
        <div className="h-1 w-6 rounded-full bg-brand-pale/60" />
        <div className="mt-1.5 h-1.5 w-10 rounded-full bg-white/90" />
        <div className="mt-1 h-1 w-5 rounded-full bg-brand-light/80" />
      </div>
      <div className="absolute bottom-3 left-2.5 h-1.5 w-[48%] rounded-full bg-secondary">
        <div className="h-full w-2/3 rounded-full bg-primary" />
      </div>
      <div className="absolute right-2.5 top-2.5 h-5 w-[32%] rounded-full bg-primary" />
      <div className="absolute right-2.5 top-9 h-1.5 w-[24%] rounded-full bg-primary/30" />
      <div className="absolute bottom-2 right-2.5 grid h-7 w-7 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm">
        <Plus className="h-3.5 w-3.5" strokeWidth={3} />
      </div>
    </div>
  );
}

export function ColorThemePicker() {
  const [current, setCurrent] = useColorTheme();
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);

  const choose = (index: number, focus = false) => {
    const t = COLOR_THEMES[index];
    if (focus) refs.current[index]?.focus();
    if (t.id === current) return;
    setCurrent(t.id);
    toast.success(`${t.name} is on`, { id: "color-theme" });
  };

  // Radio-group keys: arrows move the choice, like any set of radio buttons.
  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    choose((index + step + COLOR_THEMES.length) % COLOR_THEMES.length, true);
  };

  return (
    <div className="grid gap-2">
      <div>
        <p className="text-sm font-medium" id="color-theme-label">
          Color theme
        </p>
        <p className="text-xs text-muted-foreground">Changes PIPO&apos;s colors in light and dark mode. Saved on this device.</p>
      </div>
      <div role="radiogroup" aria-labelledby="color-theme-label" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {COLOR_THEMES.map((t, i) => {
          const selected = current === t.id;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              data-accent={t.id}
              data-testid={`color-theme-${t.id}`}
              onClick={() => choose(i)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={cn(
                "overflow-hidden rounded-2xl border bg-card text-left transition-[border-color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                selected ? "border-primary shadow-[0_0_0_2px_hsl(var(--primary)/0.35)]" : "border-foreground/10 hover:border-primary/50",
              )}
            >
              <ThemePreview />
              <div className="flex items-start gap-2 p-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">{t.name}</p>
                  <p className="text-[11px] leading-snug text-muted-foreground">{t.description}</p>
                </div>
                <span
                  className={cn(
                    "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border",
                    selected ? "border-primary bg-primary text-primary-foreground" : "border-foreground/20",
                  )}
                >
                  {selected && <Check className="h-3 w-3" strokeWidth={3} />}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
