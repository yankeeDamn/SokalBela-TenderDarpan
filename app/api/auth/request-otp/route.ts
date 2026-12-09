import { NextResponse } from "next/server";
import { getCurrentUser, sameOrigin } from "@/lib/auth";
import { requestOtp, type Signup } from "@/lib/otp";
import { normalizeEmail, normalizePhone } from "@/lib/validation";
import { whatsappConfigured } from "@/lib/notify/whatsapp";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Forbidden", 403);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return fail("Invalid request");
  const channel = body.channel === "WHATSAPP" ? "WHATSAPP" : "EMAIL";
  if (channel === "WHATSAPP" && !whatsappConfigured()) return fail("WhatsApp codes are unavailable. Please use email.");

  let identifier: string | null;
  let signup: Signup | undefined;
  let userId: string | undefined;

  if (body.mode === "verify") {
    const user = await getCurrentUser();
    if (!user) return fail("Please sign in again", 401);
    identifier = channel === "WHATSAPP" ? user.whatsapp_number : user.email;
    userId = user.id;
  } else {
    identifier = channel === "WHATSAPP" ? normalizePhone(body.whatsapp_number) : normalizeEmail(body.email);
    if (!identifier) return fail(channel === "WHATSAPP" ? "Enter a valid Indian mobile number" : "Enter a valid email");
    if (body.mode === "signup") {
      const whatsapp_number = normalizePhone(body.whatsapp_number);
      const email = normalizeEmail(body.email);
      const full_name = typeof body.full_name === "string" ? body.full_name.trim().slice(0, 80) : "";
      if (!whatsapp_number) return fail("Enter a valid Indian mobile number");
      if (!email) return fail("Enter a valid email");
      if (full_name.length < 2) return fail("Enter your name");
      if (!body.consent) return fail("Please accept the terms to continue");
      signup = { full_name, whatsapp_number, email };
    }
  }

  const ip = req.headers.get("cf-connecting-ip") ?? "unknown";
  try {
    const result = await requestOtp({ identifier, channel, ip, signup, userId });
    if (result === "rate_limited") return fail("Too many codes requested. Try again in 15 minutes.", 429);
  } catch (e) {
    console.error("OTP send failed", e);
    return fail("Could not send the code. Please try again.", 502);
  }
  return NextResponse.json({ identifier });
}
