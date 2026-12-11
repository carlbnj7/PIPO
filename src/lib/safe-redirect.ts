/**
 * Where to send someone after signing in. Only paths on this site are allowed, so a link like
 * /login?next=//evil.example or /login?next=/\evil.example can't bounce people to another website.
 */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  // Browsers read "\" as "/" and drop tabs and newlines, so "/\x" and "/\t/x" would leave the site.
  if (!next || next.length > 512 || !next.startsWith("/") || /[\\\u0000-\u001f\u007f]/.test(next)) return fallback;
  try {
    const base = "https://pipo.invalid";
    const url = new URL(next, base);
    if (url.origin !== base) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}

/** Messages the login page shows for a ?error= code. Free text from the address bar is never shown. */
export const LOGIN_ERRORS = {
  link_invalid: "That link is invalid or has expired. Please try again.",
  reset_other_browser: "Open the reset link in the same browser where you asked for it, or request a new one.",
} as const;

export type LoginErrorCode = keyof typeof LOGIN_ERRORS;

export function loginErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  return Object.prototype.hasOwnProperty.call(LOGIN_ERRORS, code) ? LOGIN_ERRORS[code as LoginErrorCode] : LOGIN_ERRORS.link_invalid;
}
