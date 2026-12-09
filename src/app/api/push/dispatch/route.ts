import "server-only";
import { timingSafeEqual } from "node:crypto";
import webpush, { type PushSubscription, WebPushError } from "web-push";
import { createClient } from "@supabase/supabase-js";
import { getSiteUrl, getSupabaseEnv } from "@/lib/env";
import { getPushSecret, getVapidKeys } from "@/lib/vapid";

/**
 * Receives new notifications from the database (pg_net, see the push migration) and delivers
 * them to the user's devices with Web Push. Authenticated with PUSH_DISPATCH_SECRET; uses only
 * the public anon key to prune dead subscriptions through a secret-checked RPC.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface DispatchBody {
  notification: { id: string; type: string; title: string; body: string; link: string | null };
  subscriptions: PushSubscription[];
}

function authorized(header: string | null, secret: string) {
  const given = Buffer.from(header?.replace(/^Bearer\s+/i, "") ?? "");
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function vapidSubject() {
  if (process.env.VAPID_SUBJECT) return process.env.VAPID_SUBJECT;
  const site = process.env.NEXT_PUBLIC_SITE_URL ? getSiteUrl() : process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : getSiteUrl();
  return site.startsWith("https://") ? site : "mailto:pipo@localhost";
}

export async function POST(request: Request) {
  const secret = getPushSecret();
  const keys = getVapidKeys();
  if (!secret || !keys) {
    return Response.json({ error: "Push is not configured" }, { status: 503 });
  }
  if (!authorized(request.headers.get("authorization"), secret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: DispatchBody;
  try {
    body = (await request.json()) as DispatchBody;
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const { notification: n, subscriptions } = body;
  if (!n?.title || !Array.isArray(subscriptions) || subscriptions.length > 50) {
    return Response.json({ error: "Invalid payload" }, { status: 400 });
  }

  webpush.setVapidDetails(vapidSubject(), keys.publicKey, keys.privateKey);
  const payload = JSON.stringify({
    id: n.id,
    title: n.title,
    body: n.body,
    url: n.link || "/notifications",
    // Budget alerts for the same month replace each other (70% → 90% → over); everything else stacks.
    tag: n.type.startsWith("budget") ? "budget" : n.id,
  });
  const urgent = n.type === "bill_due" || n.type === "budget_exceeded";

  const results = await Promise.allSettled(
    subscriptions.map((sub) => webpush.sendNotification(sub, payload, { TTL: 60 * 60 * 24, urgency: urgent ? "high" : "normal", timeout: 8000 })),
  );

  const gone = results
    .map((r, i) => (r.status === "rejected" && r.reason instanceof WebPushError && (r.reason.statusCode === 404 || r.reason.statusCode === 410) ? subscriptions[i].endpoint : null))
    .filter((e): e is string => !!e);
  if (gone.length) {
    const { url, anonKey } = getSupabaseEnv();
    const db = createClient(url, anonKey, { auth: { persistSession: false } });
    await Promise.all(gone.map((endpoint) => db.rpc("prune_push_subscription", { p_secret: secret, p_endpoint: endpoint })));
  }

  const sent = results.filter((r) => r.status === "fulfilled").length;
  return Response.json({ sent, failed: results.length - sent, pruned: gone.length });
}
