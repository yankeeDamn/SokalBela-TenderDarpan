/**
 * End to end against a real local Postgres:
 *   createdb tdtest && psql tdtest -f schema.sql && npm run build
 *   TEST_DATABASE_URL=postgresql://... npx tsx tests/e2e.ts
 */
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import { startNeonProxy } from "./neon-local-proxy";
import { sent, startMocks, state } from "./mock-services";

const db = process.env.TEST_DATABASE_URL!;
const APP = "http://localhost:3999";
const MOCK = "http://localhost:3998";
Object.assign(process.env, {
  DATABASE_URL: db, NEON_FETCH_ENDPOINT: "http://localhost:3997/sql", APP_URL: APP, SESSION_SECRET: "t".repeat(40),
  RESEND_API_KEY: "re_test", RESEND_API_BASE: MOCK, EMAIL_FROM: "alerts@test.in",
  WHATSAPP_ACCESS_TOKEN: "wa", WHATSAPP_PHONE_NUMBER_ID: "123", WHATSAPP_API_BASE: MOCK,
  CASHFREE_APP_ID: "app", CASHFREE_SECRET_KEY: "cfsecret", CASHFREE_API_BASE: `${MOCK}/pg`,
  TENDER_ADMIN_EMAILS: "ratan@example.com", SCRAPE_DELAY_MS: "10", WB_NEW_PORTAL_URL: `${MOCK}/nicgep/app`, GEM_BASE_URL: MOCK,
});

const proxy = startNeonProxy(db, 3997);
const mocks = startMocks(3998);
const server = spawn("npx", ["next", "start", "-p", "3999"], { env: process.env, stdio: ["ignore", "ignore", "inherit"], detached: true });

let cookie = "";
const post = async (path: string, body: unknown, headers: Record<string, string> = {}) => {
  const res = await fetch(APP + path, { method: "POST", redirect: "manual",
    headers: { "Content-Type": "application/json", Origin: APP, Cookie: cookie, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body) });
  const set = res.headers.get("set-cookie");
  if (set?.startsWith("td_session=")) cookie = set.split(";")[0]!;
  return { status: res.status, data: (await res.json().catch(() => ({}))) as any };
};
const get = async (path: string, withCookie = true) => (await fetch(APP + path, { headers: withCookie ? { Cookie: cookie } : {} })).text();
const lastCode = () => {
  const m = [...sent].reverse().find((s) => s.service === "email" || s.body.template?.name === "tenderdarpan_otp")!;
  return m.service === "email" ? m.body.text.match(/\d{6}/)[0] : m.body.template.components[0].parameters[0].text;
};

