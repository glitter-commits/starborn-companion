// @ts-nocheck
/**
 * Admin view of shared cards + opt-in gallery (ADMIN-AND-GALLERY-SPEC.md section 7).
 */
import { readFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleApi, friendView } from "../server/api";
import { adminView, adminDeleteCard } from "../server/admin";
import { resetAccessKeyCache } from "../server/adminAuth";
import { runCleanup } from "../server/cleanup";
import { createTestD1, dumpAll } from "./helpers/d1";
import { COPY, allShareCopy } from "../src/share/shareCopy";
import { parseShareSave } from "../src/share/shareStore";
import wearableJson from "../src/room/art/wearable.json";

const NOW = new Date("2026-12-12T10:00:00Z");
const TEAM = "starborn-test.cloudflareaccess.com";
const AUD = "test-aud-tag-0123456789abcdef";
const ADMIN = "kimi@example.com";
const SITE = "https://starborn-companion.pages.dev";
const POSITIONS = { sun: 130, moon: 40, mercury: 340, venus: 10, mars: 200, jupiter: 120, saturn: 300, ascendant: 180, midheaven: 90 };

let db, raw, env, keyPair, otherPair, certsCalls, ipCounter = 0;

const b64url = (bytes) => Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64json = (v) => b64url(new TextEncoder().encode(JSON.stringify(v)));

async function sign(claims = {}, { kid = "k1", pair = keyPair, alg = "RS256" } = {}) {
  const h = b64json({ alg, kid, typ: "JWT" });
  const p = b64json({ aud: [AUD], iss: "https://" + TEAM, email: ADMIN, exp: Math.floor(NOW.getTime() / 1000) + 3600, iat: Math.floor(NOW.getTime() / 1000), ...claims });
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(h + "." + p));
  return h + "." + p + "." + b64url(new Uint8Array(sig));
}

