/**
 * Reconnaissance run: records what each portal really serves, so selectors can be
 * checked against reality. No database needed.   npm run probe
 * Output: scrape-debug/probe.json (+ html and screenshots).
 */
import "../load-env";
import { mkdir, writeFile } from "node:fs/promises";
import type { Page } from "playwright";
import { openBrowser, robotsAllows, sleep } from "./common";

const WB = [
  ["tenders.wb.gov.in", process.env.WB_NEW_PORTAL_URL || "https://tenders.wb.gov.in/nicgep/app"],
  ["wbtenders.gov.in", process.env.WB_OLD_PORTAL_URL || "https://wbtenders.gov.in/nicgep/app"],
] as const;
const GEM = (process.env.GEM_BASE_URL || "https://bidplus.gem.gov.in").replace(/\/$/, "");

async function inspect(page: Page, label: string, url: string) {
  const out: Record<string, unknown> = { label, url };
  try {
    const res = url.startsWith("(") ? null : await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
    out.status = res?.status();
    out.finalUrl = page.url();
    out.title = await page.title();
    Object.assign(out, await page.evaluate(() => {
      const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
      const links = Array.from(document.querySelectorAll("a[href]")).map((a) => ({ text: clean(a.textContent).slice(0, 80), href: (a as HTMLAnchorElement).href }));
      const tables = Array.from(document.querySelectorAll("table")).filter((t) => !t.querySelector("table"));
      return {
        textStart: clean(document.body.textContent).slice(0, 400),
        captchaElements: document.querySelectorAll("img[id*='captcha' i], img[src*='captcha' i], input[name*='captcha' i], [id*='captcha' i]").length,
        linkCount: links.length,
        interestingLinks: links.filter((l) => /tender|active|organi|archive|corrigendum|latest|search|bid/i.test(l.text + l.href)).slice(0, 60),
        tableCount: tables.length,
        firstTables: tables.slice(0, 3).map((t) => Array.from(t.querySelectorAll("tr")).slice(0, 4).map((tr) =>
          Array.from(tr.children).map((c) => clean(c.textContent).slice(0, 60)))),
        selects: Array.from(document.querySelectorAll("select")).map((s) => ({ id: s.id, name: (s as HTMLSelectElement).name, options: s.options.length, sample: Array.from(s.options).slice(0, 5).map((o) => o.text) })),
        buttons: Array.from(document.querySelectorAll("button, input[type=button], input[type=submit]")).map((b) => clean(b.textContent || (b as HTMLInputElement).value)).slice(0, 20),
      };
    }));
  } catch (e) {
    out.error = (e as Error).message.split("\n")[0];
  }
  const safe = label.replace(/[^\w.-]+/g, "_");
  await page.content().then((h) => writeFile(`scrape-debug/probe-${safe}.html`, h)).catch(() => {});
  await page.screenshot({ path: `scrape-debug/probe-${safe}.png`, fullPage: true }).catch(() => {});
  return out;
}

async function main() {
  await mkdir("scrape-debug", { recursive: true });
  const { browser, context } = await openBrowser();
  const report: unknown[] = [];
  const page = await context.newPage();
  for (const [name, base] of WB) {
    report.push({ robotsAllowed: await robotsAllows(context, base), portal: name });
    report.push(await inspect(page, `${name}-home`, base));
    await sleep(1500);
    // Same route as the scraper: use the portal's own navigation link, never a hand-built URL.
    const link = page.getByRole("link", { name: /^\s*tenders by organisation\s*$/i }).first();
    if (await link.count()) {
      await Promise.all([page.waitForLoadState("domcontentloaded"), link.click()]);
      report.push(await inspect(page, `${name}-by-organisation`, "(clicked link)"));
    } else {
      report.push({ label: `${name}-by-organisation`, error: "no 'Tenders by Organisation' link on the home page; see interestingLinks of the home entry" });
    }
    await sleep(1500);
  }
  report.push({ robotsAllowed: await robotsAllows(context, `${GEM}/advance-search`), portal: "bidplus.gem.gov.in" });
  report.push(await inspect(page, "gem-advance-search", `${GEM}/advance-search`));
  report.push(await inspect(page, "gem-all-bids", `${GEM}/all-bids`));
  await writeFile("scrape-debug/probe.json", JSON.stringify(report, null, 2));
  await browser.close();

  for (const r of report as Record<string, unknown>[]) {
    if ("robotsAllowed" in r) console.log(`robots.txt for ${r.portal}: ${r.robotsAllowed ? "allows" : "DISALLOWS"}`);
    else console.log(`${r.label}: status=${r.status ?? "-"} title="${r.title ?? ""}" tables=${r.tableCount ?? "-"} captcha=${r.captchaElements ?? "-"} ${r.error ? `ERROR ${r.error}` : ""}`);
  }
  console.log("Full details: scrape-debug/probe.json");
}

main().catch((e) => { console.error(e); process.exit(1); });
