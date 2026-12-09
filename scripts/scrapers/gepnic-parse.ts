/** Pure parsers for NIC GePNIC pages (both West Bengal portals run it). */
export interface Cell { text: string; href: string | null }

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "09-Dec-2026 06:55 PM" (IST) → ISO UTC */
export function parseIstDate(input: string | null | undefined): string | null {
  const m = input?.match(/(\d{1,2})-([A-Za-z]{3})-(\d{4})(?:\s+(\d{1,2}):(\d{2})\s*([AP]M))?/i);
  if (!m) return null;
  const month = MONTHS.indexOf(m[2]!.toLowerCase());
  if (month < 0) return null;
  let hour = Number(m[4] ?? 0) % 12;
  if (m[6]?.toUpperCase() === "PM") hour += 12;
  return new Date(Date.UTC(Number(m[3]), month, Number(m[1]), hour, Number(m[5] ?? 0)) - 330 * 60_000).toISOString();
}

export function parseAmount(input: string | null | undefined): number | null {
  const m = input?.replace(/[,₹\s]/g, "").match(/^(?:Rs\.?)?(\d+(?:\.\d+)?)/i);
  return m ? Number(m[1]) : null;
}

export const TENDER_ID_RE = /\b\d{4}_[A-Za-z0-9&-]+_\d+_\d+\b/;

export interface ListRow {
  tender_id: string; reference_no: string | null; title: string; department: string | null;
  published_at: string | null; closing_at: string | null; href: string | null;
}

/** Columns: S.No | e-Published | Closing | Opening | Title [Ref][Tender ID] | Organisation Chain */
export function parseListRow(cells: Cell[]): ListRow | null {
  const i = cells.findIndex((c) => TENDER_ID_RE.test(c.text));
  if (i < 0) return null;
  const cell = cells[i]!;
  const tender_id = cell.text.match(TENDER_ID_RE)![0];
  const before = cell.text.slice(0, cell.text.indexOf(tender_id)).replace(/\[\s*$/, "").trim();
  // The last balanced [..] group before the ID is the reference number; the rest is the title.
  let depth = 0;
  let start = -1;
  for (let k = before.length - 1; k >= 0; k--) {
    if (before[k] === "]") depth++;
    else if (before[k] === "[" && --depth === 0) { start = k; break; }
  }
  const hasRef = before.endsWith("]") && start > 0;
  const title = (hasRef ? before.slice(0, start) : before).trim().replace(/^\[([\s\S]*)\]$/, "$1").replace(/\s+/g, " ").trim();
  if (!title) return null;
  const dates = cells.slice(0, i).map((c) => parseIstDate(c.text)).filter((d): d is string => d !== null);
  const chain = cells[i + 1]?.text.split("||").map((s) => s.trim()).filter(Boolean).join(" › ");
  return {
    tender_id,
    reference_no: hasRef ? before.slice(start + 1, -1).trim() || null : null,
    title,
    department: chain || null,
    published_at: dates[0] ?? null,
    closing_at: dates[1] ?? null,
    href: cell.href,
  };
}

const LABELS = {
  value: /^tender value in/i,
  emd: /^emd amount in/i,
  description: /^work description$/i,
  pincode: /^pin ?code$/i,
  location: /^location$/i,
  productCategory: /^product category$/i,
  authority: /^(address|tender inviting authority)$/i,
  closing: /^bid submission end date$/i,
  published: /^published date$/i,
} as const;

export interface Detail {
  estimated_value: number | null; emd_amount: number | null; description: string | null;
  pincode: string | null; location: string | null; productCategory: string | null;
  closing_at: string | null; published_at: string | null; is_corrigendum: boolean;
}

export function parseDetail(rows: string[][], pageText: string): Detail {
  const found: Partial<Record<keyof typeof LABELS, string>> = {};
  for (const row of rows) {
    for (let i = 0; i + 1 < row.length; i++) {
      const label = row[i]!.replace(/[:*]+\s*$/, "").trim();
      for (const [key, re] of Object.entries(LABELS) as [keyof typeof LABELS, RegExp][]) {
        const value = row[i + 1]!.trim();
        if (!found[key] && re.test(label) && value && !/^(na|n\/a|-)$/i.test(value)) found[key] = value;
      }
    }
  }
  const pin = found.pincode?.replace(/\s/g, "");
  const value = parseAmount(found.value);
  const emd = parseAmount(found.emd);
  return {
    estimated_value: value || null, // the portal prints 0.00 when a value is not disclosed
    emd_amount: emd ?? null,
    description: found.description?.replace(/\s+/g, " ").slice(0, 600) ?? null,
    pincode: pin && /^\d{6}$/.test(pin) ? pin : null,
    location: found.location ?? null,
    productCategory: found.productCategory ?? null,
    closing_at: parseIstDate(found.closing),
    published_at: parseIstDate(found.published),
    is_corrigendum: /(latest corrigendum list|corrigendum title|corrigendum type)/i.test(pageText),
  };
}
