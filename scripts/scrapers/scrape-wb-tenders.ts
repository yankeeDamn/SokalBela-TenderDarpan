/**
 * Scrapes active tenders from the two West Bengal GePNIC portals through the public
 * "Tenders by Organisation" listing. Pages behind a CAPTCHA are left alone.
 *
 *   npm run scrape:wb
 */
import { pathToFileURL } from "node:url";
import type { BrowserContext, Page } from "playwright";
import type { Portal } from "../../lib/constants";
import { upsertTender, type TenderInput } from "../../lib/tenders";
import { resolveDistrict } from "../../lib/wb-pincodes";
import { classify } from "../../lib/categories";
import {
  CaptchaWall, DELAY_MS, detailPriority, dumpDebug, knownTenders, markDetailChecked,
  openBrowser, retry, robotsAllows, sleep,
} from "./common";
import { parseDetail, parseListRow, TENDER_ID_RE, type Cell, type ListRow } from "./gepnic-parse";

const PORTAL_URLS: Record<string, string> = {
  "tenders.wb.gov.in": process.env.WB_NEW_PORTAL_URL || "https://tenders.wb.gov.in/nicgep/app",
  "wbtenders.gov.in": process.env.WB_OLD_PORTAL_URL || "https://wbtenders.gov.in/nicgep/app",
};
const MAX_DETAILS = Number(process.env.MAX_DETAILS_PER_RUN ?? 400);
const BUDGET_MS = Number(process.env.SCRAPE_BUDGET_MINUTES ?? 35) * 60_000;

const rowsOf = (page: Page): Promise<Cell[][]> =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll("tr"))
      .filter((tr) => !tr.querySelector("table"))
      .map((tr) =>
        Array.from(tr.querySelectorAll(":scope > td, :scope > th")).map((td) => ({
          text: (td.textContent ?? "").replace(/\s+/g, " ").trim(),
          href: (td.querySelector("a[href]") as HTMLAnchorElement | null)?.href ?? null,
        })),
      )
      .filter((cells) => cells.length > 1),
  );

async function assertUsable(page: Page, hasData: boolean) {
  const text = (await page.textContent("body")) ?? "";
  if (/session (has )?(timed out|expired)/i.test(text)) throw new Error("portal session expired");
  if (!hasData && (await page.locator("img[id*='captcha' i], input[name*='captcha' i]").count())) {
    throw new CaptchaWall("a CAPTCHA is required to see this listing");
  }
}

async function organisations(page: Page, base: string) {
  await page.goto(base, { waitUntil: "domcontentloaded" }); // establishes the session
  await page.goto(`${base}?page=FrontEndTendersByOrganisation&service=page`, { waitUntil: "domcontentloaded" });
  // Newer portal builds render with JavaScript, so wait for the table itself.
  await page.waitForSelector("table a[href*='DirectLink' i]", { timeout: 30_000 }).catch(() => {});
  const orgs = (await rowsOf(page))
    .map((c) => ({ name: c.at(-2)?.text ?? "", count: Number(c.at(-1)?.text), href: c.at(-1)?.href }))
    .filter((o): o is { name: string; count: number; href: string } => Boolean(o.href && o.name && o.count > 0));
  await assertUsable(page, orgs.length > 0);
  if (!orgs.length) throw new Error("no organisations found (page layout may have changed)");
  return orgs;
}

