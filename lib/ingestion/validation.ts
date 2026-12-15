import { CATEGORIES, DISTRICTS, PORTALS, type Portal } from "../constants";
import { classify } from "../categories";
import type { TenderInput } from "../tenders";

export interface VerifiedRecord {
  tender: TenderInput;
  publisher: string;
  evidence: string;
}

export class ImportError extends Error {}

function text(value: unknown, label: string, max = 300): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    throw new ImportError(`${label} is required (maximum ${max} characters).`);
  return value.trim();
}

function amount(value: unknown, label: string): number | null {
  if (value == null || value === "") return null;
  if (!["string", "number"].includes(typeof value) || !/^\d{1,12}(\.\d{1,2})?$/.test(String(value)))
    throw new ImportError(`${label} must be an INR amount with up to two decimal places, or blank if unpublished.`);
  return Number(value);
}

export function checkedDate(value: unknown): string {
  const raw = typeof value === "string" ? value : "";
  const m = /^(\d{4}-\d\d-\d\d)T([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.exec(raw);
  const date = new Date(raw);
  if (!m || !Number.isFinite(date.getTime()) || new Date(`${m[1]}T00:00:00Z`).toISOString().slice(0, 10) !== m[1])
    throw new ImportError("Closing date must be a valid date and time including its UTC offset, such as +05:30.");
  return date.toISOString();
}

export function officialUrl(value: unknown, portal: Portal): string {
  let u: URL;
  try { u = new URL(String(value)); } catch { throw new ImportError("Enter the HTTPS link to the official notice."); }
  const publishers = ["www.icmr.gov.in", ...(process.env.TENDER_PUBLISHER_HOSTS ?? "").split(",").map(s => s.trim().toLowerCase()).filter(s => s && !PORTALS.includes(s as Portal))];
  if (u.protocol !== "https:" || u.port || u.username || u.password ||
      (u.hostname !== portal && !publishers.includes(u.hostname)) ||
      (u.pathname === "/" || /^\/(?:all-bids|advance-search|tenders|nicgep\/app)\/?$/i.test(u.pathname) && !u.search) ||
      /(?:jsessionid|sessionid|sessiontoken|service=direct|component=%24DirectLink)/i.test(u.href))
    throw new ImportError("Use a stable HTTPS notice or document on the selected portal or an approved issuing authority’s host.");
  return u.href;
}

export function parseBatch(body: unknown) {
  if (!body || typeof body !== "object") throw new ImportError("Submit a portal and one or more records.");
  const b = body as Record<string, unknown>;
  const portal = b.portal as Portal;
  if (!PORTALS.includes(portal)) throw new ImportError("Select the issuing portal.");
  const permission = text(b.permission, "Publication permission or public reuse policy", 500);
  if (!Array.isArray(b.records) || b.records.length < 1 || b.records.length > 25)
    throw new ImportError("Import between 1 and 25 records for one portal.");
  const ids = new Set<string>();
  const records: VerifiedRecord[] = b.records.map((raw, i) => {
    try {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new ImportError("Enter a tender record.");
      const id = text(raw.tender_id, "Tender ID", 90);
      const format = portal === "bidplus.gem.gov.in" ? /^GEM\/\d{4}\/[BR]\/\d+$/ : /^\d{4}_[A-Za-z0-9&-]+_\d+_\d+$/;
      if (!format.test(id) || ids.has(id)) throw new ImportError("Tender ID is invalid for this portal or repeated in the batch.");
      ids.add(id);
      const title = text(raw.title, "Title", 500);
      const district = text(raw.district, "Verified work or delivery district");
      if (!DISTRICTS.some(d => d === district)) throw new ImportError("Select a West Bengal delivery or work district.");
      const category = raw.category || classify(title);
      if (!CATEGORIES.some(c => c === category)) throw new ImportError("Unrecognised category.");
      if (raw.is_corrigendum != null && typeof raw.is_corrigendum !== "boolean") throw new ImportError("Corrigendum must be true or false.");
      const pincode = raw.pincode ? text(raw.pincode, "Delivery pincode", 6) : null;
      if (pincode && !/^7\d{5}$/.test(pincode)) throw new ImportError("The West Bengal delivery pincode must contain six digits.");
      return {
        tender: {
          portal, tender_id: id, title, department: text(raw.department, "Department or buyer"),
          reference_no: raw.reference_no ? text(raw.reference_no, "Reference number") : null,
          district, category, pincode, estimated_value: amount(raw.estimated_value, "Estimated value"),
          emd_amount: amount(raw.emd_amount, "EMD"), closing_at: checkedDate(raw.closing_at),
          source_url: officialUrl(raw.source_url, portal), is_corrigendum: raw.is_corrigendum === true,
        },
        publisher: text(raw.publisher, "Official publisher", 200),
        evidence: text(raw.evidence, "Evidence (document page or section and amendments checked)", 600),
      };
    } catch (e) {
      if (e instanceof ImportError) throw new ImportError(`Row ${i + 1}: ${e.message}`);
      throw e;
    }
  });
  return { portal, permission, records };
}
