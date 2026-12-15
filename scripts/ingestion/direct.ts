import { type Portal } from "../../lib/constants";
import { type TenderInput } from "../../lib/tenders";
import { CollectionIssue, runCollector, saveRecord } from "../../lib/ingestion/runs";
import { CaptchaWall, openBrowser } from "../scrapers/common";
import type { BrowserContext } from "playwright";

const permissions = {
  "tenders.wb.gov.in": "WB_NEW_COLLECTION_PERMISSION",
  "wbtenders.gov.in": "WB_OLD_COLLECTION_PERMISSION",
  "bidplus.gem.gov.in": "GEM_COLLECTION_PERMISSION",
};
export function collectPortal(portal: Portal,
  collect: (ctx: BrowserContext, save: (record: TenderInput) => Promise<boolean>) =>
    Promise<{ seen: number; failures: number }>) {
  return runCollector(portal, "scraper", process.env[permissions[portal]], async id => {
    const { browser, context } = await openBrowser();
    try {
      const stats = await collect(context, t => saveRecord(id, { tender: t, publisher: portal,
        evidence: "Matched the official listing and tender detail or bid document." }));
      if (!stats.seen) throw new CollectionIssue("No verified tenders returned. Check the listing and detail pages.");
      return stats;
    } catch (e) {
      if (e instanceof CaptchaWall) throw new CollectionIssue("Access restricted by the portal or its robots policy.", true);
      throw e;
    } finally { await browser.close(); }
  });
}
