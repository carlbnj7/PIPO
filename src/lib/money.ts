import type { Money } from "./types";

/**
 * All arithmetic on money is done in integer centavos to avoid floating point
 * drift (0.1 + 0.2 !== 0.3). Values from Postgres NUMERIC arrive as numbers or
 * strings; both are accepted.
 */
export function toCents(value: Money | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

/** Normalises any money value to a 2-decimal number. */
export function money(value: Money | null | undefined): number {
  return fromCents(toCents(value));
}

export function sumMoney(values: Array<Money | null | undefined>): number {
  return fromCents(values.reduce<number>((acc, v) => acc + toCents(v), 0));
}

export function subMoney(a: Money, b: Money): number {
  return fromCents(toCents(a) - toCents(b));
}

/** Percentage change from previous to current. Returns null when there is no baseline. */
export function percentChange(current: Money, previous: Money): number | null {
  const c = toCents(current);
  const p = toCents(previous);
  if (p === 0) return c === 0 ? 0 : null;
  return ((c - p) / Math.abs(p)) * 100;
}

/** Safe percentage (0–∞) of part over whole. */
export function percentOf(part: Money, whole: Money): number {
  const w = toCents(whole);
  if (w <= 0) return 0;
  return (toCents(part) / w) * 100;
}

export const CURRENCIES = [
  { code: "PHP", label: "Philippine Peso", symbol: "₱", locale: "en-PH" },
  { code: "USD", label: "US Dollar", symbol: "$", locale: "en-US" },
  { code: "EUR", label: "Euro", symbol: "€", locale: "de-DE" },
  { code: "GBP", label: "British Pound", symbol: "£", locale: "en-GB" },
  { code: "JPY", label: "Japanese Yen", symbol: "¥", locale: "ja-JP" },
  { code: "SGD", label: "Singapore Dollar", symbol: "S$", locale: "en-SG" },
  { code: "AUD", label: "Australian Dollar", symbol: "A$", locale: "en-AU" },
  { code: "CAD", label: "Canadian Dollar", symbol: "C$", locale: "en-CA" },
  { code: "AED", label: "UAE Dirham", symbol: "AED", locale: "en-AE" },
  { code: "HKD", label: "Hong Kong Dollar", symbol: "HK$", locale: "en-HK" },
  { code: "KRW", label: "South Korean Won", symbol: "₩", locale: "ko-KR" },
] as const;

const formatterCache = new Map<string, Intl.NumberFormat>();

function getFormatter(currency: string, compact: boolean) {
  const key = `${currency}:${compact}`;
  let f = formatterCache.get(key);
  if (!f) {
    const locale = CURRENCIES.find((c) => c.code === currency)?.locale ?? "en-PH";
    f = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      ...(compact
        ? { notation: "compact", maximumFractionDigits: 1 }
        : { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    });
    formatterCache.set(key, f);
  }
  return f;
}

export function formatMoney(value: Money | null | undefined, currency = "PHP", opts?: { compact?: boolean; signed?: boolean }) {
  const n = money(value);
  const formatted = getFormatter(currency, !!opts?.compact).format(Math.abs(n));
  if (n < 0) return `-${formatted}`;
  if (opts?.signed && n > 0) return `+${formatted}`;
  return formatted;
}

export function currencySymbol(currency = "PHP") {
  return CURRENCIES.find((c) => c.code === currency)?.symbol ?? currency;
}

export const HIDDEN_AMOUNT = "••••••";

/** Parses a user-typed amount ("1,250.50") into a positive 2-dp number, or null. */
export function parseAmount(input: string): number | null {
  const cleaned = input.replace(/[,\s₱$]/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0 || n > 999_999_999_999) return null;
  return money(n);
}
