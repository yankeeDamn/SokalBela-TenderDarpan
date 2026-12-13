import type { Metadata } from "next";
import Link from "next/link";
import { verifyUnsubscribe } from "@/lib/unsubscribe";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Unsubscribe({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { u = "", t = "", done } = await searchParams;
  const valid = await verifyUnsubscribe(u, t);
  return (
    <div className="card mx-auto max-w-md text-center">
      {done ? (
        <>
          <h1 className="text-xl font-bold">You are unsubscribed</h1>
          <p className="mt-2 text-slate-600">We will not send you email digests. You can switch them back on in your dashboard at any time.</p>
        </>
      ) : valid ? (
        <>
          <h1 className="text-xl font-bold">Stop email digests?</h1>
          <p className="mt-2 text-slate-600">WhatsApp alerts are not affected. You can change this in your dashboard.</p>
          <form method="post" action={`/api/unsubscribe?u=${encodeURIComponent(u)}&t=${encodeURIComponent(t)}`} className="mt-4">
            <input type="hidden" name="source" value="page" />
            <button className="btn">Unsubscribe from emails</button>
          </form>
        </>
      ) : (
        <h1 className="text-xl font-bold">This link is not valid</h1>
      )}
      <p className="mt-4"><Link href="/dashboard" className="text-emerald-700 underline">Go to dashboard</Link></p>
    </div>
  );
}
