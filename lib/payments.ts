import { query } from "./db";
import { PLANS } from "./constants";
import { escapeHtml, sendEmail } from "./notify/email";

/**
 * Marks the order PAID and extends the pass in ONE statement. The row lock on the
 * payment makes replays and concurrent webhook + return-page checks a no-op.
 */
export const ACTIVATE_SQL = `
WITH paid AS (
  UPDATE payments SET status = 'PAID'
  WHERE cf_order_id = $1 AND status <> 'PAID' AND amount_inr = $2::numeric
  RETURNING user_id, plan_code
)
UPDATE users u SET
  subscription_status = 'ACTIVE',
  expires_at = GREATEST(u.expires_at, now())
             + make_interval(days => CASE paid.plan_code WHEN 'ANNUAL' THEN ${PLANS.ANNUAL.days} ELSE ${PLANS.MONTHLY.days} END)
FROM paid WHERE u.id = paid.user_id
RETURNING u.id, u.expires_at`;

export async function activateOrder(orderId: string, amount: number): Promise<boolean> {
  return (await query(ACTIVATE_SQL, [orderId, amount])).length > 0;
}

export async function sendReceipt(orderId: string): Promise<void> {
  const [r] = await query<{ email: string; full_name: string; expires_at: string; plan_code: keyof typeof PLANS; amount_inr: string }>(
    `SELECT u.email, u.full_name, u.expires_at, p.plan_code, p.amount_inr
     FROM payments p JOIN users u ON u.id = p.user_id WHERE p.cf_order_id = $1`, [orderId]);
  if (!r) return;
  const until = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "long" }).format(new Date(r.expires_at));
  const plan = PLANS[r.plan_code].name;
  const text = `Hello ${r.full_name},\n\nThank you. We received ₹${Number(r.amount_inr)} for the ${plan}.\nOrder ID: ${orderId}\nYour access now runs until ${until}.\n\nThis is a payment confirmation. For questions or duplicate charges, reply to this email or see our Refund Policy.\n\nTenderDarpan WB, Sokal Bela Enterprises`;
  await sendEmail({
    to: r.email, subject: `Payment received: ${plan}`, text, idempotencyKey: `receipt-${orderId}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px">${text.split("\n").map((l) => `<p>${escapeHtml(l)}</p>`).join("")}</div>`,
  });
}
