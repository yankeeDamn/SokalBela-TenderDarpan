"use client";
import Link from "next/link";
import { useState } from "react";
import { postJson } from "@/lib/client";

export function AuthForm({ whatsappAvailable }: { whatsappAvailable: boolean }) {
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [channel, setChannel] = useState<"WHATSAPP" | "EMAIL">(whatsappAvailable ? "WHATSAPP" : "EMAIL");
  const [identifier, setIdentifier] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    const res = identifier
      ? await postJson("/api/auth/verify-otp", { identifier, code: data.code })
      : await postJson("/api/auth/request-otp", { ...data, mode, channel });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    if (identifier) window.location.assign("/dashboard");
    else setIdentifier(res.data.identifier as string);
  }

  const showPhone = mode === "signup" || channel === "WHATSAPP";
  const showEmail = mode === "signup" || channel === "EMAIL";

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold">{mode === "signup" ? "Start your 7-day free trial" : "Sign in"}</h1>
      <p className="mt-1 text-sm text-slate-600">No card needed. Verify with a one-time code.</p>
      <form onSubmit={submit} className="card mt-4 space-y-3" key={identifier ? "code" : mode}>
        {identifier ? (
          <>
            <label className="block text-sm font-medium">
              6-digit code sent to {identifier}
              <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required className="field mt-1 tracking-[0.5em]" />
            </label>
            <button type="button" className="text-sm text-emerald-700 underline" onClick={() => setIdentifier(null)}>Change details or resend</button>
          </>
        ) : (
          <>
            {mode === "signup" && (
              <label className="block text-sm font-medium">Full name / firm name
                <input name="full_name" required minLength={2} maxLength={80} className="field mt-1" />
              </label>
            )}
            {showPhone && (
              <label className="block text-sm font-medium">WhatsApp number
                <input name="whatsapp_number" type="tel" required placeholder="98XXXXXXXX" className="field mt-1" />
              </label>
            )}
            {showEmail && (
              <label className="block text-sm font-medium">Email
                <input name="email" type="email" required className="field mt-1" />
              </label>
            )}
            {whatsappAvailable && (
              <fieldset className="flex gap-4 text-sm">
                <legend className="mb-1 font-medium">Send my code by</legend>
                {(["WHATSAPP", "EMAIL"] as const).map((c) => (
                  <label key={c} className="flex items-center gap-1.5">
                    <input type="radio" checked={channel === c} onChange={() => setChannel(c)} />
                    {c === "WHATSAPP" ? "WhatsApp" : "Email"}
                  </label>
                ))}
              </fieldset>
            )}
            {mode === "signup" && (
              <label className="flex gap-2 text-sm text-slate-700">
                <input type="checkbox" name="consent" required className="mt-1" />
                <span>I agree to the <Link href="/terms" className="underline">Terms</Link> and <Link href="/privacy-policy" className="underline">Privacy Policy</Link>, and to receive tender alerts on WhatsApp and email. I can turn them off at any time.</span>
              </label>
            )}
          </>
        )}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button className="btn w-full" disabled={busy}>{busy ? "Please wait…" : identifier ? "Verify and continue" : "Send code"}</button>
      </form>
      {!identifier && (
        <button className="mt-3 text-sm text-emerald-700 underline" onClick={() => { setMode(mode === "signup" ? "login" : "signup"); setError(""); }}>
          {mode === "signup" ? "Already registered? Sign in" : "New here? Start a free trial"}
        </button>
      )}
    </div>
  );
}
