export interface Preferences {
  districts: string[];
  categories: string[];
  keywords: string[];
  exclude_keywords: string[];
}
export interface Matchable {
  title: string;
  department: string | null;
  boq_summary: string | null;
  district: string | null;
  category: string;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whole-word match with simple plurals: "road" matches "roads" but not "broad". */
export function hasKeyword(text: string, keyword: string): boolean {
  const k = keyword.trim();
  if (!k) return false;
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(k)}(?:s|es)?(?![\\p{L}\\p{N}])`, "iu").test(text);
}

/**
 * District is a hard filter (none selected = all of West Bengal).
 * Then a tender needs a selected category OR an include keyword (none of both = everything).
 * Any exclude keyword vetoes.
 */
export function matches(t: Matchable, p: Preferences): boolean {
  if (p.districts.length && !(t.district && p.districts.includes(t.district))) return false;
  const text = `${t.title} ${t.department ?? ""} ${t.boq_summary ?? ""}`;
  if (p.exclude_keywords.some((k) => hasKeyword(text, k))) return false;
  if (!p.categories.length && !p.keywords.length) return true;
  return p.categories.includes(t.category) || p.keywords.some((k) => hasKeyword(text, k));
}
