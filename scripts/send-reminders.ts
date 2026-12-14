/** Nudges users 48h before access ends and for 48h after it lapses. Run once a day. */
import "./load-env";
import { pathToFileURL } from "node:url";
import { query } from "../lib/db";
import { TENDER_COLUMNS, type Tender } from "../lib/tenders";
import { matches, type Preferences } from "../lib/matching";
import { istDate } from "../lib/format";
import { escapeHtml, sendEmail } from "../lib/notify/email";
import { sendTemplate, whatsappConfigured } from "../lib/notify/whatsapp";
import { unsubscribeUrl } from "../lib/unsubscribe";

interface Row extends Preferences {
  id: string; full_name: string; email: string; whatsapp_number: string; expires_at: string;
  kind: "EXPIRING" | "LAPSED"; email_ok: boolean; whatsapp_ok: boolean;
}

export function reminderText(name: string, kind: Row["kind"], expires: string, matched: number, pricingUrl: string) {
  const when = istDate(expires, false);
  const lead = kind === "EXPIRING" ? `Your TenderDarpan WB access ends on ${when}.` : `Your TenderDarpan WB access ended on ${when}.`;
  const body = matched > 0
    ? `${matched} new tender${matched === 1 ? "" : "s"} matched your alert settings in the last 7 days. ${kind === "EXPIRING" ? "After your access ends, alerts stop and values, EMD and portal links are locked." : "Alerts are paused and values, EMD and portal links are locked."}`
    : `${kind === "EXPIRING" ? "After your access ends, alerts stop." : "Alerts are paused."}`;
  return { subject: kind === "EXPIRING" ? `Your access ends ${when}` : "Your tender alerts are paused", lead, body, text: `Hello ${name},\n\n${lead} ${body}\n\nExtend from ₹499 for 30 days: ${pricingUrl}`, pricingUrl, name };
}

export async function runReminders() {
  const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
  if (!base) throw new Error("APP_URL is not set");
  const week = await query<Tender>(`SELECT ${TENDER_COLUMNS} FROM tenders WHERE created_at > now() - interval '7 days'`);
  const users = await query<Row>(
    `SELECT u.id, u.full_name, u.email, u.whatsapp_number, u.expires_at,
       p.districts, p.categories, p.keywords, p.exclude_keywords,
       CASE WHEN u.expires_at > now() THEN 'EXPIRING' ELSE 'LAPSED' END AS kind,
       (p.email_enabled AND u.email_verified_at IS NOT NULL) AS email_ok,
       (p.whatsapp_enabled AND u.whatsapp_verified_at IS NOT NULL) AS whatsapp_ok
     FROM users u JOIN user_preferences p ON p.user_id = u.id
     WHERE u.expires_at BETWEEN now() - interval '48 hours' AND now() + interval '48 hours'`,
  );
  const template = process.env.WHATSAPP_REMINDER_TEMPLATE;
  const stats = { considered: users.length, sent: 0, failed: 0 };

  for (const u of users) {
    const useEmail = u.email_ok && Boolean(process.env.RESEND_API_KEY);
    const useWhatsapp = u.whatsapp_ok && whatsappConfigured() && Boolean(template);
    if (!useEmail && !useWhatsapp) continue;
    const claim = await query(
      `INSERT INTO reminder_logs (user_id, kind, expires_at) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id`,
      [u.id, u.kind, u.expires_at]);
    if (!claim.length) continue;
    const matched = week.filter((t) => matches(t, u)).length;
    const r = reminderText(u.full_name, u.kind, u.expires_at, matched, `${base}/pricing`);
    let ok = false;
    if (useEmail) {
      try {
        const unsub = await unsubscribeUrl(u.id);
        await sendEmail({
          to: u.email, subject: r.subject, text: `${r.text}\n\nUnsubscribe: ${unsub}`,
          html: `<div style="font-family:Arial,sans-serif;max-width:560px"><p>Hello ${escapeHtml(u.full_name)},</p><p>${escapeHtml(`${r.lead} ${r.body}`)}</p>
<p><a href="${escapeHtml(r.pricingUrl)}" style="background:#047857;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Extend from ₹499</a></p>
<p style="font-size:12px;color:#64748b"><a href="${escapeHtml(unsub)}">Unsubscribe from emails</a></p></div>`,
          idempotencyKey: `reminder-${claim[0]!.id}`,
          headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        });
        ok = true;
      } catch (e) { console.error(`reminder email to ${u.id} failed: ${(e as Error).message}`); }
    }
    if (useWhatsapp) {
      try {
        await sendTemplate(u.whatsapp_number, template!, [u.full_name, String(matched), istDate(u.expires_at, false), r.pricingUrl]);
        ok = true;
      } catch (e) { console.error(`reminder whatsapp to ${u.id} failed: ${(e as Error).message}`); }
    }
    if (ok) stats.sent++;
    else { stats.failed++; await query(`DELETE FROM reminder_logs WHERE id = $1`, [claim[0]!.id]); }
  }
  return stats;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  runReminders().then((s) => { console.log(JSON.stringify(s)); if (s.failed) process.exitCode = 1; })
    .catch((e) => { console.error(e); process.exit(1); });
}
