// @ts-nocheck
/**
 * Admin page: the Starlings tab (word-code backups: look up, keep, delete, undo) and the shared-card name search.
 * The admin page works the code out in the browser like the app, so the server only ever sees the lookup id.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleApi } from "../server/api";
import { backupRemovalDate, nameLike } from "../server/admin";
import { resetAccessKeyCache } from "../server/adminAuth";
import { deriveFromCode, fetchBackup, saveBackup, unlock } from "../src/backup/backup";
import { createTestD1 } from "./helpers/d1";

const NOW = new Date("2026-12-20T10:00:00Z");
const LATER = new Date("2027-01-05T10:00:00Z");
const TEAM = "starborn-test.cloudflareaccess.com";
const AUD = "test-aud-tag-0123456789abcdef";
const ADMIN = "admin@example.com";
const SITE = "https://starborn-companion.pages.dev";
const CODE = "amber basil acorn apple";
const POSITIONS = { sun: 130, moon: 40, mercury: 340, venus: 10, mars: 200, jupiter: 120, saturn: 300, ascendant: 180, midheaven: 90 };

let db, raw, env, keyPair, ip = 0;

const b64url = (bytes) => Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64json = (v) => b64url(new TextEncoder().encode(JSON.stringify(v)));

async function sign(claims = {}) {
  const h = b64json({ alg: "RS256", kid: "k1", typ: "JWT" });
  const p = b64json({ aud: [AUD], iss: "https://" + TEAM, email: ADMIN, exp: Math.floor(LATER.getTime() / 1000) + 3600, ...claims });
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keyPair.privateKey, new TextEncoder().encode(h + "." + p));
  return h + "." + p + "." + b64url(new Uint8Array(sig));
}

function api(method, route, { body, jwt, origin, token, now = NOW } = {}) {
  const headers = { "CF-Connecting-IP": "203.0.113." + (ip++ % 250) };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (jwt) headers["Cf-Access-Jwt-Assertion"] = jwt;
  if (origin) headers.Origin = origin;
  if (token) headers.Authorization = "Bearer " + token;
  return handleApi(new Request(SITE + "/api/v1/" + route, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, now);
}
const admin = async (method, route, opts = {}) => api(method, "admin/" + route, { jwt: await sign(), ...opts });
const playerFetch = (now = NOW) => (url, init) =>
  handleApi(new Request(SITE + url, { ...init, headers: { ...init.headers, Origin: SITE, "CF-Connecting-IP": "203.0.113." + (ip++ % 250) } }), env, now);
const snapshot = { version: 1, savedAt: NOW.toISOString(), items: { "starborn.companions.v2": JSON.stringify({ list: [{ name: "Nyx" }, { name: "Orion" }] }) } };
const backupRow = (id) => raw.prepare("SELECT * FROM backups WHERE id = ?").get(id);
const auditRows = () => raw.prepare("SELECT action, card_id, admin_email FROM admin_audit ORDER BY id").all();

beforeEach(async () => {
  ({ d1: db, raw } = createTestD1());
  env = { DB: db, RATE_LIMIT_PEPPER: "test-pepper-not-a-secret", ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAILS: ADMIN };
  resetAccessKeyCache();
  keyPair ??= await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const jwk = { ...(await crypto.subtle.exportKey("jwk", keyPair.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
  vi.stubGlobal("fetch", async (input) => {
    if (String(input) === "https://" + TEAM + "/cdn-cgi/access/certs") return new Response(JSON.stringify({ keys: [jwk] }), { headers: { "content-type": "application/json" } });
    return new Response("nope", { status: 500 });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetAccessKeyCache();
});

describe("admin: word-code backups", () => {
  it("looks a backup up by the id worked out from the code; the page can open it, and looking does not count as the player using it", async () => {
    expect(await saveBackup(CODE, snapshot, playerFetch())).toBe("saved");
    const { id, key } = await deriveFromCode(CODE);
    const res = await admin("GET", "backups/" + id, { now: LATER });
    expect(res.status).toBe(200);
    const { backup } = await res.json();
    expect(backup.savedAt).toBe(NOW.toISOString());
    expect(backup.removeAfter).toBe("2027-12-20T10:00:00.000Z");
    expect((await unlock(backup.data, key)).items["starborn.companions.v2"]).toContain("Orion");
    expect(backupRow(id).used_at).toBe(NOW.toISOString());
    expect(auditRows()).toEqual([{ action: "backup-look", card_id: id, admin_email: ADMIN }]);
    expect(JSON.stringify(raw.prepare("SELECT * FROM admin_audit").all())).not.toMatch(/amber|Nyx/);
  });

  it("an unknown or malformed id is a 404, and players without an Access session get 404 too", async () => {
    expect((await admin("GET", "backups/" + "a".repeat(64))).status).toBe(404);
    expect((await admin("GET", "backups/not-an-id")).status).toBe(404);
    expect((await api("GET", "admin/backups")).status).toBe(404);
  });

  it("Keep resets the 12-month cleanup clock", async () => {
    await saveBackup(CODE, snapshot, playerFetch());
    const { id } = await deriveFromCode(CODE);
    const res = await admin("POST", "backups/" + id + "/keep", { origin: SITE, body: {}, now: LATER });
    expect(res.status).toBe(200);
    expect((await res.json()).removeAfter).toBe(backupRemovalDate(LATER.toISOString()));
    expect(backupRow(id).used_at).toBe(LATER.toISOString());
  });

  it("Delete removes it so the code stops working; Undo puts the same bytes back once and never overwrites", async () => {
    await saveBackup(CODE, snapshot, playerFetch());
    const { id } = await deriveFromCode(CODE);
    const data = backupRow(id).data;
    expect((await admin("DELETE", "backups/" + id, { origin: SITE })).status).toBe(200);
    expect(backupRow(id)).toBeUndefined();
    expect(await fetchBackup(CODE, playerFetch())).toEqual({ ok: false, reason: "not_found" });
    expect((await admin("DELETE", "backups/" + id, { origin: SITE })).status).toBe(404);

    expect((await admin("PUT", "backups/" + id, { origin: SITE, body: { data, extra: 1 } })).status).toBe(400);
    expect((await admin("PUT", "backups/" + id, { origin: SITE, body: { data } })).status).toBe(200);
    expect(backupRow(id).data).toBe(data);
    expect((await fetchBackup(CODE, playerFetch())).ok).toBe(true);
    expect((await admin("PUT", "backups/" + id, { origin: SITE, body: { data: "B".repeat(60) } })).status).toBe(409);
    expect(backupRow(id).data).toBe(data);
    expect(auditRows().map((r) => r.action)).toEqual(["backup-delete", "backup-undo"]);
  });

  it("keep, delete and undo need the admin page's own origin", async () => {
    await saveBackup(CODE, snapshot, playerFetch());
    const { id } = await deriveFromCode(CODE);
    expect((await admin("DELETE", "backups/" + id)).status).toBe(403);
    expect((await admin("DELETE", "backups/" + id, { origin: "https://evil.example" })).status).toBe(403);
    expect((await admin("POST", "backups/" + id + "/keep", { body: {} })).status).toBe(403);
    expect(backupRow(id)).toBeDefined();
  });

  it("the Starlings tab gets counts only", async () => {
    await saveBackup(CODE, snapshot, playerFetch(new Date("2026-01-01T00:00:00Z")));
    await saveBackup("zebra zephyr zigzag zinnia", snapshot, playerFetch());
    const res = await admin("GET", "backups");
    expect(await res.json()).toEqual({ totals: { backups: 2, active: 1, expiring: 1 } });
  });
});

describe("admin: shared card name search", () => {
  const card = async (name) => (await api("POST", "cards", { body: { name, chartPositions: { ...POSITIONS }, chartVersion: 2, placeLabel: "Perth, Australia", lat: -32, lon: 115.9, hatchedOn: "2026-12-12" }, origin: SITE })).status;

  it("finds cards whose name contains the text, any case, with % and _ taken literally", async () => {
    for (const n of ["Nyx", "Lunanyx", "Orion", "Star_1"]) expect(await card(n)).toBe(201);
    const names = async (q) => (await (await admin("GET", "cards?q=" + encodeURIComponent(q))).json()).cards.map((c) => c.name).sort();
    expect(await names("NYX")).toEqual(["Lunanyx", "Nyx"]);
    expect(await names("%")).toEqual([]);
    expect(await names("_")).toEqual(["Star_1"]);
    expect(await names("")).toEqual(["Lunanyx", "Nyx", "Orion", "Star_1"]);
    expect(nameLike("a%b_c\\")).toBe("%a\\%b\\_c\\\\%");
  });
});

describe("admin page: Starlings tab", () => {
  const html = readFileSync(path.resolve("public/admin/index.html"), "utf8");
  const js = readFileSync(path.resolve("public/admin/admin.js"), "utf8");
  const app = readFileSync(path.resolve("src/backup/backup.ts"), "utf8");

  it("works the code out exactly like the app (same salt and rounds), and never sends the code", () => {
    expect(js).toContain('BACKUP_SALT = "' + /const SALT = "([^"]+)"/.exec(app)[1] + '"');
    expect(js).toContain("BACKUP_ROUNDS = " + /const ROUNDS = ([\d_]+)/.exec(app)[1].replace(/_/g, ""));
    expect(js).toContain('call("GET", "backups/" + d.id)');
    expect(js).not.toMatch(/backups\/" \+ code|localStorage|sessionStorage/);
  });

  it("has the tab, confirms before deleting, and offers undo", () => {
    expect(html).toContain(">Starlings<");
    expect(html).toContain('id="searchName"');
    expect(js).toContain("Delete backup");
    expect(js).toContain("Undo delete");
    expect(js).toContain("Keep 12 more months");
    expect(js).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML/);
  });
});
