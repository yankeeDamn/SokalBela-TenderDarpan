import "../load-env";
import { load } from "cheerio";
import robotsParser from "robots-parser";
import { extractText, getDocumentProxy } from "unpdf";
import { pathToFileURL } from "node:url";
import { parseBatch, checkedDate, type VerifiedRecord } from "../../lib/ingestion/validation";
import { CollectionIssue, runCollector, saveRecord } from "../../lib/ingestion/runs";

const origin = "https://www.icmr.gov.in";
const index = `${origin}/tenders`;
const permission = `${origin}/copyright-policy`;
const portal = "bidplus.gem.gov.in";
const publisher = "Indian Council of Medical Research";
const agent = "TenderDarpanBot";

async function get(url: string, limit: number) {
  const request = () => fetch(url, { redirect: "error", signal: AbortSignal.timeout(30000), headers: { "User-Agent": agent } });
  let res = await request();
  if ([502,503,504].includes(res.status)) {
    await res.body?.cancel();
    await new Promise(resolve => setTimeout(resolve, 2000));
    res = await request();
  }
  if (!res.ok || !res.body) throw new CollectionIssue(`Publisher returned HTTP ${res.status}.`, [401,403,429].includes(res.status));
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > limit) throw new CollectionIssue("Publisher response exceeded the size limit.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function readNotice(description: string, source: string, closingDay: string, pdf: string): VerifiedRecord {
  const flat = pdf.replace(/\s+/g, " ");
  const id = description.match(/\bGEM\/\d{4}\/[BR]\/\d+\b/)?.[0];
  if (!id || flat.match(/Bid Number\s*:\s*(GEM\/\d{4}\/[BR]\/\d+)/i)?.[1] !== id)
    throw new CollectionIssue("The PDF and listing tender IDs differ.");
  const date = flat.match(/Bid End Date\/Time\s+(\d\d)-(\d\d)-(\d{4})\s+(\d\d:\d\d:\d\d)/i);
  if (!date) throw new CollectionIssue("Closing time requires manual verification.");
  const day = `${date[3]}-${date[2]}-${date[1]}`;
  if (new Date(closingDay + " GMT").toISOString().slice(0,10) !== day)
    throw new CollectionIssue("Closing date differs between the listing and the bid document.");
  const delivery = flat.split(/Consignees\/Reporting Officer and Quantity/i).slice(1)
    .map(section => section.slice(0, 900));
  const addresses = delivery.map(section => section.match(/(7\d{5}),.{0,150}?\bKolkata\b/i)?.[1]);
  if (!addresses.length || addresses.some(pin => !pin || pin !== addresses[0]))
    throw new CollectionIssue("Delivery locations require manual review.");
  const emd = flat.match(/EMD Detail(.{0,550}?)(?:ePBG Detail|Bid splitting)/i)?.[1] ?? "";
  const value = flat.match(/Estimated Bid Value\s+([\d,]+(?:\.\d+)?)\b/i)?.[1];
  const deposit = emd.match(/EMD Amount\s+([\d,]+(?:\.\d+)?)\b/i)?.[1];
  return parseBatch({ portal, permission, records: [{
    tender_id: id, title: description.replace(/^.*?for procurement of\s+/i, "").trim(),
    department: `${publisher} (ICMR–NIRBI), Kolkata`, publisher, district: "Kolkata", pincode: addresses[0],
    source_url: source, closing_at: checkedDate(`${day}T${date[4]}+05:30`),
    estimated_value: value?.replace(/,/g, "") ?? null,
    emd_amount: deposit?.replace(/,/g,"") ?? (/\bRequired\s+No\b/i.test(emd) ? 0 : null),
    evidence: "ICMR listing and issuing bid PDF matched by ID, closing date and Kolkata consignee. Amounts from Estimated Bid Value and EMD Detail.",
  }] }).records[0]!;
}

export async function collect(consume: (record: VerifiedRecord) => Promise<unknown>) {
  const robotsUrl = `${origin}/robots.txt`;
  const rules = robotsParser(robotsUrl, (await get(robotsUrl, 500000)).toString());
  const allowed = (url: string) => { if (rules.isAllowed(url, agent) === false) throw new CollectionIssue("Publisher robots policy disallows collection.", true); };
  allowed(index);
  const $ = load((await get(index, 2000000)).toString());
  const rows = $("table tr").toArray();
  if (!rows.length || !rows.some(row => /\bGEM\/\d{4}\//i.test($(row).text())))
    throw new CollectionIssue("ICMR listing unavailable or its format changed.");
  let failures = 0, error: string | undefined;
  for (const row of rows) {
    const cells = $(row).find("td");
    const title = cells.eq(1).text().replace(/\s+/g," ").trim();
    if (!/\bICMR[-– ]NIRBI,\s*Kolkata\b/i.test(title) || !title.includes("GEM/")) continue;
    try {
      const links = [...new Set(cells.eq(2).find("a[href]").map((_, a) => $(a).attr("href")).get())];
      if (links.length !== 1 || new Set(title.match(/GEM\/\d{4}\/[BR]\/\d+/g)).size !== 1 || /corrigendum|cancelled|amendment/i.test($(row).text()))
        throw new CollectionIssue("An amended or multi-document notice needs manual review.");
      const url = new URL(links[0]!, index);
      if (url.origin !== origin || !url.pathname.startsWith("/icmrobject/uploads/Tender/") || !url.pathname.toLowerCase().endsWith(".pdf"))
        throw new CollectionIssue("ICMR document is outside the approved publisher path.");
      allowed(url.href);
      const doc = await getDocumentProxy(new Uint8Array(await get(url.href, 5000000)));
      try {
        const { text } = await extractText(doc, { mergePages: true });
        const record = readNotice(title, url.href, cells.last().text().trim(), text);
        if (Date.parse(record.tender.closing_at!) > Date.now()) await consume(record);
      } finally { await doc.cleanup(); }
    } catch (e) {
      if (e instanceof CollectionIssue && e.blocked) throw e;
      failures++;
      error = e instanceof CollectionIssue ? e.message : "Publisher notice could not be verified or saved.";
    }
  }
  return { failures, error };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const verify = process.argv.includes("--verify-only");
  const result = verify ? await collect(async r => console.log(JSON.stringify(r))) :
    await runCollector(portal, "publisher", permission, id => collect(r => saveRecord(id, r)));
  console.log(JSON.stringify(result));
  if (typeof result === "string" ? result !== "success" : result.failures) process.exitCode = 1;
}
