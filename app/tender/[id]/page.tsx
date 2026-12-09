import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { gate, TENDER_COLUMNS, type Tender } from "@/lib/tenders";
import { istDate } from "@/lib/format";
import { districtSlug, siteUrl } from "@/lib/seo";
import { TenderCard } from "@/components/TenderCard";

export const dynamic = "force-dynamic";

async function load(id: string): Promise<Tender | null> {
  if (!/^\d{1,15}$/.test(id)) return null;
  return (await query<Tender>(`SELECT ${TENDER_COLUMNS} FROM tenders WHERE id = $1`, [id]))[0] ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const t = await load((await params).id);
  if (!t) return { title: "Tender not found", robots: { index: false } };
  const where = t.district ?? "West Bengal";
  return {
    title: `${t.title} (${where})`,
    description: `${t.category} tender by ${t.department ?? "a West Bengal department"} in ${where}. Closes ${istDate(t.closing_at, false)}. Get daily alerts for tenders like this.`,
    alternates: { canonical: `${siteUrl()}/tender/${t.id}` },
  };
}

export default async function TenderPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, getCurrentUser()]);
  const tender = await load(id);
  if (!tender) notFound();
  const closed = tender.closing_at !== null && new Date(tender.closing_at) < new Date();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/" className="text-sm text-emerald-700 underline">← All tenders</Link>
      {closed && <p role="status" className="card border-amber-300 bg-amber-50 text-sm">This tender closed on {istDate(tender.closing_at)}.</p>}
      <TenderCard tender={gate(tender, Boolean(user?.entitled))} signedIn={Boolean(user)} />
      {tender.district && (
        <p className="text-sm text-slate-600">More: <Link className="underline" href={`/tenders/${districtSlug(tender.district)}`}>open tenders in {tender.district}</Link></p>
      )}
    </div>
  );
}
