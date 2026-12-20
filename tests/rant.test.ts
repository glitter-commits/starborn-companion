// @ts-nocheck
/** "Rant at Ruby": POST /api/v1/rant stores the message only, with limits, a rate limit and a 12-month cleanup. */
import { readdirSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { handleApi } from "../server/api";
import { runCleanup } from "../server/cleanup";
import { RANT_DAILY_CAP, RANT_MESSAGE_MAX, validateRant } from "../server/rant";
import { RATE_LIMITS } from "../server/rateLimit";
import { createTestD1 } from "./helpers/d1";

const NOW = new Date("2026-12-16T02:00:00Z");
const SITE = "https://starborn-companion.pages.dev";

let db, raw, env, ipCounter = 0;

function post(body, { origin = SITE, ip, now = NOW, rawBody, contentType = "application/json" } = {}) {
  const headers = { "CF-Connecting-IP": ip ?? "203.0.113." + (ipCounter++ % 250) };
  if (body !== undefined || rawBody !== undefined) headers["Content-Type"] = contentType;
  if (origin) headers.Origin = origin;
  return handleApi(new Request(SITE + "/api/v1/rant", { method: "POST", headers, body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)) }), env, now);
}
const rows = () => raw.prepare("SELECT * FROM rants ORDER BY created_at, id").all();

beforeEach(() => {
  ({ d1: db, raw } = createTestD1());
  env = { DB: db, RATE_LIMIT_PEPPER: "test-pepper-not-a-secret" };
});

describe("migration 0006_rants.sql", () => {
  it("is the migration after bug reports and creates the rants table", () => {
    const names = readdirSync(path.resolve("migrations")).filter((name) => name.endsWith(".sql")).sort();
    expect(names[names.indexOf("0005_bug_reports.sql") + 1]).toBe("0006_rants.sql");
    expect(names).toContain("0005_bug_reports.sql");
    const columns = raw.prepare("PRAGMA table_info(rants)").all().map((column) => column.name);
    expect(columns).toEqual(["id", "created_at", "message", "status"]);
    const status = raw.prepare("PRAGMA table_info(rants)").all().find((column) => column.name === "status");
    expect(status.dflt_value).toBe("'new'");
  });
});

describe("POST /api/v1/rant", () => {
  it("stores the message only and returns 201 and an id", async () => {
    const res = await post({ message: "The kettle took a side." });
    expect(res.status).toBe(201);
    const { id } = await res.json();
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    const [row] = rows();
    expect(row.id).toBe(id);
    expect(row.created_at).toBe(NOW.toISOString());
    expect(row.message).toBe("The kettle took a side.");
    expect(row.status).toBe("new");
    expect(Object.keys(row).sort()).toEqual(["created_at", "id", "message", "status"]);
  });

  it("rejects an empty note, a note over the limit, extra fields and a missing Origin", async () => {
    expect((await post({ message: "   " })).status).toBe(400);
    expect((await post({ message: "x".repeat(RANT_MESSAGE_MAX + 1) })).status).toBe(400);
    expect((await post({ message: "Hi", email: "ruby@example.com" })).status).toBe(400);
    expect((await post({ message: "Hi", name: "Raven" })).status).toBe(400);
    expect((await post({ message: "Hi" }, { origin: null })).status).toBe(403);
    expect(validateRant({ message: "Hi" }).ok).toBe(true);
    expect(rows()).toHaveLength(0);
    const tooLong = await post({ message: "secret " + "x".repeat(RANT_MESSAGE_MAX) });
    expect(JSON.stringify(await tooLong.json())).not.toContain("secret");
  });

  it("rate limits per IP and stops at the daily cap, and stores no IP address", async () => {
    expect(RATE_LIMITS.rant).toBe(5);
    for (let i = 0; i < RATE_LIMITS.rant; i++) expect((await post({ message: "Note " + i }, { ip: "198.51.100.8" })).status).toBe(201);
    expect((await post({ message: "One more" }, { ip: "198.51.100.8" })).status).toBe(429);
    expect((await post({ message: "A new minute" }, { ip: "198.51.100.8", now: new Date(NOW.getTime() + 61_000) })).status).toBe(201);
    const stored = JSON.stringify(raw.prepare("SELECT * FROM rants").all()) + JSON.stringify(raw.prepare("SELECT * FROM rate_counters").all());
    expect(stored).not.toContain("198.51.100.8");
    expect(stored).not.toContain("@");

    const stamp = NOW.toISOString();
    const insert = raw.prepare("INSERT INTO rants (id, created_at, message) VALUES (?, ?, 'x')");
    for (let i = 0; i < RANT_DAILY_CAP; i++) insert.run(String(i).padStart(32, "a"), stamp);
    const full = await post({ message: "After the cap" }, { ip: "203.0.113.50", now: new Date(NOW.getTime() + 61_000) });
    expect(full.status).toBe(503);
    expect((await full.json()).error).toBe("rants_full");
  });
});

describe("cleanup", () => {
  it("deletes rants older than 12 months and keeps newer ones", async () => {
    const insert = raw.prepare("INSERT INTO rants (id, created_at, message) VALUES (?, ?, 'x')");
    insert.run("a".repeat(32), "2025-12-01T00:00:00.000Z");
    insert.run("b".repeat(32), "2026-06-01T00:00:00.000Z");
    await runCleanup(db, NOW);
    expect(rows().map((row) => row.id)).toEqual(["b".repeat(32)]);
  });
});
