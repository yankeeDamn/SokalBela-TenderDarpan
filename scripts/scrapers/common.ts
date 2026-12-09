import { mkdir, writeFile } from "node:fs/promises";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { query } from "../../lib/db";
import type { Portal } from "../../lib/constants";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const DELAY_MS = Number(process.env.SCRAPE_DELAY_MS ?? 1500);
export const USER_AGENT =
  process.env.SCRAPER_USER_AGENT || "Mozilla/5.0 (X11; Linux x86_64) TenderDarpanBot/0.1 (+tender alert service)";

/** Thrown when a CAPTCHA blocks the page. We stop there: it is never solved or bypassed. */
export class CaptchaWall extends Error {}

export async function retry<T>(label: string, fn: () => Promise<T>, attempts = 3, baseMs = 3000): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof CaptchaWall || i >= attempts) throw e;
      console.warn(`[retry ${i}/${attempts}] ${label}: ${(e as Error).message.split("\n")[0]}`);
      await sleep(baseMs * 2 ** (i - 1));
    }
  }
}

export async function openBrowser(): Promise<{ browser: Browser; context: BrowserContext }> {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    proxy: process.env.SCRAPER_PROXY_URL ? { server: process.env.SCRAPER_PROXY_URL } : undefined,
  });
  const context = await browser.newContext({ userAgent: USER_AGENT, locale: "en-IN", timezoneId: "Asia/Kolkata" });
  context.setDefaultTimeout(45_000);
  // tsx/esbuild wraps functions passed to page.evaluate with __name(); define it in the page.
  await context.addInitScript("globalThis.__name = (fn) => fn");
  return { browser, context };
}

/** True unless robots.txt disallows the path for all agents. A missing file means allowed. */
export async function robotsAllows(context: BrowserContext, url: string): Promise<boolean> {
  const { origin, pathname } = new URL(url);
  const res = await context.request.get(`${origin}/robots.txt`).catch(() => null);
  if (!res?.ok()) return true;
  return !disallowed(await res.text(), pathname);
}

export function disallowed(robots: string, path: string): boolean {
  let applies = false;
  let inAgents = false;
  let verdict = { length: -1, blocked: false };
  for (const line of robots.split(/\r?\n/)) {
    const m = line.replace(/#.*/, "").match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i);
    if (!m) continue;
    const [key, value] = [m[1]!.toLowerCase(), m[2]!];
    if (key === "user-agent") {
      applies = (inAgents && applies) || value === "*";
      inAgents = true;
      continue;
    }
    inAgents = false;
    if (applies && value && path.startsWith(value.replace(/[*$].*/, "")) && value.length > verdict.length) {
      verdict = { length: value.length, blocked: key === "disallow" };
    }
  }
  return verdict.blocked;
}

/** Saves HTML + screenshot so a layout change can be diagnosed from the Actions artifact. */
export async function dumpDebug(page: Page, name: string): Promise<void> {
  try {
    await mkdir("scrape-debug", { recursive: true });
    await writeFile(`scrape-debug/${name}.html`, await page.content());
    await page.screenshot({ path: `scrape-debug/${name}.png`, fullPage: true });
  } catch (e) {
    console.warn("could not save debug output", (e as Error).message);
  }
}

export interface Known { title: string; closing_at: string | null; detail_checked_at: string | null }

export async function knownTenders(portal: Portal): Promise<Map<string, Known>> {
  const rows = await query<Known & { tender_id: string }>(
    `SELECT tender_id, title, closing_at, detail_checked_at FROM tenders
     WHERE portal = $1 AND (closing_at IS NULL OR closing_at > now() - interval '2 days')`,
    [portal],
  );
  return new Map(rows.map((r) => [r.tender_id, r]));
}

export const markDetailChecked = (portal: Portal, tenderId: string) =>
  query(`UPDATE tenders SET detail_checked_at = now() WHERE portal = $1 AND tender_id = $2`, [portal, tenderId]);

/** Open the detail page for new or changed tenders first, then re-check stale ones for corrigenda. */
export function detailPriority(known: Known | undefined, title: string, closingAt: string | null): 0 | 1 | 2 | null {
  if (!known?.detail_checked_at) return 0;
  if (known.title !== title || (closingAt && known.closing_at !== closingAt)) return 1;
  return Date.now() - new Date(known.detail_checked_at).getTime() > 24 * 3_600_000 ? 2 : null;
}
