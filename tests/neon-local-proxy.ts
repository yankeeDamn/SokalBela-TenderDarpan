/** Minimal stand-in for Neon's HTTP SQL endpoint, backed by a local Postgres. Test use only. */
import { createServer } from "node:http";
import pg from "pg";

export function startNeonProxy(connectionString: string, port: number) {
  const pool = new pg.Pool({ connectionString, types: { getTypeParser: () => (v: string) => v } });
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    try {
      type Statement = { query: string; params: unknown[] };
      const payload = JSON.parse(body) as Statement & { queries?: Statement[] };
      const db = await pool.connect();
      try {
        const execute = async (s: Statement) => {
          const r = await db.query({ text: s.query, values: s.params, rowMode: "array" });
          return { command: r.command, rowCount: r.rowCount, rows: r.rows, fields: r.fields };
        };
        let value;
        if (payload.queries) {
          await db.query("BEGIN");
          const results = [];
          for (const statement of payload.queries) results.push(await execute(statement));
          await db.query("COMMIT");
          value = { results };
        } else value = await execute(payload);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(value));
      } catch (e) { if (payload.queries) await db.query("ROLLBACK"); throw e; }
      finally { db.release(); }
    } catch (e) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: (e as Error).message }));
    }
  });
  server.listen(port);
  return { close: async () => { server.close(); await pool.end(); } };
}