function api(method, route, { body, token, jwt, origin, headers: extra = {}, now = NOW } = {}) {
  const headers = { "CF-Connecting-IP": "203.0.113." + (ipCounter++ % 250), ...extra };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = "Bearer " + token;
  if (jwt) headers["Cf-Access-Jwt-Assertion"] = jwt;
  if (origin) headers.Origin = origin;
  return handleApi(new Request(SITE + "/api/v1/" + route, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, now);
}

const cardBody = (o = {}) => ({ name: "Nyx", chartPositions: { ...POSITIONS }, chartVersion: 2, placeLabel: "Perth, Australia", lat: -32, lon: 115.9, hatchedOn: "2026-12-12", ...o });
async function newCard(o = {}, now = NOW) {
  const res = await api("POST", "cards", { body: cardBody(o), now });
  expect(res.status).toBe(201);
  return res.json();
}
const row = (id) => raw.prepare("SELECT * FROM shared_cards WHERE id = ?").get(id);
const auditRows = () => raw.prepare("SELECT * FROM admin_audit ORDER BY id").all();
const admin = async (method, route, opts = {}) => api(method, "admin/" + route, { jwt: await sign(), ...opts });

beforeEach(async () => {
  ({ d1: db, raw } = createTestD1());
  env = { DB: db, RATE_LIMIT_PEPPER: "test-pepper-not-a-secret", ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAILS: "Someone@Example.com, " + ADMIN };
  resetAccessKeyCache();
  keyPair ??= await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  otherPair ??= await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const jwk = { ...(await crypto.subtle.exportKey("jwk", keyPair.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
  certsCalls = [];
  vi.stubGlobal("fetch", async (input) => {
    certsCalls.push(String(input));
    if (String(input) === "https://" + TEAM + "/cdn-cgi/access/certs") return new Response(JSON.stringify({ keys: [jwk] }), { headers: { "content-type": "application/json" } });
    return new Response("nope", { status: 500 });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetAccessKeyCache();
});

describe("migration 0003", () => {
  it("adds showcase, showcase_at and hidden_by_admin with safe defaults, and the admin_audit table", async () => {
    const cols = raw.prepare("PRAGMA table_info(shared_cards)").all().map((r) => r.name);
    expect(cols.slice(-3)).toEqual(["showcase", "showcase_at", "hidden_by_admin"]);
    expect(raw.prepare("PRAGMA table_info(admin_audit)").all().map((r) => r.name)).toEqual(["id", "at", "admin_email", "action", "card_id"]);
    const indexes = raw.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all().map((r) => r.name);
    for (const name of ["idx_shared_cards_created", "idx_shared_cards_showcase", "idx_admin_audit_at"]) expect(indexes).toContain(name);
  });
});

describe("admin sign-in (Cloudflare Access, checked server-side)", () => {
  it("returns 200 for a valid Access token from an allowed admin", async () => {
    await newCard();
    const res = await admin("GET", "cards");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect((await res.json()).cards).toHaveLength(1);
    expect(certsCalls).toEqual(["https://" + TEAM + "/cdn-cgi/access/certs"]);
  });

  it("accepts a string aud and caches the signing keys", async () => {
    expect((await api("GET", "admin/cards", { jwt: await sign({ aud: AUD }) })).status).toBe(200);
    expect((await admin("GET", "gallery")).status).toBe(200);
    expect(certsCalls).toHaveLength(1);
  });

  const cases = {
    "no Access header": async () => undefined,
    "a bad signature": async () => sign({}, { pair: otherPair }),
    "a tampered payload": async () => { const [h, , s] = (await sign()).split("."); return h + "." + b64json({ aud: [AUD], iss: "https://" + TEAM, email: ADMIN, exp: 9999999999 }) + "." + s; },
    "a wrong aud": async () => sign({ aud: ["someone-elses-app"] }),
    "an expired token": async () => sign({ exp: Math.floor(NOW.getTime() / 1000) - 1 }),
    "no exp": async () => sign({ exp: undefined }),
    "a wrong issuer": async () => sign({ iss: "https://evil.cloudflareaccess.com" }),
    "an email not in ADMIN_EMAILS": async () => sign({ email: "stranger@example.com" }),
    "an unknown kid": async () => sign({}, { kid: "k2" }),
    "alg none / HS256": async () => sign({}, { alg: "HS256" }),
    "malformed base64": async () => "%%%.@@@.!!!",
    "malformed JSON": async () => b64url(new TextEncoder().encode("{not json")) + "." + b64json({}) + ".abc",
    "two segments": async () => "abc.def",
  };
  for (const [name, make] of Object.entries(cases)) {
    it("returns 404 (like a missing route) for " + name, async () => {
      await newCard();
      const res = await api("GET", "admin/cards", { jwt: await make() });
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "not_found" });
      expect(auditRows()).toHaveLength(0);
    });
  }

  for (const missing of ["ACCESS_TEAM_DOMAIN", "ACCESS_AUD", "ADMIN_EMAILS"]) {
    it("fails closed with 503 on every admin route when " + missing + " is missing", async () => {
      env = { ...env, [missing]: missing === "ADMIN_EMAILS" ? " , " : undefined };
      const jwt = await sign();
      for (const [method, route] of [["GET", "cards"], ["GET", "gallery"], ["POST", "cards/" + "a".repeat(32) + "/hide"], ["DELETE", "cards/" + "a".repeat(32)]]) {
        const res = await api(method, "admin/" + route, { jwt, origin: SITE, body: method === "POST" ? { hidden: true } : undefined });
        expect(res.status, method + " " + route).toBe(503);
      }
      expect(auditRows()).toHaveLength(0);
    });
  }

  it("is not counted against the player rate limits and needs no player Origin", async () => {
    for (let i = 0; i < 70; i++) expect((await api("GET", "admin/cards", { jwt: await sign(), headers: { "CF-Connecting-IP": "198.51.100.7" } })).status).toBe(200);
    expect(Number(raw.prepare("SELECT COUNT(*) AS n FROM rate_counters").get().n)).toBe(0);
  });

  it("requires same-origin for POST and DELETE", async () => {
    const card = await newCard();
    const jwt = await sign();
    expect((await api("POST", "admin/cards/" + card.cardId + "/hide", { jwt, body: { hidden: true } })).status).toBe(403);
    expect((await api("POST", "admin/cards/" + card.cardId + "/hide", { jwt, body: { hidden: true }, origin: "https://evil.example" })).status).toBe(403);
    expect((await api("POST", "admin/cards/" + card.cardId + "/hide", { jwt, body: { hidden: true }, origin: SITE, headers: { "Sec-Fetch-Site": "cross-site" } })).status).toBe(403);
    expect((await api("DELETE", "admin/cards/" + card.cardId, { jwt, origin: "https://x.starborn-companion.pages.dev" })).status).toBe(403);
    expect(row(card.cardId).hidden_by_admin).toBe(0);
    expect((await api("POST", "admin/cards/" + card.cardId + "/hide", { jwt, body: { hidden: true }, origin: SITE, headers: { "Sec-Fetch-Site": "same-origin" } })).status).toBe(200);
    expect(row(card.cardId).hidden_by_admin).toBe(1);
  });

  it("unknown admin routes are 404", async () => {
    expect((await admin("GET", "everything")).status).toBe(404);
    expect((await admin("PUT", "cards", { origin: SITE })).status).toBe(404);
    expect((await admin("POST", "cards/" + "a".repeat(32) + "/hide", { origin: SITE, body: { hidden: "yes" } })).status).toBe(400);
    expect((await admin("POST", "cards/" + "a".repeat(32) + "/hide", { origin: SITE, body: { hidden: true } })).status).toBe(404);
    expect((await admin("DELETE", "cards/not-an-id", { origin: SITE })).status).toBe(404);
  });
});

describe("adminView", () => {
  it("never contains owner_token_hash, lat or lon (key snapshot)", async () => {
    await newCard({ showcase: true });
    const res = await admin("GET", "cards");
    const [card] = (await res.json()).cards;
    expect(Object.keys(card)).toEqual(["id", "name", "sun", "moon", "rising", "birthCity", "hatchedOn", "sharedAt", "gallery", "galleryAt", "hidden", "circles"]);
    const text = JSON.stringify(card);
    expect(text).not.toMatch(/owner_token|token|"lat"|"lon"|-32|115\.9/);
    expect(card).toMatchObject({ name: "Nyx", sun: "Leo", moon: "Taurus", rising: "Libra", birthCity: "Perth, Australia", gallery: true, hidden: false, circles: 0 });
    const v = adminView({ id: "x", name: "n", chart_positions: JSON.stringify(POSITIONS), place_label: "p", hatched_on: "2026-01-01", created_at: "c", showcase: 0, showcase_at: null, hidden_by_admin: 0, circles: 2, owner_token_hash: "h", lat: 1, lon: 2 });
    expect(Object.keys(v)).not.toContain("owner_token_hash");
    expect(Object.keys(v)).not.toContain("lat");
    expect(Object.keys(v)).not.toContain("lon");
  });

  it("lists newest first with paging by created_at, and counts circles", async () => {
    const a = await newCard({ name: "Ada", hatchedOn: "2026-12-01" }, new Date("2026-12-10T00:00:00Z"));
    const b = await newCard({ name: "Bo", hatchedOn: "2026-12-01" }, new Date("2026-12-11T00:00:00Z"));
    const c = await newCard({ name: "Cy", hatchedOn: "2026-12-01" }, new Date("2026-12-12T00:00:00Z"));
    await api("POST", "circles", { body: { name: "Moon Club", cardId: b.cardId }, token: b.ownerToken });
    const first = (await (await admin("GET", "cards?limit=2")).json()).cards;
    expect(first.map((x) => x.name)).toEqual(["Cy", "Bo"]);
    expect(first[1].circles).toBe(1);
    const next = (await (await admin("GET", "cards?limit=2&before=" + encodeURIComponent(first[1].sharedAt))).json()).cards;
    expect(next.map((x) => x.name)).toEqual(["Ada"]);
    expect([a, c].length).toBe(2);
  });
});

describe("gallery", () => {
  it("showcase defaults to 0 (off unless ticked)", async () => {
    const card = await newCard();
    expect(row(card.cardId).showcase).toBe(0);
    expect(row(card.cardId).showcase_at).toBeNull();
    expect((await (await admin("GET", "gallery")).json()).cards).toEqual([]);
  });

  it("only true or false is accepted, and other unknown fields are still rejected", async () => {
    for (const bad of ["yes", 1, 0, null, "true", {}]) {
      const res = await api("POST", "cards", { body: cardBody({ showcase: bad }) });
      expect(res.status, JSON.stringify(bad)).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid_fields" });
    }
    expect((await api("POST", "cards", { body: cardBody({ gallery: true }) })).status).toBe(400);
    expect((await api("POST", "cards", { body: cardBody({ showcase: false }) })).status).toBe(201);
    const on = await newCard({ showcase: true });
    expect(row(on.cardId).showcase).toBe(1);
    expect(row(on.cardId).showcase_at).toBe(NOW.toISOString());
    const put = await api("PUT", "cards/" + on.cardId, { body: cardBody({ showcase: "no" }), token: on.ownerToken });
    expect(put.status).toBe(400);
  });

  it("sets showcase_at when ticked, keeps it while it stays ticked, keeps the choice when the field is left out, and unticking removes the card at once", async () => {
    const card = await newCard();
    const t1 = new Date("2026-12-12T11:00:00Z");
    const t2 = new Date("2026-12-12T12:00:00Z");
    expect((await api("PUT", "cards/" + card.cardId, { body: cardBody({ showcase: true }), token: card.ownerToken, now: t1 })).status).toBe(200);
    expect(row(card.cardId)).toMatchObject({ showcase: 1, showcase_at: t1.toISOString() });
    await api("PUT", "cards/" + card.cardId, { body: cardBody({ showcase: true }), token: card.ownerToken, now: t2 });
    expect(row(card.cardId).showcase_at).toBe(t1.toISOString());
    await api("PUT", "cards/" + card.cardId, { body: cardBody(), token: card.ownerToken, now: t2 });
    expect(row(card.cardId)).toMatchObject({ showcase: 1, showcase_at: t1.toISOString() });
    expect((await (await admin("GET", "gallery")).json()).cards.map((c) => c.id)).toEqual([card.cardId]);
    await api("PUT", "cards/" + card.cardId, { body: cardBody({ showcase: false }), token: card.ownerToken, now: t2 });
    expect(row(card.cardId)).toMatchObject({ showcase: 0, showcase_at: null });
    expect((await (await admin("GET", "gallery")).json()).cards).toEqual([]);
    expect((await (await admin("GET", "cards")).json()).cards[0].gallery).toBe(false);
  });

  it("hidden cards are excluded from the gallery and come back on restore", async () => {
    const a = await newCard({ name: "Ada", showcase: true });
    await newCard({ name: "Bo", showcase: true });
    expect((await admin("POST", "cards/" + a.cardId + "/hide", { origin: SITE, body: { hidden: true } })).status).toBe(200);
    expect((await (await admin("GET", "gallery")).json()).cards.map((c) => c.name)).toEqual(["Bo"]);
    expect((await (await admin("GET", "cards")).json()).cards.find((c) => c.id === a.cardId).hidden).toBe(true);
    await admin("POST", "cards/" + a.cardId + "/hide", { origin: SITE, body: { hidden: false } });
    expect((await (await admin("GET", "gallery")).json()).cards.map((c) => c.name).sort()).toEqual(["Ada", "Bo"]);
  });

  it("friendView omits showcase and hidden_by_admin", async () => {
    const owner = await newCard({ showcase: true });
    const created = await (await api("POST", "circles", { body: { name: "Moon Club", cardId: owner.cardId }, token: owner.ownerToken })).json();
    const res = await api("GET", "circles/" + created.circleId + "/cards", { token: owner.ownerToken, headers: { "X-Card-Id": owner.cardId } });
    const text = await res.text();
    expect(text).not.toMatch(/showcase|hidden_by_admin|hidden|gallery/);
    expect(Object.keys(friendView(row(owner.cardId)))).toEqual(["cardId", "name", "signs", "chartPositions", "chartVersion", "birthPlace", "hatchedOn"]);
  });
});

describe("admin delete", () => {
  it("runs the creator handover, so a circle keeps a creator; the player's other data is untouched", async () => {
    const creator = await newCard({ name: "Ada" });
    const friend = await newCard({ name: "Bo" });
    const circle = await (await api("POST", "circles", { body: { name: "Moon Club", cardId: creator.cardId }, token: creator.ownerToken })).json();
    expect((await api("POST", "circles/join", { body: { code: circle.inviteCode, cardId: friend.cardId }, token: friend.ownerToken, now: new Date(NOW.getTime() + 1000) })).status).toBe(200);
    const res = await admin("DELETE", "cards/" + creator.cardId, { origin: SITE });
    expect(res.status).toBe(200);
    expect(row(creator.cardId)).toBeUndefined();
    const c = raw.prepare("SELECT creator_card_id FROM circles WHERE id = ?").get(circle.circleId);
    expect(c.creator_card_id).toBe(friend.cardId);
    expect(raw.prepare("SELECT card_id FROM circle_members WHERE circle_id = ?").all(circle.circleId).map((r) => r.card_id)).toEqual([friend.cardId]);
    expect((await admin("DELETE", "cards/" + creator.cardId, { origin: SITE })).status).toBe(404);
  });

  it("deletes a circle only when nobody remains", async () => {
    const solo = await newCard();
    const circle = await (await api("POST", "circles", { body: { name: "Solo", cardId: solo.cardId }, token: solo.ownerToken })).json();
    expect(await adminDeleteCard(db, solo.cardId, NOW)).toBe(true);
    expect(raw.prepare("SELECT id FROM circles WHERE id = ?").get(circle.circleId)).toBeUndefined();
    expect(await adminDeleteCard(db, solo.cardId, NOW)).toBe(false);
  });
});

describe("admin_audit", () => {
  const MIN = 60_000;
  const at = (minutes) => new Date(NOW.getTime() + minutes * MIN);

  it("hide, unhide and delete always write a row (who, what, when; no card contents), however fast they repeat", async () => {
    const card = await newCard({ showcase: true });
    for (let i = 0; i < 3; i++) {
      await admin("POST", "cards/" + card.cardId + "/hide", { origin: SITE, body: { hidden: true } });
      await admin("POST", "cards/" + card.cardId + "/hide", { origin: SITE, body: { hidden: false } });
    }
    await admin("DELETE", "cards/" + card.cardId, { origin: SITE });
    const rows = auditRows();
    expect(rows.map((r) => r.action)).toEqual(["hide", "unhide", "hide", "unhide", "hide", "unhide", "delete"]);
    for (const r of rows) {
      expect(r.card_id).toBe(card.cardId);
      expect(r.admin_email).toBe(ADMIN);
      expect(r.at).toBe(NOW.toISOString());
      expect(Object.keys(r)).toEqual(["id", "at", "admin_email", "action", "card_id"]);
    }
    expect(JSON.stringify(rows)).not.toContain("Nyx");
  });

  it("a page open or tab switch writes a list or gallery row", async () => {
    await admin("GET", "cards?limit=50");
    await admin("GET", "gallery?limit=50");
    expect(auditRows().map((r) => [r.action, r.card_id, r.admin_email])).toEqual([["list", null, ADMIN], ["gallery", null, ADMIN]]);
  });

  for (const [route, action] of [["cards", "list"], ["gallery", "gallery"]]) {
    it("a second " + action + " within 10 minutes writes no duplicate; after 10 minutes it writes a new row", async () => {
      await api("GET", "admin/" + route, { jwt: await sign({ exp: Math.floor(at(60).getTime() / 1000) }), now: at(0) });
      for (const m of [0, 1, 5, 9.9]) {
        const res = await api("GET", "admin/" + route, { jwt: await sign({ exp: Math.floor(at(60).getTime() / 1000) }), now: at(m) });
        expect(res.status).toBe(200);
      }
      expect(auditRows().filter((r) => r.action === action)).toHaveLength(1);
      await api("GET", "admin/" + route, { jwt: await sign({ exp: Math.floor(at(60).getTime() / 1000) }), now: at(10) });
      expect(auditRows().filter((r) => r.action === action).map((r) => r.at)).toEqual([at(0).toISOString(), at(10).toISOString()]);
    });
  }

  it("list and gallery are throttled separately, and per admin", async () => {
    env = { ...env, ADMIN_EMAILS: ADMIN + ",second@example.com" };
    await admin("GET", "cards");
    await admin("GET", "gallery");
    await api("GET", "admin/cards", { jwt: await sign({ email: "second@example.com" }) });
    expect(auditRows().map((r) => [r.action, r.admin_email])).toEqual([["list", ADMIN], ["gallery", ADMIN], ["list", "second@example.com"]]);
  });

  it("a poll request (?poll=1) never writes a row, and does not use up the 10-minute window", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await admin("GET", "cards?limit=50&poll=1")).status).toBe(200);
      expect((await admin("GET", "gallery?limit=50&poll=1")).status).toBe(200);
    }
    expect(auditRows()).toHaveLength(0);
    await admin("GET", "cards?limit=50");
    expect(auditRows().map((r) => r.action)).toEqual(["list"]);
    await admin("GET", "cards?limit=50&poll=1");
    expect(auditRows()).toHaveLength(1);
  });

  it("only poll=1 counts as a poll", async () => {
    await admin("GET", "cards?poll=0");
    expect(auditRows()).toHaveLength(1);
  });

  it("the 12-month cleanup prunes audit rows older than 12 months", async () => {
    const insert = raw.prepare("INSERT INTO admin_audit (at, admin_email, action, card_id) VALUES (?, ?, ?, NULL)");
    insert.run("2025-12-11T09:59:59.000Z", ADMIN, "list");
    insert.run("2025-12-13T00:00:00.000Z", ADMIN, "list");
    insert.run("2026-12-01T00:00:00.000Z", ADMIN, "gallery");
    await runCleanup(db, NOW);
    expect(auditRows().map((r) => r.at)).toEqual(["2025-12-13T00:00:00.000Z", "2026-12-01T00:00:00.000Z"]);
  });
});

