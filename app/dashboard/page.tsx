import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { isTenderAdmin } from "@/lib/ingestion/admin";
import { query } from "@/lib/db";
import { gate, TENDER_COLUMNS, type Tender } from "@/lib/tenders";
import { matches, type Preferences } from "@/lib/matching";
import { istDate } from "@/lib/format";
import { TenderCard } from "@/components/TenderCard";
import { PreferencesForm, type FullPreferences } from "./PreferencesForm";
import { ContactStatus } from "./ContactStatus";
import { Countdown } from "./Countdown";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

const EMPTY: FullPreferences = {
  districts: [], categories: [], keywords: [], exclude_keywords: [], whatsapp_enabled: true, email_enabled: true,
};

async function matchedFeed(p: Preferences) {
  const rows = await query<Tender>(
    `SELECT ${TENDER_COLUMNS} FROM tenders
     WHERE (closing_at IS NULL OR closing_at > now())
       AND (cardinality($1::text[]) = 0 OR district = ANY($1::text[]))
     ORDER BY created_at DESC LIMIT 1000`,
    [p.districts],
  );
  return rows.filter((t) => matches(t, p)).slice(0, 50);
}

export default async function Dashboard() {
  const user = await getCurrentUser();
  if (!user) redirect("/onboarding");
  const [prefs = EMPTY] = await query<FullPreferences>(
    `SELECT districts, categories, keywords, exclude_keywords, whatsapp_enabled, email_enabled
     FROM user_preferences WHERE user_id = $1`,
    [user.id],
  );
  const feed = await matchedFeed(prefs);

  return (
    <div className="space-y-6">
      <section className="card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Namaskar, {user.full_name}</h1>
          <p className="flex items-center gap-1.5 text-sm text-slate-600">
            <Clock className="h-4 w-4" aria-hidden />
            {user.entitled
              ? <><strong>{user.subscription_status === "TRIAL" ? "Free trial" : "Pass active"}:</strong> <Countdown until={user.expires_at} /> (ends {istDate(user.expires_at)})</>
              : <span className="text-red-700">Your access ended on {istDate(user.expires_at)}. Alerts are paused.</span>}
          </p>
        </div>
        <div className="flex gap-2">
          {isTenderAdmin(user) && <Link href="/admin/ingestion" className="btn-outline">Tender ingestion</Link>}
          <Link href="/pricing" className="btn">{user.entitled ? "Extend pass" : "Renew"}</Link>
          <form action="/api/auth/logout" method="post"><button className="btn-outline">Sign out</button></form>
        </div>
      </section>
      <ContactStatus user={user} />
      <div className="flex flex-wrap gap-2"><Link href="/map" className="btn-outline">Tender coverage map</Link><Link href="/pilot" className="btn-outline">Regional tender pilot</Link></div>
      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <PreferencesForm initial={prefs} />
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Matched open tenders ({feed.length}{feed.length === 50 ? "+" : ""})</h2>
          {feed.map((t) => <TenderCard key={t.id} tender={gate(t, user.entitled)} signedIn />)}
          {!feed.length && <p className="card text-slate-600">No imported tenders match your preferences yet. Check the regional pilot and official listings; coverage is incomplete.</p>}
        </section>
      </div>
    </div>
  );
}
