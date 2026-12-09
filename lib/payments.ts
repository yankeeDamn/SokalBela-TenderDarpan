import { query } from "./db";
import { PLANS } from "./constants";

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
