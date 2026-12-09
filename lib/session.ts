import { base64url, hmac, requireSecret, safeEqual } from "./crypto";

export const SESSION_COOKIE = "td_session";
export const SESSION_DAYS = 30;

export async function createToken(userId: string, now = Date.now()): Promise<string> {
  const body = `${userId}.${now + SESSION_DAYS * 86_400_000}`;
  return `${body}.${base64url(await hmac(requireSecret("SESSION_SECRET"), body))}`;
}

export async function readToken(token: string | undefined, now = Date.now()): Promise<string | null> {
  const [userId, exp, sig] = (token ?? "").split(".");
  if (!userId || !exp || !sig || Number(exp) < now) return null;
  const expected = base64url(await hmac(requireSecret("SESSION_SECRET"), `${userId}.${exp}`));
  return safeEqual(sig, expected) ? userId : null;
}
