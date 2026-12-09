import { NextResponse } from "next/server";
import { sameOrigin, sessionCookie } from "@/lib/auth";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const res = new NextResponse(null, { status: 303, headers: { Location: "/" } });
  res.cookies.set(sessionCookie.name, "", { ...sessionCookie.options, maxAge: 0 });
  return res;
}
