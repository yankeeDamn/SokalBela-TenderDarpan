import "../load-env";
import { mkdir, writeFile } from "node:fs/promises";
import { load } from "cheerio";
import robotsParser from "robots-parser";

const pages = [
  "https://tenders.wb.gov.in/nicgep/app", "https://wbtenders.gov.in/nicgep/app",
  "https://bidplus.gem.gov.in/advance-search",
];
async function get(url: string) {
  return fetch(url, { redirect:"error", signal:AbortSignal.timeout(15000), headers:{"User-Agent":"TenderDarpanBot"} });
}
async function country() {
  try {
    const res = await get("https://www.cloudflare.com/cdn-cgi/trace");
    return res.ok ? (await res.text()).match(/^loc=([A-Z]{2})$/m)?.[1] ?? "unknown" : "unknown";
  } catch { return "unknown"; }
}
const report = { checkedAt:new Date().toISOString(), country:await country(), portals:[] as object[] };
for (const url of pages) {
  const portal = new URL(url).hostname;
  try {
    const policy = new URL("/robots.txt", url).href;
    const robots = await get(policy);
    const allowed = robots.ok ? robotsParser(policy, await robots.text()).isAllowed(url,"TenderDarpanBot") !== false :
      [404,410].includes(robots.status);
    if (!allowed) { report.portals.push({portal, robots:robots.status, result:"robots policy restricted or unavailable"}); continue; }
    const res = await get(url);
    const $ = load(res.ok ? await res.text() : "");
    report.portals.push({portal, robots:robots.status, http:res.status, title:$("title").text().trim(),
      captchaOnPage:$("input[name*=captcha i],img[id*=captcha i]").length>0});
  } catch { report.portals.push({portal, result:"Network error or redirect; verify manually."}); }
}
await mkdir("scrape-debug",{recursive:true});
await writeFile("scrape-debug/probe.json",JSON.stringify(report,null,2));
console.log(JSON.stringify(report));