try {
  for (let i = 0; ; i++) {
    try { await fetch(APP + "/terms"); break; } catch { if (i > 60) throw new Error("app did not start"); await new Promise((r) => setTimeout(r, 500)); }
  }
  const { query } = await import("../lib/db");
  await query("TRUNCATE alert_logs, payments, user_preferences, otp_codes, users, tenders RESTART IDENTITY CASCADE");

  // ── scrapers ──
  const { openBrowser } = await import("../scripts/scrapers/common");
  const { scrapePortal } = await import("../scripts/scrapers/scrape-wb-tenders");
  const { scrapeGem } = await import("../scripts/scrapers/scrape-gem-wb");
  const { browser, context } = await openBrowser();
  const wb = await scrapePortal(context, "tenders.wb.gov.in", process.env.WB_NEW_PORTAL_URL!);
  const gem = await scrapeGem(context);
  assert.deepEqual([wb.seen, wb.inserted, wb.details, wb.failures], [2, 2, 2, 0]);
  assert.deepEqual([gem.seen, gem.inserted, gem.documents, gem.failures], [1, 1, 1, 0]);
  const rows = await query<any>("SELECT * FROM tenders ORDER BY tender_id");
  assert.deepEqual(rows.map((r) => [r.district, r.category, Number(r.estimated_value), Number(r.emd_amount), r.revised_at]), [
    ["Birbhum", "Civil Works", 2475310, 49506, null],
    ["Birbhum", "Electrical", 850000, 17000, null],
    ["Birbhum", "Medical/Hospital Supplies", 350000, 7000, null],
  ]);
  assert.equal(rows[0].reference_no, "WBZP/NIT-12/2026-27");
  assert.equal((await scrapePortal(context, "tenders.wb.gov.in", process.env.WB_NEW_PORTAL_URL!)).inserted, 0);
  assert.equal((await query("SELECT 1 FROM tenders WHERE revised_at IS NOT NULL")).length, 0, "re-scrape is not a revision");
  console.log("✓ scrapers, parsing, dedupe");

  // ── freemium gating ──
  const home = await get("/?district=Birbhum&q=road", false);
  assert.ok(home.includes("Construction of CC road") && home.includes("Start 7-Day Free WhatsApp Alert Trial to Unlock"));
  assert.ok(home.includes("Limited source coverage"));
  const tenderMap = await get("/map", false);
  for(const marker of ["West Bengal tender map","Birbhum, 3 imported open matches","Kolkata, 0 imported open matches","Browse all 23 districts","q=Rampurhat"]) assert.ok(tenderMap.includes(marker),marker);
  for(const secret of ["2026_ZPHD_900001_1","24,75,310","Cement concrete road with side drain"]) assert.ok(!tenderMap.includes(secret), "map leaked "+secret);
  const pilot = await get("/pilot", false);
  for (const area of ["Regional tender pilot", "Birbhum", "Rampurhat", "Purba Bardhaman", "Paschim Bardhaman", "Official district notices", "permission required"]) assert.ok(pilot.includes(area), area);
  assert.ok(pilot.includes("q=Rampurhat"));
  assert.ok(!pilot.includes("2026_ZPHD_900001_1"), "pilot must not expose gated tender IDs");
  assert.ok((await get("/?q=NoSuchTenderZzz", false)).includes("No imported open tenders match"));
  for (const secret of ["2475310", "24,75,310", "49,506", "Cement concrete road with side drain", "2026_ZPHD_900001_1", "nicgep"]) {
    assert.ok(!home.includes(secret), `leaked to free visitor: ${secret}`);
  }
  console.log("✓ locked fields never reach free visitors");

  // ── signup, trial, verification ──
  const signup = { mode: "signup", channel: "EMAIL", full_name: "Ratan Das", whatsapp_number: "9830012345", email: "ratan@example.com", consent: "on" };
  assert.equal((await post("/api/auth/request-otp", signup, { Origin: "https://evil.example" })).status, 403);
  assert.equal((await post("/api/auth/request-otp", signup)).status, 200);
  const code = lastCode();
  assert.equal((await post("/api/auth/verify-otp", { identifier: signup.email, code: code === "000000" ? "111111" : "000000" })).status, 400);
  assert.equal((await post("/api/auth/verify-otp", { identifier: signup.email, code })).status, 200);
  assert.equal((await post("/api/auth/verify-otp", { identifier: signup.email, code })).status, 400, "code is single use");
  const [user] = await query<any>("SELECT *, extract(epoch FROM expires_at - now())/86400 AS days FROM users");
  assert.equal(user.subscription_status, "TRIAL");
  assert.ok(Number(user.days) > 6.99 && Number(user.days) <= 7);
  assert.equal(user.whatsapp_verified_at, null);
  assert.equal((await post("/api/auth/request-otp", { mode: "verify", channel: "WHATSAPP" })).status, 200);
  assert.equal((await post("/api/auth/verify-otp", { identifier: "919830012345", code: lastCode() })).status, 200);
  assert.ok((await get("/dashboard")).includes("2475310") || (await get("/dashboard")).includes("24,75,310"));
  assert.equal((await post("/api/preferences", { districts: ["Birbhum"], categories: ["Civil Works"], keywords: ["solar", "reagent"],
    exclude_keywords: [], whatsapp_enabled: true, email_enabled: true })).status, 200);
  console.log("✓ OTP signup, 7-day trial, preferences");

  // Verify the authenticated import/monitor flow with an expired record, outside the live digest window.
  const portal = "bidplus.gem.gov.in";
  const record = { tender_id:"GEM/2020/B/123456", title:"Archived electrical notice", department:"Test issuer",
    publisher:"Test issuer", district:"Kolkata", source_url:"https://bidplus.gem.gov.in/showbidDocument/123456",
    closing_at:"2020-12-24T18:00:00+05:30", estimated_value:null, emd_amount:0, evidence:"Test fixture page 1" };
  const batch = { portal, records:[record], permission:"Test fixture only", action:"preview" };
  assert.equal((await fetch(APP+"/api/admin/ingestion",{method:"POST"})).status,403);
  assert.equal((await post("/api/admin/ingestion",batch)).data.records.length,1);
  assert.equal((await post("/api/admin/ingestion",{...batch,action:"import"})).status,400);
  for (const expected of [1,0]) {
    const result=await post("/api/admin/ingestion",{...batch,action:"import",verified:true});
    assert.equal(result.status,200,JSON.stringify(result.data));
    assert.equal(result.data.inserted,expected);
  }
  assert.ok((await get("/admin/ingestion")).includes("Recent runs"));
  console.log("✓ admin preview, verification, atomic import, repeat import and monitoring");

  // ── digests ──
  const { runDigests } = await import("../scripts/send-digests");
  sent.length = 0;
  const beforePreview = await query("SELECT count(*)::int AS n FROM alert_logs");
  const preview = await runDigests("daily", true);
  assert.equal(preview.dryRun, true);
  assert.equal(preview.matchedUsers, 1);
  assert.equal(preview.eligibleEmail, 1);
  assert.equal(preview.eligibleWhatsapp, 1);
  assert.equal(preview.sent, 0);
  assert.equal(sent.length, 0);
  assert.deepEqual(await query("SELECT count(*)::int AS n FROM alert_logs"), beforePreview);
  state.failWhatsapp = true;
  let stats = await runDigests("daily");
  assert.deepEqual([stats.sent, stats.failed], [1, 1]);
  state.failWhatsapp = false;
  stats = await runDigests("daily");
  assert.deepEqual([stats.sent, stats.failed], [1, 0], "failed channel is retried, sent one is not repeated");
  assert.deepEqual(sent.map((s) => s.service), ["email", "whatsapp"]);
  assert.equal(sent[1]!.body.template.components[0].parameters[1].text, "3");
  assert.equal((await runDigests("daily")).sent, 0);
  assert.equal((await runDigests("corrigendum")).sent, 0);
  console.log("✓ one digest per channel, no duplicates, retry after failure");

  state.closing = "15-Jan-2028 05:00 PM";
  await scrapePortal(context, "tenders.wb.gov.in", process.env.WB_NEW_PORTAL_URL!);
  sent.length = 0;
  assert.equal((await runDigests("corrigendum")).sent, 2);
  assert.ok(sent.every((s) => JSON.stringify(s.body).toLowerCase().includes("corrigendum")));
  assert.equal((await runDigests("corrigendum")).sent, 0);
  assert.equal((await runDigests("daily")).sent, 0);
  await browser.close();
  console.log("✓ corrigendum alert sent once per revision");

  // ── public pages, SEO, health ──
  const [{ id: tid }] = await query<any>("SELECT id FROM tenders WHERE tender_id = '2026_ZPHD_900001_1'");
  const publicPage = await get(`/tender/${tid}`, false);
  assert.ok(publicPage.includes("Construction of CC road") && publicPage.includes("Start 7-Day Free"));
  for (const secret of ["24,75,310", "49,506", "Cement concrete", "2026_ZPHD_900001_1"]) assert.ok(!publicPage.includes(secret), `leaked on tender page: ${secret}`);
  assert.ok((await get("/tenders/birbhum", false)).includes("Birbhum e-tenders"));
  assert.equal((await fetch(`${APP}/tenders/atlantis`)).status, 404);
  assert.equal((await fetch(`${APP}/tender/abc`)).status, 404);
  const map = await get("/sitemap.xml", false);
  assert.ok(map.includes(`/tender/${tid}`) && map.includes("/tenders/birbhum"));
  assert.ok((await get("/robots.txt", false)).includes("Disallow: /dashboard"));
  assert.deepEqual(JSON.parse(await get("/api/health", false)), { ok: true });
  console.log("✓ public tender and district pages, sitemap, robots, health");

  // ── CSP does not break the app ──
  {
    const { openBrowser } = await import("../scripts/scrapers/common");
    const b = await openBrowser();
    const page = await b.context.newPage();
    const problems: string[] = [];
    page.on("console", (m) => { if (/content security policy/i.test(m.text())) problems.push(m.text()); });
    page.on("pageerror", (e) => problems.push(e.message));
    const res = await page.goto(`${APP}/onboarding`);
    assert.ok(res!.headers()["content-security-policy"], "CSP header present");
    await page.getByText("Already registered? Sign in").click();
    await page.getByRole("heading", { name: "Sign in" }).waitFor();
    assert.deepEqual(problems, []);
    await b.browser.close();
  }
  console.log("✓ CSP header on, page still hydrates");

  // ── payments ──
  const order = await post("/api/payments/create-order", { plan: "MONTHLY" });
  assert.equal(order.data.paymentSessionId, "session_test");
  const hook = (orderId: string, amount: number, secret = "cfsecret") => {
    const raw = JSON.stringify({ type: "PAYMENT_SUCCESS_WEBHOOK", data: { order: { order_id: orderId, order_amount: amount, order_currency: "INR" }, payment: { payment_status: "SUCCESS" } } });
    const ts = String(Date.now());
    return post("/api/payments/webhook", raw, { Origin: "", "x-webhook-timestamp": ts, "x-webhook-signature": createHmac("sha256", secret).update(ts + raw).digest("base64") });
  };
  const days = async () => Number((await query<any>("SELECT extract(epoch FROM expires_at - now())/86400 AS d FROM users"))[0].d);
  assert.equal((await hook(order.data.orderId, 499, "wrong")).status, 401);
  assert.equal((await hook(order.data.orderId, 1)).data.activated, false, "amount mismatch");
  const parallel = await Promise.all([1, 2, 3, 4].map(() => hook(order.data.orderId, 499)));
  assert.equal(parallel.filter((r) => r.data.activated).length, 1);
  assert.ok(Math.abs((await days()) - 37) < 0.01, "30 days added on top of the trial, once");
  const annual = await post("/api/payments/create-order", { plan: "ANNUAL" });
  assert.ok((await get(`/payment/status?order_id=${annual.data.orderId}`)).includes("not confirmed"));
  state.cashfreeStatus = "PAID";
  assert.ok((await get(`/payment/status?order_id=${annual.data.orderId}`)).includes("Payment successful"));
  await hook(annual.data.orderId, 3999);
  assert.ok(Math.abs((await days()) - 402) < 0.01);
  console.log("✓ Cashfree order, signature check, idempotent activation");

  // receipts: one per paid order, even though the webhook and return page both ran
  const receipts = sent.filter((m) => m.service === "email" && String(m.body.subject).startsWith("Payment received"));
  assert.equal(receipts.length, 2);

  // ── reminders and unsubscribe ──
  const { runReminders } = await import("../scripts/send-reminders");
  sent.length = 0;
  await query("UPDATE users SET expires_at = now() + interval '1 day'");
  assert.equal((await runReminders()).sent, 1);
  assert.equal((await runReminders()).sent, 0, "same cycle is not reminded twice");
  assert.ok(String(sent[0]!.body.subject).startsWith("Your access ends"));
  assert.equal(sent[0]!.body.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  await query("UPDATE users SET expires_at = now() - interval '1 hour'");
  assert.equal((await runReminders()).sent, 1, "lapsed reminder is a separate message");
  assert.equal(sent[1]!.body.subject, "Your tender alerts are paused");
  const link = sent[0]!.body.headers["List-Unsubscribe"].slice(1, -1) as string;
  assert.ok((await get(link.replace(/^https?:\/\/[^/]+/, ""), false)).includes("Stop email digests?"));
  const bad = await fetch(`${APP}/api/unsubscribe?${link.split("?")[1]!.replace(/t=./, "t=x")}`, { method: "POST" });
  assert.equal(bad.status, 400);
  const oneClick = await fetch(`${APP}/api/unsubscribe?${link.split("?")[1]}`, { method: "POST", body: "List-Unsubscribe=One-Click", headers: { "Content-Type": "application/x-www-form-urlencoded" } });
  assert.equal(oneClick.status, 200);
  assert.equal((await query<any>("SELECT email_enabled FROM user_preferences"))[0].email_enabled, false);
  sent.length = 0;
  await query("UPDATE users SET expires_at = now() + interval '1 day'");
  assert.equal((await runReminders()).sent, 0, "unsubscribed users get no reminder email");
  assert.equal(sent.length, 0);
  console.log("✓ receipts, trial reminders, one-click unsubscribe");

  // ── expiry ──
  await query("UPDATE users SET expires_at = now() - interval '1 minute'");
  const expired = await get("/dashboard");
  assert.ok(expired.includes("Alerts are paused") && !expired.includes("24,75,310") && !expired.includes("Cement concrete"));
  assert.equal((await runDigests("daily")).users, 0);
  console.log("✓ expired users are locked and get no alerts\nALL END-TO-END CHECKS PASSED");
} finally {
  process.kill(-server.pid!);
  mocks.close();
  await proxy.close();
}
