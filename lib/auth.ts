import { cookies } from "next/headers";
import { query } from "./db";
import { readToken, SESSION_COOKIE, SESSION_DAYS } from "./session";

export interface User {
  id: string;
  full_name: string;
  whatsapp_number: string;
  email: string;
  subscription_status: "TRIAL" | "ACTIVE" | "EXPIRED";
  expires_at: string;
  email_verified_at: string | null;
  whatsapp_verified_at: string | null;
  entitled: boolean;
}

export async function getCurrentUser(): Promise<User | null> {
  const id = await readToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!id) return null;
  const rows = await query<User>(
    `SELECT id, full_name, whatsapp_number, email, expires_at, email_verified_at, whatsapp_verified_at,
       CASE WHEN expires_at > now() THEN subscription_status ELSE 'EXPIRED' END AS subscription_status,
       (subscription_status <> 'EXPIRED' AND expires_at > now()) AS entitled
     FROM users WHERE id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export const sessionCookie = {
  name: SESSION_COOKIE,
  options: {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production" && !process.env.NEON_FETCH_ENDPOINT,
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  },
};

/** Blocks cross-site POSTs against cookie-authenticated routes. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") !== "cross-site";
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}
