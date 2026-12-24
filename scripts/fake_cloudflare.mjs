// What sync/worker.js gets from Cloudflare, made up for the tests: KV in a Map, and D1 with the real sync/schema.sql on the SQLite of
// Node (node:sqlite, there since Node 22.5, without a flag since 22.13). Nothing goes over the network.
import { readFileSync } from "node:fs";

export const SCHEMA = readFileSync(new URL("../sync/schema.sql", import.meta.url), "utf8");

export const fakeKv = () => ({
  all: new Map(),
  async get(key) { return this.all.get(key) ?? null; },
  async put(key, value) { this.all.set(key, value); },
  async delete(key) { this.all.delete(key); },
});

// A database with the tables of the schema ("" for none), or null if this Node has no SQLite.
// written: how many rows were changed so far, roughly what D1 counts; broken: every call fails, full: every change does, as when a limit
// of D1 is reached
export async function fakeD1(schema = SCHEMA) {
  let sqlite;
  try { sqlite = await import("node:sqlite"); } catch { return null; }
  const db = new sqlite.DatabaseSync(":memory:"); if (schema) db.exec(schema);
  const run = (sql, values) => {
    if (d1.broken || (d1.full && /^\s*(INSERT|UPDATE|DELETE)/i.test(sql))) throw new Error("D1_ERROR: made to fail");
    const s = db.prepare(sql), before = db.prepare("SELECT total_changes() AS n").get().n, results = s.all(...values).map((row) => ({ ...row }));
    const changes = db.prepare("SELECT total_changes() AS n").get().n - before; d1.written += changes;
    return { success: true, results, meta: { changes } };
  };
  const statement = (sql, values = []) => ({
    bind(...more) { if (more.some((v) => !["string", "number"].includes(typeof v) && v !== null)) throw new Error("D1_TYPE_ERROR"); return statement(sql, more); },
    async all() { return run(sql, values); },
    async run() { return run(sql, values); },
    async first(column) { const row = run(sql, values).results[0]; return row ? (column ? row[column] : row) : null; },
    now: () => run(sql, values),
  });
  const d1 = {
    written: 0, broken: false, full: false,
    prepare: (sql) => statement(sql),
    // all of it or nothing, as D1 does it
    async batch(list) {
      db.exec("BEGIN");
      try { const done = list.map((s) => s.now()); db.exec("COMMIT"); return done; } catch (e) { db.exec("ROLLBACK"); throw e; }
    },
    rows: (table) => db.prepare(`SELECT * FROM ${table}`).all().map((row) => ({ ...row })), // for the tests
    exec: (sql) => db.exec(sql),
  };
  return d1;
}
