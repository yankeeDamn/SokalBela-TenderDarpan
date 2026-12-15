# TenderDarpan WB
West Bengal e-Tender & GeM alert service by Sokal Bela Enterprises.

- `app/`, `components/`, `lib/` Next.js 16 app (Cloudflare Workers via OpenNext, Neon HTTP driver)
- `scripts/scrapers/` Playwright scrapers (WB GePNIC portals, GeM BidPlus); `scripts/send-digests.ts` alert worker
- `schema.sql` Neon migration (`npm run db:migrate`); `.env.example` all variables
- `.github/workflows/scrape-and-notify.yml` scrape every 6h, digest 08:00 IST

## Run
`npm i && cp .env.example .env.local && npm run db:migrate && npm run dev`
Tests: `npm test` (unit); `tests/e2e.ts` (needs local Postgres, see header).
Deploy: set secrets with `wrangler secret put`, then `npm run deploy`.

## Before going live
- Set `NEXT_PUBLIC_SUPPORT_EMAIL` / `NEXT_PUBLIC_SUPPORT_PHONE` (legal pages, Cashfree KYC).
- Create and get approved the WhatsApp templates: OTP (Authentication), daily digest and corrigendum (Utility), each with 4 body variables: name, count, summary, dashboard URL.
- Scrapers were tested against mocks. Run them once against the live portals and adjust selectors using the `scrape-debug` artifact.

## Production features
- Landing page, public `/tender/[id]` and `/tenders/[district]` pages, `sitemap.xml`, `robots.txt` (organic search traffic)
- `npm run reminders`: trial/pass ending and lapsed reminders (daily, after the digest)
- One-click unsubscribe (`List-Unsubscribe`), payment receipt email, `/api/health`, CSP headers
- CI (`.github/workflows/ci.yml`): typecheck, unit tests, build, end-to-end on Postgres

## Live scraper acceptance
Run from a permitted network and use the existing pooled Neon connection via the DATABASE_URL environment variable. Do not use cached browser pages as evidence of current tenders. Test each source independently:

```sh
WB_ONLY_PORTAL=tenders.wb.gov.in npm run scrape:wb
WB_ONLY_PORTAL=wbtenders.gov.in npm run scrape:wb
npm run scrape:gem
```

On Windows PowerShell, set `$env:WB_ONLY_PORTAL = "tenders.wb.gov.in"` (or the old portal host) before `npm.cmd run scrape:wb`. Remove the variable to test both. Keep credentials out of logs and source control.
Codespaces and GitHub-hosted runners use remote networks, not the operator's local internet connection. A timeout or refusal is not proof of a selector bug. Stop if CAPTCHA, access restrictions or portal policy prohibit automated access; obtain an authorized data feed or use permitted manual collection instead. An accessible homepage alone is not proof of successful ingestion. Inspect the local debug pages (remove session information before sharing), compare actual imported tender IDs and details with official records, and verify repeated runs deduplicate them. Missing values must remain unknown, and the production website should not be promoted as a live tender service until this acceptance passes.

## Phase H ingestion

Apply the additive schema with the existing migration command. Designate verified operator email addresses in `TENDER_ADMIN_EMAILS` on the web service. Operators can open **Dashboard → Tender ingestion** to preview and import verified records and see successes, new records, rechecks and portal errors. Each batch records its permission reference, source, reviewer, document evidence and verified fields. Repeat imports use the existing portal and tender ID key.

