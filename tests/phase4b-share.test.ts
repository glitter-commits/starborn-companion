// @ts-nocheck
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { handleApi } from "../server/api";
import { castChart } from "../src/chart";
import { cityLabel, CITIES } from "../src/places";
import { ShareApi, ShareApiError } from "../src/share/api";
import { CHART_VERSION, isWholeDegree } from "../src/share/chartCard";
import { distanceKm, nearestCity, roundPlace } from "../src/share/roundPlace";
import { bigThreeSigns, buildShareCard, describePositions, longDate, natalFromPositions } from "../src/share/shareCard";
import { allShareCopy, COPY, errorText, PRIVACY_SENTENCE } from "../src/share/shareCopy";
import { friendGossip, ShareService } from "../src/share/shareService";
import { emptyShareSave, needsMaintenance, parseShareSave, SHARE_KEY } from "../src/share/shareStore";
import { parseRecoveryCode, recoveryCode } from "../src/share/recovery";
import { createTestD1, dumpAll } from "./helpers/d1";

const BANNED = /miss you|missed you|\bsad\b|come back|don't leave|do not leave|\bstreak\b|\bdecay\b|abandoned|\blonely\b|\bugly\b|\bfat\b|\bskinny\b|\bstupid\b|\bhate\b|\bworthless\b|\bpathetic\b|you were gone|while you were away/i;
const PHONE_BANNED = /\bmissed\b|\bmiss\b|\bunread\b|\boverdue\b|waiting for you|\bwaiting\b|you haven't|you have not|\bbehind\b|catch up|\bignored\b|neglect/i;
const NOW = new Date("2026-12-12T10:00:00Z");

function memoryStore() {
  const map = new Map();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
}

function companion(overrides = {}) {
  return {
    id: "local-" + Math.random().toString(36).slice(2),
    name: "Nyx",
    born: "1990-03-14T05:37:00.000Z",
    place: { label: "31.95° S, 115.86° E", lat: -31.9512, lon: 115.8634, tz: "Australia/Perth" },
    hatchedAt: "2026-12-12T02:00:00.000Z",
    lastSeen: "2026-12-12T02:00:00.000Z",
    cheeredDates: ["2026-12-11"],
    ...overrides,
  };
}

/** The live 4A server in-process, with a request log of every upload body. */
function liveServer() {
  const { d1, raw } = createTestD1();
  const env = { DB: d1, RATE_LIMIT_PEPPER: "test-pepper-not-a-secret" };
  const log = [];
  let ip = 0;
  let offline = false;
  const fetchImpl = async (input, init = {}) => {
    if (offline) throw new TypeError("Failed to fetch");
    log.push({ url: input, method: init.method, headers: init.headers, body: init.body ?? null });
    const headers = { ...(init.headers ?? {}), "CF-Connecting-IP": "203.0.113." + (ip++ % 250) };
    return handleApi(new Request("https://starborn-companion.pages.dev" + input, { method: init.method, headers, body: init.body }), env, NOW);
  };
  return { raw, log, fetchImpl, setOffline: (v) => (offline = v) };
}

describe("roundPlace (section 3.2, P1)", () => {
  it("keeps a city chosen from the list, with its centroid rounded to 1 decimal", () => {
    const perth = CITIES.find((c) => c.city === "Perth");
    expect(roundPlace({ label: cityLabel(perth), lat: perth.lat, lon: perth.lon })).toEqual({ label: "Perth, Australia", lat: -32, lon: 115.9 });
  });

  it("maps typed coordinates to the nearest city within 75 km, never the typed label or precision", () => {
    const shared = roundPlace({ label: "31.95° S, 115.86° E", lat: -31.6, lon: 115.7 });
    expect(shared.label).toBe("Perth, Australia");
    expect(shared).toEqual({ label: "Perth, Australia", lat: -32, lon: 115.9 });
  });

  it("falls back to a 0.1° grid labelled from the rounded values when no city is within 75 km", () => {
    const shared = roundPlace({ label: "25.35° S, 131.04° E", lat: -25.3456, lon: 131.0367 });
    expect(nearestCity(-25.3456, 131.0367)).toBeNull();
    expect(shared).toEqual({ label: "Near -25.3°, 131.0°", lat: -25.3, lon: 131 });
    expect(shared.label).not.toMatch(/\d[.,]\d{2,}/);
  });

  it("never returns more than 1 decimal, and stays in range", () => {
    for (const [lat, lon] of [[89.97, 179.99], [-89.99, -180], [0.04, -0.04], [12.3456, 200.11], [-60.55, -45.55]]) {
      const shared = roundPlace({ label: "typed", lat, lon });
      expect(Math.round(shared.lat * 10)).toBeCloseTo(shared.lat * 10, 6);
      expect(Math.round(shared.lon * 10)).toBeCloseTo(shared.lon * 10, 6);
      expect(shared.lat).toBeGreaterThanOrEqual(-89.5);
      expect(shared.lat).toBeLessThanOrEqual(89.5);
      expect(shared.lon).toBeGreaterThanOrEqual(-180);
      expect(shared.lon).toBeLessThanOrEqual(180);
      expect(Object.is(shared.lat, -0) || Object.is(shared.lon, -0)).toBe(false);
      expect(shared.label).not.toMatch(/\d[.,]\d{2,}/);
    }
  });

  it("uses great-circle distance (75 km cut-off)", () => {
    expect(distanceKm(-31.95, 115.86, -31.95, 115.86)).toBe(0);
    expect(Math.round(distanceKm(0, 0, 0, 1))).toBe(111);
  });
});

