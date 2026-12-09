"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CATEGORIES, DISTRICTS } from "@/lib/constants";
import { postJson } from "@/lib/client";

export interface FullPreferences {
  districts: string[]; categories: string[]; keywords: string[]; exclude_keywords: string[];
  whatsapp_enabled: boolean; email_enabled: boolean;
}

const split = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

export function PreferencesForm({ initial }: { initial: FullPreferences }) {
  const router = useRouter();
  const [p, setP] = useState(initial);
  const [include, setInclude] = useState(initial.keywords.join(", "));
  const [exclude, setExclude] = useState(initial.exclude_keywords.join(", "));
  const [status, setStatus] = useState("");

  const toggle = (key: "districts" | "categories", value: string) =>
    setP((s) => ({ ...s, [key]: s[key].includes(value) ? s[key].filter((v) => v !== value) : [...s[key], value] }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setStatus("Saving…");
    const res = await postJson("/api/preferences", { ...p, keywords: split(include), exclude_keywords: split(exclude) });
    setStatus(res.ok ? "Saved" : res.error);
    if (res.ok) router.refresh();
  }

  const group = (key: "districts" | "categories", legend: string, options: readonly string[]) => (
    <fieldset>
      <legend className="text-sm font-semibold">{legend}</legend>
      <div className="mt-1 grid max-h-52 grid-cols-2 gap-1 overflow-y-auto text-sm">
        {options.map((o) => (
          <label key={o} className="flex items-start gap-1.5">
            <input type="checkbox" className="mt-1" checked={p[key].includes(o)} onChange={() => toggle(key, o)} />{o}
          </label>
        ))}
      </div>
    </fieldset>
  );

  return (
    <form onSubmit={save} className="card h-fit space-y-4">
      <h2 className="text-lg font-semibold">Alert preferences</h2>
      {group("districts", "Districts (none = all West Bengal)", DISTRICTS)}
      {group("categories", "Trade categories", CATEGORIES)}
      <label className="block text-sm font-semibold">Include keywords
        <input className="field mt-1 font-normal" value={include} onChange={(e) => setInclude(e.target.value)} placeholder="road, culvert, drain, solar" />
      </label>
      <label className="block text-sm font-semibold">Exclude keywords
        <input className="field mt-1 font-normal" value={exclude} onChange={(e) => setExclude(e.target.value)} placeholder="auction, catering" />
      </label>
      <div className="space-y-1 text-sm">
        {([["whatsapp_enabled", "WhatsApp alerts"], ["email_enabled", "Email digests"]] as const).map(([key, label]) => (
          <label key={key} className="flex items-center gap-2">
            <input type="checkbox" checked={p[key]} onChange={(e) => setP({ ...p, [key]: e.target.checked })} />{label}
          </label>
        ))}
      </div>
      <button className="btn w-full">Save preferences</button>
      {status && <p role="status" className="text-sm text-slate-600">{status}</p>}
    </form>
  );
}
