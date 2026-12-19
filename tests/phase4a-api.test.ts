// @ts-nocheck
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { handleApi, isAppShellOrigin, MAX_CIRCLE_SIZE, originAllowed } from "../server/api";
import { runCleanup } from "../server/cleanup";
import { constantTimeEqual, INVITE_ALPHABET, newInviteCode, normaliseInviteCode, sha256Hex } from "../server/crypto";
import { hashedClientKey, RATE_LIMITS } from "../server/rateLimit";
import { onRequest } from "../functions/api/v1/[[path]]";
import cleanupWorker from "../workers/cleanup/index";
import { createTestD1, dumpAll, MAX_D1_PARAMS, maxBoundParamsSeen, resetMaxBoundParamsSeen } from "./helpers/d1";

const NOW = new Date("2026-12-12T10:00:00Z");
let db;
let raw;
let env;
let ipCounter = 0;

function call(method, route, { body, token, cardId, origin, ip, now = NOW, contentType = "application/json", rawBody } = {}) {
  const headers = {};
  if (body !== undefined || rawBody !== undefined) headers["Content-Type"] = contentType;
  if (token) headers.Authorization = "Bearer " + token;
  if (cardId) headers["X-Card-Id"] = cardId;
  if (origin) headers.Origin = origin;
  headers["CF-Connecting-IP"] = ip ?? "203.0.113." + (ipCounter++ % 250);
  const request = new Request("https://starborn-companion.pages.dev/api/v1/" + route, {
    method,
    headers,
    body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  return handleApi(request, env, now);
}

// chart_version 2: ascendant and midheaven are sign-start degrees (multiples of 30). Only v2 may be written.
const POSITIONS = { sun: 353, moon: 98, mercury: 340, venus: 10, mars: 200, jupiter: 120, saturn: 300, ascendant: 180, midheaven: 90 };
function cardBody(overrides = {}) {
  return { name: "Nyx", chartPositions: { ...POSITIONS }, chartVersion: 2, placeLabel: "Perth, Australia", lat: -32, lon: 115.9, hatchedOn: "2026-12-12", ...overrides };
}

async function newCard(overrides = {}) {
  const res = await call("POST", "cards", { body: cardBody(overrides) });
  expect(res.status).toBe(201);
  return res.json();
}

async function newCircle(card, name = "Moon Club") {
  const res = await call("POST", "circles", { body: { name, cardId: card.cardId }, token: card.ownerToken });
  expect(res.status).toBe(201);
  return res.json();
}

async function join(card, code, at = NOW) {
  return call("POST", "circles/join", { body: { code, cardId: card.cardId }, token: card.ownerToken, now: at });
}

const read = (circleId, card) => call("GET", "circles/" + circleId + "/cards", { token: card.ownerToken, cardId: card.cardId });
const count = (table) => Number(raw.prepare("SELECT COUNT(*) AS n FROM " + table).get().n);

beforeEach(() => {
  ({ d1: db, raw } = createTestD1());
  env = { DB: db, RATE_LIMIT_PEPPER: "test-pepper-not-a-secret" };
});

describe("Phase 4A schema (migrations)", () => {
  it("has no birth date, birth time, born_utc, offset, time zone, IP or device column anywhere", () => {
    const tables = raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name);
    expect(tables.sort()).toEqual(["admin_audit", "backups", "bug_reports", "circle_members", "circle_removals", "circles", "rants", "rate_counters", "rate_salts", "shared_cards", "sqlite_sequence", "voice_budget"]);
    for (const table of tables) {
      const columns = raw.prepare("PRAGMA table_info(" + table + ")").all().map((row) => row.name);
      for (const column of columns) {
        // admin_audit.admin_email is the Starborn team member's Access email (migration 0003), never a player's.
        if (table === "admin_audit" && column === "admin_email") continue;
        expect(column).not.toMatch(/born|birth|time_?zone|\btz\b|offset|utc|^ip$|_ip|ip_|user_agent|agent|device|email|diary|note/i);
      }
    }
    const cardColumns = raw.prepare("PRAGMA table_info(shared_cards)").all().map((row) => row.name);
    expect(cardColumns).toEqual([
      "id", "owner_token_hash", "name", "chart_positions", "chart_version", "place_label", "lat", "lon", "hatched_on", "created_at", "updated_at", "last_activity_at",
      "showcase", "showcase_at", "hidden_by_admin",
    ]);
  });

  it("chart_version defaults to 1 and foreign keys cascade on a raw SQL delete", async () => {
    const a = await newCard();
    const b = await newCard({ name: "Orla" });
    const circle = await newCircle(a);
    raw.prepare("INSERT INTO circle_removals (circle_id, card_id, removed_at) VALUES (?, ?, ?)").run(circle.circleId, b.cardId, NOW.toISOString());
    expect(raw.prepare("SELECT chart_version FROM shared_cards WHERE id = ?").get(a.cardId).chart_version).toBe(2);
    raw.prepare("DELETE FROM shared_cards WHERE id = ?").run(a.cardId);
    raw.prepare("DELETE FROM shared_cards WHERE id = ?").run(b.cardId);
    expect(count("circle_members")).toBe(0);
    expect(count("circle_removals")).toBe(0);
    raw.prepare("DELETE FROM circles WHERE id = ?").run(circle.circleId);
    expect(count("circles")).toBe(0);
  });
});

describe("card validation (sections 3.3 and 4.5)", () => {
  it("accepts a valid card and returns an id and a 256-bit owner token", async () => {
    const res = await call("POST", "cards", { body: cardBody() });
    expect(res.status).toBe(201);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(["cardId", "ownerToken"]);
    expect(body.cardId).toMatch(/^[0-9a-f]{32}$/);
    expect(body.ownerToken).toMatch(/^[0-9a-f]{64}$/);
  });

  for (const field of ["born", "born_utc", "birthTime", "birthDate", "tz", "utcOffset", "diary", "notes", "lat_exact", "id", "ownerTokenHash"]) {
    it("rejects the unknown field " + field, async () => {
      const res = await call("POST", "cards", { body: { ...cardBody(), [field]: "1990-03-14T05:30:00Z" } });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid_fields" });
      expect(count("shared_cards")).toBe(0);
    });
  }

  it("rejects unknown placements inside chartPositions, and missing ones", async () => {
    expect((await call("POST", "cards", { body: cardBody({ chartPositions: { ...POSITIONS, born_utc: 1 } }) })).status).toBe(400);
    const missing = { ...POSITIONS };
    delete missing.midheaven;
    expect((await call("POST", "cards", { body: cardBody({ chartPositions: missing }) })).status).toBe(400);
  });

  for (const bad of [12.5, -1, 360, 400, "12", null, Number.NaN, true]) {
    it("rejects the chart position " + String(bad), async () => {
      const res = await call("POST", "cards", { body: cardBody({ chartPositions: { ...POSITIONS, moon: bad } }) });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid_chart_positions" });
    });
  }

  it("accepts whole degrees at both ends, 0 and 359", async () => {
    expect((await call("POST", "cards", { body: cardBody({ chartPositions: { ...POSITIONS, sun: 0, moon: 359 } }) })).status).toBe(201);
  });

  for (const bad of [0, -1, 1.5, "1", 3, null]) { // 2 is chart_version 2 (P6 note, 12 Dec 2026)
    it("rejects chart_version " + String(bad) + " (positive integers the server knows only)", async () => {
      expect((await call("POST", "cards", { body: cardBody({ chartVersion: bad }) })).status).toBe(400);
    });
  }

  it("rejects coordinates with more than 1 decimal place or out of range", async () => {
    for (const patch of [{ lat: -31.95 }, { lon: 115.86 }, { lat: 89.6 }, { lat: -90 }, { lon: 180.1 }, { lon: -181 }, { lat: "-32" }]) {
      const res = await call("POST", "cards", { body: cardBody(patch) });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid_place" });
    }
    expect((await call("POST", "cards", { body: cardBody({ lat: 89.5, lon: -180 }) })).status).toBe(201);
  });

  it("rejects coordinate-looking place labels with 2+ decimals, links and over-long labels", async () => {
    for (const placeLabel of ["31.95° S, 115.86° E", "Near -31.95°, 115.86°", "www.example.com", "", "x".repeat(61)]) {
      expect((await call("POST", "cards", { body: cardBody({ placeLabel }) })).status).toBe(400);
    }
    expect((await call("POST", "cards", { body: cardBody({ placeLabel: "Near -32.0°, 115.9°" }) })).status).toBe(201);
  });

  it("checks the hatch date is a real YYYY-MM-DD date, not a timestamp or the future", async () => {
    for (const hatchedOn of ["2026-12-12T05:30:00Z", "2026-02-30", "12/12/2026", "2027-01-05", 20261212]) {
      expect((await call("POST", "cards", { body: cardBody({ hatchedOn }) })).status).toBe(400);
    }
  });

  it("rejects names over 32 characters and blocked names, and normalises multi-line names", async () => {
    expect((await call("POST", "cards", { body: cardBody({ name: "x".repeat(33) }) })).status).toBe(400);
    expect((await call("POST", "cards", { body: cardBody({ name: "   " }) })).status).toBe(400);
    const blocked = await call("POST", "cards", { body: cardBody({ name: "visit www.spam.com" }) });
    expect(blocked.status).toBe(400);
    const text = await blocked.text();
    expect(text).toBe(JSON.stringify({ error: "name_not_allowed" }));
    expect(text).not.toContain("spam");
    const card = await newCard({ name: "  Nyx\n\nthe   Brave\t " });
    expect(raw.prepare("SELECT name FROM shared_cards WHERE id = ?").get(card.cardId).name).toBe("Nyx the Brave");
    expect((await call("POST", "cards", { body: cardBody({ name: "x".repeat(32) }) })).status).toBe(201);
  });

  it("rejects bodies over 2 kB, non-JSON and non-object bodies", async () => {
    expect((await call("POST", "cards", { rawBody: JSON.stringify({ ...cardBody(), pad: "x".repeat(2100) }) })).status).toBe(413);
    expect((await call("POST", "cards", { rawBody: "{not json" })).status).toBe(400);
    expect((await call("POST", "cards", { rawBody: "[]" })).status).toBe(400);
    expect((await call("POST", "cards", { rawBody: JSON.stringify(cardBody()), contentType: "text/plain" })).status).toBe(400);
  });

  it("error responses never echo user input", async () => {
    const res = await call("POST", "cards", { body: cardBody({ born_utc: "SECRET-BIRTH-1990" }) });
    expect(await res.text()).not.toContain("SECRET");
  });
});

describe("tokens and card updates", () => {
  it("stores tokens only as SHA-256 hashes", async () => {
    const card = await newCard();
    const dump = dumpAll(raw);
    expect(dump).not.toContain(card.ownerToken);
    expect(raw.prepare("SELECT owner_token_hash FROM shared_cards").get().owner_token_hash).toBe(await sha256Hex(card.ownerToken));
  });

  it("PUT updates the card for its owner; a wrong or missing token gets 401", async () => {
    const card = await newCard();
    const other = await newCard({ name: "Orla" });
    expect((await call("PUT", "cards/" + card.cardId, { body: cardBody({ name: "Nyx II" }), token: other.ownerToken })).status).toBe(401);
    expect((await call("PUT", "cards/" + card.cardId, { body: cardBody({ name: "Nyx II" }) })).status).toBe(401);
    const res = await call("PUT", "cards/" + card.cardId, { body: cardBody({ name: "Nyx II", chartPositions: { ...POSITIONS, sun: 354 } }), token: card.ownerToken });
    expect(res.status).toBe(200);
    const row = raw.prepare("SELECT name, chart_positions FROM shared_cards WHERE id = ?").get(card.cardId);
    expect(row.name).toBe("Nyx II");
    expect(JSON.parse(row.chart_positions).sun).toBe(354);
    expect((await call("PUT", "cards/" + card.cardId, { body: { ...cardBody(), born: "x" }, token: card.ownerToken })).status).toBe(400);
  });

  it("unknown card ids are 404", async () => {
    const card = await newCard();
    expect((await call("PUT", "cards/" + "a".repeat(32), { body: cardBody(), token: card.ownerToken })).status).toBe(404);
    expect((await call("DELETE", "cards/not-an-id", { token: card.ownerToken })).status).toBe(404);
  });
});

describe("hard delete (section 5.1)", () => {
  it("deletes the row, cascades memberships and removals, and later reads do not return it", async () => {
    const a = await newCard();
    const b = await newCard({ name: "Orla" });
    const c = await newCard({ name: "Pip" });
    const circle = await newCircle(a);
    await join(b, circle.inviteCode);
    await join(c, circle.inviteCode);
    expect((await call("DELETE", "circles/" + circle.circleId + "/members/" + c.cardId, { token: circle.creatorToken })).status).toBe(204);
    expect(count("circle_removals")).toBe(1);
    expect((await call("DELETE", "cards/" + b.cardId, { token: a.ownerToken })).status).toBe(401);
    expect((await call("DELETE", "cards/" + b.cardId, { token: b.ownerToken })).status).toBe(204);
    expect((await call("DELETE", "cards/" + c.cardId, { token: c.ownerToken })).status).toBe(204);
    expect(raw.prepare("SELECT * FROM shared_cards WHERE id IN (?, ?)").all(b.cardId, c.cardId)).toEqual([]);
    expect(raw.prepare("SELECT * FROM circle_members WHERE card_id IN (?, ?)").all(b.cardId, c.cardId)).toEqual([]);
    expect(count("circle_removals")).toBe(0);
    const res = await read(circle.circleId, a);
    expect((await res.json()).cards.map((card) => card.cardId)).toEqual([a.cardId]);
    expect(dumpAll(raw)).not.toContain('"Orla"');
  });

  it("deleting the creator's card hands the circle to the remaining member", async () => {
    const a = await newCard();
    const b = await newCard({ name: "Orla" });
    const circle = await newCircle(a);
    await join(b, circle.inviteCode);
    await call("DELETE", "cards/" + a.cardId, { token: a.ownerToken });
    const body = await (await read(circle.circleId, b)).json();
    expect(body.circle.creatorCardId).toBe(b.cardId);
    expect(body.cards.map((card) => card.name)).toEqual(["Orla"]);
  });
});

describe("delete everything I've shared (section 5.1a)", () => {
  it("removes all of the owner's cards; circles with other members pass to the longest-standing member; sole-member circles are deleted", async () => {
    const mine1 = await newCard();
    const mine2 = await newCard({ name: "Nyx Two" });
    const early = await newCard({ name: "Early" });
    const late = await newCard({ name: "Late" });
    const friendOnly = await newCard({ name: "Solo" });
    const shared = await newCircle(mine1, "Shared");
    const solo = await newCircle(mine2, "Just me");
    const theirs = await newCircle(friendOnly, "Theirs");
    await join(late, shared.inviteCode, new Date("2026-12-12T10:05:00Z"));
    await join(early, shared.inviteCode, new Date("2026-12-12T10:01:00Z"));
    await join(mine2, shared.inviteCode, new Date("2026-12-12T10:00:30Z"));
    await join(mine1, theirs.inviteCode);

    const res = await call("POST", "cards/delete-all", {
      body: { cards: [{ cardId: mine1.cardId, ownerToken: mine1.ownerToken }, { cardId: mine2.cardId, ownerToken: mine2.ownerToken }] },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ cardsDeleted: 2, circlesHandedOver: 1, circlesDeleted: 1 });
    expect(raw.prepare("SELECT id FROM shared_cards WHERE id IN (?, ?)").all(mine1.cardId, mine2.cardId)).toEqual([]);
    const sharedRow = raw.prepare("SELECT * FROM circles WHERE id = ?").get(shared.circleId);
    expect(sharedRow.creator_card_id).toBe(early.cardId);
    expect(raw.prepare("SELECT * FROM circles WHERE id = ?").get(solo.circleId)).toBeUndefined();
    expect(raw.prepare("SELECT creator_card_id FROM circles WHERE id = ?").get(theirs.circleId).creator_card_id).toBe(friendOnly.cardId);
    // The old creator token no longer works; the heir's owner token does.
    expect((await call("POST", "circles/" + shared.circleId + "/rotate-code", { token: shared.creatorToken })).status).toBe(401);
    expect((await call("POST", "circles/" + shared.circleId + "/rotate-code", { token: early.ownerToken, cardId: early.cardId })).status).toBe(200);
    const members = (await (await read(shared.circleId, late)).json()).cards.map((card) => card.name);
    expect(members).toEqual(["Early", "Late"]);
  });

  it("breaks joined_at ties by card id", async () => {
    const mine = await newCard();
    const x = await newCard({ name: "X" });
    const y = await newCard({ name: "Y" });
    const circle = await newCircle(mine);
    const tie = new Date("2026-12-12T11:00:00Z");
    await join(x, circle.inviteCode, tie);
    await join(y, circle.inviteCode, tie);
    await call("POST", "cards/delete-all", { body: { cards: [{ cardId: mine.cardId, ownerToken: mine.ownerToken }] } });
    const expected = [x.cardId, y.cardId].sort()[0];
    expect(raw.prepare("SELECT creator_card_id FROM circles").get().creator_card_id).toBe(expected);
  });

  it("one wrong token deletes nothing; already-deleted cards are skipped; unknown fields rejected", async () => {
    const a = await newCard();
    const b = await newCard({ name: "Orla" });
    const bad = await call("POST", "cards/delete-all", { body: { cards: [{ cardId: a.cardId, ownerToken: a.ownerToken }, { cardId: b.cardId, ownerToken: a.ownerToken }] } });
    expect(bad.status).toBe(401);
    expect(count("shared_cards")).toBe(2);
    const gone = await call("POST", "cards/delete-all", { body: { cards: [{ cardId: a.cardId, ownerToken: a.ownerToken }, { cardId: "b".repeat(32), ownerToken: "c".repeat(64) }] } });
    expect(await gone.json()).toEqual({ cardsDeleted: 1, circlesHandedOver: 0, circlesDeleted: 0 });
    expect((await call("POST", "cards/delete-all", { body: { cards: [{ cardId: b.cardId, ownerToken: b.ownerToken, born: "x" }] } })).status).toBe(400);
    expect((await call("POST", "cards/delete-all", { body: { cards: [] } })).status).toBe(400);
  });
});

describe("circles: create, join, cap, remove, rotate, transfer, leave, delete", () => {
  it("creates a circle with a STAR-XXXX-XXXX code and the creator as first member; codes and tokens are hashed", async () => {
    const a = await newCard();
    const circle = await newCircle(a);
    expect(circle.inviteCode).toMatch(/^STAR-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
    expect(circle.creatorToken).toMatch(/^[0-9a-f]{64}$/);
    const dump = dumpAll(raw);
    expect(dump).not.toContain(circle.inviteCode);
    expect(dump).not.toContain(circle.creatorToken);
    expect(count("circle_members")).toBe(1);
  });

  it("refuses circle names over 40 or with blocked words, and needs the card's owner token", async () => {
    const a = await newCard();
    expect((await call("POST", "circles", { body: { name: "x".repeat(41), cardId: a.cardId }, token: a.ownerToken })).status).toBe(400);
    expect((await call("POST", "circles", { body: { name: "shit club", cardId: a.cardId }, token: a.ownerToken })).status).toBe(400);
    expect((await call("POST", "circles", { body: { name: "Moon Club", cardId: a.cardId }, token: "f".repeat(64) })).status).toBe(401);
    expect((await call("POST", "circles", { body: { name: "Moon Club", cardId: a.cardId, public: true }, token: a.ownerToken })).status).toBe(400);
    expect((await call("POST", "circles", { body: { name: "x".repeat(40), cardId: a.cardId }, token: a.ownerToken })).status).toBe(201);
  });

  it("joins with the code in the body (any spacing or case); a wrong code is 404 without revealing anything", async () => {
    const a = await newCard();
    const b = await newCard({ name: "Orla" });
    const circle = await newCircle(a);
    const sloppy = circle.inviteCode.toLowerCase().replace(/-/g, " ");
    const res = await join(b, sloppy);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ circleId: circle.circleId, name: "Moon Club" });
    expect((await join(b, circle.inviteCode)).status).toBe(200); // already a member: idempotent
    const wrong = await join(b, "STAR-AAAA-AAAA");
    expect(wrong.status).toBe(404);
    expect(await wrong.json()).toEqual({ error: "not_found" });
    expect((await join(b, "nonsense")).status).toBe(404);
  });

  it("caps a circle at 12 companions with 409", async () => {
    expect(MAX_CIRCLE_SIZE).toBe(12);
    const a = await newCard();
    const circle = await newCircle(a);
    for (let i = 1; i < 12; i += 1) expect((await join(await newCard({ name: "Friend " + i }), circle.inviteCode)).status).toBe(200);
    const res = await join(await newCard({ name: "Thirteen" }), circle.inviteCode);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "circle_full" });
  });

  it("creator remove deletes the membership and blocks rejoin with the same code; rotation invalidates the old code and lifts removals", async () => {
    const a = await newCard();
    const b = await newCard({ name: "Orla" });
    const circle = await newCircle(a);
    await join(b, circle.inviteCode);
    expect((await call("DELETE", "circles/" + circle.circleId + "/members/" + b.cardId, { token: b.ownerToken, cardId: a.cardId })).status).toBe(204); // b leaving (own token)
    await join(b, circle.inviteCode);
    // Non-creator, non-owner cannot remove.
    const c = await newCard({ name: "Pip" });
    await join(c, circle.inviteCode);
    expect((await call("DELETE", "circles/" + circle.circleId + "/members/" + b.cardId, { token: c.ownerToken, cardId: c.cardId })).status).toBe(401);
    // Creator removes via creator token, then via creator card's owner token.
    expect((await call("DELETE", "circles/" + circle.circleId + "/members/" + b.cardId, { token: circle.creatorToken })).status).toBe(204);
    expect((await call("DELETE", "circles/" + circle.circleId + "/members/" + c.cardId, { token: a.ownerToken, cardId: a.cardId })).status).toBe(204);
    const again = await join(b, circle.inviteCode);
    expect(again.status).toBe(403);
    expect(await again.json()).toEqual({ error: "removed" });
    expect((await call("GET", "circles/" + circle.circleId + "/cards", { token: b.ownerToken, cardId: b.cardId })).status).toBe(404);

    const rotated = await call("POST", "circles/" + circle.circleId + "/rotate-code", { token: circle.creatorToken });
    expect(rotated.status).toBe(200);
    const { inviteCode } = await rotated.json();
    expect(inviteCode).not.toBe(circle.inviteCode);
    expect((await join(b, circle.inviteCode)).status).toBe(404);
    expect((await join(b, inviteCode)).status).toBe(200);
    expect((await call("POST", "circles/" + circle.circleId + "/rotate-code", { token: b.ownerToken, cardId: b.cardId })).status).toBe(401);
  });

  it("leave removes only the caller's membership and records no removal", async () => {
    const a = await newCard();
    const b = await newCard({ name: "Orla" });
    const c1 = await newCircle(a, "One");
    const c2 = await newCircle(a, "Two");
    await join(b, c1.inviteCode);
    await join(b, c2.inviteCode);
    expect((await call("DELETE", "circles/" + c1.circleId + "/members/" + b.cardId, { token: b.ownerToken })).status).toBe(204);
    expect(raw.prepare("SELECT circle_id FROM circle_members WHERE card_id = ?").all(b.cardId).map((r) => r.circle_id)).toEqual([c2.circleId]);
    expect(count("circle_removals")).toBe(0);
    expect(count("shared_cards")).toBe(2);
    expect((await join(b, c1.inviteCode)).status).toBe(200);
  });

  it("transfer moves the creator role to another member, invalidates the old creator token, and refuses non-members", async () => {
    const a = await newCard();
    const b = await newCard({ name: "Orla" });
    const outsider = await newCard({ name: "Out" });
    const circle = await newCircle(a);
    await join(b, circle.inviteCode);
    const refused = await call("POST", "circles/" + circle.circleId + "/transfer-creator", { body: { cardId: outsider.cardId }, token: circle.creatorToken });
    expect(refused.status).toBe(404);
    expect((await call("POST", "circles/" + circle.circleId + "/transfer-creator", { body: { cardId: b.cardId }, token: b.ownerToken, cardId: b.cardId })).status).toBe(401);
    const res = await call("POST", "circles/" + circle.circleId + "/transfer-creator", { body: { cardId: b.cardId }, token: circle.creatorToken });
    expect(res.status).toBe(200);
    expect((await call("POST", "circles/" + circle.circleId + "/rotate-code", { token: circle.creatorToken })).status).toBe(401);
    expect((await call("POST", "circles/" + circle.circleId + "/rotate-code", { token: a.ownerToken, cardId: a.cardId })).status).toBe(401);
    expect((await call("DELETE", "circles/" + circle.circleId + "/members/" + a.cardId, { token: b.ownerToken, cardId: b.cardId })).status).toBe(204);
    expect((await call("DELETE", "circles/" + circle.circleId, { token: b.ownerToken, cardId: b.cardId })).status).toBe(204);
    expect(count("circles")).toBe(0);
    expect(count("shared_cards")).toBe(3); // deleting a circle never deletes member cards
  });

  it("only the creator can delete a circle", async () => {
    const a = await newCard();
    const b = await newCard({ name: "Orla" });
    const circle = await newCircle(a);
    await join(b, circle.inviteCode);
    expect((await call("DELETE", "circles/" + circle.circleId, { token: b.ownerToken, cardId: b.cardId })).status).toBe(401);
    expect((await call("DELETE", "circles/" + circle.circleId, { token: circle.creatorToken })).status).toBe(204);
    expect(count("circle_members")).toBe(0);
  });
});

