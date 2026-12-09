import { NextResponse } from "next/server";
import { getCurrentUser, sameOrigin } from "@/lib/auth";
import { createCashfreeOrder } from "@/lib/cashfree";
import { PLANS, type PlanCode } from "@/lib/constants";
import { query } from "@/lib/db";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please sign in again" }, { status: 401 });
  const { plan: code } = ((await req.json().catch(() => ({}))) ?? {}) as { plan?: string };
  if (!code || !Object.hasOwn(PLANS, code)) return NextResponse.json({ error: "Unknown plan" }, { status: 400 });
  const plan = PLANS[code as PlanCode];

  const appUrl = process.env.APP_URL?.replace(/\/$/, "");
  if (!appUrl) return NextResponse.json({ error: "Payments are not configured" }, { status: 500 });

  const orderId = `TD_${crypto.randomUUID().replace(/-/g, "")}`;
  await query(`INSERT INTO payments (user_id, cf_order_id, plan_code, amount_inr) VALUES ($1,$2,$3,$4)`,
    [user.id, orderId, plan.code, plan.amount]);
  try {
    const order = await createCashfreeOrder({
      orderId,
      amount: plan.amount,
      customer: { id: user.id, name: user.full_name, email: user.email, phone: user.whatsapp_number },
      returnUrl: `${appUrl}/payment/status?order_id=${orderId}`,
      notifyUrl: `${appUrl}/api/payments/webhook`,
    });
    return NextResponse.json({ orderId, paymentSessionId: order.payment_session_id });
  } catch (e) {
    console.error("create order failed", e);
    await query(`UPDATE payments SET status = 'FAILED' WHERE cf_order_id = $1 AND status = 'CREATED'`, [orderId]);
    return NextResponse.json({ error: "Could not start the payment. Please try again." }, { status: 502 });
  }
}
