import { query } from "@/lib/db";
import { istDate } from "@/lib/format";

export async function CoverageNotice() {
  let checked: string | null = null;
  try {
    const [row] = await query<{ checked: string | null }>(
      "SELECT max(checked_at) AS checked FROM ingestion_records");
    checked = row?.checked ?? null;
  } catch {
    // Coverage metadata must not prevent browsing the existing catalogue.
  }
  return <aside className="card my-4 border-amber-200 bg-amber-50 text-sm text-slate-700" aria-label="Tender data coverage">
    <p className="font-semibold">Limited source coverage</p>
    <p>Results include only notices imported into TenderDarpan. A missing result does not mean no official tender exists. Check the original portals for complete and current listings.</p>
    <p className="mt-1">{checked ? "Most recent recorded source verification: " + istDate(checked) + " IST." : "Source verification timestamp unavailable."}</p>
  </aside>;
}
