import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isTenderAdmin } from "@/lib/ingestion/admin";
import { monitor } from "@/lib/ingestion/runs";
import { PORTALS } from "@/lib/constants";
import { istDate } from "@/lib/format";
import { ImportForm } from "./ImportForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tender ingestion", robots: { index:false } };
export default async function Page() {
  const user = await getCurrentUser();
  if (!user) redirect("/onboarding");
  if (!isTenderAdmin(user)) notFound();
  const [totals, updates, runs] = await monitor();
  return <main className="space-y-5"><h1 className="text-2xl font-bold">Tender ingestion</h1>
    <div className="grid gap-3 md:grid-cols-3">{PORTALS.map(p=><section className="card" key={p}><h2 className="font-semibold">{p}</h2>
      <p>{totals.find(t=>t.portal===p)?.total ?? 0} stored tenders</p>
      {(["scraper","publisher","manual"] as const).filter(m=>m!=="publisher" || p==="bidplus.gem.gov.in").map(m=>{
        const time=updates.find(u=>u.portal===p && u.method===m)?.last_success;
        return <p className="text-sm" key={m}>Last successful {m} update · {time ? istDate(time)+" IST" : "Never"}</p>;
      })}</section>)}</div>
    <section className="card overflow-x-auto"><h2 className="font-semibold">Recent runs</h2><table className="mt-2 w-full text-left text-sm"><thead><tr>{["Started (IST)","Portal / method","Status","New / checked","Error"].map(h=><th className="p-2" key={h}>{h}</th>)}</tr></thead><tbody>
    {runs.map(r=><tr key={r.id} className="border-t"><td className="p-2">{istDate(r.started_at)}</td><td>{r.portal} / {r.method}</td><td>{r.status}</td><td>{r.inserted} / {r.processed}</td><td>{r.error ?? "—"}</td></tr>)}</tbody></table>{!runs.length && <p>No collection runs recorded yet.</p>}</section>
    <ImportForm/></main>;
}
