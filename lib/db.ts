import { neon, neonConfig, types } from "@neondatabase/serverless";

// Keep timestamps as ISO strings so rows serialise cleanly to the browser.
types.setTypeParser(1184, (v: string) => new Date(v).toISOString());

let client: ReturnType<typeof neon> | null = null;

function getClient() {
  if (client) return client;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  // Used only by the local test harness (tests/neon-local-proxy.ts).
  if (process.env.NEON_FETCH_ENDPOINT) neonConfig.fetchEndpoint = process.env.NEON_FETCH_ENDPOINT;
  client = neon(url);
  return client;
}

export async function query<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  return (await getClient().query(text, params)) as T[];
}

// All statements use one transaction, including in the import and review workflow.
export async function transaction(statements: { text: string; params: unknown[] }[]) {
  const sql = getClient();
  return sql.transaction(statements.map((s) => sql.query(s.text, s.params)));
}
