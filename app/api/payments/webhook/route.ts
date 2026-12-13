import { NextResponse } from "next/server";
import { verifyWebhookSignature } from "@/lib/cashfree";
import { activateOrder, sendReceipt } from "@/lib/payments";
import { query } from "@/lib/db";

interface Event {
  type?: string;
  data?: {
    order?: { order_id?: string; order_amount?: number; order_currency?: string };
    payment?: { payment_status?: string };
  };
}

export async function POST(req: Request) {
  const raw = await req.text(); // the signature covers the exact bytes, so verify before parsing
  const valid = await verifyWebhookSignature(
    raw,
    req.headers.get("x-webhook-timestamp"),
    req.headers.get("x-webhook-signature"),
    process.env.CASHFREE_SECRET_KEY ?? "",
  );
  if (!valid) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });

  let event: Event;
  try {
    event = JSON.parse(raw) as Event;
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  const order = event.data?.order;
  const status = event.data?.payment?.payment_status;
  if (!order?.order_id) return NextResponse.json({ ignored: true });

  // A thrown database error returns 500, so Cashfree retries; activation is idempotent.
  if (event.type === "PAYMENT_SUCCESS_WEBHOOK" && status === "SUCCESS" && order.order_currency === "INR") {
    const activated = await activateOrder(order.order_id, Number(order.order_amount));
    if (activated) await sendReceipt(order.order_id).catch((e) => console.error("receipt failed", e));
    return NextResponse.json({ activated });
  }
  if (event.type === "PAYMENT_FAILED_WEBHOOK") {
    await query(`UPDATE payments SET status = 'FAILED' WHERE cf_order_id = $1 AND status = 'CREATED'`, [order.order_id]);
  }
  return NextResponse.json({ ok: true });
}
