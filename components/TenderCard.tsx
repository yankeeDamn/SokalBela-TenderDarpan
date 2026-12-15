import Link from "next/link";
import { Building2, CalendarClock, ExternalLink, Lock, MapPin } from "lucide-react";
import type { VisibleTender } from "@/lib/tenders";
import { inr, istDate } from "@/lib/format";
import { TRIAL_CTA } from "@/lib/constants";

export function TenderCard({ tender: t, signedIn }: { tender: VisibleTender; signedIn: boolean }) {
  return (
    <article className="card">
      <div className="mb-2 flex flex-wrap gap-2 text-xs font-medium">
        <span className="rounded bg-slate-100 px-2 py-0.5">{t.portal}</span>
        <span className="rounded bg-emerald-50 px-2 py-0.5 text-emerald-800">{t.category}</span>
        {t.is_corrigendum && <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-900">Corrigendum</span>}
      </div>
      <h3 className="font-semibold break-words text-slate-900"><Link href={`/tender/${t.id}`} className="hover:underline">{t.title}</Link></h3>
      <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
        <div className="flex items-center gap-1.5"><Building2 className="h-4 w-4" aria-label="Department" />{t.department ?? "Department not published"}</div>
        <div className="flex items-center gap-1.5"><MapPin className="h-4 w-4" aria-label="District" />{t.district ?? "West Bengal"}</div>
        <div className="flex items-center gap-1.5"><CalendarClock className="h-4 w-4" aria-hidden />Closes {istDate(t.closing_at)}</div>
      </dl>

      {t.source_publisher && <p className="mt-2 text-sm font-medium text-slate-700">Source · {t.source_publisher}</p>}

      {t.locked ? (
        <div className="relative mt-3 overflow-hidden rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3">
          {/* Decorative filler only: real values are never sent to free visitors. */}
          <div aria-hidden className="grid grid-cols-2 gap-2 text-sm blur-sm select-none sm:grid-cols-4">
            <span>Value ₹00,00,000</span><span>EMD ₹00,000</span><span>BOQ scope summary</span><span>Official portal link</span>
          </div>
          <div className="mt-3 flex justify-center">
            <Link href={signedIn ? "/pricing" : "/onboarding"} className="btn text-center">
              <Lock className="h-4 w-4 shrink-0" aria-hidden />
              {signedIn ? "Renew your pass to unlock" : TRIAL_CTA}
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm">
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <p><span className="text-slate-500">Estimated value:</span> <strong>{inr(t.estimated_value)}</strong></p>
            <p><span className="text-slate-500">EMD:</span> <strong>{inr(t.emd_amount)}</strong></p>
          </div>
          {t.boq_summary && <p className="mt-2 text-slate-700">{t.boq_summary}</p>}
          <p className="mt-2 break-all text-xs text-slate-500">
            Tender ID: <code className="select-all">{t.tender_id}</code>{t.reference_no && ` · Ref: ${t.reference_no}`}
          </p>
          <a href={t.source_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 font-semibold text-emerald-700 underline">
            {t.source_publisher && t.source_publisher !== t.portal ? "Open official notice" : t.portal === "bidplus.gem.gov.in" ? "Open bid document on GeM" : `Open ${t.portal} and search this Tender ID`}
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        </div>
      )}
    </article>
  );
}
