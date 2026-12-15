import "../load-env";
import { feedConfig, validateSnapshot, type FeedConfig } from "../../lib/ingestion/feed";
import { CollectionIssue, runCollector, saveRecords } from "../../lib/ingestion/runs";

async function fetchSnapshot(config: FeedConfig) {
  const response = await fetch(config.url, { redirect: "error", signal: AbortSignal.timeout(30000), headers: { Accept: "application/json", "User-Agent": "TenderDarpanBot" } });
  if (!response.ok || !response.body) throw new CollectionIssue("Approved feed returned HTTP " + response.status, [401,403,429].includes(response.status));
  if (!/^application\/(?:[\w.+-]*\+)?json\b/i.test(response.headers.get("content-type") ?? "")) {
    await response.body.cancel();
    throw new CollectionIssue("Feed did not return JSON.");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 2_000_000) throw new CollectionIssue("Feed exceeds 2 MB.");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

async function main() {
  const config = feedConfig(process.env);
  const preview = process.argv.includes("--verify-only");
  if (preview) {
    const records = validateSnapshot(await fetchSnapshot(config), config);
    console.log(JSON.stringify({ preview: true, records: records.length, districts: [...new Set(records.map(r => r.tender.district))] }));
    return;
  }
  if (process.env.REGIONAL_FEED_ENABLED !== "true") throw new Error("Feed publication is disabled; use --verify-only.");
  const status = await runCollector(config.portal, "publisher", config.permission, async id => {
    let records;
    try { records = validateSnapshot(await fetchSnapshot(config), config); }
    catch (e) { if (e instanceof CollectionIssue) throw e; throw new CollectionIssue("Feed response or evidence failed validation."); }
    await saveRecords(id, records);
    return { failures: 0 };
  });
  console.log(JSON.stringify({ status }));
  if (status !== "success") process.exitCode = 1;
}

main().catch(() => { console.error("Approved regional feed configuration or preview failed. Check the documented grant, endpoint and normalized response."); process.exitCode = 1; });
