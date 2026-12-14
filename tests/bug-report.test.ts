// @ts-nocheck
/**
 * "Report a bug": POST /api/v1/bug-report (validation, limits, rate limit, storage), the admin list, cleanup, the migration.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleApi } from "../server/api";
import { resetAccessKeyCache } from "../server/adminAuth";
import { BUG_DAILY_CAP, BUG_MESSAGE_MAX, BUG_STEPS_MAX, validateBugReport } from "../server/bugReport";
import { runCleanup } from "../server/cleanup";
import { RATE_LIMITS } from "../server/rateLimit";
import { createTestD1 } from "./helpers/d1";

const NOW = new Date("2026-12-15T02:00:00Z");
const SITE = "https://starborn-companion.pages.dev";
const TEAM = "starborn-test.cloudflareaccess.com";
const AUD = "test-aud-tag-0123456789abcdef";
const ADMIN = "kimi@example.com";

let db, raw, env, keyPair, ipCounter = 0;

const CONTEXT = {
  commit: "a10e7f6",
  page: "/",
  screen: "companion, room",
  userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0 Safari/537.36",
  viewport: "390x844",
  screenSize: "390x844",
  pixelRatio: 2,
  theme: "dark",
  sentAt: "2026-12-15T02:00:00.000Z",
};

function report(body, { origin = SITE, ip, now = NOW, rawBody, contentType = "application/json" } = {}) {
  const headers = { "CF-Connecting-IP": ip ?? "203.0.113." + (ipCounter++ % 250) };
  if (body !== undefined || rawBody !== undefined) headers["Content-Type"] = contentType;
  if (origin) headers.Origin = origin;
  return handleApi(new Request(SITE + "/api/v1/bug-report", { method: "POST", headers, body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)) }), env, now);
}
const good = (extra = {}) => ({ message: "The call screen goes blank when I turn Voice off.", steps: "I was on a call.", context: { ...CONTEXT }, ...extra });
const rows = () => raw.prepare("SELECT * FROM bug_reports ORDER BY created_at, id").all();

beforeEach(() => {
  ({ d1: db, raw } = createTestD1());
  env = { DB: db, RATE_LIMIT_PEPPER: "test-pepper-not-a-secret", ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAILS: ADMIN };
});

describe("migration 0005_bug_reports.sql", () => {
  it("takes the next free number after the voice budget migration on PR 63, and creates the table", () => {
    const names = readdirSync(path.resolve("migrations")).filter((n) => n.endsWith(".sql")).sort();
    expect(names).toContain("0005_bug_reports.sql");
    expect(names.filter((n) => n.startsWith("0004_"))).toEqual([]); // 0004 is the voice budget, on PR 63
    const columns = raw.prepare("PRAGMA table_info(bug_reports)").all().map((c) => c.name);
    expect(columns).toEqual(["id", "created_at", "message", "steps", "context", "status", "read_at"]); // read_at added by 0006
    const status = raw.prepare("PRAGMA table_info(bug_reports)").all().find((c) => c.name === "status");
    expect(status.dflt_value).toBe("'new'");
  });
});

describe("POST /api/v1/bug-report", () => {
  it("stores the message, steps and context, with status new, and returns 201 and an id", async () => {
    const res = await report(good());
    expect(res.status).toBe(201);
    const { id } = await res.json();
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    const [row] = rows();
    expect(row.id).toBe(id);
    expect(row.created_at).toBe(NOW.toISOString());
    expect(row.message).toBe(good().message);
    expect(row.steps).toBe("I was on a call.");
    expect(row.status).toBe("new");
    expect(JSON.parse(row.context)).toEqual(CONTEXT);
  });

  it("works with the message alone, and keeps steps empty as null", async () => {
    expect((await report({ message: "Button is hard to see." })).status).toBe(201);
    expect((await report({ message: "Second", steps: "   ", context: {} })).status).toBe(201);
    const stored = rows();
    expect(stored.map((r) => r.steps)).toEqual([null, null]);
    expect(stored.map((r) => r.context)).toEqual(["{}", "{}"]);
  });

  it("trims the text, normalises line endings and drops control characters", async () => {
    await report({ message: "  line one\r\nline two\u0000\u0007  " });
    expect(rows()[0].message).toBe("line one\nline two");
  });

  it("requires a message", async () => {
    for (const body of [{}, { message: "" }, { message: "   \n " }, { message: 5 }, { message: null }, { steps: "only steps" }]) {
      const res = await report(body);
      expect(res.status).toBe(400);
    }
    expect(rows()).toHaveLength(0);
  });

  it("accepts exactly the longest message and steps, and rejects one more character", async () => {
    expect((await report({ message: "a".repeat(BUG_MESSAGE_MAX), steps: "b".repeat(BUG_STEPS_MAX) })).status).toBe(201);
    expect((await report({ message: "a".repeat(BUG_MESSAGE_MAX + 1) })).status).toBe(400);
    expect((await report({ message: "ok", steps: "b".repeat(BUG_STEPS_MAX + 1) })).status).toBe(400);
    // Counted in characters, not bytes: 2000 emoji-free multi-byte letters are fine.
    expect((await report({ message: "\u00e9".repeat(BUG_MESSAGE_MAX) })).status).toBe(201);
    expect(rows()).toHaveLength(2);
  });

  it("rejects a body that is too large before reading it as a report", async () => {
    const res = await report({ message: "x".repeat(20000) });
    expect(res.status).toBe(413);
    expect((await res.json()).error).toBe("too_large");
  });

  it("rejects unknown fields, so nothing personal can ride along", async () => {
    for (const body of [
      good({ born: "1999-04-20T07:30" }),
      good({ name: "Nyx" }),
      good({ diary: "Dear diary" }),
      good({ context: { ...CONTEXT, name: "Nyx" } }),
      good({ context: { ...CONTEXT, birthPlace: "Perth" } }),
      good({ context: { ...CONTEXT, localStorage: "{}" } }),
    ]) {
      const res = await report(body);
      expect(res.status).toBe(400);
    }
    expect(rows()).toHaveLength(0);
  });

  it("validates each context field", async () => {
    const bad = [
      { commit: "not a commit!" },
      { page: "/?name=Nyx" },
      { page: "https://example.com/" },
      { screen: "<script>" },
      { userAgent: "x".repeat(301) },
      { viewport: "wide" },
      { screenSize: "390 x 844" },
      { pixelRatio: "2" },
      { pixelRatio: 0 },
      { theme: "pink" },
      { sentAt: "yesterday" },
    ];
    for (const patch of bad) {
      const res = await report(good({ context: { ...CONTEXT, ...patch } }));
      expect(res.status, JSON.stringify(patch)).toBe(400);
      expect((await res.json()).error).toBe("invalid_context");
    }
    expect(validateBugReport(good({ context: [] })).ok).toBe(false);
    expect(rows()).toHaveLength(0);
  });

  it("refuses a request with no Origin or a foreign Origin, and non-JSON bodies", async () => {
    expect((await report(good(), { origin: null })).status).toBe(403);
    expect((await report(good(), { origin: "https://evil.example" })).status).toBe(403);
    expect((await report(undefined, { rawBody: "message=hi", contentType: "application/x-www-form-urlencoded" })).status).toBe(400);
    expect((await report(undefined, { rawBody: "{nope", contentType: "application/json" })).status).toBe(400);
    expect(rows()).toHaveLength(0);
  });

  it("only answers POST", async () => {
    const res = await handleApi(new Request(SITE + "/api/v1/bug-report", { method: "GET", headers: { "CF-Connecting-IP": "203.0.113.9" } }), env, NOW);
    expect(res.status).toBe(404);
  });

  it("rate limits per IP with the existing helper, and another IP is unaffected", async () => {
    expect(RATE_LIMITS.report).toBe(5);
    for (let i = 0; i < RATE_LIMITS.report; i++) expect((await report(good(), { ip: "198.51.100.7" })).status).toBe(201);
    const limited = await report(good(), { ip: "198.51.100.7" });
    expect(limited.status).toBe(429);
    expect((await limited.json()).error).toBe("rate_limited");
    expect((await report(good(), { ip: "198.51.100.8" })).status).toBe(201);
    expect(rows()).toHaveLength(RATE_LIMITS.report + 1);
    // A new minute opens a new window.
    expect((await report(good(), { ip: "198.51.100.7", now: new Date(NOW.getTime() + 61_000) })).status).toBe(201);
  });

  it("stores no IP address, and keeps only a hashed counter for the rate limit", async () => {
    await report(good(), { ip: "198.51.100.77" });
    const everything = JSON.stringify(raw.prepare("SELECT * FROM bug_reports").all()) + JSON.stringify(raw.prepare("SELECT * FROM rate_counters").all());
    expect(everything).not.toContain("198.51.100.77");
  });

  it("stops at the daily cap across everyone", async () => {
    const stamp = NOW.toISOString();
    const insert = raw.prepare("INSERT INTO bug_reports (id, created_at, message, context) VALUES (?, ?, 'x', '{}')");
    for (let i = 0; i < BUG_DAILY_CAP; i++) insert.run(String(i).padStart(32, "0"), stamp);
    const res = await report(good());
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe("reports_full");
    // The next UTC day starts fresh.
    expect((await report(good(), { now: new Date("2026-12-16T00:00:05Z") })).status).toBe(201);
  });

  it("does not echo what was typed in an error", async () => {
    const res = await report({ message: "x".repeat(BUG_MESSAGE_MAX + 1), steps: "secret steps" });
    expect(JSON.stringify(await res.json())).not.toContain("secret");
  });
});

describe("cleanup", () => {
  it("deletes bug reports older than 12 months and keeps newer ones", async () => {
    const insert = raw.prepare("INSERT INTO bug_reports (id, created_at, message, context) VALUES (?, ?, 'x', '{}')");
    insert.run("a".repeat(32), "2025-12-01T00:00:00.000Z");
    insert.run("b".repeat(32), "2026-06-01T00:00:00.000Z");
    await runCleanup(db, NOW);
    expect(rows().map((r) => r.id)).toEqual(["b".repeat(32)]);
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

describe("admin list of bug reports", () => {
  beforeEach(async () => {
    keyPair ??= await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
    resetAccessKeyCache();
    const jwk = { ...(await crypto.subtle.exportKey("jwk", keyPair.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
    vi.stubGlobal("fetch", async (input) =>
      String(input) === "https://" + TEAM + "/cdn-cgi/access/certs" ? new Response(JSON.stringify({ keys: [jwk] }), { headers: { "content-type": "application/json" } }) : new Response("nope", { status: 500 }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  const adminGet = async (query = "", { jwt } = {}) => {
    const headers = { "CF-Connecting-IP": "203.0.113.200" };
    if (jwt !== null) headers["Cf-Access-Jwt-Assertion"] = jwt ?? (await sign());
    return handleApi(new Request(SITE + "/api/v1/admin/bug-reports" + query, { headers }), env, NOW);
  };

  it("is behind the same Access check as the rest of the admin page", async () => {
    await report(good());
    const res = await adminGet("", { jwt: null });
    expect(res.status).toBe(404);
    expect(JSON.stringify(await res.json())).not.toContain("goes blank");
    const wrong = await sign({ aud: ["someone-else"] });
    expect((await adminGet("", { jwt: wrong })).status).toBe(404);
  });

  it("lists the newest first with the context, and pages with before", async () => {
    for (let i = 1; i <= 3; i++) await report(good({ message: "Report " + i }), { now: new Date(NOW.getTime() + i * 1000) });
    const res = await adminGet("?limit=2");
    expect(res.status).toBe(200);
    const { reports } = await res.json();
    expect(reports.map((r) => r.message)).toEqual(["Report 3", "Report 2"]);
    expect(reports[0]).toMatchObject({ steps: "I was on a call.", status: "new", context: CONTEXT });
    const older = await (await adminGet("?limit=2&before=" + encodeURIComponent(reports[1].createdAt))).json();
    expect(older.reports.map((r) => r.message)).toEqual(["Report 1"]);
  });

  it("shows an unreadable context as empty instead of failing", async () => {
    raw.prepare("INSERT INTO bug_reports (id, created_at, message, context) VALUES (?, ?, 'odd', 'not json')").run("c".repeat(32), NOW.toISOString());
    const { reports } = await (await adminGet()).json();
    expect(reports[0].context).toEqual({});
  });

  it("logs a look in the audit table, but not the background poll", async () => {
    await adminGet();
    await adminGet("?poll=1");
    const audit = raw.prepare("SELECT action FROM admin_audit").all().map((r) => r.action);
    expect(audit).toEqual(["bugs"]);
  });
});

describe("the page, the admin script and the privacy page", () => {
  const read = (f) => readFileSync(path.resolve(f), "utf8");
  it("the admin page has a Bug reports tab and the script sets report text with textContent only", () => {
    expect(read("public/admin/index.html")).toContain('id="tab-bugs"');
    const script = read("public/admin/admin.js");
    expect(script).toContain("bug-reports");
    expect(script).not.toMatch(/innerHTML|insertAdjacentHTML|outerHTML/);
  });
  it("the privacy page says bug reports keep what you type plus basic device info", () => {
    const privacy = read("public/privacy.html");
    expect(privacy).toMatch(/id="bugs"/);
    expect(privacy).toMatch(/Report a bug/);
    expect(privacy).toMatch(/what you type/);
    expect(privacy).toMatch(/basic device info/);
    expect(privacy).toMatch(/12 months/);
  });
});
