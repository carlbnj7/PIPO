"use client";

import * as React from "react";

const KEY = "pipo:glass";

/** Per-device switch for the liquid-glass effects (handy on older, slower phones). */
export function useGlassPreference() {
  const [enabled, setEnabled] = React.useState(true);
  React.useEffect(() => setEnabled(localStorage.getItem(KEY) !== "off"), []);

  const set = React.useCallback((on: boolean) => {
    setEnabled(on);
    localStorage.setItem(KEY, on ? "on" : "off");
    const root = document.documentElement;
    root.classList.toggle("no-glass", !on);
    const chromium = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands.some((b) => /Chromium/.test(b.brand));
    root.classList.toggle("liquid-refraction", on && !!chromium && !matchMedia("(prefers-reduced-transparency: reduce)").matches);
  }, []);

  return [enabled, set] as const;
}
