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
