"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { DISTRICTS, PORTALS } from "@/lib/constants";
import { inr, istDate } from "@/lib/format";
import type { TenderInput } from "@/lib/tenders";

export function ImportForm() {
  const router = useRouter();
  const [preview, setPreview] = useState<TenderInput[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, data = Object.fromEntries(new FormData(form));
    setBusy(true);
    try {
      const records = data.batch ? JSON.parse(String(data.batch)) : [{ ...data, closing_at: `${data.closing_at}:00+05:30` }];
      const res = await fetch("/api/admin/ingestion", { method: "POST", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({ portal:data.portal, permission:data.permission, records, verified:data.verified === "on", action:preview.length ? "import" : "preview" }) });
      const result = await res.json();
      if (!res.ok) throw Error(result.error);
      if (result.records) { setPreview(result.records); setMessage(""); }
      else { setMessage(`${result.inserted} added · ${result.processed - result.inserted} existing records checked.`); form.reset(); setPreview([]); router.refresh(); }
    } catch (err) { setMessage(err instanceof Error ? err.message : "Import failed."); }
    finally { setBusy(false); }
  }
  const fields = [["tender_id","Official tender ID"],["title","Title"],["department","Buying department"],["publisher","Source publisher"],["source_url","Official notice URL"],["estimated_value","Estimated value in INR"],["emd_amount","EMD in INR"],["evidence","Evidence page or section and amendments checked"]];
  return <form onSubmit={submit} className="card space-y-3" onChange={e=>{if((e.target as Element).getAttribute("name")!=="verified"){setPreview([]);setMessage("");}}}>
    <h2 className="text-lg font-semibold">Import verified tenders</h2>
    <label className="block">Portal<select name="portal" className="field">{PORTALS.map(p=><option key={p}>{p}</option>)}</select></label>
    <label className="block">Publication permission or policy reference<input required name="permission" className="field"/></label>
    <div className="grid gap-3 sm:grid-cols-2">{fields.map(([name,label])=><label key={name}>{label}<input name={name} className="field"/></label>)}
    <label>Delivery or work district<select name="district" className="field"><option value="">Select district</option>{DISTRICTS.map(d=><option key={d}>{d}</option>)}</select></label>
    <label>Closing time in India<input type="datetime-local" name="closing_at" className="field"/></label></div>
    <p className="text-sm">Leave unpublished amounts blank. Enter zero for an explicitly waived EMD.</p>
    <details><summary>Paste a JSON batch (up to 25 records)</summary><p className="text-sm">Use tender_id, title, department, publisher, district, source_url, closing_at (with UTC offset), estimated_value, emd_amount and evidence. The batch replaces the individual fields above.</p><textarea name="batch" aria-label="JSON records" className="field" rows={4}/></details>
    {preview.length>0 && <><ul>{preview.map(t=><li key={t.tender_id}>{t.tender_id} · {t.title} · {t.district} · {istDate(t.closing_at)} IST · Value {inr(t.estimated_value)} · EMD {inr(t.emd_amount)} · <a className="underline" href={t.source_url} target="_blank" rel="noreferrer">Official notice</a></li>)}</ul><label><input type="checkbox" name="verified" required/> I checked each notice, amendments and reuse permission.</label></>}
    <div><button className="btn" disabled={busy}>{preview.length ? "Import verified records" : "Preview records"}</button></div>
    <p role="status">{message}</p>
  </form>;
}
