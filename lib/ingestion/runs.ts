import { query, transaction } from "../db";
import type { Portal } from "../constants";
import { UPSERT_SQL, tenderParams } from "../tenders";
import type { VerifiedRecord } from "./validation";

export type Method = "manual" | "scraper" | "publisher";
type Status = "success" | "partial" | "failed" | "blocked";

export class CollectionIssue extends Error {
  constructor(message: string, readonly blocked = false) { super(message); }
}

export async function startRun(portal: Portal, method: Method, permission: string | null, userId: string | null = null) {
  const [row] = await query<{ id: string }>(
    `INSERT INTO ingestion_runs(portal, method, permission_ref, operator_id) VALUES ($1,$2,$3,$4) RETURNING id`,
    [portal, method, permission, userId]);
  return row!.id;
}

const finishSql = `UPDATE ingestion_runs SET status=$2, error=$3, finished_at=now() WHERE id=$1 AND status='running'`;
export const finishRun = (id: string, status: Status, message: string | null = null) =>
  query(finishSql, [id, status, message]);

// The tender and its evidence commit together. A failed batch leaves no published rows.
function recordStatement(id: string, r: VerifiedRecord) {
  const tender = { ...r.tender, source_publisher: r.publisher };
  return {
    text: `WITH saved AS (${UPSERT_SQL})
      INSERT INTO ingestion_records(run_id, tender_pk, inserted, source_url, publisher, evidence, verified_fields)
      SELECT $20, id, inserted, $17, $18, $21, $22::jsonb FROM saved
      ON CONFLICT (run_id, tender_pk) DO NOTHING RETURNING inserted`,
    params: [...tenderParams(tender, r.publisher !== tender.portal), id, r.evidence, JSON.stringify({
      tender_id: tender.tender_id, title: tender.title, district: tender.district ?? null,
      pincode: tender.pincode ?? null, closing_at: tender.closing_at ?? null,
      estimated_value: tender.estimated_value ?? null, emd_amount: tender.emd_amount ?? null,
    })],
  };
}

export async function saveRecord(id: string, r: VerifiedRecord) {
  const { text, params } = recordStatement(id, r);
  const [row] = await query<{ inserted: boolean }>(text, params);
  return row?.inserted ?? false;
}

// Validate the entire feed before this bounded atomic write.
export async function saveRecords(id: string, records: VerifiedRecord[]) {
  if (!records.length) return;
  const sorted = [...records].sort((a,b)=>a.tender.tender_id.localeCompare(b.tender.tender_id));
  await transaction(sorted.map(r => recordStatement(id, r)));
}

export async function importBatch(batch: { portal: Portal; permission: string; records: VerifiedRecord[] }, userId: string) {
  const id = await startRun(batch.portal, "manual", batch.permission, userId);
  try {
    const sorted = [...batch.records].sort((a, b) => a.tender.tender_id.localeCompare(b.tender.tender_id));
    const result = await transaction([...sorted.map(r => recordStatement(id, r)),
      { text: finishSql, params: [id, "success", null] }]);
    const inserted = result.slice(0, -1).filter(rows => Array.isArray(rows) && (rows[0] as { inserted?: boolean } | undefined)?.inserted === true).length;
    return { id, processed: sorted.length, inserted };
  } catch (err) {
    await finishRun(id, "failed", "Database import failed. The batch was rolled back.");
    throw err;
  }
}

export async function runCollector(portal: Portal, method: "publisher" | "scraper", permission: string | undefined,
  work: (id: string) => Promise<{ failures: number; error?: string }>) {
  const id = await startRun(portal, method, permission?.trim() || null);
  if (!permission?.trim()) {
    await finishRun(id, "blocked", "Collection permission or an official feed is required.");
    return "blocked";
  }
  try {
    const { failures, error } = await work(id);
    if (failures) throw new CollectionIssue(error ?? `${failures} records or listings could not be verified.`);
    await finishRun(id, "success");
    return "success";
  } catch (e) {
    const [{ count }] = await query<{ count: string }>("SELECT count(*) FROM ingestion_records WHERE run_id=$1", [id]);
    const status = Number(count) ? "partial" : e instanceof CollectionIssue && e.blocked ? "blocked" : "failed";
    // Browser/driver exceptions may contain credentials, session-bearing URLs or raw page contents.
    const error = e instanceof CollectionIssue ? e.message : "Collection failed. Check the runner and the official listing.";
    await finishRun(id, status, error);
    console.error(`${portal} (${method}) ${status}: ${error}`);
    return status;
  }
}

export interface RunRow {
  id: string; portal: Portal; method: Method; status: string; started_at: string; finished_at: string | null;
  processed: number; inserted: number; error: string | null;
}
export async function monitor() {
  return Promise.all([
    query<{ portal: Portal; total: number }>("SELECT portal, count(*)::int AS total FROM tenders GROUP BY portal"),
    query<{ portal: Portal; method: Method; last_success: string | null }>(
      `SELECT portal, method, max(finished_at) FILTER (WHERE status='success') AS last_success
       FROM ingestion_runs GROUP BY portal, method`),
    query<RunRow>(`SELECT r.id, r.portal, r.method, r.status, r.started_at, r.finished_at, r.error,
       count(e.tender_pk)::int AS processed, count(*) FILTER (WHERE e.inserted)::int AS inserted
       FROM (SELECT * FROM ingestion_runs ORDER BY started_at DESC, id DESC LIMIT 40) r
       LEFT JOIN ingestion_records e ON e.run_id=r.id GROUP BY r.id,r.portal,r.method,r.status,r.started_at,r.finished_at,r.error
       ORDER BY r.started_at DESC,r.id DESC`),
  ] as const);
}