describe("friends' view (section 1.2a)", () => {
  it("returns only name, signs, whole-degree positions, birth city, hatch date, chart_version and card id", async () => {
    const a = await newCard();
    const b = await newCard({ name: "Orla", chartPositions: { ...POSITIONS, sun: 0, moon: 359 } });
    const circle = await newCircle(a);
    await join(b, circle.inviteCode);
    const res = await read(circle.circleId, b);
    expect(res.status).toBe(200);
    const text = await res.text();
    const body = JSON.parse(text);
    expect(Object.keys(body).sort()).toEqual(["cards", "circle"]);
    expect(Object.keys(body.circle).sort()).toEqual(["circleId", "creatorCardId", "maxSize", "name", "size"]);
    for (const card of body.cards) {
      expect(Object.keys(card).sort()).toEqual(["birthPlace", "cardId", "chartPositions", "chartVersion", "hatchedOn", "name", "signs"]);
      expect(Object.keys(card.birthPlace).sort()).toEqual(["label", "lat", "lon"]);
      for (const degree of Object.values(card.chartPositions)) expect(Number.isInteger(degree) && degree >= 0 && degree <= 359).toBe(true);
    }
    const orla = body.cards.find((card) => card.name === "Orla");
    expect(orla.signs.sun).toBe("Aries");
    expect(orla.signs.moon).toBe("Pisces");
    expect(orla.signs.ascendant).toBe("Libra");
    expect(text).not.toMatch(/born|birth_?(date|time)|utc|token|hash|created_at|updated_at|last_activity/i);
    for (const secret of [a.ownerToken, b.ownerToken, circle.creatorToken, circle.inviteCode]) expect(text).not.toContain(secret);
    expect(text).not.toContain(await sha256Hex(a.ownerToken));
  });

  it("needs a member card and its owner token; non-members get 404 like a missing circle", async () => {
    const a = await newCard();
    const outsider = await newCard({ name: "Out" });
    const circle = await newCircle(a);
    expect((await call("GET", "circles/" + circle.circleId + "/cards", { token: a.ownerToken })).status).toBe(404);
    expect((await call("GET", "circles/" + circle.circleId + "/cards", { token: outsider.ownerToken, cardId: a.cardId })).status).toBe(401);
    expect((await read(circle.circleId, outsider)).status).toBe(404);
    expect((await read("e".repeat(32), outsider)).status).toBe(404);
  });
});

