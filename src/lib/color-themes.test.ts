import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COLOR_THEMES, COLOR_THEME_BOOT_SCRIPT, DEFAULT_COLOR_THEME, isColorTheme } from "./color-themes";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

/** The custom properties a CSS rule sets, by its exact selector text. */
function varsOf(selectorStart: string) {
  const at = css.indexOf(selectorStart);
  if (at < 0) return null;
  const body = css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
  return new Set([...body.matchAll(/--([\w-]+):/g)].map((m) => m[1]));
}

function runBoot(saved: string | null) {
  const attrs: Record<string, string> = {};
  const localStorage = { getItem: () => saved };
  const document = { documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) } };
  new Function("localStorage", "document", COLOR_THEME_BOOT_SCRIPT)(localStorage, document);
  return attrs["data-accent"];
}

describe("color themes", () => {
  it("has five themes with unique ids, green first", () => {
    expect(COLOR_THEMES).toHaveLength(5);
    expect(new Set(COLOR_THEMES.map((t) => t.id)).size).toBe(5);
    expect(COLOR_THEMES[0].id).toBe(DEFAULT_COLOR_THEME);
    expect(COLOR_THEMES.map((t) => t.name)).toContain("Piggy Pink");
  });

  it("defines every theme for light and dark mode, with the same colors set", () => {
    const light = varsOf(':root,\n  [data-accent="green"]');
    const dark = varsOf('.dark,\n  .dark[data-accent="green"]');
    expect(light).not.toBeNull();
    expect(dark).not.toBeNull();
    for (const t of COLOR_THEMES.slice(1)) {
      expect(varsOf(`[data-accent="${t.id}"] {`), `${t.id} light`).toEqual(light);
      const d = varsOf(`.dark[data-accent="${t.id}"],`);
      expect(d, `${t.id} dark`).not.toBeNull();
      // Dark blocks set every mode color the default dark block sets (ambient colors are optional).
      for (const v of dark!) if (!v.startsWith("amb-")) expect(d!.has(v), `${t.id} dark sets --${v}`).toBe(true);
    }
  });

  it("applies a saved theme before first paint and ignores anything else", () => {
    expect(runBoot("pink")).toBe("pink");
    expect(runBoot("ube")).toBe("ube");
    expect(runBoot("green")).toBeUndefined();
    expect(runBoot(null)).toBeUndefined();
    expect(runBoot("red")).toBeUndefined();
    expect(runBoot('pink"><script>')).toBeUndefined();
  });

  it("checks saved values", () => {
    expect(isColorTheme("mango")).toBe(true);
    expect(isColorTheme("Mango")).toBe(false);
    expect(isColorTheme(3)).toBe(false);
  });
});
