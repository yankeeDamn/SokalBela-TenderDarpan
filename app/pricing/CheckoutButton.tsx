"use client";
import { useState } from "react";
import { postJson } from "@/lib/client";
import type { PlanCode } from "@/lib/constants";

declare global {
  interface Window {
    Cashfree?: (o: { mode: string }) => { checkout: (o: { paymentSessionId: string; redirectTarget: "_self" }) => Promise<unknown> };
  }
}

function loadSdk(): Promise<void> {
  if (window.Cashfree) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    s.onload = () => resolve();
    s.onerror = () => { s.remove(); reject(new Error("load failed")); };
    document.head.appendChild(s);
  });
}

export function CheckoutButton({ plan, mode }: { plan: PlanCode; mode: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function pay() {
    setBusy(true);
    setError("");
    try {
      const res = await postJson("/api/payments/create-order", { plan });
      if (!res.ok) throw new Error(res.error);
      await loadSdk();
      await window.Cashfree!({ mode }).checkout({ paymentSessionId: String(res.data.paymentSessionId), redirectTarget: "_self" });
    } catch (e) {
      setError(e instanceof Error && e.message !== "load failed" ? e.message : "Could not open checkout. Please try again.");
    }
    setBusy(false);
  }

  return (
    <>
      <button className="btn" onClick={pay} disabled={busy}>{busy ? "Opening checkout…" : "Pay with Cashfree"}</button>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </>
  );
}