describe("privacy", () => {
  it("the full-DB dump still has no birth date, birth time, exact coordinates or IP after admin and gallery use", async () => {
    const card = await newCard({ showcase: true });
    await admin("GET", "cards");
    await admin("POST", "cards/" + card.cardId + "/hide", { origin: SITE, body: { hidden: true } });
    await api("GET", "admin/cards", { jwt: await sign(), headers: { "CF-Connecting-IP": "198.51.100.77" } });
    const dump = dumpAll(raw);
    expect(dump).not.toMatch(/1990-03-14|05:37|T\d\d:\d\d:\d\d[^"]*Z.*born|born/i);
    expect(dump).not.toMatch(/-31\.95|115\.86|-31\.9512|115\.8634/);
    expect(dump).not.toMatch(/198\.51\.100\.77|203\.0\.113\.\d+/);
    expect(dump).not.toMatch(/user.?agent|Mozilla/i);
  });

  it("the Privacy page and share dialog carry the exact new wording", () => {
    const html = readFileSync(path.resolve("public/privacy.html"), "utf8");
    const text = html.replace(/<style[\s\S]*?<\/style>/, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/ \./g, ".");
    expect(text).toContain("The Starborn team can see shared cards (the name, chart, birth city and hatch day) to keep circles safe, and can hide or remove a card that breaks the rules. Every time the team looks, it's logged.");
    expect(html).toContain("<h2>The Starborn gallery</h2>");
    expect(text).toContain("When you share a companion you can tick Show in the Starborn gallery. It's off unless you tick it. Gallery companions show their name, signs and art to the Starborn team. Untick it, or delete the shared card, and it leaves the gallery straight away. There is no public gallery.");
    expect(html.indexOf("Every time the team looks")).toBeLessThan(html.indexOf("<h2>The Starborn gallery</h2>"));
    expect(html.indexOf("<h2>What is shared when you turn sharing on</h2>")).toBeLessThan(html.indexOf("Every time the team looks"));
    expect(COPY.previewTeam).toBe("The Starborn team can also see shared cards, to keep things safe.");
    expect(COPY.galleryLabel).toBe("Show in the Starborn gallery.");
    expect(COPY.galleryHint).toBe("The Starborn team can see this companion's name, signs and art in a gallery. You can untick it any time.");
    expect(allShareCopy()).toContain(COPY.previewTeam);
    const ui = readFileSync(path.resolve("src/share/friendsUi.ts"), "utf8");
    expect(ui.indexOf("COPY.previewInvite")).toBeLessThan(ui.indexOf("COPY.previewTeam"));
    expect(ui).toMatch(/galleryTickbox\(false,/);
    expect(ui).toMatch(/rows,\s*gallery,/);
  });
});

describe("player side (share service)", () => {
  function liveServer() {
    const log = [];
    const fetchImpl = async (input, init = {}) => {
      log.push({ method: init.method, body: init.body ? JSON.parse(init.body) : null });
      return handleApi(new Request(SITE + input, { method: init.method, headers: { ...(init.headers ?? {}), "CF-Connecting-IP": "203.0.113." + (ipCounter++ % 250) }, body: init.body }), env, NOW);
    };
    return { log, fetchImpl };
  }
  const companion = () => ({ id: "local-1", name: "Nyx", born: "1990-03-14T05:37:00.000Z", place: { label: "Perth, Australia", lat: -31.9512, lon: 115.8634, tz: "Australia/Perth" }, hatchedAt: "2026-12-12T02:00:00.000Z", lastSeen: "2026-12-12T02:00:00.000Z", cheeredDates: [] });

  it("shares unticked by default, then the Friends panel tickbox turns the gallery on and off", async () => {
    const { ShareService } = await import("../src/share/shareService");
    const { ShareApi } = await import("../src/share/api");
    const map = new Map();
    const store = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
    const server = liveServer();
    const svc = new ShareService(new ShareApi(server.fetchImpl), store);
    const c = companion();
    const shared = await svc.share(c);
    expect(shared.ok).toBe(true);
    expect(server.log[0].body.showcase).toBe(false);
    expect(row(shared.value.cardId).showcase).toBe(0);
    expect(svc.isShowcased(c.id)).toBe(false);
    expect((await svc.setShowcase(c, true)).ok).toBe(true);
    expect(row(shared.value.cardId).showcase).toBe(1);
    expect(new ShareService(new ShareApi(server.fetchImpl), store).isShowcased(c.id)).toBe(true);
    await svc.setShowcase(c, false);
    expect(row(shared.value.cardId)).toMatchObject({ showcase: 0, showcase_at: null });
    for (const entry of server.log) expect(Object.keys(entry.body ?? {}).sort()).toEqual(["chartPositions", "chartVersion", "hatchedOn", "lat", "lon", "name", "placeLabel", "showcase"]);
  });

  it("a broken showcase value in local storage is rejected like any other broken entry", () => {
    const entry = { cardId: "a".repeat(32), ownerToken: "b".repeat(64), shared: true, chartVersion: 2, circles: [] };
    expect(parseShareSave(JSON.stringify({ version: 1, cards: { x: { ...entry, showcase: true } } })).cards.x.showcase).toBe(true);
    expect(parseShareSave(JSON.stringify({ version: 1, cards: { x: { ...entry, showcase: "yes" } } })).cards.x).toBeUndefined();
  });
});

describe("admin page", () => {
  const html = readFileSync(path.resolve("public/admin/index.html"), "utf8");
  const js = readFileSync(path.resolve("public/admin/admin.js"), "utf8");

  it("is noindex, has the two tabs, and loads only same-origin script", () => {
    expect(html).toMatch(/<meta name="robots" content="noindex/);
    expect(html).toContain(">Newest shared<");
    expect(html).toContain(">Gallery<");
    expect(html).toContain("script-src 'self'");
    expect(html).not.toMatch(/<script>(?!<)/);
    expect(readFileSync(path.resolve("public/_headers"), "utf8")).toMatch(/\/admin\/\*\s+X-Robots-Tag: noindex/);
  });

  it("uses textContent only, never innerHTML or other HTML parsing", () => {
    expect(js).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|DOMParser|createContextualFragment|eval\(|new Function/);
    expect(js).toContain("textContent");
  });

  it("refreshes every 30 seconds behind an N new pill, and confirms before removing", () => {
    expect(js).toMatch(/REFRESH_MS = 30000/);
    expect(js).toContain('" new"');
    expect(js).toContain("This deletes the shared card for everyone in its circles. The player keeps their companion.");
    expect(js).toContain("Hide from gallery");
    expect(js).toContain("Restore");
    expect(js).toContain("Remove card");
    expect(js).toContain('" Sun · "');
  });

  it("renders the same wearable Starling as the room (Sun outfit, chin shadow, Moon head, front collar), in step with wearable.json", () => {
    const art = JSON.parse(/var ART = (\{.*\});/.exec(js)[1]);
    for (const [sign, poses] of Object.entries(wearableJson.outfits)) {
      expect(art.outfits[sign].size, sign).toEqual(poses.standing.size);
      expect(art.outfits[sign].headAnchor, sign).toEqual([poses.standing.headAnchor[0] + poses.standing.nudge[0], poses.standing.headAnchor[1] + poses.standing.nudge[1]]);
      expect(existsSync(path.resolve("public/art/items/outfits/outfit-" + sign + "-standing.webp")), sign).toBe(true);
      expect(existsSync(path.resolve("public/art/items/collars/collar-front-" + sign + ".webp")), sign).toBe(true);
    }
    for (const [sign, head] of Object.entries(wearableJson.heads)) {
      expect(art.heads[sign]).toEqual({ size: head.size, neckAnchor: head.neckAnchor });
      expect(existsSync(path.resolve("public/art/items/heads/head-" + sign + ".webp")), sign).toBe(true);
    }
    expect(art.chinShadow).toEqual({ color: "#150c1f", opacity: 0.42, offset: [0, 4], blur: 5 });
    expect(js).toContain('"../art/items/"');
    expect(js).toContain('"destination-in"');
    expect(js).not.toMatch(/art\/companions|robeTint|-mask/);
  });

  it("sends poll=1 only on the 30-second background refresh, not on page open, tab switch or load more", () => {
    expect(js).toContain('(poll ? "&poll=1" : "")');
    expect(js).toContain("call(\"GET\", listPath(null, true))");
    expect(js).toMatch(/function load\(\)[\s\S]*?call\("GET", listPath\(\)\)/);
    expect(js).toMatch(/function more\(\)[\s\S]*?call\("GET", listPath\(cursor\(last\)\)\)/);
  });

  it("no service worker caches /admin or /api/v1/admin", () => {
    const files = [];
    const walk = (dir) => { for (const name of readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, name.name); if (name.isDirectory()) walk(p); else if (/\.(ts|js|html)$/.test(name.name)) files.push(p); } };
    walk(path.resolve("src")); walk(path.resolve("public")); files.push(path.resolve("index.html"));
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      if (/serviceWorker\.register|caches\.open|self\.addEventListener\(["']fetch/.test(text)) {
        expect(text, file).toMatch(/\/admin/);
        expect(text, file).toMatch(/api\/v1\/admin/);
      }
    }
  });
});
