/** PIPO's color themes. The colors themselves live in globals.css ("Color themes"). */
export const COLOR_THEMES = [
  { id: "green", name: "Ipon Green", description: "PIPO's fresh classic green" },
  { id: "ocean", name: "Boracay Blue", description: "Clear sea blue, calm and cool" },
  { id: "ube", name: "Ube", description: "Soft purple, sweet like ube halaya" },
  { id: "mango", name: "Mango", description: "Warm orange, sunny and bright" },
  { id: "pink", name: "Piggy Pink", description: "PIPO's own pink, playful and cute" },
] as const;

export type ColorThemeId = (typeof COLOR_THEMES)[number]["id"];

export const DEFAULT_COLOR_THEME: ColorThemeId = "green";
export const COLOR_THEME_KEY = "pipo:accent";
const IDS = COLOR_THEMES.map((t) => t.id) as readonly string[];

export function isColorTheme(v: unknown): v is ColorThemeId {
  return typeof v === "string" && IDS.includes(v);
}

/** Runs before first paint (inlined in <head>), so the page never flashes the wrong color. */
export const COLOR_THEME_BOOT_SCRIPT = `(function(){try{var a=localStorage.getItem('${COLOR_THEME_KEY}');if(${JSON.stringify(IDS)}.indexOf(a)>0)document.documentElement.setAttribute('data-accent',a)}catch(e){}})();`;