describe("buildShareCard: the zero-leak upload payload (P6)", () => {
  it("has exactly the seven allowed fields, whole-degree positions 0..359 and chart_version 2", () => {
    const built = buildShareCard(companion());
    expect(built.ok).toBe(true);
    const body = built.body;
    expect(Object.keys(body)).toEqual(["name", "chartPositions", "chartVersion", "placeLabel", "lat", "lon", "hatchedOn"]);
    expect(body.chartVersion).toBe(2);
    expect(CHART_VERSION).toBe(2);
    expect(Object.keys(body.chartPositions)).toEqual(["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "ascendant", "midheaven"]);
    for (const value of Object.values(body.chartPositions)) expect(isWholeDegree(value)).toBe(true);
    expect(body.hatchedOn).toBe("2026-12-12");
    expect(body.placeLabel).toBe("Perth, Australia");
  });

  it("never contains born, born_utc, a birth date or time, time zone, typed coordinates, diary, notes or the local id", () => {
    const c = companion();
    const json = JSON.stringify(buildShareCard(c).body);
    for (const forbidden of ["born", "born_utc", "1990", "05:37", "03-14", "Australia/Perth", "tz", "31.95", "115.86", "-31.9512", "115.8634", "diary", "notes", "cheered", "lastSeen", "hatchedAt", c.id, "T02:00"]) {
      expect(json).not.toContain(forbidden);
    }
  });

  it("casts the shared Rising and Midheaven from the rounded place, Sun to Saturn from the exact moment", () => {
    const c = companion();
    const body = buildShareCard(c).body;
    const rounded = castChart(new Date(c.born), body.lat, body.lon);
    expect(body.chartPositions.ascendant).toBe(Math.floor((Math.round(rounded.ascendant) % 360) / 30) * 30);
    expect(body.chartPositions.midheaven).toBe(Math.floor((Math.round(rounded.midheaven) % 360) / 30) * 30);
    expect(body.chartPositions.sun).toBe(Math.round(rounded.planets.Sun.lon) % 360);
  });

  it("refuses names the word filter blocks, before any request", () => {
    expect(buildShareCard(companion({ name: "shit" }))).toEqual({ ok: false, reason: "name_not_allowed" });
  });

  it("describes the same card the preview shows", () => {
    const body = buildShareCard(companion()).body;
    const text = describePositions(body.chartPositions);
    expect(text.startsWith("Sun Pisces ")).toBe(true);
    expect(text).toMatch(/Rising \w+ · Midheaven \w+$/);
    expect(text).not.toMatch(/Rising \w+ \d+°|Midheaven \w+ \d+°/);
    expect(bigThreeSigns(body.chartPositions)).toMatch(/^Sun Pisces · Moon \w+ · Rising \w+ · Midheaven \w+$/);
    expect(longDate("2026-12-12")).toBe("12 December 2026");
  });
});

describe("starborn.share.v1 and the recovery code", () => {
  it("falls back to an empty save on broken values and drops invalid entries", () => {
    expect(parseShareSave("{not json")).toEqual(emptyShareSave());
    expect(parseShareSave(JSON.stringify({ version: 2 }))).toEqual(emptyShareSave());
    const save = parseShareSave(JSON.stringify({ version: 1, cards: { a: { cardId: "x", ownerToken: "y", shared: true, chartVersion: 1, circles: [] } }, blocked: ["nope", "a".repeat(32)] }));
    expect(save.cards).toEqual({});
    expect(save.blocked).toEqual(["a".repeat(32)]);
  });

  it("recovery codes round-trip and reject anything else", () => {
    const entry = { cardId: "a".repeat(32), ownerToken: "b".repeat(64) };
    const code = recoveryCode(entry);
    expect(code.startsWith("SBR1-")).toBe(true);
    expect(parseRecoveryCode("  " + code.toUpperCase() + " ")).toEqual(entry);
    expect(parseRecoveryCode("SBR1-zz")).toBeNull();
    expect(parseRecoveryCode(code.slice(0, -1))).toBeNull();
  });

  it("only pending deletes or out-of-date shared cards need work on app open", () => {
    const save = emptyShareSave();
    expect(needsMaintenance(save, 1)).toBe(false);
    save.cards.x = { cardId: "a".repeat(32), ownerToken: "b".repeat(64), shared: true, chartVersion: 1, circles: [] };
    expect(needsMaintenance(save, 1)).toBe(false);
    expect(needsMaintenance(save, 2)).toBe(true);
    save.cards.x.shared = false;
    expect(needsMaintenance(save, 2)).toBe(false);
    save.cards.x.pendingDelete = true;
    expect(needsMaintenance(save, 1)).toBe(true);
  });
});

describe("ShareService against the live 4A server (in-process)", () => {
  let server;
  let store;
  let svc;
  const make = () => new ShareService(new ShareApi(server.fetchImpl), store);
  beforeEach(() => {
    server = liveServer();
    store = memoryStore();
    svc = make();
  });

  it("makes no request until a companion is shared, and starts with sharing off", () => {
    const c = companion();
    expect(svc.isShared(c.id)).toBe(false);
    expect(server.log).toEqual([]);
    expect(store.map.has(SHARE_KEY)).toBe(false);
  });

  it("shares: the upload body is the preview card exactly, and the server stores no birth data", async () => {
    const c = companion();
    const result = await svc.share(c);
    expect(result.ok).toBe(true);
    expect(server.log).toHaveLength(1);
    const sent = JSON.parse(server.log[0].body);
    // The preview card exactly, plus the gallery tickbox from the same dialog (unticked unless the player ticks it).
    expect(sent).toEqual({ ...buildShareCard(c).body, showcase: false });
    expect(server.log[0].url).toBe("/api/v1/cards");
    const dump = dumpAll(server.raw);
    for (const forbidden of ["1990", "05:37", "born", "31.95", "115.86", "Australia/Perth", c.id]) expect(dump).not.toContain(forbidden);
    const saved = JSON.parse(store.map.get(SHARE_KEY));
    expect(saved.cards[c.id].shared).toBe(true);
    expect(saved.cards[c.id].chartVersion).toBe(2);
    expect(saved.cards[c.id].ownerToken).toMatch(/^[0-9a-f]{64}$/);
  });

  it("circles: create, join, read (friends' view), 12-member cap, leave", async () => {
    const owner = companion({ name: "Nyx" });
    await svc.share(owner);
    const created = await svc.createCircle(owner.id, "Moon Club");
    expect(created.ok).toBe(true);
    expect(created.value.inviteCode).toMatch(/^STAR-/);
    const friendStore = memoryStore();
    const friendSvc = new ShareService(new ShareApi(server.fetchImpl), friendStore);
    const friend = companion({ name: "Orla", born: "1992-07-01T10:00:00.000Z", place: { label: "Melbourne, Australia", lat: -37.8136, lon: 144.9631, tz: "Australia/Melbourne" } });
    expect((await friendSvc.joinCircle(friend.id, created.value.inviteCode)).code).toBe("not_shared");
    await friendSvc.share(friend);
    const joined = await friendSvc.joinCircle(friend.id, created.value.inviteCode.toLowerCase());
    expect(joined.ok).toBe(true);
    const view = await svc.readCircle(owner.id, created.value.circleId);
    expect(view.ok).toBe(true);
    expect(view.value.cards.map((c) => c.name).sort()).toEqual(["Nyx", "Orla"]);
    const orla = view.value.cards.find((c) => c.name === "Orla");
    expect(orla.birthPlace).toEqual({ label: "Melbourne, Australia", lat: -37.8, lon: 145 });
    expect(JSON.stringify(view.value)).not.toMatch(/1992|10:00|born/);
    for (let i = 0; i < 10; i += 1) {
      const s = new ShareService(new ShareApi(server.fetchImpl), memoryStore());
      const c = companion({ name: "Friend " + i });
      await s.share(c);
      expect((await s.joinCircle(c.id, created.value.inviteCode)).ok).toBe(true);
    }
    const s13 = new ShareService(new ShareApi(server.fetchImpl), memoryStore());
    const c13 = companion({ name: "Thirteen" });
    await s13.share(c13);
    const full = await s13.joinCircle(c13.id, created.value.inviteCode);
    expect(full).toEqual({ ok: false, code: "circle_full" });
    expect(errorText(full.code)).toBe("That circle already has 12 companions, the most a circle can hold.");
    expect((await friendSvc.leaveCircle(friend.id, created.value.circleId)).ok).toBe(true);
    expect(friendSvc.entry(friend.id).circles).toEqual([]);
  });

  it("remove member asks to rotate; rotating invalidates the old code so the removed card cannot rejoin", async () => {
    const owner = companion();
    await svc.share(owner);
    const { value: circle } = await svc.createCircle(owner.id, "Moon Club");
    const otherSvc = new ShareService(new ShareApi(server.fetchImpl), memoryStore());
    const other = companion({ name: "Orla" });
    await otherSvc.share(other);
    await otherSvc.joinCircle(other.id, circle.inviteCode);
    const removed = await svc.removeMember(owner.id, circle.circleId, otherSvc.entry(other.id).cardId);
    expect(removed).toEqual({ ok: true, value: { promptRotate: true } });
    // A removed person could make a new card and rejoin with the old code...
    const sneakySvc = new ShareService(new ShareApi(server.fetchImpl), memoryStore());
    const sneaky = companion({ name: "Orla Again" });
    await sneakySvc.share(sneaky);
    expect((await sneakySvc.joinCircle(sneaky.id, circle.inviteCode)).ok).toBe(true);
    await svc.removeMember(owner.id, circle.circleId, sneakySvc.entry(sneaky.id).cardId);
    // ...until the creator rotates the code.
    const rotated = await svc.rotateCode(owner.id, circle.circleId);
    expect(rotated.ok).toBe(true);
    expect(svc.latestCode(circle.circleId)).toBe(rotated.value.inviteCode);
    const fresh = companion({ name: "Third Try" });
    const freshSvc = new ShareService(new ShareApi(server.fetchImpl), memoryStore());
    await freshSvc.share(fresh);
    expect(await freshSvc.joinCircle(fresh.id, circle.inviteCode)).toEqual({ ok: false, code: "not_found" });
    expect(COPY.removedRotate).toMatch(/new card/);
    expect(COPY.removedRotate).toMatch(/old invite code/);
  });

  it("hand over: the new creator can act with its own card; this device loses creator rights", async () => {
    const owner = companion();
    await svc.share(owner);
    const { value: circle } = await svc.createCircle(owner.id, "Moon Club");
    const heirSvc = new ShareService(new ShareApi(server.fetchImpl), memoryStore());
    const heir = companion({ name: "Heir" });
    await heirSvc.share(heir);
    await heirSvc.joinCircle(heir.id, circle.inviteCode);
    expect((await svc.transferCreator(owner.id, circle.circleId, heirSvc.entry(heir.id).cardId)).ok).toBe(true);
    expect(svc.save.createdCircles[circle.circleId]).toBeUndefined();
    expect((await svc.rotateCode(owner.id, circle.circleId)).code).toBe("bad_token");
    expect((await heirSvc.rotateCode(heir.id, circle.circleId)).ok).toBe(true);
  });

  it("block hides a card locally with no request, and unblock brings it back", async () => {
    const owner = companion();
    await svc.share(owner);
    const { value: circle } = await svc.createCircle(owner.id, "Moon Club");
    const otherSvc = new ShareService(new ShareApi(server.fetchImpl), memoryStore());
    const other = companion({ name: "Orla" });
    await otherSvc.share(other);
    await otherSvc.joinCircle(other.id, circle.inviteCode);
    const before = server.log.length;
    svc.block(otherSvc.entry(other.id).cardId);
    expect(server.log.length).toBe(before);
    expect((await svc.readCircle(owner.id, circle.circleId)).value.cards.map((c) => c.name)).toEqual(["Nyx"]);
    const reloaded = make();
    expect(reloaded.save.blocked).toEqual([otherSvc.entry(other.id).cardId]);
    svc.unblock(otherSvc.entry(other.id).cardId);
    expect((await svc.readCircle(owner.id, circle.circleId)).value.cards).toHaveLength(2);
  });

  it("stop sharing: delete really deletes; keep leaves it; offline queues and retries on next open", async () => {
    const a = companion();
    const b = companion({ name: "Orla" });
    await svc.share(a);
    await svc.share(b);
    expect((await svc.stop(a.id, "delete")).value).toBe("deleted");
    expect(Number(server.raw.prepare("SELECT COUNT(*) AS n FROM shared_cards").get().n)).toBe(1);
    expect(svc.save.cards[a.id]).toBeUndefined();
    expect((await svc.stop(b.id, "keep")).value).toBe("kept");
    expect(svc.isShared(b.id)).toBe(false);
    server.setOffline(true);
    expect((await svc.deleteCard(b.id)).value).toBe("queued");
    expect(svc.save.cards[b.id].pendingDelete).toBe(true);
    expect(needsMaintenance(make().save, CHART_VERSION)).toBe(true);
    server.setOffline(false);
    const next = make();
    await next.maintain([a, b]);
    expect(next.save.cards[b.id]).toBeUndefined();
    expect(Number(server.raw.prepare("SELECT COUNT(*) AS n FROM shared_cards").get().n)).toBe(0);
  });

  it("delete everything: all cards gone on the server, local state cleared, blocked list kept, circles handed over", async () => {
    const a = companion();
    const b = companion({ name: "Second" });
    await svc.share(a);
    await svc.share(b);
    const { value: circle } = await svc.createCircle(a.id, "Moon Club");
    const friendSvc = new ShareService(new ShareApi(server.fetchImpl), memoryStore());
    const friend = companion({ name: "Orla" });
    await friendSvc.share(friend);
    await friendSvc.joinCircle(friend.id, circle.inviteCode);
    svc.block("c".repeat(32));
    expect((await svc.deleteEverything()).value).toBe("deleted");
    expect(svc.save.cards).toEqual({});
    expect(svc.save.createdCircles).toEqual({});
    expect(svc.save.blocked).toEqual(["c".repeat(32)]);
    expect(server.raw.prepare("SELECT name FROM shared_cards").all().map((r) => r.name)).toEqual(["Orla"]);
    const view = await friendSvc.readCircle(friend.id, circle.circleId);
    expect(view.value.circle.creatorCardId).toBe(friendSvc.entry(friend.id).cardId);
    expect(COPY.deleteAllAsk).toMatch(/handed to the member who has been in it longest/);
  });

  it("a recovery code deletes a card after this browser's data is gone", async () => {
    const c = companion();
    const shared = await svc.share(c);
    const code = recoveryCode(shared.value);
    const freshBrowser = new ShareService(new ShareApi(server.fetchImpl), memoryStore());
    expect(await freshBrowser.deleteWithRecovery(parseRecoveryCode(code))).toEqual({ ok: true, value: "deleted" });
    expect(await freshBrowser.deleteWithRecovery(parseRecoveryCode(code))).toEqual({ ok: true, value: "gone" });
    expect(Number(server.raw.prepare("SELECT COUNT(*) AS n FROM shared_cards").get().n)).toBe(0);
  });

  it("let go deletes the shared card too", async () => {
    const c = companion();
    await svc.share(c);
    await svc.letGo(c.id);
    expect(Number(server.raw.prepare("SELECT COUNT(*) AS n FROM shared_cards").get().n)).toBe(0);
    expect(svc.save.cards[c.id]).toBeUndefined();
  });

  it("server down: errors become calm messages and nothing local is lost", async () => {
    const c = companion();
    server.setOffline(true);
    const result = await svc.share(c);
    expect(result).toEqual({ ok: false, code: "offline" });
    expect(errorText("offline")).toMatch(/Everything else still works/);
    expect(svc.save.cards).toEqual({});
  });
});

describe("ShareApi wrapper", () => {
  it("sends bearer and X-Card-Id headers only where needed, JSON bodies, no-store, and maps errors", async () => {
    const calls = [];
    const api = new ShareApi(async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ error: "rate_limited" }), { status: 429, headers: { "Content-Type": "application/json" } });
    });
    await expect(api.readCircle("a".repeat(32), "b".repeat(32), "c".repeat(64))).rejects.toEqual(new ShareApiError(429, "rate_limited"));
    expect(calls[0].url).toBe("/api/v1/circles/" + "a".repeat(32) + "/cards");
    expect(calls[0].init.headers).toEqual({ Authorization: "Bearer " + "c".repeat(64), "X-Card-Id": "b".repeat(32) });
    expect(calls[0].init.cache).toBe("no-store");
    await expect(api.createCard({})).rejects.toBeInstanceOf(ShareApiError);
    expect(calls[1].init.headers).toEqual({ "Content-Type": "application/json" });
    const offline = new ShareApi(async () => { throw new TypeError("network"); });
    await expect(offline.deleteCard("a".repeat(32), "b".repeat(64))).rejects.toEqual(new ShareApiError(0, "offline"));
  });
});

