import Link from "next/link";
import { Search } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { gate, PAGE_SIZE, searchTenders } from "@/lib/tenders";
import { CATEGORIES, DISTRICTS, PORTALS } from "@/lib/constants";
import { TenderCard } from "@/components/TenderCard";
import { CoverageNotice } from "@/components/CoverageNotice";
import { Faq, Hero } from "@/components/Landing";

export const dynamic = "force-dynamic";

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;

export default async function Home({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const filters = {
    q: one(sp.q)?.slice(0, 100),
    district: one(sp.district),
    portal: one(sp.portal),
    category: one(sp.category),
    page: Math.max(1, Math.floor(Number(one(sp.page)) || 1)),
  };
  const [user, result] = await Promise.all([getCurrentUser(), searchTenders(filters)]);
  const pages = Math.ceil(result.total / PAGE_SIZE);
  const pageHref = (page: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...filters, page })) if (v) p.set(k, String(v));
    return `/?${p}`;
  };
  const select = (name: string, label: string, options: readonly string[], value?: string) => (
    <select name={name} defaultValue={value ?? ""} aria-label={label} className="field">
      <option value="">{label}: all</option>
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  );

  const landing = !user && !filters.q && !filters.district && !filters.portal && !filters.category && filters.page === 1;
  return (
    <>
      {landing ? <Hero /> : null}
      <h2 className="text-2xl font-bold">{landing ? "Browse open tenders" : "West Bengal e-Tenders & GeM bids"}</h2>
      <CoverageNotice />
      <div className="my-3 flex flex-wrap gap-2"><Link href="/map" className="btn-outline">Tender map</Link><Link href="/pilot" className="btn-outline">Regional pilot: Birbhum, Rampurhat &amp; Bardhaman</Link></div>
      <form action="/" className="card mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]">
        <input name="q" defaultValue={filters.q} placeholder="Search road, solar, reagent, tender ID…" aria-label="Search tenders" className="field" />
        {select("district", "District", DISTRICTS, filters.district)}
        {select("portal", "Portal", PORTALS, filters.portal)}
        {select("category", "Category", CATEGORIES, filters.category)}
        <button className="btn"><Search className="h-4 w-4" aria-hidden />Search</button>
      </form>
      <p className="my-4 text-sm text-slate-600">{result.total.toLocaleString("en-IN")} open tenders, closing soonest first</p>
      <div className="space-y-3">
        {result.rows.map((t) => <TenderCard key={t.id} tender={gate(t, Boolean(user?.entitled))} signedIn={Boolean(user)} />)}
        {!result.rows.length && <p className="card text-slate-600">No imported open tenders match these filters. Try fewer filters or check the official portals.</p>}
      </div>
      {pages > 1 && (
        <nav className="mt-6 flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
          {filters.page > 1 && <Link className="btn-outline" href={pageHref(filters.page - 1)}>Previous</Link>}
          <span>Page {filters.page} of {pages}</span>
          {filters.page < pages && <Link className="btn-outline" href={pageHref(filters.page + 1)}>Next</Link>}
        </nav>
      )}
      {landing ? <Faq /> : null}
    </>
  );
}
