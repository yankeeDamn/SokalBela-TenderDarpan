// Web Crypto only, so this runs unchanged on Cloudflare Workers and Node.
const enc = new TextEncoder();

export async function hmac(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

export const base64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
export const base64url = (b: Uint8Array) => base64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function requireSecret(name: string): string {
  const v = process.env[name];
  if (!v || v.length < 16) throw new Error(`${name} is missing or too short`);
  return v;
}