describe("friend gossip (section 5.4)", () => {
  it("is generated locally from whole-degree positions and leaves blocked cards out", () => {
    const c = companion();
    const natal = castChart(new Date(c.born), c.place.lat, c.place.lon);
    const friends = Array.from({ length: 12 }, (_, i) => ({
      cardId: (i.toString(16) + "f".repeat(31)).slice(0, 32),
      name: "Friend " + i,
      chartPositions: buildShareCard(companion({ born: new Date(Date.UTC(1990 + i, i % 12, 1 + i)).toISOString() })).body.chartPositions,
    }));
    let lines = [];
    let date = "";
    for (let d = 1; d <= 28 && lines.length === 0; d += 1) {
      date = "2026-12-" + String(d).padStart(2, "0");
      lines = friendGossip(c.id, natal, friends, date, []);
    }
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line).not.toMatch(BANNED);
      expect(friends.some((f) => line.includes(f.name))).toBe(true);
    }
    const blocked = friends.map((f) => f.cardId);
    expect(friendGossip(c.id, natal, friends, date, blocked)).toEqual([]);
    expect(natalFromPositions(friends[0].chartPositions).planets.Sun.lon).toBe(friends[0].chartPositions.sun);
  });
});

describe("wording", () => {
  it("the pre-share summary and Privacy page use the exact honest sentence", () => {
    expect(PRIVACY_SENTENCE).toBe("Your birth date and time stay on this device. Friends' devices get your companion's chart: planet positions rounded to whole degrees, with Rising and Midheaven as signs only. From that, an astrologer could work out the birth date, but the time only to within a couple of hours.");
    expect(readFileSync(path.resolve("src/share/friendsUi.ts"), "utf8")).toMatch(/el\("p", "share-privacy", PRIVACY_SENTENCE\)/);
  });

  it("all Friends copy is kind: passes BANNED and PHONE_BANNED", () => {
    for (const line of allShareCopy()) {
      expect(line, line).not.toMatch(BANNED);
      expect(line, line).not.toMatch(PHONE_BANNED);
    }
  });

  it("the Privacy page leads with the never-sent line and says what the spec requires", () => {
    const html = readFileSync(path.resolve("public/privacy.html"), "utf8");
    const text = html.replace(/<style[\s\S]*?<\/style>/, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/&amp;/g, "&");
    const firstPara = /<p[^>]*>([^<]*)<\/p>/.exec(html.slice(html.indexOf("<h1>")))[1];
    expect(firstPara).toBe("Your birth date and time are never sent.");
    expect(text).toContain(PRIVACY_SENTENCE);
    expect(text).toContain("Your IP address is turned into a scrambled code using a salt that changes every day, and raw IP addresses are never stored.");
    expect(text).toContain("Starborn is made for people aged 13 and over.");
    expect(text).toContain("it is handed over to the member who has been in it longest instead of being deleted. A circle is deleted only if you are its only member.");
    expect(text).toMatch(/12 months/);
    for (const word of ["Delete shared card", "Delete everything I've shared", "Block", "Remove", "Leave circle", "recovery code"]) expect(text).toContain(word);
    expect(text).not.toMatch(/cannot be (worked out|inferred)/i);
    expect(text).not.toMatch(BANNED);
  });

  it("the Friends panel and footer link to the Privacy page; globe pins stay birth places", () => {
    const index = readFileSync(path.resolve("index.html"), "utf8");
    expect(index).toContain('href="./privacy.html"');
    expect(readFileSync(path.resolve("src/share/friendsUi.ts"), "utf8")).toContain('"./privacy.html"');
    expect(readFileSync(path.resolve("src/room/roomCopy.ts"), "utf8")).toContain('export const BIRTH_PLACES = "Birth places"');
  });

  it("the app never imports the sharing client eagerly (lazy chunk only)", () => {
    const app = readFileSync(path.resolve("src/app.ts"), "utf8");
    expect(app).not.toMatch(/from "\.\/share\/(api|friendsUi|shareService|shareCard)"/);
    expect(app).toMatch(/import\("\.\/share\/friendsUi"\)/);
  });
});
