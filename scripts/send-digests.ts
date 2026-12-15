/**
 * One grouped message per user per channel.
 *
 *   tsx scripts/send-digests.ts --mode=daily        new tenders + corrigenda (8:00 AM IST)
 *   tsx scripts/send-digests.ts --mode=corrigendum  corrigenda only (after each scrape)
 */
import "./load-env";
import { pathToFileURL } from "node:url";
import { query } from "../lib/db";
import { TENDER_COLUMNS, type Tender } from "../lib/tenders";
import { matches, type Preferences } from "../lib/matching";
import { inr, istDate, truncate } from "../lib/format";
import { emailContent } from "../lib/notify/digest-email";
export { emailContent } from "../lib/notify/digest-email";
import { sendEmail } from "../lib/notify/email";
import { unsubscribeUrl } from "../lib/unsubscribe";
import { sendTemplate, whatsappConfigured } from "../lib/notify/whatsapp";

export type Mode = "daily" | "corrigendum";
type Channel = "WHATSAPP" | "EMAIL";

interface Recipient extends Preferences {
  id: string; full_name: string; email: string; whatsapp_number: string;
  email_ok: boolean; whatsapp_ok: boolean;
}

const appUrl = () => (process.env.APP_URL ?? "").replace(/\/$/, "");

/**
 * Reserve rows BEFORE sending so parallel or repeated runs cannot double-send.
 * A new tender is announced once; a corrigendum once per revision (content_hash).
 */
export const CLAIM_SQL = `
INSERT INTO alert_logs (user_id, tender_id, channel, content_hash)
SELECT $1::uuid, c.tender_id, $2::text, c.content_hash
FROM unnest($3::bigint[], $4::text[], $5::boolean[]) AS c(tender_id, content_hash, is_corrigendum)
WHERE c.is_corrigendum OR NOT EXISTS (
  SELECT 1 FROM alert_logs a WHERE a.user_id = $1::uuid AND a.tender_id = c.tender_id AND a.channel = $2::text)
ON CONFLICT (user_id, tender_id, channel, content_hash) DO NOTHING
RETURNING id, tender_id`;

async function candidates(mode: Mode): Promise<Tender[]> {
  // 30h (not 24h) absorbs late GitHub cron runs; alert_logs prevents repeats.
  const where = mode === "daily"
    ? `(created_at > now() - interval '30 hours' OR (is_corrigendum AND revised_at > now() - interval '30 hours'))`
    : `is_corrigendum AND revised_at > now() - interval '12 hours'`;
  return query<Tender>(
    `SELECT ${TENDER_COLUMNS} FROM tenders
     WHERE ${where} AND (closing_at IS NULL OR closing_at > now())
     ORDER BY closing_at ASC NULLS LAST`,
  );
}

export function whatsappSummary(tenders: Tender[]): string {
  const top = tenders.slice(0, 3).map((t, i) =>
    `${i + 1}) ${truncate(t.title, 90)} (${t.district ?? "WB"}, closes ${istDate(t.closing_at, false)})`);
  const more = tenders.length - top.length;
  return top.join(" • ") + (more > 0 ? ` • +${more} more` : "");
}


async function deliver(channel: Channel, user: Recipient, tenders: Tender[], mode: Mode, key: string) {
  if (channel === "EMAIL") {
    const unsub = await unsubscribeUrl(user.id);
    await sendEmail({
      to: user.email, ...emailContent(user.full_name, tenders, mode, unsub), idempotencyKey: key,
      headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    });
    return;
  }
  const template = mode === "daily"
    ? process.env.WHATSAPP_DIGEST_TEMPLATE || "tender_daily_digest"
    : process.env.WHATSAPP_CORRIGENDUM_TEMPLATE || "tender_corrigendum_alert";
  await sendTemplate(user.whatsapp_number, template,
    [user.full_name, String(tenders.length), whatsappSummary(tenders), `${appUrl()}/dashboard`]);
}

export async function runDigests(mode: Mode, dryRun = false) {
  if (!dryRun && !appUrl()) throw new Error("APP_URL is not set");
  if (!dryRun) await query(`UPDATE users SET subscription_status = 'EXPIRED' WHERE expires_at <= now() AND subscription_status <> 'EXPIRED'`);
  // Rows left PENDING by a crashed run are released for retry.
  if (!dryRun) await query(`DELETE FROM alert_logs WHERE status = 'PENDING' AND sent_at < now() - interval '1 hour'`);

  const tenders = await candidates(mode);
  const users = await query<Recipient>(
    `SELECT u.id, u.full_name, u.email, u.whatsapp_number,
       p.districts, p.categories, p.keywords, p.exclude_keywords,
       (p.email_enabled AND u.email_verified_at IS NOT NULL) AS email_ok,
       (p.whatsapp_enabled AND u.whatsapp_verified_at IS NOT NULL) AS whatsapp_ok
     FROM users u JOIN user_preferences p ON p.user_id = u.id
     WHERE u.subscription_status IN ('TRIAL','ACTIVE') AND u.expires_at > now()`,
  );
  const stats = { mode, dryRun, users: users.length, candidates: tenders.length, sent: 0, failed: 0, matchedUsers: 0, matchedTenders: 0, eligibleEmail: 0, eligibleWhatsapp: 0, emailConfigured: Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM), whatsappConfigured: whatsappConfigured() };
  if (!tenders.length) return stats;
  if (!whatsappConfigured()) console.warn("WhatsApp is not configured: skipping that channel");

  for (const user of users) {
    const matched = tenders.filter((t) => matches(t, user));
    if (!matched.length) continue;
    stats.matchedUsers++;
    stats.matchedTenders += matched.length;
    if (user.email_ok) stats.eligibleEmail++;
    if (user.whatsapp_ok) stats.eligibleWhatsapp++;
    // Preview is strictly read-only: no claims, status changes, or provider calls.
    if (dryRun) continue;
    const channels: Channel[] = [
      ...(user.whatsapp_ok && whatsappConfigured() ? (["WHATSAPP"] as const) : []),
      ...(user.email_ok && stats.emailConfigured ? (["EMAIL"] as const) : []),
    ];
    for (const channel of channels) {
      const claimed = await query<{ id: string; tender_id: string }>(CLAIM_SQL, [
        user.id, channel, matched.map((t) => t.id), matched.map((t) => t.content_hash), matched.map((t) => t.is_corrigendum),
      ]);
      if (!claimed.length) continue;
      const ids = new Set(claimed.map((c) => String(c.tender_id)));
      const logIds = claimed.map((c) => c.id);
      try {
        await deliver(channel, user, matched.filter((t) => ids.has(String(t.id))), mode, `digest-${logIds[0]}`);
        await query(`UPDATE alert_logs SET status = 'SENT', sent_at = now() WHERE id = ANY($1::bigint[])`, [logIds]);
        stats.sent++;
      } catch (e) {
        await query(`DELETE FROM alert_logs WHERE id = ANY($1::bigint[])`, [logIds]);
        stats.failed++;
        console.error(`${channel} to user ${user.id} failed: ${(e as Error).message}`);
      }
      await new Promise((r) => setTimeout(r, 600)); // stay under provider rate limits
    }
  }
  return stats;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const mode: Mode = process.argv.includes("--mode=corrigendum") ? "corrigendum" : "daily";
  runDigests(mode, process.argv.includes("--dry-run"))
    .then((s) => { console.log(JSON.stringify(s)); if (s.failed) process.exitCode = 1; })
    .catch((e) => { console.error(e); process.exit(1); });
}
