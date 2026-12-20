// @ts-nocheck
/**
 * Marking bug reports as read: migration 0008 (read_at), POST /api/v1/admin/bug-reports/:id/read (Access check, same
 * origin, id and body validation), the admin list showing the read state, the new count and the new-only filter,
 * the 12-month cleanup, and the admin script.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleApi } from "../server/api";
import { resetAccessKeyCache } from "../server/adminAuth";
import { runCleanup } from "../server/cleanup";
import { DatabaseSync } from "node:sqlite";
import { createTestD1 } from "./helpers/d1";

const NOW = new Date("2026-12-15T02:00:00Z");
const SITE = "https://starborn-companion.pages.dev";
const TEAM = "starborn-test.cloudflareaccess.com";
const AUD = "test-aud-tag-0123456789abcdef";
const ADMIN = "kimi@example.com";

let db, raw, env, keyPair, ipCounter = 0;

function send(body, now = NOW) {
  const headers = { "CF-Connecting-IP": "203.0.113." + (ipCounter++ % 250), "Content-Type": "application/json", Origin: SITE };
  return handleApi(new Request(SITE + "/api/v1/bug-report", { method: "POST", headers, body: JSON.stringify(body) }), env, now);
}
async function seed(n) {
  const ids = [];
  for (let i = 1; i <= n; i++) {
    const res = await send({ message: "Report " + i }, new Date(NOW.getTime() + i * 1000));
    ids.push((await res.json()).id);
  }
  return ids;
}
const row = (id) => raw.prepare("SELECT status, read_at FROM bug_reports WHERE id = ?").get(id);

beforeEach(() => {
  ({ d1: db, raw } = createTestD1());
  env = { DB: db, RATE_LIMIT_PEPPER: "test-pepper-not-a-secret", ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAILS: ADMIN };
});

describe("migration 0008_bug_report_status.sql", () => {
  it("is numbered 0008 (0007 belongs to backups) and adds a nullable read_at column", () => {
    const names = readdirSync(path.resolve("migrations")).filter((n) => n.endsWith(".sql")).sort();
    expect(names).toContain("0008_bug_report_status.sql");
    expect(names.indexOf("0008_bug_report_status.sql")).toBeGreaterThan(names.indexOf("0007_backups.sql"));
    expect(names.filter((n) => n.startsWith("0007_"))).toEqual(["0007_backups.sql"]);
    expect(names.filter((n) => n.startsWith("0008_"))).toEqual(["0008_bug_report_status.sql"]);
    const sql = readFileSync(path.resolve("migrations/0008_bug_report_status.sql"), "utf8");
    expect(sql).toMatch(/ALTER TABLE bug_reports ADD COLUMN read_at TEXT;/);
    const statements = sql.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
    expect(statements).not.toMatch(/DROP|DELETE|RENAME/i);
  });

  it("keeps the table shape: the 0005 columns plus read_at, empty for reports that are new", async () => {
    const columns = raw.prepare("PRAGMA table_info(bug_reports)").all();
    expect(columns.map((c) => c.name)).toEqual(["id", "created_at", "message", "steps", "context", "status", "read_at"]);
    const readAt = columns.find((c) => c.name === "read_at");
    expect(readAt.notnull).toBe(0);
    expect(readAt.dflt_value).toBeNull();
    const [id] = await seed(1);
    expect(row(id)).toEqual({ status: "new", read_at: null });
  });

  it("is additive: a report stored before 0008 keeps its text and stays new", () => {
    // Build the table as earlier migrations left it, store a report, then apply 0008.
    const old = new DatabaseSync(":memory:");
    for (const file of readdirSync(path.resolve("migrations")).filter((n) => n.endsWith(".sql") && n < "0008").sort()) {
      old.exec(readFileSync(path.join(path.resolve("migrations"), file), "utf8"));
    }
    old.prepare("INSERT INTO bug_reports (id, created_at, message, context) VALUES (?, ?, 'before', '{}')").run("e".repeat(32), NOW.toISOString());
    old.exec(readFileSync(path.resolve("migrations/0008_bug_report_status.sql"), "utf8"));
    expect({ ...old.prepare("SELECT message, status, read_at FROM bug_reports").get() }).toEqual({ message: "before", status: "new", read_at: null });
  });
});

const b64url = (bytes) => Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64json = (v) => b64url(new TextEncoder().encode(JSON.stringify(v)));
async function sign(claims = {}) {
  const h = b64json({ alg: "RS256", kid: "k1", typ: "JWT" });
  const p = b64json({ aud: [AUD], iss: "https://" + TEAM, email: ADMIN, exp: Math.floor(NOW.getTime() / 1000) + 3600, iat: Math.floor(NOW.getTime() / 1000), ...claims });
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keyPair.privateKey, new TextEncoder().encode(h + "." + p));
  return h + "." + p + "." + b64url(new Uint8Array(sig));
}

describe("admin bug report read state", () => {
  beforeEach(async () => {
    keyPair ??= await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
    resetAccessKeyCache();
    const jwk = { ...(await crypto.subtle.exportKey("jwk", keyPair.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
    vi.stubGlobal("fetch", async (input) =>
      String(input) === "https://" + TEAM + "/cdn-cgi/access/certs" ? new Response(JSON.stringify({ keys: [jwk] }), { headers: { "content-type": "application/json" } }) : new Response("nope", { status: 500 }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  async function admin(method, route, { jwt, origin = SITE, body, headers: extra = {}, now = NOW } = {}) {
    const headers = { "CF-Connecting-IP": "203.0.113.200", ...extra };
    if (jwt !== null) headers["Cf-Access-Jwt-Assertion"] = jwt ?? (await sign());
    if (origin) headers.Origin = origin;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    return handleApi(new Request(SITE + "/api/v1/admin/" + route, { method, headers, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) }), env, now);
  }
  const mark = (id, read, opts = {}) => admin("POST", "bug-reports/" + id + "/read", { body: { read }, ...opts });
  const list = async (query = "") => (await admin("GET", "bug-reports" + query)).json();

  it("marks a report as read, with the time, and back to new", async () => {
    const [id] = await seed(1);
    const res = await mark(id, true);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, status: "read", readAt: NOW.toISOString() });
    expect(row(id)).toEqual({ status: "read", read_at: NOW.toISOString() });
    const back = await mark(id, false, { now: new Date(NOW.getTime() + 60_000) });
    expect(back.status).toBe(200);
    expect(await back.json()).toEqual({ ok: true, status: "new", readAt: null });
    expect(row(id)).toEqual({ status: "new", read_at: null });
  });

  it("is idempotent: marking read twice keeps it read", async () => {
    const [id] = await seed(1);
    expect((await mark(id, true)).status).toBe(200);
    expect((await mark(id, true)).status).toBe(200);
    expect(row(id).status).toBe("read");
  });

  it("uses the same Access check as the admin list: no token, a wrong audience or another email is refused and changes nothing", async () => {
    const [id] = await seed(1);
    expect((await mark(id, true, { jwt: null })).status).toBe(404);
    expect((await mark(id, true, { jwt: await sign({ aud: ["someone-else"] }) })).status).toBe(404);
    expect((await mark(id, true, { jwt: await sign({ email: "someone@example.com" }) })).status).toBe(404);
    expect((await mark(id, true, { jwt: "not.a.jwt" })).status).toBe(404);
    expect(row(id)).toEqual({ status: "new", read_at: null });
  });

  it("fails closed when the Access settings are missing", async () => {
    const [id] = await seed(1);
    delete env.ACCESS_AUD;
    expect((await mark(id, true)).status).toBe(503);
    expect(row(id).status).toBe("new");
  });

  it("requires the admin page's own origin, like the other admin changes", async () => {
    const [id] = await seed(1);
    expect((await mark(id, true, { origin: null })).status).toBe(403);
    expect((await mark(id, true, { origin: "https://evil.example" })).status).toBe(403);
    expect((await mark(id, true, { headers: { "Sec-Fetch-Site": "cross-site" } })).status).toBe(403);
    expect(row(id).status).toBe("new");
    expect((await mark(id, true, { headers: { "Sec-Fetch-Site": "same-origin" } })).status).toBe(200);
  });

  it("answers 404 for a badly formed id, an unknown id, a missing verb or an extra segment", async () => {
    const [id] = await seed(1);
    for (const bad of ["not-an-id", "A".repeat(32), "a".repeat(31), "a".repeat(33), "..%2Fcards", "%20"]) {
      expect((await mark(bad, true)).status, bad).toBe(404);
    }
    expect((await mark("f".repeat(32), true)).status).toBe(404);
    expect((await admin("POST", "bug-reports/" + id, { body: { read: true } })).status).toBe(404);
    expect((await admin("POST", "bug-reports/" + id + "/read/again", { body: { read: true } })).status).toBe(404);
    expect((await admin("GET", "bug-reports/" + id + "/read")).status).toBe(404);
    expect((await admin("DELETE", "bug-reports/" + id + "/read")).status).toBe(404);
    expect(row(id).status).toBe("new");
  });

  it("rejects a body without a boolean read, extra fields, or that is not JSON", async () => {
    const [id] = await seed(1);
    for (const body of [{}, { read: "yes" }, { read: 1 }, { read: null }, { read: true, status: "read" }, [], "true", "{nope"]) {
      const res = await admin("POST", "bug-reports/" + id + "/read", { body });
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect((await admin("POST", "bug-reports/" + id + "/read")).status).toBe(400);
    expect(row(id).status).toBe("new");
  });

  it("logs each change in the audit table with the report id", async () => {
    const [id] = await seed(1);
    await mark(id, true);
    await mark(id, false);
    const audit = raw.prepare("SELECT action, card_id FROM admin_audit WHERE action LIKE 'bug_%'").all();
    expect(audit).toEqual([{ action: "bug_read", card_id: id }, { action: "bug_new", card_id: id }]);
  });

  it("the list shows each report's read state, when it was read, and how many are new", async () => {
    const ids = await seed(3);
    let body = await list();
    expect(body.newCount).toBe(3);
    expect(body.reports.every((r) => r.status === "new" && r.readAt === null)).toBe(true);
    await mark(ids[1], true);
    body = await list();
    expect(body.newCount).toBe(2);
    const byId = Object.fromEntries(body.reports.map((r) => [r.id, r]));
    expect(byId[ids[1]]).toMatchObject({ status: "read", readAt: NOW.toISOString() });
    expect(byId[ids[0]]).toMatchObject({ status: "new", readAt: null });
    expect(byId[ids[2]]).toMatchObject({ status: "new", readAt: null });
  });

  it("filter=new lists only new reports, pages with before, and newCount still counts every new report", async () => {
    const ids = await seed(4);
    await mark(ids[3], true); // Report 4, the newest
    const body = await list("?filter=new&limit=2");
    expect(body.reports.map((r) => r.message)).toEqual(["Report 3", "Report 2"]);
    expect(body.newCount).toBe(3);
    const older = await list("?filter=new&limit=2&before=" + encodeURIComponent(body.reports[1].createdAt));
    expect(older.reports.map((r) => r.message)).toEqual(["Report 1"]);
    expect((await list()).reports).toHaveLength(4);
  });

  it("the list still needs the Access check", async () => {
    await seed(1);
    expect((await admin("GET", "bug-reports?filter=new", { jwt: null })).status).toBe(404);
  });

  it("cleanup still deletes reports older than 12 months, read or new, and keeps newer ones", async () => {
    const insert = raw.prepare("INSERT INTO bug_reports (id, created_at, message, context, status, read_at) VALUES (?, ?, 'x', '{}', ?, ?)");
    insert.run("a".repeat(32), "2025-12-01T00:00:00.000Z", "read", "2025-12-02T00:00:00.000Z");
    insert.run("b".repeat(32), "2025-12-01T00:00:00.000Z", "new", null);
    insert.run("c".repeat(32), "2026-06-01T00:00:00.000Z", "read", "2026-06-02T00:00:00.000Z");
    await runCleanup(db, NOW);
    expect(raw.prepare("SELECT id FROM bug_reports").all().map((r) => r.id)).toEqual(["c".repeat(32)]);
  });
});

describe("the admin script", () => {
  const script = readFileSync(path.resolve("public/admin/admin.js"), "utf8");
  it("gives each report a Mark as read or Mark as new button, a new count and a New / All filter, with textContent only", () => {
    expect(script).toContain('"Mark as read"');
    expect(script).toContain('"Mark as new"');
    expect(script).toContain('"/read"');
    expect(script).toContain("newCount");
    expect(script).toContain("&filter=new");
    expect(script).toContain('"new report"');
    expect(script).not.toMatch(/innerHTML|insertAdjacentHTML|outerHTML/);
  });
});
