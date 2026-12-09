"use client";
import { useState } from "react";
import type { User } from "@/lib/auth";
import { postJson } from "@/lib/client";

/** Alerts only go to verified contacts, so offer to verify the other one. */
export function ContactStatus({ user }: { user: User }) {
  const pending = !user.whatsapp_verified_at
    ? { channel: "WHATSAPP", label: "WhatsApp number", value: user.whatsapp_number }
    : !user.email_verified_at
      ? { channel: "EMAIL", label: "email", value: user.email }
      : null;
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  if (!pending) return null;

  async function send() {
    const res = await postJson("/api/auth/request-otp", { mode: "verify", channel: pending!.channel });
    if (res.ok) setSent(true);
    setMessage(res.ok ? `Code sent to ${pending!.value}` : res.error);
  }
  async function verify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = new FormData(e.currentTarget).get("code");
    const res = await postJson("/api/auth/verify-otp", { identifier: pending!.value, code });
    if (res.ok) window.location.reload();
    else setMessage(res.error);
  }

  return (
    <section className="card border-amber-300 bg-amber-50 text-sm">
      <p>Verify your {pending.label} ({pending.value}) to receive alerts there.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button className="btn-outline" onClick={send}>{sent ? "Resend code" : "Send code"}</button>
        {sent && (
          <form onSubmit={verify} className="flex gap-2">
            <input name="code" inputMode="numeric" pattern="\d{6}" maxLength={6} required placeholder="Code" aria-label="Verification code" className="field w-28" />
            <button className="btn">Verify</button>
          </form>
        )}
      </div>
      {message && <p role="status" className="mt-2">{message}</p>}
    </section>
  );
}
