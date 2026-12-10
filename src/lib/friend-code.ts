/** Usernames are 3–20 lowercase letters, numbers, dots or underscores (see profiles_username_format). */
export const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;

/** The link a friend QR code holds: opening it (in PIPO or any camera app) shows the "Add friend" page. */
export function friendLink(username: string, origin: string) {
  return `${origin.replace(/\/$/, "")}/friends/add/${encodeURIComponent(username)}`;
}

/**
 * The username in a scanned friend code, or null when the text isn't one.
 * Accepts the full link (any host: only the username is used, and the person is
 * shown before anything is sent) or a bare "@username".
 */
export function parseFriendCode(text: string): string | null {
  const t = text.trim();
  try {
    const url = new URL(t);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const m = url.pathname.match(/^\/friends\/add\/([^/]+)\/?$/);
    if (!m) return null;
    const u = decodeURIComponent(m[1]).toLowerCase();
    return USERNAME_RE.test(u) ? u : null;
  } catch {
    const u = t.replace(/^@/, "").toLowerCase();
    return t.startsWith("@") && USERNAME_RE.test(u) ? u : null;
  }
}
