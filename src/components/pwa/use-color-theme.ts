"use client";

import * as React from "react";
import { COLOR_THEME_KEY, DEFAULT_COLOR_THEME, isColorTheme, type ColorThemeId } from "@/lib/color-themes";

function apply(id: ColorThemeId) {
  const root = document.documentElement;
  if (id === DEFAULT_COLOR_THEME) root.removeAttribute("data-accent");
  else root.setAttribute("data-accent", id);
}

/** The color theme of this device. */
export function useColorTheme() {
  const [theme, setTheme] = React.useState<ColorThemeId>(DEFAULT_COLOR_THEME);
  React.useEffect(() => {
    const saved = localStorage.getItem(COLOR_THEME_KEY);
    if (isColorTheme(saved)) setTheme(saved);
  }, []);

  const set = React.useCallback((id: ColorThemeId) => {
    setTheme(id);
    apply(id);
    try {
      if (id === DEFAULT_COLOR_THEME) localStorage.removeItem(COLOR_THEME_KEY);
      else localStorage.setItem(COLOR_THEME_KEY, id);
    } catch {
      // Private mode: the theme still applies until the app is closed.
    }
  }, []);

  return [theme, set] as const;
}
