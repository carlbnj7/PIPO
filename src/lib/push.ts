"use client";

import { createClient } from "@/lib/supabase/client";

let publicKeyPromise: Promise<string | null> | null = null;

/** Public VAPID key from the server (derived from PUSH_DISPATCH_SECRET). null = push not set up. */
function getPublicKey(): Promise<string | null> {
  publicKeyPromise ??= fetch("/api/push/public-key")
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { publicKey?: string } | null) => j?.publicKey ?? null)
    .catch(() => {
      publicKeyPromise = null; // offline: try again next time
      return null;
    });
  return publicKeyPromise;
}

export type PushStatus =
  | "unsupported" // browser has no Push API (or iOS outside an installed app)
  | "unconfigured" // server has no VAPID key
  | "denied" // user blocked notifications in browser/OS settings
  | "off"
  | "on";

export function pushSupported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration() {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) return existing;
  // Development builds don't auto-register the worker; push still needs it.
  return navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

export async function getPushStatus(): Promise<PushStatus> {
  if (!pushSupported()) return "unsupported";
  if (!(await getPublicKey())) return "unconfigured";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

/** Asks for permission, subscribes this device and saves it for the signed-in user. */
export async function enablePush(): Promise<PushStatus> {
  if (!pushSupported()) return "unsupported";
  const publicKey = await getPublicKey();
  if (!publicKey) return "unconfigured";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";

  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));
  const json = sub.toJSON();
  const { error } = await createClient().rpc("register_push_subscription", {
    p_endpoint: sub.endpoint,
    p_p256dh: json.keys?.p256dh ?? "",
    p_auth: json.keys?.auth ?? "",
    p_user_agent: navigator.userAgent,
  });
  if (error) {
    await sub.unsubscribe().catch(() => {});
    throw error;
  }
  return "on";
}

/** Stops push on this device and forgets it on the server. Safe to call when already off. */
export async function disablePush(): Promise<void> {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await createClient().rpc("unregister_push_subscription", { p_endpoint: sub.endpoint });
  await sub.unsubscribe().catch(() => {});
}