async function listTenders(page: Page, href: string): Promise<ListRow[]> {
  await page.goto(href, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("table", { timeout: 30_000 });
  const all = new Map<string, ListRow>();
  for (let pageNo = 1; pageNo <= 100; pageNo++) {
    const rows = (await rowsOf(page)).map(parseListRow).filter((r): r is ListRow => r !== null);
    await assertUsable(page, rows.length > 0);
    const before = all.size;
    for (const r of rows) all.set(r.tender_id, r);
    const next = page.locator("a#linkFwd, a#loadNext, a:text-matches('^\\\\s*(next|>)\\\\s*>?\\\\s*$', 'i')").first();
    if (all.size === before || !(await next.count())) break;
    await sleep(DELAY_MS);
    await Promise.all([page.waitForLoadState("domcontentloaded"), next.click()]);
  }
  return [...all.values()];
}

function toInput(portal: Portal, base: string, row: ListRow, d?: ReturnType<typeof parseDetail>): TenderInput {
  const workText = [row.title, d?.description, d?.location].filter(Boolean).join(" ");
  return {
    portal,
    tender_id: row.tender_id,
    reference_no: row.reference_no,
    title: row.title,
    department: row.department,
    district: resolveDistrict({ workText, pincode: d?.pincode, department: row.department }),
    pincode: d?.pincode,
    category: classify(row.title, d?.productCategory ?? "", d?.description ?? ""),
    boq_summary: d?.description,
    estimated_value: d?.estimated_value,
    emd_amount: d?.emd_amount,
    published_at: row.published_at ?? d?.published_at,
    closing_at: row.closing_at ?? d?.closing_at,
    is_corrigendum: Boolean(d?.is_corrigendum) || /\bcorrigendum\b/i.test(row.title),
    // GePNIC detail links die with the session, so link to the portal itself.
    source_url: base,
  };
}

export async function scrapePortal(context: BrowserContext, portal: Portal, base: string) {
  const stats = { portal, organisations: 0, seen: 0, inserted: 0, details: 0, failures: 0 };
  if (!(await robotsAllows(context, base))) throw new Error("robots.txt disallows this path");
  const started = Date.now();
  const known = await knownTenders(portal);
  const page = await context.newPage();
  const detailPage = await context.newPage();
  try {
    const orgs = await retry(`${portal} organisation list`, () => organisations(page, base));
    // Shuffled so a time-limited run never starves the same departments.
    const order = orgs.map((o) => o.name).sort(() => Math.random() - 0.5);
    let consecutiveFailures = 0;

    for (const name of order) {
      if (Date.now() - started > BUDGET_MS) {
        console.warn(`[${portal}] time budget reached`);
        break;
      }
      try {
        const rows = await retry(`${portal} ${name}`, async () => {
          // Links are session-bound, so re-read the list on every attempt.
          const org = (await organisations(page, base)).find((o) => o.name === name);
          return org ? listTenders(page, org.href) : [];
        });
        stats.organisations++;
        const queue = rows
          .map((row) => ({ row, priority: detailPriority(known.get(row.tender_id), row.title, row.closing_at) }))
          .sort((a, b) => (a.priority ?? 9) - (b.priority ?? 9));

        for (const { row, priority } of queue) {
          let detail: ReturnType<typeof parseDetail> | undefined;
          if (priority !== null && row.href && stats.details < MAX_DETAILS && Date.now() - started <= BUDGET_MS) {
            try {
              await sleep(DELAY_MS);
              await detailPage.goto(row.href, { waitUntil: "domcontentloaded" });
              await detailPage.waitForSelector("table");
              const text = (await detailPage.textContent("body")) ?? "";
              await assertUsable(detailPage, TENDER_ID_RE.test(text));
              detail = parseDetail((await rowsOf(detailPage)).map((r) => r.map((c) => c.text)), text);
              stats.details++;
            } catch (e) {
              stats.failures++;
              console.warn(`[${portal}] detail ${row.tender_id}: ${(e as Error).message.split("\n")[0]}`);
            }
          }
          if (await upsertTender(toInput(portal, base, row, detail))) stats.inserted++;
          if (detail) await markDetailChecked(portal, row.tender_id);
          stats.seen++;
        }
        consecutiveFailures = 0;
      } catch (e) {
        if (e instanceof CaptchaWall) throw e;
        stats.failures++;
        console.error(`[${portal}] ${name}: ${(e as Error).message.split("\n")[0]}`);
        if (++consecutiveFailures >= 5) throw new Error("5 organisations failed in a row; giving up on this portal");
      }
      await sleep(DELAY_MS);
    }
  } catch (e) {
    await dumpDebug(page, portal);
    throw e;
  } finally {
    await page.close();
    await detailPage.close();
  }
  return stats;
}

async function main() {
  const { browser, context } = await openBrowser();
  let failed = false;
  for (const [portal, base] of Object.entries(PORTAL_URLS) as [Portal, string][]) {
    try {
      const stats = await scrapePortal(context, portal, base);
      console.log(JSON.stringify(stats));
      if (!stats.seen) failed = true;
    } catch (e) {
      failed = true; // keep going: one portal being down must not block the other
      console.error(`[${portal}] FAILED: ${(e as Error).message}`);
    }
  }
  await browser.close();
  if (failed) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
