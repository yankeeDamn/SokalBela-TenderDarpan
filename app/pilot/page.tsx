import Link from "next/link";
import { PILOT_AREAS, pilotSearch } from "@/lib/pilot";
import { searchTenders } from "@/lib/tenders";
import { CoverageNotice } from "@/components/CoverageNotice";

export const dynamic = "force-dynamic";
export const metadata = { title: "Regional tender pilot", robots: { index: false, follow: true } };

export default async function PilotPage() {
  const results = await Promise.all(PILOT_AREAS.map(async area => {
    try { return (await searchTenders({ district: area.district, q: area.keyword || undefined })).total; }
    catch { return null; }
  }));
  return <main className="space-y-4">
    <h1 className="text-2xl font-bold">Regional tender pilot</h1>
    <p className="text-slate-600">Birbhum, Rampurhat and both Bardhaman districts. Browse imported records or visit the district administration's own tender listing.</p>
    <CoverageNotice />
    <Link href="/map" className="btn-outline">Explore district tender map</Link>
    <div className="grid gap-3 sm:grid-cols-2">
      {PILOT_AREAS.map((area,i) => <section className="card space-y-3" key={area.name}>
        <h2 className="text-lg font-semibold">{area.name}</h2>
        <p className="text-2xl font-bold">{results[i] ?? "Unavailable"}</p>
        <p className="text-sm text-slate-600">Imported open matches{area.keyword ? " for Rampurhat (keyword within Birbhum)" : ""}. Counts are not official listing totals.</p>
        <div className="flex flex-wrap gap-2">
          <Link className="btn" href={pilotSearch(area)}>Search TenderDarpan</Link>
          <a className="btn-outline" href={area.source} target="_blank" rel="noopener noreferrer">Official district notices</a>
        </div>
        <p className="text-sm text-slate-600">District publisher import: permission required. <a className="underline" href={area.policy} target="_blank" rel="noopener noreferrer">Website policy</a></p>
      </section>)}
    </div>
    <p className="text-sm text-slate-600">Rampurhat is part of Birbhum, so its results may overlap. These links are not an automated feed. No notice is republished from a district website until permission and tender evidence are recorded.</p>
  </main>;
}
