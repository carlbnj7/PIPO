import { describe, expect, it } from "vitest";
import { scriptableScript } from "./scriptable";
import { formatWidgetSummary } from "./summary";

const KEY = "pw_" + "a".repeat(64);
const DATA = formatWidgetSummary(
  {
    name: "Ana",
    today: "2026-12-10",
    hide_amounts: false,
    balance: 9749.5,
    savings_total: 1200,
    income_month: 10000,
    expense_month: 250.5,
    budget_total: 5000,
    bills: [
      { name: "Phone", amount: 2500, due_date: "2026-12-12", payments_total: 3, payments_made: 0 },
      { name: "Rent", amount: 8000, due_date: "2026-12-15", payments_total: null, payments_made: 0 },
    ],
  },
  "https://pipo-nu.vercel.app",
);

type Opts = { family: string; body?: unknown; status?: number; offline?: boolean; cache?: string; runsInWidget?: boolean };

/** Runs the script against a small stand-in for Scriptable's API and records what it draws. */
async function run(o: Opts) {
  const texts: string[] = [];
  const requests: { url: string; headers?: Record<string, string> }[] = [];
  const files = new Map<string, string>(o.cache ? [["/cache/pipo-widget.json", o.cache]] : []);
  let shown: unknown = null;
  let presented = false;
  const stack = (): Record<string, unknown> => ({
    layoutVertically() {},
    layoutHorizontally() {},
    centerAlignContent() {},
    setPadding() {},
    addSpacer() {},
    addText(v: string) {
      texts.push(v);
      return { centerAlignText() {} };
    },
    addStack: () => stack(),
  });
  function ListWidget(this: Record<string, unknown>) {
    Object.assign(this, stack(), { presentMedium: async () => void (presented = true) });
  }
  class Color {
    constructor(public hex: string) {}
    static dynamic(a: Color) {
      return a;
    }
  }
  const Font = { boldSystemFont: (s: number) => ({ s }), semiboldSystemFont: (s: number) => ({ s }), systemFont: (s: number) => ({ s }) };
  class Request {
    headers?: Record<string, string>;
    response?: { statusCode: number };
    timeoutInterval = 0;
    constructor(public url: string) {
      requests.push(this);
    }
    async loadJSON() {
      if (o.offline) throw new Error("The Internet connection appears to be offline.");
      this.response = { statusCode: o.status ?? 200 };
      return JSON.parse(JSON.stringify(o.body ?? DATA));
    }
  }
  const FileManager = {
    local: () => ({
      cacheDirectory: () => "/cache",
      joinPath: (a: string, b: string) => `${a}/${b}`,
      writeString: (p: string, s: string) => files.set(p, s),
      readString: (p: string) => files.get(p),
      fileExists: (p: string) => files.has(p),
    }),
  };
  const Script = { setWidget: (w: unknown) => (shown = w), complete() {} };
  const config = { widgetFamily: o.family, runsInWidget: o.runsInWidget ?? true };
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const src = scriptableScript({ url: "https://pipo-nu.vercel.app/", key: KEY });
  await new AsyncFunction("ListWidget", "Color", "Font", "Request", "FileManager", "Script", "config", src)(ListWidget, Color, Font, Request, FileManager, Script, config);
  return { texts, requests, files, presented, widget: shown as Record<string, unknown> };
}

describe("iPhone widget script", () => {
  it("embeds the address and key", () => {
    const src = scriptableScript({ url: "https://pipo-nu.vercel.app/", key: KEY });
    expect(src).toContain('const PIPO_URL = "https://pipo-nu.vercel.app";');
    expect(src).toContain(`const WIDGET_KEY = "${KEY}";`);
  });

  it.each(["small", "medium", "large", "extraLarge", "accessoryRectangular", "accessoryCircular", "accessoryInline"])("draws the %s widget", async (family) => {
    const r = await run({ family });
    expect(r.requests[0].url).toBe("https://pipo-nu.vercel.app/api/widget");
    expect(r.requests[0].headers).toEqual({ Authorization: `Bearer ${KEY}` });
    expect(r.widget.url).toBe("https://pipo-nu.vercel.app/dashboard");
    expect(r.widget.refreshAfterDate).toBeInstanceOf(Date);
    const all = r.texts.join(" | ");
    if (family === "accessoryCircular") expect(all).toContain("5%");
    else expect(all).toContain("₱4,749.50");
    if (family !== "accessoryCircular") expect(all).toContain("Phone");
    expect(r.files.get("/cache/pipo-widget.json")).toBeTruthy();
  });

  it("previews in the app", async () => {
    const r = await run({ family: "", runsInWidget: false });
    expect(r.presented).toBe(true);
    expect(r.texts).toContain("₱4,749.50");
  });

  it("uses the last data when offline", async () => {
    const r = await run({ family: "medium", offline: true, cache: JSON.stringify(DATA) });
    expect(r.texts).toContain("offline");
    expect(r.texts).toContain("₱4,749.50");
  });

  it("explains a removed key", async () => {
    const r = await run({ family: "small", status: 401, body: { error: "invalid_key", message: "This widget was removed. Set it up again in PIPO → Widgets." } });
    expect(r.texts.join(" ")).toContain("This widget was removed");
  });

  it("explains being offline with nothing saved", async () => {
    const r = await run({ family: "accessoryRectangular", offline: true });
    expect(r.texts.join(" ")).toContain("Can't reach PIPO");
  });
});
