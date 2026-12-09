import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { verifyUnsubscribe } from "@/lib/unsubscribe";

/** Handles both the confirm button and mail clients' RFC 8058 one-click POST. The signed link is the credential. */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const userId = url.searchParams.get("u");
  if (!(await verifyUnsubscribe(userId, url.searchParams.get("t")))) {
    return NextResponse.json({ error: "Invalid link" }, { status: 400 });
  }
  await query(`UPDATE user_preferences SET email_enabled = false WHERE user_id = $1`, [userId]);
  const form = await req.formData().catch(() => null);
  if (form?.get("source") === "page") {
    return new NextResponse(null, { status: 303, headers: { Location: "/unsubscribe?done=1" } });
  }
  return NextResponse.json({ ok: true });
}
