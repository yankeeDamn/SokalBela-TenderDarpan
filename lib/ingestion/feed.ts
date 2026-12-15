import { PORTALS, type Portal } from "../constants";
import { parseBatch, checkedDate, type VerifiedRecord } from "./validation";

const pilot = new Set(["Birbhum", "Purba Bardhaman", "Paschim Bardhaman"]);
export type FeedConfig = { portal: Portal; url: string; permission: string };

export function feedConfig(env: Readonly<Record<string, string | undefined>>): FeedConfig {
  const portal = env.REGIONAL_FEED_PORTAL as Portal;
  const permission = env.REGIONAL_FEED_PERMISSION?.trim() ?? "";
  const host = env.REGIONAL_FEED_HOST?.trim().toLowerCase();
  if (!PORTALS.includes(portal) || !permission || permission.length > 500 || !host)
    throw new Error("Approved feed portal, host and documented permission are required.");
  const url = new URL(env.REGIONAL_FEED_URL ?? "");
  if (url.protocol !== "https:" || url.hostname !== host || url.username || url.password || url.port || url.hash)
    throw new Error("Feed URL must use the exact approved HTTPS host without embedded credentials.");
  return { portal, url: url.href, permission };
}

// This is our proposed normalized interchange format, not a claim that an official API implements it.
export function validateSnapshot(value: unknown, config: FeedConfig, now = Date.now()): VerifiedRecord[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid feed snapshot.");
  const snapshot = value as Record<string, unknown>;
  if (snapshot.portal !== config.portal || !Array.isArray(snapshot.records) || snapshot.records.length > 100)
    throw new Error("Feed portal mismatch or record limit exceeded.");
  const generated = Date.parse(checkedDate(snapshot.generated_at));
  if (generated > now + 300000 || generated < now - 86400000) throw new Error("Feed snapshot is stale or future-dated.");
  const ids = new Set<string>();
  const all: VerifiedRecord[] = [];
  for (let offset = 0; offset < snapshot.records.length; offset += 25) {
    const rows = snapshot.records.slice(offset, offset + 25);
    const validated = parseBatch({ portal: config.portal, permission: config.permission, records: rows }).records;
    for (const record of validated) {
      const t = record.tender;
      if (ids.has(t.tender_id)) throw new Error("Duplicate tender ID in snapshot.");
      ids.add(t.tender_id);
      if (!pilot.has(t.district ?? "") || Date.parse(t.closing_at!) <= now)
        throw new Error("Feed contains a non-pilot or closed tender; review upstream mapping.");
      all.push(record);
    }
  }
  return all;
}