describe("privacy invariants across a full session", () => {
  it("never stores a birth date, birth time, born_utc, raw IP, user agent or typed precise coordinates", async () => {
    const ip = "198.51.100.77";
    const headersSeen = [];
    const a = await newCard();
    const circle = await newCircle(a);
    for (const leak of [{ born_utc: "1990-03-14T05:30:00Z" }, { born: "1990-03-14" }, { birthTime: "05:30" }, { lat: -31.95 }, { placeLabel: "31.95° S, 115.86° E" }]) {
      const res = await call("POST", "cards", { body: cardBody(leak), ip });
      headersSeen.push(res.status);
    }
    expect(headersSeen.every((status) => status === 400)).toBe(true);
    await call("POST", "circles/join", { body: { code: circle.inviteCode, cardId: a.cardId }, token: a.ownerToken, ip });
    const dump = dumpAll(raw);
    for (const forbidden of ["1990", "05:30", "31.95", "115.86", ip, "198.51.100", "Mozilla"]) expect(dump).not.toContain(forbidden);
    // Rate-limit keys are salted: not a plain SHA-256 of the IP.
    expect(dump).not.toContain(await sha256Hex(ip));
    const keys = raw.prepare("SELECT key_hash FROM rate_counters").all().map((row) => row.key_hash);
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) expect(key).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("Origin check and rate limits (section 4.5)", () => {
  it("allows a missing Origin, the production site and preview deployments; refuses others", async () => {
    expect(originAllowed(null, {})).toBe(true);
    expect(originAllowed("https://starborn-companion.pages.dev", {})).toBe(true);
    expect(originAllowed("https://feat-phase-4a.starborn-companion.pages.dev", {})).toBe(true);
    expect(originAllowed("https://feat-phase-4a.starborn-companion.pages.dev", { ALLOW_PREVIEW_ORIGINS: "false" })).toBe(false);
    expect(originAllowed("https://evil.example", {})).toBe(false);
    expect(originAllowed("https://starborn-companion.pages.dev.evil.example", {})).toBe(false);
    expect(originAllowed("http://localhost:8788", {})).toBe(false);
    expect(originAllowed("http://localhost:8788", { ALLOWED_ORIGINS: "http://localhost:8788" })).toBe(true);
    expect(isAppShellOrigin("https://localhost")).toBe(true);
    expect(originAllowed("https://localhost", {})).toBe(true);
    expect(originAllowed("capacitor://localhost", {})).toBe(true);
    expect(originAllowed("http://localhost", {})).toBe(false);
    expect(originAllowed("https://localhost:5173", {})).toBe(false);
    expect((await call("POST", "cards", { body: cardBody() })).status).toBe(201);
    expect((await call("POST", "cards", { body: cardBody(), origin: "https://starborn-companion.pages.dev" })).status).toBe(201);
    const refused = await call("POST", "cards", { body: cardBody(), origin: "https://evil.example" });
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ error: "origin_not_allowed" });
    expect(refused.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("lets the installed app call the API and answers its preflight", async () => {
    const preflight = await call("OPTIONS", "cards", { origin: "https://localhost" });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("Access-Control-Allow-Origin")).toBe("https://localhost");
    expect(preflight.headers.get("Access-Control-Allow-Headers")).toContain("Authorization");
    expect(preflight.headers.get("Access-Control-Allow-Headers")).toContain("X-Card-Id");
    const created = await call("POST", "cards", { body: cardBody(), origin: "https://localhost" });
    expect(created.status).toBe(201);
    expect(created.headers.get("Access-Control-Allow-Origin")).toBe("https://localhost");
    const website = await call("POST", "cards", { body: cardBody(), origin: "https://starborn-companion.pages.dev" });
    expect(website.status).toBe(201);
    expect(website.headers.get("Access-Control-Allow-Origin")).toBeNull();
    const evil = await call("OPTIONS", "cards", { origin: "https://evil.example" });
    expect(evil.status).toBe(403);
    expect(evil.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("returns 429 after 10 strict requests a minute from one IP, per IP, and resets next window", async () => {
    expect(RATE_LIMITS.strict).toBe(10);
    const ip = "192.0.2.10";
    for (let i = 0; i < 10; i += 1) expect((await call("POST", "circles/join", { body: { code: "STAR-AAAA-AAAA", cardId: "a".repeat(32) }, token: "b".repeat(64), ip })).status).toBe(404);
    const limited = await call("POST", "circles/join", { body: { code: "STAR-AAAA-AAAA", cardId: "a".repeat(32) }, token: "b".repeat(64), ip });
    expect(limited.status).toBe(429);
    expect(await limited.json()).toEqual({ error: "rate_limited" });
    expect((await call("POST", "cards", { body: cardBody(), ip: "192.0.2.11" })).status).toBe(201);
    expect((await call("POST", "cards", { body: cardBody(), ip, now: new Date(NOW.getTime() + 61_000) })).status).toBe(201);
  });

  it("reads are looser (60 a minute)", async () => {
    const a = await newCard();
    const circle = await newCircle(a);
    const ip = "192.0.2.20";
    for (let i = 0; i < 60; i += 1) expect((await call("GET", "circles/" + circle.circleId + "/cards", { token: a.ownerToken, cardId: a.cardId, ip })).status).toBe(200);
    expect((await call("GET", "circles/" + circle.circleId + "/cards", { token: a.ownerToken, cardId: a.cardId, ip })).status).toBe(429);
  });

  it("rotates the IP salt daily, deletes old salts and prunes old counters", async () => {
    await call("GET", "circles/" + "a".repeat(32) + "/cards", { ip: "192.0.2.30" });
    const day1 = raw.prepare("SELECT * FROM rate_salts").all();
    expect(day1.map((row) => row.day)).toEqual(["2026-12-12"]);
    await call("GET", "circles/" + "a".repeat(32) + "/cards", { ip: "192.0.2.30", now: new Date("2026-12-13T10:00:00Z") });
    const day2 = raw.prepare("SELECT * FROM rate_salts").all();
    expect(day2.map((row) => row.day)).toEqual(["2026-12-13"]);
    expect(day2[0].salt).not.toBe(day1[0].salt);
    expect(raw.prepare("SELECT COUNT(*) AS n FROM rate_counters WHERE window_start < ?").get(Math.floor(Date.parse("2026-12-13T09:55:00Z") / 1000)).n).toBe(0);
    const same = await hashedClientKey("192.0.2.30", day1[0].salt);
    expect(same).not.toBe(await hashedClientKey("192.0.2.30", day2[0].salt));
  });

  it("uses a Cloudflare rate limiting binding when one is bound", async () => {
    const seen = [];
    env.RATE_LIMIT_STRICT = { limit: async ({ key }) => (seen.push(key), { success: false }) };
    const res = await call("POST", "cards", { body: cardBody(), ip: "192.0.2.40" });
    expect(res.status).toBe(429);
    expect(seen[0]).toMatch(/^strict:[0-9a-f]{64}$/);
    expect(seen[0]).not.toContain("192.0.2.40");
  });
});

describe("routing and availability", () => {
  it("unknown routes are 404, and no DB binding means 503 so the static site is unaffected", async () => {
    expect((await call("GET", "nope")).status).toBe(404);
    expect((await call("PATCH", "cards/" + "a".repeat(32), { body: cardBody() })).status).toBe(404);
    env = {};
    const res = await call("POST", "cards", { body: cardBody() });
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "unavailable" });
  });

  it("the Pages Function entry point delegates to the API", async () => {
    const request = new Request("https://starborn-companion.pages.dev/api/v1/cards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cardBody()),
    });
    const res = await onRequest({ request, env });
    expect(res.status).toBe(201);
  });
});

describe("scheduled cleanup (section 5.6)", () => {
  it("removes cards and circles inactive for 12 months and keeps active ones", async () => {
    const old = new Date("2025-11-01T00:00:00Z");
    const stale = await (await call("POST", "cards", { body: cardBody({ name: "Old", hatchedOn: "2025-10-01" }), now: old })).json();
    const staleCircle = await (await call("POST", "circles", { body: { name: "Old circle", cardId: stale.cardId }, token: stale.ownerToken, now: old })).json();
    const fresh = await newCard({ name: "Fresh" });
    const freshCircle = await newCircle(fresh);
    const keptOldCard = await (await call("POST", "cards", { body: cardBody({ name: "Kept", hatchedOn: "2025-10-01" }), now: old })).json();
    expect((await join(keptOldCard, freshCircle.inviteCode)).status).toBe(200); // joining counts as activity
    const result = await runCleanup(db, new Date("2026-12-12T00:00:00Z"));
    expect(result).toEqual({ cardsDeleted: 1, circlesDeleted: 1, circlesHandedOver: 0 });
    expect(raw.prepare("SELECT name FROM shared_cards ORDER BY name").all().map((row) => row.name)).toEqual(["Fresh", "Kept"]);
    expect(raw.prepare("SELECT id FROM circles").all().map((row) => row.id)).toEqual([freshCircle.circleId]);
    expect(raw.prepare("SELECT COUNT(*) AS n FROM circle_members WHERE circle_id = ?").get(staleCircle.circleId).n).toBe(0);
  });

  it("a card exactly inside the 12-month window is kept", async () => {
    await call("POST", "cards", { body: cardBody({ hatchedOn: "2025-12-12" }), now: new Date("2025-12-12T00:00:01Z") });
    expect(await runCleanup(db, new Date("2026-12-12T00:00:00Z"))).toEqual({ cardsDeleted: 0, circlesDeleted: 0, circlesHandedOver: 0 });
  });

  it("the cleanup Worker runs on its cron schedule against the bound database", async () => {
    await call("POST", "cards", { body: cardBody({ hatchedOn: "2025-01-01" }), now: new Date("2025-01-01T00:00:00Z") });
    const waits = [];
    await cleanupWorker.scheduled({ scheduledTime: Date.parse("2026-12-12T19:17:00Z") }, { DB: db }, { waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
    expect(count("shared_cards")).toBe(0);
    const toml = readFileSync(path.resolve("workers/cleanup/wrangler.toml"), "utf8");
    expect(toml).toMatch(/crons = \["17 19 \* \* \*"\]/);
    expect(toml).toMatch(/database_name = "starborn-friends"/);
  });
});

describe("crypto helpers", () => {
  it("invite codes use the look-alike-free alphabet and normalise", () => {
    for (const ch of "0O1IL") expect(INVITE_ALPHABET).not.toContain(ch);
    for (let i = 0; i < 50; i += 1) {
      const code = newInviteCode();
      expect(normaliseInviteCode(code)).toBe(code);
    }
    expect(normaliseInviteCode("star abcd efgh")).toBe("STAR-ABCD-EFGH");
    expect(normaliseInviteCode("STAR-0000-0000")).toBeNull();
    expect(normaliseInviteCode(42)).toBeNull();
  });

  it("constant-time compare matches only equal strings", () => {
    expect(constantTimeEqual("abc", "abc")).toBe(true);
    expect(constantTimeEqual("abc", "abd")).toBe(false);
    expect(constantTimeEqual("abc", "abcd")).toBe(false);
  });
});

describe("Cloudflare config (local files only)", () => {
  it("binds starborn-friends as DB with the migrations folder and no secrets", () => {
    const toml = readFileSync(path.resolve("wrangler.toml"), "utf8");
    expect(toml).toMatch(/pages_build_output_dir = "\.\/dist"/);
    expect(toml).toMatch(/binding = "DB"/);
    expect(toml).toMatch(/database_name = "starborn-friends"/);
    expect(toml).toMatch(/migrations_dir = "migrations"/);
    expect(toml).not.toMatch(/token|api_key|secret\s*=|localhost:8788"\s*$/im);
  });
});

// ---------- PR #16 review fixes ----------

const circleRow = (id) => raw.prepare("SELECT * FROM circles WHERE id = ?").get(id);
const creatorCard = (id) => circleRow(id)?.creator_card_id;
const rotate = (circleId, token, cardId) => call("POST", "circles/" + circleId + "/rotate-code", { token, cardId });

/** Creator a leads a circle; late joins at +5 min, early at +1 min. Returns { a, early, late, circle }. */
async function circleWithHeir(at = NOW) {
  const mk = async (name, when) => (await call("POST", "cards", { body: cardBody({ name, hatchedOn: "2025-10-01" }), now: when })).json();
  const a = await mk("Lead", at);
  const circle = await (await call("POST", "circles", { body: { name: "Moon Club", cardId: a.cardId }, token: a.ownerToken, now: at })).json();
  const late = await mk("Late", at);
  const early = await mk("Early", at);
  expect((await join(late, circle.inviteCode, new Date(at.getTime() + 5 * 60_000))).status).toBe(200);
  expect((await join(early, circle.inviteCode, new Date(at.getTime() + 60_000))).status).toBe(200);
  return { a, early, late, circle };
}

async function expectHandedTo(circleId, heir, oldCreatorToken, others = []) {
  expect(creatorCard(circleId)).toBe(heir.cardId);
  expect([401, 403]).toContain((await rotate(circleId, oldCreatorToken)).status);
  expect((await rotate(circleId, heir.ownerToken, heir.cardId)).status).toBe(200);
  for (const other of others) expect([401, 403]).toContain((await rotate(circleId, other.ownerToken, other.cardId)).status);
}

describe("shared creator handover (PR #16 review): no orphaned circles", () => {
  describe("(a) single card delete", () => {
    it("hands to the longest-standing remaining member, rejects the old creator token, authorises the heir", async () => {
      const { a, early, late, circle } = await circleWithHeir();
      expect((await call("DELETE", "cards/" + a.cardId, { token: a.ownerToken })).status).toBe(204);
      await expectHandedTo(circle.circleId, early, circle.creatorToken, [late]);
    });

    it("breaks joined_at ties by card id", async () => {
      const a = await newCard();
      const x = await newCard({ name: "X" });
      const y = await newCard({ name: "Y" });
      const circle = await newCircle(a);
      const tie = new Date(NOW.getTime() + 60_000);
      await join(x, circle.inviteCode, tie);
      await join(y, circle.inviteCode, tie);
      await call("DELETE", "cards/" + a.cardId, { token: a.ownerToken });
      expect(creatorCard(circle.circleId)).toBe([x.cardId, y.cardId].sort()[0]);
    });

    it("deletes the circle when the creator was its only member", async () => {
      const a = await newCard();
      const circle = await newCircle(a);
      await call("DELETE", "cards/" + a.cardId, { token: a.ownerToken });
      expect(circleRow(circle.circleId)).toBeUndefined();
      expect(count("circle_members")).toBe(0);
    });

    it("deleting a non-creator member changes nothing about the creator", async () => {
      const { a, late, circle } = await circleWithHeir();
      await call("DELETE", "cards/" + late.cardId, { token: late.ownerToken });
      expect(creatorCard(circle.circleId)).toBe(a.cardId);
      expect((await rotate(circle.circleId, circle.creatorToken)).status).toBe(200);
    });
  });

  describe("(b) creator leaving their own circle", () => {
    it("hands to the longest-standing remaining member and invalidates the old creator token", async () => {
      const { a, early, late, circle } = await circleWithHeir();
      expect((await call("DELETE", "circles/" + circle.circleId + "/members/" + a.cardId, { token: a.ownerToken })).status).toBe(204);
      expect(raw.prepare("SELECT 1 FROM circle_members WHERE circle_id = ? AND card_id = ?").get(circle.circleId, a.cardId)).toBeUndefined();
      await expectHandedTo(circle.circleId, early, circle.creatorToken, [late, a]);
      // The departed creator's own card cannot act as creator any more.
      expect([401, 403]).toContain((await call("DELETE", "circles/" + circle.circleId, { token: a.ownerToken, cardId: a.cardId })).status);
    });

    it("breaks joined_at ties by card id", async () => {
      const a = await newCard();
      const x = await newCard({ name: "X" });
      const y = await newCard({ name: "Y" });
      const circle = await newCircle(a);
      const tie = new Date(NOW.getTime() + 60_000);
      await join(x, circle.inviteCode, tie);
      await join(y, circle.inviteCode, tie);
      await call("DELETE", "circles/" + circle.circleId + "/members/" + a.cardId, { token: a.ownerToken });
      expect(creatorCard(circle.circleId)).toBe([x.cardId, y.cardId].sort()[0]);
    });

    it("deletes the circle when the creator leaves as its only member", async () => {
      const a = await newCard();
      const circle = await newCircle(a);
      expect((await call("DELETE", "circles/" + circle.circleId + "/members/" + a.cardId, { token: a.ownerToken })).status).toBe(204);
      expect(circleRow(circle.circleId)).toBeUndefined();
      expect(count("shared_cards")).toBe(1);
    });

    it("a non-creator member leaving does not change the creator", async () => {
      const { a, early, circle } = await circleWithHeir();
      await call("DELETE", "circles/" + circle.circleId + "/members/" + early.cardId, { token: early.ownerToken });
      expect(creatorCard(circle.circleId)).toBe(a.cardId);
    });
  });

  describe("(c) 12-month cleanup", () => {
    const OLD = new Date("2025-11-01T00:00:00Z");
    const RUN = new Date("2026-12-12T00:00:00Z");

    it("an inactive creator card hands the circle to the longest-standing active member", async () => {
      const { a, early, late, circle } = await circleWithHeir(OLD);
      // Keep the circle and both members active by reading it now.
      expect((await call("GET", "circles/" + circle.circleId + "/cards", { token: early.ownerToken, cardId: early.cardId })).status).toBe(200);
      raw.prepare("UPDATE shared_cards SET last_activity_at = ? WHERE id IN (?, ?)").run(NOW.toISOString(), early.cardId, late.cardId);
      raw.prepare("UPDATE shared_cards SET last_activity_at = ? WHERE id = ?").run(OLD.toISOString(), a.cardId);
      const result = await runCleanup(db, RUN);
      expect(result.cardsDeleted).toBe(1);
      expect(result.circlesHandedOver).toBe(1);
      await expectHandedTo(circle.circleId, early, circle.creatorToken, [late]);
    });

    it("breaks joined_at ties by card id", async () => {
      const { a, early, late, circle } = await circleWithHeir(OLD);
      raw.prepare("UPDATE circle_members SET joined_at = ? WHERE card_id IN (?, ?)").run("2025-11-02T00:00:00.000Z", early.cardId, late.cardId);
      raw.prepare("UPDATE shared_cards SET last_activity_at = ? WHERE id IN (?, ?)").run(NOW.toISOString(), early.cardId, late.cardId);
      raw.prepare("UPDATE circles SET last_activity_at = ?").run(NOW.toISOString());
      await runCleanup(db, RUN);
      expect(creatorCard(circle.circleId)).toBe([early.cardId, late.cardId].sort()[0]);
      expect([401, 403]).toContain((await rotate(circle.circleId, circle.creatorToken)).status);
    });

    it("deletes the circle when its only member (the creator) is inactive", async () => {
      const a = await (await call("POST", "cards", { body: cardBody({ hatchedOn: "2025-10-01" }), now: OLD })).json();
      const circle = await (await call("POST", "circles", { body: { name: "Alone", cardId: a.cardId }, token: a.ownerToken, now: OLD })).json();
      await runCleanup(db, RUN);
      expect(circleRow(circle.circleId)).toBeUndefined();
    });
  });

  describe("(d) delete everything I've shared", () => {
    it("hands to the longest-standing remaining member who is not also being deleted", async () => {
      const { a, early, late, circle } = await circleWithHeir();
      const mine2 = await newCard({ name: "Mine Two" });
      await join(mine2, circle.inviteCode, new Date(NOW.getTime() + 30_000)); // earlier than early, but also deleted
      const res = await call("POST", "cards/delete-all", {
        body: { cards: [{ cardId: a.cardId, ownerToken: a.ownerToken }, { cardId: mine2.cardId, ownerToken: mine2.ownerToken }] },
      });
      expect(await res.json()).toEqual({ cardsDeleted: 2, circlesHandedOver: 1, circlesDeleted: 0 });
      await expectHandedTo(circle.circleId, early, circle.creatorToken, [late]);
    });

    it("breaks joined_at ties by card id, and deletes the circle when no members remain", async () => {
      const a = await newCard();
      const x = await newCard({ name: "X" });
      const y = await newCard({ name: "Y" });
      const circle = await newCircle(a);
      const tie = new Date(NOW.getTime() + 60_000);
      await join(x, circle.inviteCode, tie);
      await join(y, circle.inviteCode, tie);
      await call("POST", "cards/delete-all", { body: { cards: [{ cardId: a.cardId, ownerToken: a.ownerToken }] } });
      const heirId = [x.cardId, y.cardId].sort()[0];
      expect(creatorCard(circle.circleId)).toBe(heirId);
      expect([401, 403]).toContain((await rotate(circle.circleId, circle.creatorToken)).status);
      const heir = heirId === x.cardId ? x : y;
      expect((await rotate(circle.circleId, heir.ownerToken, heir.cardId)).status).toBe(200);

      const solo = await newCard({ name: "Solo" });
      const soloCircle = await newCircle(solo);
      const res = await call("POST", "cards/delete-all", { body: { cards: [{ cardId: solo.cardId, ownerToken: solo.ownerToken }] } });
      expect((await res.json()).circlesDeleted).toBe(1);
      expect(circleRow(soloCircle.circleId)).toBeUndefined();
    });
  });

  it("all four paths go through the one shared handover helper", async () => {
    const { readFileSync } = await import("node:fs");
    for (const file of ["server/api.ts", "server/cleanup.ts"]) {
      const source = readFileSync(file, "utf8");
      expect(source).toMatch(/planCreatorHandover\(/);
      expect(source).not.toMatch(/SET creator_card_id = NULL/);
    }
  });
});

describe("RATE_LIMIT_PEPPER is required (PR #16 review)", () => {
  for (const pepper of [undefined, "", "   "]) {
    it("refuses to run with RATE_LIMIT_PEPPER = " + JSON.stringify(pepper), async () => {
      env = { DB: db, RATE_LIMIT_PEPPER: pepper };
      const errors = [];
      const original = console.error;
      console.error = (...args) => errors.push(args.join(" "));
      try {
        const res = await call("POST", "cards", { body: cardBody() });
        expect(res.status).toBe(503);
        expect(await res.json()).toEqual({ error: "rate_limit_pepper_missing" });
      } finally {
        console.error = original;
      }
      expect(errors.join("\n")).toMatch(/RATE_LIMIT_PEPPER is missing or empty/);
      expect(count("shared_cards")).toBe(0);
      expect(count("rate_counters")).toBe(0);
      expect(count("rate_salts")).toBe(0);
    });
  }

  it("the rate limiter itself throws without a pepper", async () => {
    const { allowRequest } = await import("../server/rateLimit");
    await expect(allowRequest({ DB: db }, db, "192.0.2.1", "read", NOW)).rejects.toThrow(/RATE_LIMIT_PEPPER is missing or empty/);
  });

  it("the hash depends on the pepper", async () => {
    const { hashedClientKey } = await import("../server/rateLimit");
    expect(await hashedClientKey("192.0.2.1", "salt", "pepper-a")).not.toBe(await hashedClientKey("192.0.2.1", "salt", "pepper-b"));
  });
});

describe("12-month cleanup at scale (D1 caps a query at 100 bound parameters)", () => {
  const OLD = "2025-11-01T00:00:00.000Z";
  const RUN = new Date("2026-12-12T00:00:00Z");
  const insertCard = (id, name, at) =>
    raw.prepare("INSERT INTO shared_cards (id, owner_token_hash, name, chart_positions, chart_version, place_label, lat, lon, hatched_on, created_at, updated_at, last_activity_at) VALUES (?, ?, ?, '{}', 1, 'Perth, Australia', -32, 115.9, '2025-10-01', ?, ?, ?)").run(id, "h".repeat(64), name, at, at, at);
  const hex = (prefix, n) => prefix + String(n).padStart(32 - prefix.length, "0");

  it("handles 150 inactive cards in one run: hands over circles, deletes empty ones, keeps active data, never exceeds 100 bound parameters", async () => {
    resetMaxBoundParamsSeen();
    const active = new Date(RUN.getTime() - 86_400_000).toISOString();
    // 100 inactive creators each lead a circle that also has an active heir (handover).
    // 30 inactive creators lead a circle with nobody else (deleted). 20 inactive cards just sit in an active circle.
    for (let i = 0; i < 100; i += 1) {
      insertCard(hex("a", i), "Inactive Lead " + i, OLD);
      insertCard(hex("b", i), "Heir " + i, active);
      raw.prepare("INSERT INTO circles (id, name, invite_code_hash, creator_token_hash, creator_card_id, created_at, last_activity_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(hex("c", i), "Circle " + i, "code" + i, "t".repeat(64), hex("a", i), OLD, active);
      raw.prepare("INSERT INTO circle_members (circle_id, card_id, joined_at) VALUES (?, ?, ?)").run(hex("c", i), hex("a", i), OLD);
      raw.prepare("INSERT INTO circle_members (circle_id, card_id, joined_at) VALUES (?, ?, ?)").run(hex("c", i), hex("b", i), "2025-12-01T00:00:00.000Z");
    }
    for (let i = 0; i < 30; i += 1) {
      insertCard(hex("d", i), "Lonely Lead " + i, OLD);
      raw.prepare("INSERT INTO circles (id, name, invite_code_hash, creator_token_hash, creator_card_id, created_at, last_activity_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(hex("e", i), "Solo " + i, "solo" + i, "t".repeat(64), hex("d", i), OLD, active);
      raw.prepare("INSERT INTO circle_members (circle_id, card_id, joined_at) VALUES (?, ?, ?)").run(hex("e", i), hex("d", i), OLD);
    }
    insertCard(hex("f", 0), "Active Lead", active);
    raw.prepare("INSERT INTO circles (id, name, invite_code_hash, creator_token_hash, creator_card_id, created_at, last_activity_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(hex("9", 0), "Active circle", "activecode", "t".repeat(64), hex("f", 0), OLD, active);
    raw.prepare("INSERT INTO circle_members (circle_id, card_id, joined_at) VALUES (?, ?, ?)").run(hex("9", 0), hex("f", 0), OLD);
    for (let i = 0; i < 20; i += 1) {
      insertCard(hex("1", i), "Inactive Member " + i, OLD);
      raw.prepare("INSERT INTO circle_members (circle_id, card_id, joined_at) VALUES (?, ?, ?)").run(hex("9", 0), hex("1", i), "2025-11-02T00:00:00.000Z");
    }
    raw.prepare("INSERT INTO circle_removals (circle_id, card_id, removed_at) VALUES (?, ?, ?)").run(hex("9", 0), hex("1", 0), OLD);
    expect(count("shared_cards")).toBe(251);

    let queries = 0;
    // Count round trips to D1 (each first/all/run or batch), which is what Worker subrequest limits count.
    const wrap = (stmt) => ({
      bind: (...values) => wrap(stmt.bind(...values)),
      stmt,
      exec: () => stmt.exec(),
      first: () => (queries += 1, stmt.first()),
      all: () => (queries += 1, stmt.all()),
      run: () => (queries += 1, stmt.run()),
    });
    const counting = { prepare: (sql) => wrap(db.prepare(sql)), batch: (list) => (queries += 1, db.batch(list.map((s) => s.stmt ?? s))) };
    const result = await runCleanup(counting, RUN);

    expect(result).toEqual({ cardsDeleted: 150, circlesDeleted: 30, circlesHandedOver: 100 });
    expect(maxBoundParamsSeen()).toBeLessThanOrEqual(MAX_D1_PARAMS);
    expect(maxBoundParamsSeen()).toBeLessThanOrEqual(90);
    expect(queries).toBeLessThan(15); // chunked, not one query per card or circle
    expect(count("shared_cards")).toBe(101);
    expect(raw.prepare("SELECT COUNT(*) AS n FROM shared_cards WHERE last_activity_at = ?").get(OLD).n).toBe(0);
    expect(count("circles")).toBe(101);
    expect(raw.prepare("SELECT COUNT(*) AS n FROM circles WHERE id LIKE 'e%'").get().n).toBe(0);
    for (let i = 0; i < 100; i += 1) expect(raw.prepare("SELECT creator_card_id FROM circles WHERE id = ?").get(hex("c", i)).creator_card_id).toBe(hex("b", i));
    expect(raw.prepare("SELECT creator_card_id FROM circles WHERE id = ?").get(hex("9", 0)).creator_card_id).toBe(hex("f", 0));
    expect(raw.prepare("SELECT COUNT(*) AS n FROM circle_members WHERE circle_id = ?").get(hex("9", 0)).n).toBe(1);
    expect(count("circle_removals")).toBe(0);
    // A second run is a no-op.
    expect(await runCleanup(db, RUN)).toEqual({ cardsDeleted: 0, circlesDeleted: 0, circlesHandedOver: 0 });
  });

  it("the test D1 mock really rejects more than 100 bound parameters", () => {
    expect(() => db.prepare("SELECT 1").bind(...Array.from({ length: 101 }, (_, i) => i))).toThrow(/too many SQL variables/);
  });

  it("reports circlesDeleted from the handover plan, not from batch row counts", async () => {
    const a = await (await call("POST", "cards", { body: cardBody({ hatchedOn: "2025-10-01" }), now: new Date(OLD) })).json();
    await call("POST", "circles", { body: { name: "Alone", cardId: a.cardId }, token: a.ownerToken, now: new Date(OLD) });
    const b = await (await call("POST", "cards", { body: cardBody({ name: "B", hatchedOn: "2025-10-01" }), now: new Date(OLD) })).json();
    await call("POST", "circles", { body: { name: "Alone 2", cardId: b.cardId }, token: b.ownerToken, now: new Date(OLD) });
    expect(await runCleanup(db, RUN)).toEqual({ cardsDeleted: 2, circlesDeleted: 2, circlesHandedOver: 0 });
  });

  it("delete-all with 50 cards stays under the parameter cap too", async () => {
    resetMaxBoundParamsSeen();
    const cards = [];
    for (let i = 0; i < 50; i += 1) cards.push(await newCard({ name: "Card " + i }));
    const keeper = await newCard({ name: "Keeper" });
    const circle = await newCircle(cards[0]);
    await join(keeper, circle.inviteCode);
    const res = await call("POST", "cards/delete-all", { body: { cards: cards.map((c) => ({ cardId: c.cardId, ownerToken: c.ownerToken })) } });
    expect(await res.json()).toEqual({ cardsDeleted: 50, circlesHandedOver: 1, circlesDeleted: 0 });
    expect(maxBoundParamsSeen()).toBeLessThanOrEqual(90);
    expect(creatorCard(circle.circleId)).toBe(keeper.cardId);
  });
});