The scheduled publisher collection checks GeM notices for ICMR–NIRBI Kolkata on the first page of the [ICMR tender listing](https://www.icmr.gov.in/tenders). The [ICMR reuse policy](https://www.icmr.gov.in/copyright-policy) requires attribution. The collector cross-checks a single official PDF against its listing, dates and consignee. Amended notices and ambiguous documents require manual review. Run `npm run collect:icmr -- --verify-only` without credentials to inspect candidates, or `npm run collect:icmr` to record a run. This covers one issuer.

Use `npm run probe` on the intended runner for a timestamped, country-tagged entry-page and robots check. Enter the applicable written grant in the corresponding GitHub Actions variable before enabling direct portal collection. The two West Bengal portal policies require departmental permission to reproduce portal material. A reachable entry page establishes connectivity only.

## Phase I — coverage and alert acceptance
Search pages disclose that coverage is limited to imported notices, with a timestamp for the most recent verified source evidence. An empty search is not evidence that no government tenders exist. To preview daily matching without sending messages or modifying subscriptions/alert logs, run `npm run digest -- --dry-run` against staging. The aggregate counts show matching users, user-tender matches and eligible channels before deduplication; configured flags indicate credentials are present, not that delivery succeeded. Run the ordinary digest only after reviewing preferences, recipient consent, credentials and the staging APP_URL. Verify a SENT alert log and actual inbox receipt before claiming email delivery.

## Phase J — Regional pilot
Open /pilot from the homepage or dashboard. Birbhum and Rampurhat (keyword within Birbhum) overlap; Purba and Paschim Bardhaman are separate districts. Counts use the existing imported catalogue and do not represent the official listing totals. District publisher sites require permission before reproducing their material: https://birbhum.gov.in/website-policies/ , https://purbabardhaman.nic.in/website-policies/ , https://paschimbardhaman.gov.in/website-policies/ . No automated district collection is enabled. Request written permission for collection, reuse, attribution and commercial alerts. After approval, add the exact approved issuing host to TENDER_PUBLISHER_HOSTS and use the existing admin import preview, recording the actual grant and evidence for each record. Confirm tender ID, work district, closing time (not website archival date), amendments and amount fields from the original document. Keep unpublished fields null. Initial target: 30 distinct verified open notices across the three districts, with Rampurhat explicitly represented. Review duplicate IDs, matching and read-only digest results before enabling notifications.

## Phase J.3 — Approved regional feed (integration scaffold)
No live feed endpoint or grant has been obtained. This adapter is for a publisher-approved HTTPS JSON snapshot, not a claim about any existing government API. Agree on format and publication rights first; review provider authenticity and amendments. Configure exact REGIONAL_FEED_HOST, REGIONAL_FEED_PORTAL, REGIONAL_FEED_PERMISSION (actual grant/reference), REGIONAL_FEED_URL (GitHub secret), and TENDER_PUBLISHER_HOSTS for approved notice hosts. Snapshot shape: { portal, generated_at (ISO with timezone), records: [existing admin import record fields] }. Records must include actual official ID, work district, full closing timestamp, publisher, stable notice URL, and evidence including amendment checks. Only Birbhum, Purba Bardhaman and Paschim Bardhaman open records are accepted (max 100, 2 MB, snapshot no older than 24h). Missing amounts stay null; no placeholder IDs. Preview via npm run collect:regional-feed -- --verify-only or Actions task regional-preview; it only prints aggregate counts and never writes to DB. Compare each pilot record with official evidence before setting REGIONAL_FEED_ENABLED=true. Scheduled import uses existing upsert and evidence transaction, then monitoring. The adapter does not infer cancellations from missing records or independently prove supplied evidence; an approved upstream must provide verified current records and a separate cancellation/revision procedure must be agreed before unattended commercial use. Keep existing collectors and production unchanged.

## Phase J.4 — District tender map
Open `/map` from the homepage, dashboard or regional pilot. All 23 districts have a clickable schematic tile and accessible list entry. Counts use the same open predicate as existing search and include unknown closing dates. Unknown districts are reported separately; a failed database query shows unavailable, not zero. Tiles are not official boundaries or tender coordinates. No map provider, new dependency, schema migration or paid key is required. The map is a read-only catalogue view, not an additional collection source. Regional feed activation still requires a verified endpoint and documented reuse permission.
