import { getCurrentUser, sameOrigin } from "@/lib/auth";
import { isTenderAdmin } from "@/lib/ingestion/admin";
import { ImportError, parseBatch } from "@/lib/ingestion/validation";
import { importBatch } from "@/lib/ingestion/runs";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Invalid origin." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user || !isTenderAdmin(user)) return Response.json({ error: "Tender administrator access required." }, { status: 403 });
  if (!req.headers.get("content-type")?.includes("application/json"))
    return Response.json({ error: "Submit JSON." }, { status: 415 });
  try {
    const reader = req.body?.getReader();
    if (!reader) throw new ImportError("Empty request.");
    const decoder = new TextDecoder();
    let json = "", size = 0;
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 100_000) {
        await reader.cancel();
        return Response.json({ error: "Import is larger than 100 KB." }, { status: 413 });
      }
      json += decoder.decode(chunk.value, { stream: true });
    }
    const body = JSON.parse(json + decoder.decode());
    const batch = parseBatch(body);
    if (body.action === "preview") return Response.json({ records: batch.records.map(r => r.tender) });
    if (body.action !== "import" || body.verified !== true) throw new ImportError("Confirm the source, values and permission before importing.");
    return Response.json(await importBatch(batch, user.id));
  } catch (e) {
    if (e instanceof ImportError || e instanceof SyntaxError)
      return Response.json({ error: e instanceof SyntaxError ? "Invalid JSON." : e.message }, { status: 400 });
    return Response.json({ error: "Import could not be confirmed. Check recent runs before retrying." }, { status: 500 });
  }
}
