import { base64url, hmac, requireSecret, safeEqual } from "./crypto";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sign = async (userId: string) => base64url(await hmac(requireSecret("SESSION_SECRET"), `unsub:${userId}`));

export async function unsubscribeUrl(userId: string): Promise<string> {
  const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
  return `${base}/unsubscribe?u=${userId}&t=${await sign(userId)}`;
}

export async function verifyUnsubscribe(userId: string | null, token: string | null): Promise<boolean> {
  return Boolean(userId && token && UUID.test(userId) && safeEqual(token, await sign(userId)));
}
