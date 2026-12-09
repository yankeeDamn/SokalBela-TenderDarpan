import { NextResponse } from "next/server";
import { getCurrentUser, sameOrigin, sessionCookie } from "@/lib/auth";
import { verifyOtp } from "@/lib/otp";
import { createToken } from "@/lib/session";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { identifier?: unknown; code?: unknown } | null;
  if (typeof body?.identifier !== "string" || typeof body.code !== "string" || !/^\d{6}$/.test(body.code)) {
    return NextResponse.json({ error: "Enter the 6-digit code" }, { status: 400 });
  }
  const current = await getCurrentUser();
  const result = await verifyOtp(body.identifier, body.code, current?.id ?? null);
  if (!result.ok) {
    const error = result.reason === "no_account"
      ? "No account found for this contact. Choose “Start a free trial”."
      : "That code is wrong or has expired.";
    return NextResponse.json({ error }, { status: 400 });
  }
  const res = NextResponse.json({ created: result.created });
  res.cookies.set(sessionCookie.name, await createToken(result.userId), sessionCookie.options);
  return res;
}
