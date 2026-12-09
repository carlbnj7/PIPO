import "server-only";
import { createECDH, hkdfSync } from "node:crypto";

/**
 * Web Push (VAPID) keys derived from PUSH_DISPATCH_SECRET, so deploying needs one password
 * instead of a generated key pair. The same secret always yields the same keys, so devices
 * stay subscribed across deploys. Explicit VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (or the older
 * NEXT_PUBLIC_VAPID_PUBLIC_KEY) still take precedence when set.
 */
const P256_ORDER = BigInt("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551");

let cached: { publicKey: string; privateKey: string } | null | undefined;

export function getPushSecret(): string | null {
  const secret = process.env.PUSH_DISPATCH_SECRET?.trim();
  return secret && secret.length >= 32 ? secret : null;
}

export function getVapidKeys(): { publicKey: string; privateKey: string } | null {
  if (cached !== undefined) return cached;
  const explicitPublic = process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const explicitPrivate = process.env.VAPID_PRIVATE_KEY;
  if (explicitPublic && explicitPrivate) {
    cached = { publicKey: explicitPublic, privateKey: explicitPrivate };
    return cached;
  }
  const secret = getPushSecret();
  if (!secret) {
    cached = null;
    return cached;
  }
  for (let counter = 0; ; counter++) {
    const d = Buffer.from(hkdfSync("sha256", secret, "pipo-web-push", `vapid-p256-${counter}`, 32));
    const n = BigInt(`0x${d.toString("hex")}`);
    if (n === BigInt(0) || n >= P256_ORDER) continue; // probability ~2^-32: practically never
    const ecdh = createECDH("prime256v1");
    ecdh.setPrivateKey(d);
    cached = { publicKey: ecdh.getPublicKey().toString("base64url"), privateKey: d.toString("base64url") };
    return cached;
  }
}
