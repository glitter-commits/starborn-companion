// @ts-nocheck
/**
 * Test-only D1 stand-in over Node's built-in SQLite, with foreign keys on like D1.
 * Applies the real migrations from /migrations.
 */
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

export const MAX_D1_PARAMS = 100;
let maxParamsSeen = 0;
export const maxBoundParamsSeen = () => maxParamsSeen;
export const resetMaxBoundParamsSeen = () => { maxParamsSeen = 0; };

class Statement {
  constructor(db, sql, params = []) {
    this.db = db;
    this.sql = sql;
    this.params = params;
  }
  bind(...values) {
    // D1 allows at most 100 bound parameters per query; fail the same way here.
    if (values.length > MAX_D1_PARAMS) throw new Error("D1_ERROR: too many SQL variables (" + values.length + " > " + MAX_D1_PARAMS + ")");
    maxParamsSeen = Math.max(maxParamsSeen, values.length);
    return new Statement(this.db, this.sql, values);
  }
  exec() {
    const stmt = this.db.prepare(this.sql);
    if (/^\s*(SELECT|PRAGMA)|RETURNING/i.test(this.sql)) {
      return { results: stmt.all(...this.params).map((row) => ({ ...row })), success: true, meta: { changes: 0 } };
    }
    const info = stmt.run(...this.params);
    return { results: [], success: true, meta: { changes: Number(info.changes) } };
  }
  async first() {
    const { results } = this.exec();
    return results[0] ?? null;
  }
  async all() {
    return this.exec();
  }
  async run() {
    return this.exec();
  }
}

export function createTestD1() {
  const raw = new DatabaseSync(":memory:", { enableForeignKeyConstraints: true });
  const dir = path.resolve("migrations");
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".sql")).sort()) {
    raw.exec(readFileSync(path.join(dir, file), "utf8"));
  }
  const d1 = {
    prepare: (sql) => new Statement(raw, sql),
    async batch(statements) {
      raw.exec("BEGIN");
      try {
        const out = statements.map((s) => s.exec());
        raw.exec("COMMIT");
        return out;
      } catch (error) {
        raw.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return { d1, raw };
}

/** Every value in every table, for privacy scans. */
export function dumpAll(raw) {
  const tables = raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name);
  return JSON.stringify(Object.fromEntries(tables.map((name) => [name, raw.prepare("SELECT * FROM " + name).all()])));
}
