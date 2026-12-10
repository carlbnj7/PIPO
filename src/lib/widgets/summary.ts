/** Raw data from public.widget_summary(). Money arrives as numbers or numeric strings. */
export interface WidgetRaw {
  name: string | null;
  today: string;
  hide_amounts: boolean;
  balance: number | string;
  savings_total: number | string;
  income_month: number | string;
  expense_month: number | string;
  budget_total: number | string | null;
  bills: { name: string; amount: number | string; due_date: string; payments_total: number | null; payments_made: number }[];
}

/** What widgets receive: numbers plus ready-to-show text, so widget code stays tiny. */
export interface WidgetSummary {
  v: 1;
  name: string;
  updated_at: string;
  hide_amounts: boolean;
  open_url: string;
  balance: { value: number; text: string };
  savings: { value: number; text: string };
  spent_month: { value: number; text: string };
  budget: { total: number; left: number; left_text: string; percent_used: number; over: boolean } | null;
  /** One line for small and lock-screen widgets. */
  headline: { label: string; text: string };
  bills: { name: string; amount_text: string; due_date: string; due_short: string; due_text: string; overdue: boolean; installment: string | null }[];
}

const HIDDEN = "₱ •••";
const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function num(v: number | string | null | undefined) {
  const n = typeof v === "number" ? v : Number(v ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}
function daysBetween(fromISO: string, toISO: string) {
  return Math.round((Date.parse(toISO + "T00:00:00Z") - Date.parse(fromISO + "T00:00:00Z")) / 86_400_000);
}
export function dueText(today: string, due: string) {
  const d = daysBetween(today, due);
  if (d < -1) return `${-d} days overdue`;
  if (d === -1) return "1 day overdue";
  if (d === 0) return "Due today";
  if (d === 1) return "Due tomorrow";
  return `Due in ${d} days`;
}

export function formatWidgetSummary(raw: WidgetRaw, origin: string, now = new Date()): WidgetSummary {
  const hide = !!raw.hide_amounts;
  const money = (v: number) => (hide ? HIDDEN : peso.format(v));
  const balance = num(raw.balance);
  const spent = num(raw.expense_month);
  const total = raw.budget_total == null ? null : num(raw.budget_total);
  const budget =
    total && total > 0
      ? {
          total,
          left: Math.round((total - spent) * 100) / 100,
          left_text: money(Math.abs(total - spent)),
          percent_used: Math.min(999, Math.round((spent / total) * 100)),
          over: spent > total,
        }
      : null;
  const headline = budget
    ? { label: budget.over ? "Over budget by" : "Left to spend", text: budget.left_text }
    : { label: "Balance", text: money(balance) };
  return {
    v: 1,
    name: raw.name || "",
    updated_at: now.toISOString(),
    hide_amounts: hide,
    open_url: `${origin.replace(/\/$/, "")}/dashboard`,
    balance: { value: hide ? 0 : balance, text: money(balance) },
    savings: { value: hide ? 0 : num(raw.savings_total), text: money(num(raw.savings_total)) },
    spent_month: { value: hide ? 0 : spent, text: money(spent) },
    budget: budget && hide ? { ...budget, total: 0, left: 0 } : budget,
    headline,
    bills: (raw.bills ?? []).slice(0, 3).map((b) => {
      const [, m, d] = b.due_date.split("-").map(Number);
      return {
        name: b.name,
        amount_text: money(num(b.amount)),
        due_date: b.due_date,
        due_short: `${MONTHS[m - 1]} ${d}`,
        due_text: dueText(raw.today, b.due_date),
        overdue: daysBetween(raw.today, b.due_date) < 0,
        installment: b.payments_total ? `${Math.min(b.payments_made + 1, b.payments_total)} of ${b.payments_total}` : null,
      };
    }),
  };
}
