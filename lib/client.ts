export async function postJson(url: string, body: unknown): Promise<
  { ok: true; data: Record<string, unknown> } | { ok: false; error: string }
> {
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return res.ok ? { ok: true, data } : { ok: false, error: String(data.error ?? "Something went wrong. Please try again.") };
  } catch {
    return { ok: false, error: "Network error. Please check your connection." };
  }
}
