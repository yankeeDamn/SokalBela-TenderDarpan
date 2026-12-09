import { base64, hmac, safeEqual } from "./crypto";

const API_VERSION = "2025-01-01";

export const cashfreeMode = () => (process.env.CASHFREE_ENV === "production" ? "production" : "sandbox");

const apiBase = () =>
  process.env.CASHFREE_API_BASE ||
  (cashfreeMode() === "production" ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg");

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const id = process.env.CASHFREE_APP_ID;
  const secret = process.env.CASHFREE_SECRET_KEY;
  if (!id || !secret) throw new Error("Cashfree credentials are not set");
  const res = await fetch(`${apiBase()}${path}`, {
    ...init,
    headers: {
      "x-api-version": API_VERSION,
      "x-client-id": id,
      "x-client-secret": secret,
      "Content-Type": "application/json",
    },
  });
  if (!res.ok) throw new Error(`Cashfree ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as T;
}

export const createCashfreeOrder = (order: {
  orderId: string; amount: number; customer: { id: string; name: string; email: string; phone: string };
  returnUrl: string; notifyUrl: string;
}) =>
  call<{ payment_session_id: string }>("/orders", {
    method: "POST",
    body: JSON.stringify({
      order_id: order.orderId,
      order_amount: order.amount,
      order_currency: "INR",
      customer_details: {
        customer_id: order.customer.id,
        customer_name: order.customer.name,
        customer_email: order.customer.email,
        customer_phone: order.customer.phone.slice(-10),
      },
      order_meta: { return_url: order.returnUrl, notify_url: order.notifyUrl },
    }),
  });

export const fetchCashfreeOrder = (orderId: string) =>
  call<{ order_status: string; order_amount: number; order_currency: string }>(`/orders/${encodeURIComponent(orderId)}`);

/** signature = base64(HMAC-SHA256(timestamp + rawBody, secretKey)) */
export async function verifyWebhookSignature(
  rawBody: string, timestamp: string | null, signature: string | null, secret: string,
): Promise<boolean> {
  if (!timestamp || !signature || !secret) return false;
  return safeEqual(signature, base64(await hmac(secret, timestamp + rawBody)));
}
