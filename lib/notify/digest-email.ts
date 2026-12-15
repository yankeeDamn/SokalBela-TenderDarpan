import type { Tender } from "../tenders";
import { inr, istDate } from "../format";
import { escapeHtml } from "./email";

export function emailContent(name: string, tenders: Tender[], mode: "daily" | "corrigendum", unsubUrl = "") {
  const heading = mode === "daily"
    ? `${tenders.length} tender${tenders.length === 1 ? "" : "s"} matched your alerts`
    : `Corrigendum on ${tenders.length} matched tender${tenders.length === 1 ? "" : "s"}`;
  const shown = tenders.slice(0, 40);
  const facts = (t: Tender) =>
    `${t.district ?? "West Bengal"} · closes ${istDate(t.closing_at)} · value ${inr(t.estimated_value)} · EMD ${inr(t.emd_amount)}`;
  const footer = `Verify on the official portal before bidding. Manage alerts: ${(process.env.APP_URL ?? "").replace(/\/$/, "")}/dashboard` +
    (unsubUrl ? ` · Unsubscribe from emails: ${unsubUrl}` : "");
  const html = `<div style="font-family:Arial,sans-serif;max-width:640px;color:#0f172a">
<p>Hello ${escapeHtml(name)},</p><h2 style="font-size:18px">${heading}</h2>
${shown.map((t) => `<div style="border:1px solid #e2e8f0;border-radius:8px;padding:12px;margin-bottom:10px">
<strong>${t.is_corrigendum ? "[Corrigendum] " : ""}${escapeHtml(t.title)}</strong><br>
<span style="color:#475569">${escapeHtml(t.department ?? "")}</span><br>${escapeHtml(facts(t))}<br>
<span style="font-size:12px">${escapeHtml(t.tender_id)}</span> · <a href="${escapeHtml(t.source_url)}">Official portal</a></div>`).join("")}
${tenders.length > shown.length ? `<p>…and ${tenders.length - shown.length} more on your dashboard.</p>` : ""}
<p style="font-size:12px;color:#64748b">${escapeHtml(footer)}</p></div>`;
  const text = [`Hello ${name},`, heading, "",
    ...shown.map((t) => `- ${t.title}\n  ${facts(t)}\n  ${t.tender_id} ${t.source_url}`), "", footer].join("\n");
  return { subject: `TenderDarpan WB: ${heading}`, html, text };
}
