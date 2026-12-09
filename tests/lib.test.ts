import { test } from "node:test";
import assert from "node:assert/strict";
import { districtFromPincode, resolveDistrict } from "../lib/wb-pincodes";
import { classify } from "../lib/categories";
import { hasKeyword, matches } from "../lib/matching";
import { normalizePhone } from "../lib/validation";
import { gate, type Tender } from "../lib/tenders";
import { verifyWebhookSignature } from "../lib/cashfree";
import { createToken, readToken } from "../lib/session";
import { cleanParam } from "../lib/notify/whatsapp";
import { parseIstDate, parseListRow } from "../scripts/scrapers/gepnic-parse";
import { parseBidDocument } from "../scripts/scrapers/gem-parse";
import { disallowed } from "../scripts/scrapers/common";
import { createHmac } from "node:crypto";

test("pincodes map to districts", () => {
  const cases: [string, string | null][] = [["731224", "Birbhum"], ["700091", "Kolkata"], ["713101", "Purba Bardhaman"],
    ["713216", "Paschim Bardhaman"], ["742101", "Murshidabad"], ["721602", "Purba Medinipur"], ["736121", "Alipurduar"],
    ["737101", null], ["110001", null]];
  for (const [pin, district] of cases) assert.equal(districtFromPincode(pin), district, pin);
});

test("work location beats the inviting office", () => {
  assert.equal(resolveDistrict({ workText: "Repair of school at Nalhati", pincode: "700001" }), "Birbhum");
  assert.equal(resolveDistrict({ workText: "Supply of paper", department: "Asansol Municipal Corporation, Kolkata" }), "Paschim Bardhaman");
  assert.equal(resolveDistrict({ workText: "Annual supply", pincode: "731101" }), "Birbhum");
  assert.equal(resolveDistrict({ workText: "Annual supply" }), null);
});

test("categories", () => {
  assert.equal(classify("Construction of CC road and drain"), "Civil Works");
  assert.equal(classify("Installation of solar street light"), "Electrical");
  assert.equal(classify("Supply of surgical reagent"), "Medical/Hospital Supplies");
  assert.equal(classify("Hiring of vehicle"), "Other");
});

test("keyword matching and preferences", () => {
  assert.ok(hasKeyword("Repair of roads", "road"));
  assert.ok(!hasKeyword("Broadband service", "road"));
  const t = { title: "Repair of culvert", department: null, boq_summary: null, district: "Birbhum", category: "Civil Works" };
  const p = { districts: ["Birbhum"], categories: [], keywords: ["culvert"], exclude_keywords: [] };
  assert.ok(matches(t, p));
  assert.ok(!matches(t, { ...p, districts: ["Kolkata"] }));
  assert.ok(!matches(t, { ...p, exclude_keywords: ["repair"] }));
  assert.ok(matches(t, { ...p, keywords: ["solar"], categories: ["Civil Works"] }));
});

test("free visitors never receive locked fields", () => {
  const t = { id: "1", title: "x", estimated_value: "5", emd_amount: "1", boq_summary: "s", source_url: "u", tender_id: "T", reference_no: "R" } as Tender;
  const out = JSON.stringify(gate(t, false));
  for (const key of ["estimated_value", "emd_amount", "boq_summary", "source_url", "tender_id", "reference_no"]) assert.ok(!out.includes(key), key);
});

test("Cashfree signature and session token", async () => {
  const sig = createHmac("sha256", "secret").update("123" + '{"a":1}').digest("base64");
  assert.ok(await verifyWebhookSignature('{"a":1}', "123", sig, "secret"));
  assert.ok(!(await verifyWebhookSignature('{"a":2}', "123", sig, "secret")));
  assert.ok(!(await verifyWebhookSignature('{"a":1}', "123", sig, "")));
  process.env.SESSION_SECRET = "x".repeat(32);
  const token = await createToken("user-1");
  assert.equal(await readToken(token), "user-1");
  assert.equal(await readToken(token.replace("user-1", "user-2")), null);
  assert.equal(await readToken(token, Date.now() + 40 * 86_400_000), null);
});

test("parsers and sanitisers", () => {
  assert.equal(parseIstDate("09-Dec-2026 06:55 PM"), "2026-12-09T13:25:00.000Z");
  const row = parseListRow([{ text: "[Work [Phase II]] [NIT/7][2026_ZPHD_1_1]", href: null }]);
  assert.deepEqual([row?.title, row?.reference_no, row?.tender_id], ["Work [Phase II]", "NIT/7", "2026_ZPHD_1_1"]);
  assert.equal(parseBidDocument("Estimated Bid Value 750000 Consignee 1 ***731224, Rampurhat").pincode, "731224");
  assert.equal(normalizePhone("+91 98300-12345"), "919830012345");
  assert.equal(normalizePhone("12345"), null);
  assert.equal(cleanParam("a\n\n b\t c"), "a b c");
  assert.ok(disallowed("User-agent: *\nDisallow: /nicgep", "/nicgep/app"));
  assert.ok(!disallowed("User-agent: BadBot\nDisallow: /", "/nicgep/app"));
});

test("district slugs and unsubscribe links", async () => {
  const { districtFromSlug, districtSlug } = await import("../lib/seo");
  const { unsubscribeUrl, verifyUnsubscribe } = await import("../lib/unsubscribe");
  const { reminderText } = await import("../scripts/send-reminders");
  assert.equal(districtSlug("Paschim Bardhaman"), "paschim-bardhaman");
  assert.equal(districtFromSlug("north-24-parganas"), "North 24 Parganas");
  assert.equal(districtFromSlug("atlantis"), undefined);
  process.env.SESSION_SECRET = "x".repeat(32);
  process.env.APP_URL = "https://example.in";
  const id = "123e4567-e89b-12d3-a456-426614174000";
  const url = new URL(await unsubscribeUrl(id));
  assert.ok(await verifyUnsubscribe(id, url.searchParams.get("t")));
  assert.ok(!(await verifyUnsubscribe("123e4567-e89b-12d3-a456-426614174001", url.searchParams.get("t"))));
  assert.ok(!(await verifyUnsubscribe("not-a-uuid", "x")));
  const r = reminderText("Ratan", "EXPIRING", "2026-12-12T10:00:00Z", 4, "https://example.in/pricing");
  assert.ok(r.text.includes("4 new tenders") && r.text.includes("https://example.in/pricing"));
  assert.ok(!reminderText("R", "LAPSED", "2026-12-12T10:00:00Z", 0, "u").text.includes("matched"));
});
