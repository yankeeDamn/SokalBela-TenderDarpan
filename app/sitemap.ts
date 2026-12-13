import type { MetadataRoute } from "next";
import { query } from "@/lib/db";
import { DISTRICTS } from "@/lib/constants";
import { districtSlug, siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const fixed = ["", "/pricing", "/privacy-policy", "/terms", "/refund-policy", "/contact"].map((p) => ({ url: `${base}${p}` }));
  const districts = DISTRICTS.map((d) => ({ url: `${base}/tenders/${districtSlug(d)}`, changeFrequency: "daily" as const }));
  let tenders: MetadataRoute.Sitemap = [];
  try {
    const rows = await query<{ id: string; updated_at: string }>(
      `SELECT id, updated_at FROM tenders WHERE closing_at IS NULL OR closing_at > now() ORDER BY id DESC LIMIT 5000`);
    tenders = rows.map((r) => ({ url: `${base}/tender/${r.id}`, lastModified: r.updated_at }));
  } catch (e) {
    console.error("sitemap query failed", e);
  }
  return [...fixed, ...districts, ...tenders];
}
