/** Minimal stand-in for Neon's HTTP SQL endpoint, backed by a local Postgres. Test use only. */
import { createServer } from "node:http";
import pg from "pg";

export function startNeonProxy(connectionString: string, port: number) {
  const pool = new pg.Pool({ connectionString, types: { getTypeParser: () => (v: string) => v } });
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    try {
      const { query, params } = JSON.parse(body) as { query: string; params: unknown[] };
      const r = await pool.query({ text: query, values: params, rowMode: "array" });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ command: r.command, rowCount: r.rowCount, rows: r.rows, fields: r.fields }));
    } catch (e) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: (e as Error).message }));
    }
  });
  server.listen(port);
  return { close: async () => { server.close(); await pool.end(); } };
}
