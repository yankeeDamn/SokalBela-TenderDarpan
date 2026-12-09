import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { cashfreeMode } from "@/lib/cashfree";
import { PLANS } from "@/lib/constants";
import { inr } from "@/lib/format";
import { CheckoutButton } from "./CheckoutButton";

export const metadata: Metadata = { title: "Pricing" };
export const dynamic = "force-dynamic";

const FEATURES = [
  "Estimated value, EMD, scope summary and official portal link",
  "Daily 8:00 AM WhatsApp digest and email digest",
  "Corrigendum alerts",
  "District, category and keyword filters",
];

export default async function Pricing() {
  const user = await getCurrentUser();
  return (
    <>
      <h1 className="text-2xl font-bold">Simple prepaid passes</h1>
      <p className="mt-1 text-slate-600">One-time payment. No auto-renewal. Days are added on top of any time you already have.</p>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {Object.values(PLANS).map((plan) => (
          <section key={plan.code} className="card flex flex-col">
            <h2 className="text-lg font-semibold">{plan.name}</h2>
            <p className="my-2 text-3xl font-bold">{inr(plan.amount)} <span className="text-base font-normal text-slate-500">/ {plan.days} days</span></p>
            <ul className="mb-4 flex-1 space-y-1.5 text-sm">
              {FEATURES.map((f) => <li key={f} className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden />{f}</li>)}
            </ul>
            {user
              ? <CheckoutButton plan={plan.code} mode={cashfreeMode()} />
              : <Link href="/onboarding" className="btn">Start free trial first</Link>}
          </section>
        ))}
      </div>
      <p className="mt-4 text-sm text-slate-600">Payments are processed by Cashfree. Please read the <Link href="/refund-policy" className="underline">Refund Policy</Link> before paying.</p>
    </>
  );
}
