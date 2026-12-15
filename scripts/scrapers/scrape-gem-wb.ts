/**
 * Public GeM BidPlus bids with a West Bengal consignee, via "Advance Search →
 * Search by Consignee Location". The page's own request is captured once and then
 * paged through, so token and field names are never hard-coded.
 *
 *   npm run scrape:gem
 */
import "../load-env";
import { collectPortal } from "../ingestion/direct";
import { pathToFileURL } from "node:url";
import type { BrowserContext, Page } from "playwright";
import { extractText, getDocumentProxy } from "unpdf";
import { upsertTender } from "../../lib/tenders";
import { resolveDistrict } from "../../lib/wb-pincodes";
import { classify } from "../../lib/categories";
import { CaptchaWall, DELAY_MS, dumpDebug, knownTenders, markDetailChecked, openBrowser, retry, robotsAllows, sleep } from "./common";
import { parseBidDocument, parseGemResponse, type GemBid } from "./gem-parse";

const BASE = (process.env.GEM_BASE_URL || "https://bidplus.gem.gov.in").replace(/\/$/, "");
const PORTAL = "bidplus.gem.gov.in" as const;
const MAX_PAGES = Number(process.env.GEM_MAX_PAGES ?? 300);
const MAX_DOCS = Number(process.env.GEM_MAX_DOCS_PER_RUN ?? 200);
const BUDGET_MS = Number(process.env.SCRAPE_BUDGET_MINUTES ?? 35) * 60_000;

interface Captured { url: string; form: Record<string, string>; payload: Record<string, unknown>; cities: string[] }

async function captureSearch(page: Page): Promise<Captured> {
  const entry = await page.goto(`${BASE}/advance-search`, { waitUntil: "domcontentloaded" });
  if (entry && [401, 403, 429].includes(entry.status())) throw new CaptchaWall("Portal access restricted.");
  await page.getByText(/search by consignee location/i).first().click();
  const state = page.locator("select:visible").filter({ has: page.locator("option", { hasText: /^\s*west bengal\s*$/i }) }).first();
  await state.waitFor();
  const value = await state.locator("option", { hasText: /^\s*west bengal\s*$/i }).first().getAttribute("value");
  await state.selectOption(value ?? { label: "WEST BENGAL" });
  await sleep(2000); // the city list loads after the state is chosen

  const panel = state.locator("xpath=ancestor::*[.//button or .//input[@type='button' or @type='submit']][1]");
  const cities = await panel.locator("select:visible").nth(1).locator("option").evaluateAll((els) =>
    els.map((e) => (e as HTMLOptionElement).value.trim()).filter(Boolean)).catch(() => []);
  if (await page.locator("img[id*='captcha' i], input[name*='captcha' i]").count()) {
    throw new CaptchaWall("GeM is asking for a CAPTCHA");
  }

  const [request] = await Promise.all([
    page.waitForRequest((r) => r.method() === "POST" && /search-bids/i.test(r.url())),
    panel.locator("button:visible, input[type=button]:visible, input[type=submit]:visible, a.btn:visible")
      .filter({ hasText: /search/i }).first().click(),
  ]);
  const form = Object.fromEntries(new URLSearchParams(request.postData() ?? ""));
  if (!form.payload) throw new Error("GeM search request has no payload field (site may have changed)");
  return { url: request.url(), form, payload: JSON.parse(form.payload) as Record<string, unknown>, cities };
}

async function searchPage(context: BrowserContext, s: Captured, city: string, pageNo: number) {
  const payload: Record<string, unknown> = { ...s.payload, page: pageNo };
  if ("page_no" in s.payload) payload.page_no = pageNo;
  const cityKey = Object.keys(s.payload).find((k) => /city/i.test(k)) ?? "city_name_con";
  payload[cityKey] = city;
  const res = await context.request.post(s.url, {
    form: { ...s.form, payload: JSON.stringify(payload) },
    headers: { "X-Requested-With": "XMLHttpRequest", Referer: `${BASE}/advance-search` },
  });
  if ([401,403,429].includes(res.status())) throw new CaptchaWall("Portal access restricted.");
  if (!res.ok()) throw new Error(`GeM search returned ${res.status()}`);
  return parseGemResponse(await res.json());
}

