/**
 * Minimal RFC 4180 CSV writer. Text cells that start with = + - @ are
 * prefixed with ' to prevent spreadsheet formula injection.
 */
export function toCSV<T>(rows: T[], columns: { header: string; value: (row: T) => string | number | null | undefined }[]): string {
  const escape = (v: string | number | null | undefined) => {
    if (v === null || v === undefined) return "";
    if (typeof v === "number") return String(v);
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.map((c) => escape(c.header)).join(",")];
  for (const row of rows) lines.push(columns.map((c) => escape(c.value(row))).join(","));
  // BOM so Excel opens UTF-8 (₱) correctly
  return "﻿" + lines.join("\r\n");
}
