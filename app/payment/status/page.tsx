import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { fetchCashfreeOrder } from "@/lib/cashfree";
import { activateOrder, sendReceipt } from "@/lib/payments";
import { query } from "@/lib/db";

export const metadata: Metadata = { title: "Payment status" };
export const dynamic = "force-dynamic";

/** Return page. Also reconciles with Cashfree in case the webhook is delayed. */
export default async function PaymentStatus({ searchParams }: { searchParams: Promise<{ order_id?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/onboarding");
  const { order_id = "" } = await searchParams;
  const [payment] = await query<{ status: string }>(
    `SELECT status FROM payments WHERE cf_order_id = $1 AND user_id = $2`, [order_id, user.id]);

  let paid = payment?.status === "PAID";
  if (payment && !paid) {
    try {
      const order = await fetchCashfreeOrder(order_id);
      if (order.order_status === "PAID" && order.order_currency === "INR") {
        if (await activateOrder(order_id, order.order_amount)) await sendReceipt(order_id).catch(() => {});
        paid = true;
      }
    } catch (e) {
      console.error("order reconcile failed", e);
    }
  }

  return (
    <div className="card mx-auto max-w-md text-center">
      <h1 className="text-xl font-bold">{!payment ? "Order not found" : paid ? "Payment successful" : "Payment not confirmed yet"}</h1>
      <p className="mt-2 text-slate-600">
        {paid
          ? "Your pass is active."
          : "If money left your account, refresh this page in a few minutes. Please do not pay twice."}
      </p>
      {order_id && <p className="mt-2 text-xs break-all text-slate-500">Order: {order_id}</p>}
      <div className="mt-4 flex justify-center gap-2">
        <Link href="/dashboard" className="btn">Go to dashboard</Link>
        {!paid && <Link href="/contact" className="btn-outline">Contact support</Link>}
      </div>
    </div>
  );
}