async function collect(context: BrowserContext, search: Captured, started: number) {
  const bids = new Map<string, GemBid & { city: string | null }>();
  let pages = 0;
  // City passes tag each bid with its consignee city; the state-wide pass ("") catches the rest.
  for (const city of [...search.cities, ""]) {
    const seen = new Set<string>();
    for (let n = 1; pages < MAX_PAGES && Date.now() - started < BUDGET_MS; n++) {
      const result = await retry(`GeM ${city || "all WB"} page ${n}`, () => searchPage(context, search, city, n));
      pages++;
      const fresh = result.bids.filter((b) => !seen.has(b.bidNumber));
      for (const b of fresh) {
        seen.add(b.bidNumber);
        if (!bids.has(b.bidNumber)) bids.set(b.bidNumber, { ...b, city: city || null });
      }
      await sleep(DELAY_MS);
      if (!fresh.length || seen.size >= result.total) break;
    }
  }
  return [...bids.values()];
}

async function readDocument(context: BrowserContext, url: string, expectedId: string) {
  if (!(await robotsAllows(context, url))) throw new CaptchaWall("Document access restricted.");
  const res = await context.request.get(url);
  if ([401,403,429].includes(res.status())) throw new CaptchaWall("Document access restricted.");
  const body = await res.body();
  if (!res.ok() || body.subarray(0, 4).toString() !== "%PDF") throw new Error("bid document is not a PDF");
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(body)), { mergePages: true });
  if (text.match(/Bid Number\s*:\s*(GEM\/\d{4}\/[BR]\/\d+)/i)?.[1] !== expectedId)
    throw new Error("GeM PDF does not match the listed bid ID");
  return parseBidDocument(text);
}

export async function scrapeGem(context: BrowserContext, save = upsertTender) {
  if (!(await robotsAllows(context, `${BASE}/advance-search`))) throw new CaptchaWall("robots.txt disallows this path");
  const started = Date.now();
  const page = await context.newPage();
  let search: Captured;
  try {
    search = await retry("GeM advance search", () => captureSearch(page));
  } catch (e) {
    await dumpDebug(page, "gem");
    throw e;
  }
  if (new URL(search.url).origin !== new URL(BASE).origin || !(await robotsAllows(context, search.url))) throw new CaptchaWall("Search access restricted.");
  const bids = await collect(context, search, started);
  const known = await knownTenders(PORTAL);
  const stats = { portal: PORTAL, seen: 0, inserted: 0, documents: 0, failures: 0 };

  for (const bid of bids) {
    const sourceUrl = `${BASE}/showbidDocument/${bid.bidId}`;
    let doc: Awaited<ReturnType<typeof readDocument>> | undefined;
    if (stats.documents < MAX_DOCS && Date.now() - started < BUDGET_MS) {
      try {
        await sleep(DELAY_MS);
        doc = await readDocument(context, sourceUrl, bid.bidNumber);
        stats.documents++;
      } catch (e) {
        if (e instanceof CaptchaWall) throw e;
        stats.failures++;
        console.warn(`${bid.bidNumber}: ${(e as Error).message.split("\n")[0]}`);
      }
    }
    const summary = [
      bid.item,
      bid.quantity && `Quantity: ${bid.quantity}`,
      bid.city && `Consignee city: ${bid.city}`,
    ].filter(Boolean).join(". ");
    if (!doc) { if (known.get(bid.bidNumber)?.detail_checked_at) stats.seen++; continue; }
    const inserted = await save({
      portal: PORTAL,
      tender_id: bid.bidNumber,
      reference_no: bid.bidNumber,
      title: bid.item,
      department: bid.department,
      district: resolveDistrict({ workText: bid.city ?? "", pincode: doc?.pincode, department: bid.department }),
      pincode: doc?.pincode,
      consignee_city: bid.city,
      quantity: bid.quantity,
      category: classify(bid.item),
      boq_summary: summary.slice(0, 600),
      estimated_value: doc?.value,
      emd_amount: doc?.emd,
      published_at: bid.published_at,
      closing_at: bid.closing_at,
      is_corrigendum: false, // the upsert flags it if the end date later moves
      source_url: sourceUrl,
    });
    if (doc) await markDetailChecked(PORTAL, bid.bidNumber);
    if (inserted) stats.inserted++;
    stats.seen++;
  }
  return stats;
}

async function main() {
  const status = await collectPortal(PORTAL, scrapeGem);
  console.log(PORTAL, status);
  if (status !== "success") process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
