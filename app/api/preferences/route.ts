import { NextResponse } from "next/server";
import { getCurrentUser, sameOrigin } from "@/lib/auth";
import { query } from "@/lib/db";
import { cleanPreferences } from "@/lib/validation";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please sign in again" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const p = cleanPreferences(body);
  await query(
    `INSERT INTO user_preferences (user_id, districts, categories, keywords, exclude_keywords, whatsapp_enabled, email_enabled)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (user_id) DO UPDATE SET districts = $2, categories = $3, keywords = $4,
       exclude_keywords = $5, whatsapp_enabled = $6, email_enabled = $7`,
    [user.id, p.districts, p.categories, p.keywords, p.exclude_keywords, p.whatsapp_enabled, p.email_enabled],
  );
  return NextResponse.json({ ok: true });
}
