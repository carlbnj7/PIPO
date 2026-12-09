import { getVapidKeys } from "@/lib/vapid";

/** The public VAPID key devices subscribe with (safe to share). 404 when push isn't configured. */
export const dynamic = "force-dynamic";

export function GET() {
  const keys = getVapidKeys();
  if (!keys) return Response.json({ configured: false }, { status: 404 });
  return Response.json({ configured: true, publicKey: keys.publicKey }, { headers: { "Cache-Control": "private, max-age=3600" } });
}
