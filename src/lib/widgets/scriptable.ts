/**
 * The iPhone widget: a script for the free Scriptable app (scriptable.app), which can
 * show it on the home screen (small, medium, large) and the lock screen (rectangular,
 * circular, inline). PIPO fills in the site address and the widget key.
 */
export function scriptableScript({ url, key }: { url: string; key: string }) {
  return `// PIPO widget for Scriptable. Shows your PIPO summary on the
// home screen and lock screen. Keep this script private: the
// key below lets it read your PIPO summary. Remove it anytime
// in PIPO > Widgets.
const PIPO_URL = ${JSON.stringify(url.replace(/\/$/, ""))};
const WIDGET_KEY = ${JSON.stringify(key)};

${SCRIPT_BODY}`;
}

const SCRIPT_BODY = String.raw`const GREEN = new Color("#10B981");
const INK = Color.dynamic(new Color("#0F172A"), new Color("#F8FAFC"));
const MUTED = Color.dynamic(new Color("#64748B"), new Color("#94A3B8"));
const RED = new Color("#EF4444");
const BG = Color.dynamic(new Color("#F1FBF6"), new Color("#0B1220"));

async function load() {
  const fm = FileManager.local();
  const cache = fm.joinPath(fm.cacheDirectory(), "pipo-widget.json");
  try {
    const req = new Request(PIPO_URL + "/api/widget");
    req.headers = { Authorization: "Bearer " + WIDGET_KEY };
    req.timeoutInterval = 20;
    const data = await req.loadJSON();
    const status = req.response ? req.response.statusCode : 200;
    if (status === 401 || data.error === "invalid_key") return { error: data.message || "Set up this widget again in PIPO > Widgets." };
    if (status >= 400 || data.error) throw new Error(data.message || "HTTP " + status);
    fm.writeString(cache, JSON.stringify(data));
    return data;
  } catch (e) {
    if (fm.fileExists(cache)) {
      const old = JSON.parse(fm.readString(cache));
      old.stale = true;
      return old;
    }
    return { error: "Can't reach PIPO right now. It will try again soon." };
  }
}

function short(v) {
  const a = Math.abs(v), s = v < 0 ? "-" : "";
  if (a >= 1e6) return s + (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + "M";
  if (a >= 1e3) return s + (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + "K";
  return s + Math.round(a);
}

function text(stack, value, size, opts) {
  opts = opts || {};
  const t = stack.addText(String(value));
  t.font = opts.bold ? Font.boldSystemFont(size) : opts.semibold ? Font.semiboldSystemFont(size) : Font.systemFont(size);
  if (opts.color) t.textColor = opts.color;
  t.lineLimit = opts.lines || 1;
  if (opts.shrink) t.minimumScaleFactor = opts.shrink;
  if (opts.center) t.centerAlignText();
  return t;
}

function billLine(stack, b, size) {
  const row = stack.addStack();
  row.layoutVertically();
  text(row, b.name + (b.installment ? " (" + b.installment + ")" : ""), size, { semibold: true, color: INK });
  text(row, b.due_text + " · " + b.amount_text, size - 1, { color: b.overdue ? RED : MUTED, shrink: 0.8 });
}

function header(w, d) {
  const top = w.addStack();
  top.centerAlignContent();
  text(top, "PIPO", 12, { bold: true, color: GREEN });
  top.addSpacer();
  if (d.stale) text(top, "offline", 10, { color: MUTED });
}

function homeSmall(w, d) {
  header(w, d);
  w.addSpacer(6);
  text(w, d.headline.label, 11, { color: MUTED });
  text(w, d.headline.text, 22, { bold: true, color: d.budget && d.budget.over ? RED : INK, shrink: 0.5 });
  w.addSpacer();
  if (d.bills.length) billLine(w, d.bills[0], 12);
  else text(w, "No bills due", 12, { color: MUTED });
}

function homeMedium(w, d) {
  header(w, d);
  w.addSpacer(6);
  const row = w.addStack();
  const left = row.addStack();
  left.layoutVertically();
  text(left, d.headline.label, 11, { color: MUTED });
  text(left, d.headline.text, 22, { bold: true, color: d.budget && d.budget.over ? RED : INK, shrink: 0.5 });
  left.addSpacer(4);
  text(left, "Spent this month", 10, { color: MUTED });
  text(left, d.spent_month.text, 13, { semibold: true, color: INK, shrink: 0.7 });
  row.addSpacer(12);
  const right = row.addStack();
  right.layoutVertically();
  text(right, "Upcoming bills", 11, { color: MUTED });
  right.addSpacer(2);
  if (!d.bills.length) text(right, "Nothing due", 12, { color: MUTED });
  d.bills.slice(0, 2).forEach((b, i) => {
    if (i) right.addSpacer(4);
    billLine(right, b, 12);
  });
}

function homeLarge(w, d) {
  homeMedium(w, d);
  w.addSpacer(10);
  const row = w.addStack();
  [["Balance", d.balance.text], ["Savings", d.savings.text]].forEach(([label, value], i) => {
    if (i) row.addSpacer(16);
    const col = row.addStack();
    col.layoutVertically();
    text(col, label, 11, { color: MUTED });
    text(col, value, 15, { semibold: true, color: INK, shrink: 0.6 });
  });
  if (d.bills[2]) {
    w.addSpacer(8);
    billLine(w, d.bills[2], 12);
  }
  w.addSpacer();
}

function lockRectangular(w, d) {
  text(w, "PIPO · " + d.headline.label, 12, { bold: true });
  text(w, d.headline.text, 16, { bold: true, shrink: 0.6 });
  const b = d.bills[0];
  text(w, b ? b.name + " · " + b.due_text : "No bills due", 12, { shrink: 0.7 });
}

function lockCircular(w, d) {
  w.addAccessoryWidgetBackground = true;
  if (d.budget && !d.hide_amounts) {
    text(w, Math.min(d.budget.percent_used, 999) + "%", 16, { bold: true, center: true, shrink: 0.6 });
    text(w, "budget", 10, { center: true });
  } else {
    text(w, d.hide_amounts ? "₱•••" : "₱" + short(d.balance.value), 14, { bold: true, center: true, shrink: 0.5 });
    text(w, "PIPO", 10, { center: true });
  }
}

function lockInline(w, d) {
  const b = d.bills[0];
  text(w, d.headline.text + (d.budget ? " left" : "") + (b ? " · " + b.name + " " + b.due_text.toLowerCase() : ""), 12);
}

function errorWidget(w, family, message) {
  if (family.startsWith("accessory")) {
    text(w, family === "accessoryCircular" ? "PIPO" : "PIPO: " + message, 12, { shrink: 0.6, lines: 2 });
    return;
  }
  header(w, {});
  w.addSpacer(6);
  text(w, message, 13, { color: INK, lines: 4, shrink: 0.8 });
}

const family = config.widgetFamily || "medium";
const w = new ListWidget();
if (!family.startsWith("accessory")) {
  w.backgroundColor = BG;
  w.setPadding(14, 14, 14, 14);
}
const d = await load();
w.url = (d && d.open_url) || PIPO_URL + "/dashboard";
if (d.error) errorWidget(w, family, d.error);
else if (family === "accessoryRectangular") lockRectangular(w, d);
else if (family === "accessoryCircular") lockCircular(w, d);
else if (family === "accessoryInline") lockInline(w, d);
else if (family === "small") homeSmall(w, d);
else if (family === "large" || family === "extraLarge") homeLarge(w, d);
else homeMedium(w, d);
w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);

if (config.runsInWidget) Script.setWidget(w);
else await w.presentMedium();
Script.complete();
`;
