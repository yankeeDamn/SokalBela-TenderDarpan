import Link from "next/link";
import { BellRing, ListChecks, Radar } from "lucide-react";
import { DISTRICTS, TRIAL_CTA } from "@/lib/constants";
import { districtSlug } from "@/lib/seo";

const STEPS = [
  { icon: ListChecks, title: "Pick your districts and trades", text: "Choose where you work and what you bid for: roads, electrical, medical supplies, IT and more. Add your own keywords." },
  { icon: Radar, title: "We collect verified notices", text: "We collect from authorised sources and verified publisher notices. Coverage may be incomplete." },
  { icon: BellRing, title: "One digest at 8 AM", text: "Receive a daily summary of matching imported tenders on configured, verified notification channels, including available values and official links." },
];

const FAQ = [
  ["Is this an official government service?", "No. TenderDarpan WB is a private service by Sokal Bela Enterprises. It is not connected to the Government of West Bengal, GeM or NIC. Always confirm details on the official portal before you bid."],
  ["Which portals do you cover?", "We aim to cover West Bengal e-tenders and GeM bids for West Bengal consignees. Current coverage is limited to authorised, imported notices; consult the official portals for complete listings."],
  ["What do I get in the free trial?", "7 days of full access with no card needed: values, EMD, scope summaries, official links and your daily alerts."],
  ["Do passes renew automatically?", "No. A pass is a one-time payment of ₹499 for 30 days or ₹3,999 for 365 days. Nothing is charged again unless you buy again."],
  ["Can I get a refund?", "Once a pass is active it is non-refundable, except for duplicate charges or a payment that did not activate. See the Refund Policy."],
  ["Can tender details be wrong or late?", "Details are collected automatically and can occasionally be delayed or incomplete. We show the tender ID so you can check it on the official site."],
] as const;

export function Hero() {
  return (
    <section className="mb-8">
      <div className="rounded-2xl bg-emerald-800 px-5 py-8 text-white sm:px-10 sm:py-12">
        <h1 className="max-w-2xl text-3xl font-bold sm:text-4xl">Discover West Bengal tender opportunities</h1>
        <p className="mt-3 max-w-2xl text-emerald-50">
          Search imported e-tenders and GeM bids, choose your districts and receive alerts through available notification channels. Coverage is expanding.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/onboarding" className="inline-flex rounded-lg bg-white px-5 py-3 text-sm font-semibold text-emerald-900 hover:bg-emerald-50">{TRIAL_CTA.replace(" to Unlock", "")}</Link>
          <Link href="/pricing" className="inline-flex rounded-lg border border-white/60 px-5 py-3 text-sm font-semibold hover:bg-white/10">See pricing</Link>
        </div>
      </div>
      <ol className="mt-6 grid gap-4 md:grid-cols-3">
        {STEPS.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="card">
            <div className="flex items-center gap-2 font-semibold"><Icon className="h-5 w-5 text-emerald-700" aria-hidden />{i + 1}. {title}</div>
            <p className="mt-2 text-sm text-slate-600">{text}</p>
          </li>
        ))}
      </ol>
      <nav aria-label="Browse by district" className="mt-6 flex flex-wrap gap-2 text-sm">
        <span className="py-1 font-medium text-slate-700">Browse by district:</span>
        {DISTRICTS.map((d) => (
          <Link key={d} href={`/tenders/${districtSlug(d)}`} className="rounded-full border border-slate-300 bg-white px-3 py-1 hover:border-emerald-600">{d}</Link>
        ))}
      </nav>
    </section>
  );
}

export function Faq() {
  return (
    <section className="mt-12" aria-labelledby="faq">
      <h2 id="faq" className="text-xl font-bold">Frequently asked questions</h2>
      <div className="mt-3 space-y-2">
        {FAQ.map(([q, a]) => (
          <details key={q} className="card group">
            <summary className="cursor-pointer font-medium">{q}</summary>
            <p className="mt-2 text-sm text-slate-600">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
