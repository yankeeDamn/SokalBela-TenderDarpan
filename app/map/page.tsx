import Link from "next/link";
import { query } from "@/lib/db";
import { districtCoverage, districtSearch, coverageBand, DISTRICT_TILES, type DistrictAggregate } from "@/lib/district-map";
import { istDate } from "@/lib/format";
import { CoverageNotice } from "@/components/CoverageNotice";

export const dynamic = "force-dynamic";
export const metadata = { title: "West Bengal tender map" };

const bands = [
  "bg-slate-100 text-slate-800 border-slate-300",
  "bg-emerald-100 text-emerald-950 border-emerald-300",
  "bg-emerald-300 text-emerald-950 border-emerald-500",
  "bg-emerald-800 text-white border-emerald-900",
] as const;
const labels = ["0 imported", "1–3", "4–10", "11 or more"];

export default async function TenderMap() {
  let rows: DistrictAggregate[];
  try {
    rows = await query<DistrictAggregate>(
      "SELECT district, count(*)::int AS count, min(closing_at) AS nearest FROM tenders WHERE closing_at IS NULL OR closing_at > now() GROUP BY district");
  } catch {
    return <section className="space-y-4"><h1 className="text-2xl font-bold">West Bengal tender map</h1>
      <p role="alert" className="card text-red-800">Tender counts are temporarily unavailable. No zero counts have been assumed.</p>
      <Link className="btn-outline" href="/map">Try again</Link></section>;
  }
  const coverage = districtCoverage(rows);
  const mapped = coverage.reduce((sum, row) => sum + row.count, 0);
  const unmapped = rows.reduce((sum,row) => sum + Number(row.count),0) - mapped;
  const pilot = ["Birbhum", "Purba Bardhaman", "Paschim Bardhaman"];
  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-bold">West Bengal tender map</h1>
      <p className="text-sm text-slate-600">Explore imported opportunities by district.</p></div>
      <Link href="/" className="btn-outline">View all tenders</Link>
    </div>
    <CoverageNotice />
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <div className="card"><p className="text-sm">Mapped open matches</p><p className="text-2xl font-bold">{mapped}</p></div>
      <div className="card"><p className="text-sm">Districts with matches</p><p className="text-2xl font-bold">{coverage.filter(row=>row.count>0).length} / 23</p></div>
      <div className="card"><p className="text-sm">Unmapped open matches</p><p className="text-2xl font-bold">{unmapped}</p></div>
    </div>
    <div className="card space-y-3">
      <h2 className="font-semibold">Regional pilot shortcuts</h2>
      <div className="flex flex-wrap gap-2">
      {coverage.filter(row=>pilot.includes(row.district)).map(row=><Link key={row.district} href={districtSearch(row.district)} className="btn-outline">{row.district} ({row.count})</Link>)}
      <Link href="/?district=Birbhum&q=Rampurhat" className="btn-outline">Rampurhat (within Birbhum)</Link>
      </div>
      <Link href="/pilot" className="text-sm underline">Official district listings and pilot information</Link>
    </div>
    <div className="card space-y-3">
      <h2 className="font-semibold">District tile map</h2>
      <p className="text-sm text-slate-600">Schematic north-to-south layout, not geographic boundaries or exact work locations. Select any tile to browse that district.</p>
      <div className="flex flex-wrap gap-2 text-xs" aria-label="Map legend">
        {labels.map((label,i)=><span key={label} className={"rounded border px-2 py-1 "+bands[i]}>{label}</span>)}
      </div>
      <div className="overflow-x-auto pb-2">
        <div className="mx-auto grid min-w-[520px] max-w-3xl grid-cols-4 gap-2" aria-label="Schematic district map">
          {coverage.map(row=>{
            const [column,line]=DISTRICT_TILES[row.district];
            const deadline=row.nearest ? istDate(row.nearest)+" IST" : "Not published";
            return <Link key={row.district} href={districtSearch(row.district)}
              style={{gridColumn:column,gridRow:line}}
              title={row.district+": "+row.count+" imported open matches; next deadline: "+deadline}
              aria-label={row.district+", "+row.count+" imported open matches, view tenders"}
              className={"flex min-h-16 flex-col items-center justify-center rounded-lg border px-1 py-2 text-center text-xs font-medium hover:ring-2 hover:ring-emerald-600 focus-visible:outline-2 focus-visible:outline-emerald-700 "+bands[coverageBand(row.count)]}>
              <span>{row.district}</span><strong className="text-lg">{row.count}</strong>
            </Link>;
          })}
        </div>
      </div>
    </div>
    <section className="space-y-3" aria-label="All districts">
      <h2 className="text-lg font-semibold">Browse all 23 districts</h2>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {coverage.map(row=><Link key={row.district} href={districtSearch(row.district)} className="card flex flex-col gap-1 hover:border-emerald-600">
        <div className="flex items-center justify-between gap-2"><strong>{row.district}</strong><span className={"rounded border px-2 py-1 text-sm "+bands[coverageBand(row.count)]}>{row.count}</span></div>
        <span className="text-xs text-slate-600">Next closing: {row.nearest ? istDate(row.nearest)+" IST" : "Not published"}</span>
        <span className="text-sm font-medium text-emerald-800">View tenders</span>
      </Link>)}
      </div>
    </section>
    <p className="text-sm text-slate-600">Counts are calculated from the current database when this page loads. Unknown closing dates are included, consistent with search. Zero means no imported open match, not no official tender. No exact tender coordinates are inferred.</p>
  </section>;
}
