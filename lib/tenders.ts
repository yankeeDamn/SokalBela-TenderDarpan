import { query } from "./db";
import type { Portal } from "./constants";

export interface Tender {
  id: string;
  portal: Portal;
  tender_id: string;
  reference_no: string | null;
  title: string;
  department: string | null;
  district: string | null;
  pincode: string | null;
  category: string;
  boq_summary: string | null;
  estimated_value: string | null;
  emd_amount: string | null;
  closing_at: string | null;
  is_corrigendum: boolean;
  source_url: string;
  source_publisher?: string | null;
  content_hash: string;
}

/** What a free visitor may see. Locked values never leave the server. */
export type PublicTender = Pick<Tender,
  "id" | "portal" | "title" | "department" | "district" | "category" | "closing_at" | "is_corrigendum" | "source_publisher">;
export type VisibleTender = (PublicTender & { locked: true }) | (Tender & { locked: false });

export function gate(t: Tender, entitled: boolean): VisibleTender {
  if (entitled) return { ...t, locked: false };
  const { id, portal, title, department, district, category, closing_at, is_corrigendum, source_publisher } = t;
  return { id, portal, title, department, district, category, closing_at, is_corrigendum, ...(source_publisher ? { source_publisher } : {}), locked: true };
}

export const TENDER_COLUMNS = `id, portal, tender_id, reference_no, title, department, district, pincode,
  category, boq_summary, estimated_value, emd_amount, closing_at, is_corrigendum, source_url, source_publisher, content_hash`;

export const PAGE_SIZE = 20;

export async function searchTenders(f: {
  q?: string; district?: string; portal?: string; category?: string; page?: number;
}): Promise<{ rows: Tender[]; total: number }> {
  const where = ["(closing_at IS NULL OR closing_at > now())"];
  const params: unknown[] = [];
  const add = (clause: (n: number) => string, value: unknown) => {
    params.push(value);
    where.push(clause(params.length));
  };
  for (const word of (f.q ?? "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6)) {
    add((n) => `search_text LIKE $${n}`, `%${word.replace(/[\\%_]/g, "\\$&")}%`);
  }
  if (f.district) add((n) => `district = $${n}`, f.district);
  if (f.portal) add((n) => `portal = $${n}`, f.portal);
  if (f.category) add((n) => `category = $${n}`, f.category);
  const page = Math.min(Math.max(f.page ?? 1, 1), 500);
  const rows = await query<Tender & { total: string }>(
    `SELECT ${TENDER_COLUMNS}, count(*) OVER() AS total FROM tenders
     WHERE ${where.join(" AND ")}
     ORDER BY closing_at ASC NULLS LAST, id DESC
     LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
    params,
  );
  return { rows, total: Number(rows[0]?.total ?? 0) };
}

export interface TenderInput {
  portal: Portal;
  tender_id: string;
  reference_no?: string | null;
  title: string;
  department?: string | null;
  district?: string | null;
  pincode?: string | null;
  consignee_city?: string | null;
  quantity?: number | null;
  category: string;
  boq_summary?: string | null;
  estimated_value?: number | null;
  emd_amount?: number | null;
  published_at?: string | null;
  closing_at?: string | null;
  is_corrigendum: boolean;
  source_url: string;
  source_publisher?: string | null;
}

// A scrape that misses a field must never erase it, so every optional value is COALESCEd.
const changed = (col: string) =>
  `(t.${col} IS NOT NULL AND EXCLUDED.${col} IS NOT NULL AND t.${col} IS DISTINCT FROM EXCLUDED.${col})`;
const hash = (title: string, closing: string, value: string, emd: string, corr: string) =>
  `md5(concat_ws('|', ${title}, extract(epoch FROM ${closing})::bigint, trim_scale(${value}), trim_scale(${emd}), ${corr}))`;
const REVISED = `(t.title IS DISTINCT FROM EXCLUDED.title OR ${changed("closing_at")}
  OR ${changed("estimated_value")} OR ${changed("emd_amount")}
  OR (EXCLUDED.is_corrigendum AND NOT t.is_corrigendum))`;

const effectiveAmount = (column: string) =>
  `CASE WHEN $19::boolean THEN EXCLUDED.${column} ELSE COALESCE(EXCLUDED.${column}, t.${column}) END`;

export const UPSERT_SQL = `
INSERT INTO tenders AS t (portal, tender_id, reference_no, title, department, district, pincode,
  consignee_city, quantity, category, boq_summary, estimated_value, emd_amount, published_at,
  closing_at, is_corrigendum, source_url, source_publisher, content_hash)
VALUES ($1,$2,$3,$4::text,$5,$6,$7,$8,$9,$10,$11,$12::numeric,$13::numeric,$14::timestamptz,
  $15::timestamptz,$16::boolean,$17,$18,
  ${hash("$4::text", "$15::timestamptz", "$12::numeric", "$13::numeric", "$16::boolean")})
ON CONFLICT (portal, tender_id) DO UPDATE SET
  reference_no    = COALESCE(EXCLUDED.reference_no, t.reference_no),
  title           = EXCLUDED.title,
  department      = COALESCE(EXCLUDED.department, t.department),
  district        = COALESCE(EXCLUDED.district, t.district),
  pincode         = COALESCE(EXCLUDED.pincode, t.pincode),
  consignee_city  = COALESCE(EXCLUDED.consignee_city, t.consignee_city),
  quantity        = COALESCE(EXCLUDED.quantity, t.quantity),
  category        = CASE WHEN EXCLUDED.category = 'Other' THEN t.category ELSE EXCLUDED.category END,
  boq_summary     = COALESCE(EXCLUDED.boq_summary, t.boq_summary),
  estimated_value = ${effectiveAmount("estimated_value")},
  emd_amount      = ${effectiveAmount("emd_amount")},
  published_at    = COALESCE(EXCLUDED.published_at, t.published_at),
  closing_at      = COALESCE(EXCLUDED.closing_at, t.closing_at),
  is_corrigendum  = t.is_corrigendum OR EXCLUDED.is_corrigendum
                    OR ${changed("closing_at")},
  source_url      = EXCLUDED.source_url,
  source_publisher = EXCLUDED.source_publisher,
  content_hash    = ${hash(
    "EXCLUDED.title", "COALESCE(EXCLUDED.closing_at, t.closing_at)",
    effectiveAmount("estimated_value"), effectiveAmount("emd_amount"),
    `(t.is_corrigendum OR EXCLUDED.is_corrigendum OR ${changed("closing_at")})`)},
  revised_at      = CASE WHEN ${REVISED} THEN now() ELSE t.revised_at END,
  updated_at      = now()
RETURNING id, (xmax = 0) AS inserted`;

export function tenderParams(t: TenderInput, authoritative = false): unknown[] {
  return [
    t.portal, t.tender_id, t.reference_no ?? null, t.title, t.department ?? null, t.district ?? null,
    t.pincode ?? null, t.consignee_city ?? null, t.quantity ?? null, t.category, t.boq_summary ?? null,
    t.estimated_value ?? null, t.emd_amount ?? null, t.published_at ?? null, t.closing_at ?? null,
    t.is_corrigendum, t.source_url, t.source_publisher ?? null, authoritative,
  ];
}

export async function upsertTender(t: TenderInput): Promise<boolean> {
  const rows = await query<{ inserted: boolean }>(UPSERT_SQL, tenderParams(t));
  return rows[0]?.inserted ?? false;
}
