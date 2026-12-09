/** Pure parsers for GeM BidPlus search results and bid documents. */
import { districtFromPincode } from "../../lib/wb-pincodes";

export interface GemBid {
  bidId: string; bidNumber: string; item: string; quantity: number | null;
  department: string | null; published_at: string | null; closing_at: string | null;
}

// Solr-style documents wrap most values in one-element arrays.
const first = (v: unknown): string => String((Array.isArray(v) ? v[0] : v) ?? "").trim();

/**
 * BidPlus labels IST wall-clock times with "Z". Reading them as IST can only show a
 * deadline early, never late. Set GEM_TIMES_ARE_UTC=true if you confirm otherwise.
 */
export function gemDate(v: unknown): string | null {
  const raw = first(v);
  if (!raw) return null;
  const t = Date.parse(raw);
  if (Number.isNaN(t)) return null;
  return new Date(process.env.GEM_TIMES_ARE_UTC === "true" ? t : t - 330 * 60_000).toISOString();
}

export function parseGemResponse(json: unknown): { total: number; bids: GemBid[] } {
  const r = (json as { response?: { response?: { numFound?: number; docs?: Record<string, unknown>[] } } })?.response?.response;
  if (!r || !Array.isArray(r.docs)) throw new Error("unexpected GeM response shape");
  const bids: GemBid[] = [];
  for (const d of r.docs) {
    const bidNumber = first(d.b_bid_number);
    const bidId = first(d.b_id ?? d.id);
    if (!/^GEM\/\d{4}\/[BR]\/\d+$/.test(bidNumber) || !/^\d+$/.test(bidId)) continue;
    const quantity = Number(first(d.b_total_quantity));
    bids.push({
      bidId,
      bidNumber,
      item: first(d.b_category_name) || first(d.bd_category_name) || bidNumber,
      quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : null,
      department: [first(d.ba_official_details_minName), first(d.ba_official_details_deptName)].filter(Boolean).join(" › ") || null,
      published_at: gemDate(d.final_start_date_sort),
      closing_at: gemDate(d.final_end_date_sort),
    });
  }
  return { total: r.numFound ?? bids.length, bids };
}

export function parseBidDocument(text: string): { pincode: string | null; emd: number | null; value: number | null } {
  const flat = text.replace(/\s+/g, " ");
  // Look for pincodes only in the consignee section, so amounts are not mistaken for them.
  const at = flat.search(/consignee/i);
  const pins = at < 0 ? [] : [...flat.slice(at, at + 2500).matchAll(/(?<![\d/.,])7[0-4]\d{4}(?!\d|[,.]\d|\/)/g)].map((m) => m[0]);
  const amount = (re: RegExp) => {
    const m = flat.match(re);
    return m ? Number(m[1]!.replace(/,/g, "")) : null;
  };
  return {
    pincode: pins.find((p) => districtFromPincode(p)) ?? null,
    emd: amount(/EMD Amount[^0-9]{0,60}?([0-9][0-9,]*)/i),
    value: amount(/Estimated Bid Value[^0-9]{0,80}?([0-9][0-9,]*)/i),
  };
}
