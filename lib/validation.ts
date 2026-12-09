import { CATEGORIES, DISTRICTS } from "./constants";

/** Returns 91XXXXXXXXXX, or null if not an Indian mobile number. */
export function normalizePhone(input: unknown): string | null {
  if (typeof input !== "string") return null;
  let d = input.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) d = `91${d}`;
  return /^91[6-9]\d{9}$/.test(d) ? d : null;
}

export function normalizeEmail(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const e = input.trim().toLowerCase();
  return e.length <= 254 && /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[a-z]{2,}$/.test(e) ? e : null;
}

const stringList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

const keywordList = (v: unknown) =>
  [...new Set(stringList(v).map((k) => k.trim().toLowerCase()).filter((k) => k.length >= 2 && k.length <= 40))].slice(0, 30);

export function cleanPreferences(body: Record<string, unknown>) {
  return {
    districts: stringList(body.districts).filter((d) => (DISTRICTS as readonly string[]).includes(d)),
    categories: stringList(body.categories).filter((c) => (CATEGORIES as readonly string[]).includes(c)),
    keywords: keywordList(body.keywords),
    exclude_keywords: keywordList(body.exclude_keywords),
    whatsapp_enabled: body.whatsapp_enabled === true,
    email_enabled: body.email_enabled === true,
  };
}
