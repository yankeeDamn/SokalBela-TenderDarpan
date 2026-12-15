import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { gate, PAGE_SIZE, searchTenders } from "@/lib/tenders";
import { districtFromSlug, siteUrl } from "@/lib/seo";
import { CoverageNotice } from "@/components/CoverageNotice";
import { TenderCard } from "@/components/TenderCard";
import { TRIAL_CTA } from "@/lib/constants";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ district: string }> }): Promise<Metadata> {
  const district = districtFromSlug((await params).district);
  if (!district) return { title: "District not found", robots: { index: false } };
  return {
    title: `${district} e-tenders and GeM bids`,
    description: `Open government e-tenders and GeM bids in ${district}, West Bengal, closing soonest first. Get daily WhatsApp and email alerts.`,
    alternates: { canonical: `${siteUrl()}/tenders/${(await params).district}` },
  };
}

export default async function DistrictPage({ params, searchParams }: {
  params: Promise<{ district: string }>; searchParams: Promise<{ page?: string }>;
}) {
  const district = districtFromSlug((await params).district);
  if (!district) notFound();
  const page = Math.max(1, Math.floor(Number((await searchParams).page)) || 1);
  const [user, { rows, total }] = await Promise.all([getCurrentUser(), searchTenders({ district, page })]);
  const pages = Math.ceil(total / PAGE_SIZE);
  const base = `/tenders/${(await params).district}`;
  return (
    <>
      <h1 className="text-2xl font-bold">{district} e-tenders &amp; GeM bids</h1>
      <p className="mt-1 text-slate-600">{total.toLocaleString("en-IN")} open tenders, closing soonest first.</p>
      <CoverageNotice />
      <div className="my-4"><Link href="/onboarding" className="btn">{TRIAL_CTA.replace(" to Unlock", "")}</Link></div>
      <div className="space-y-3">
        {rows.map((t) => <TenderCard key={t.id} tender={gate(t, Boolean(user?.entitled))} signedIn={Boolean(user)} />)}
        {!rows.length && <p className="card text-slate-600">No imported open tenders match {district}. Other tenders may be available on official portals.</p>}
      </div>
      {pages > 1 && (
        <nav className="mt-6 flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
          {page > 1 && <Link className="btn-outline" href={`${base}?page=${page - 1}`}>Previous</Link>}
          <span>Page {page} of {pages}</span>
          {page < pages && <Link className="btn-outline" href={`${base}?page=${page + 1}`}>Next</Link>}
        </nav>
      )}
    </>
  );
}
