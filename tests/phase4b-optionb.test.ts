// @ts-nocheck
/** PR #18 Option B (P6 note, 12 Dec 2026): chart_version 2, sign-only Rising and Midheaven. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { handleApi } from "../server/api";
import { CHART_VERSION, isSignStart, signOfDegree, signStartDegree, toWholeDegree } from "../src/share/chartCard";
import { castChart } from "../src/chart";
import { sha256Hex } from "../server/crypto";
import { errorText } from "../src/share/shareCopy";
import { ShareApi } from "../src/share/api";
import { bigThreeSigns, buildShareCard, describePositions } from "../src/share/shareCard";
import { ShareService } from "../src/share/shareService";
import { COPY, PRIVACY_SENTENCE } from "../src/share/shareCopy";
import { NO_CONNECTIONS, NO_CONNECTIONS_FRIENDS } from "../src/room/roomCopy";
import { createTestD1 } from "./helpers/d1";

const NOW = new Date("2026-12-12T10:00:00Z");
const NEW_SENTENCE = "Your birth date and time stay on this device. Friends' devices get your companion's chart: planet positions rounded to whole degrees, with Rising and Midheaven as signs only. From that, an astrologer could work out the birth date, but the time only to within a couple of hours.";
const V1_POS = { sun: 353, moon: 98, mercury: 340, venus: 10, mars: 200, jupiter: 120, saturn: 300, ascendant: 194, midheaven: 105 };
const V2_POS = { ...V1_POS, ascendant: 180, midheaven: 90 };

function memoryStore() {
  const map = new Map();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
}

function companion(overrides = {}) {
  return {
    id: "local-" + Math.random().toString(36).slice(2),
    name: "Nyx",
    born: "1990-03-14T05:37:00.000Z",
    place: { label: "Perth, Australia", lat: -31.95, lon: 115.86, tz: "Australia/Perth" },
    hatchedAt: "2026-12-12T02:00:00.000Z",
    lastSeen: "2026-12-12T02:00:00.000Z",
    cheeredDates: [],
    ...overrides,
  };
}

describe("chart_version 2: sign-only Rising and Midheaven", () => {
  let raw;
  let env;
  let ip = 0;
  const call = (method, route, body, token, cardId?) => {
    const headers = { "CF-Connecting-IP": "203.0.113." + (ip++ % 250) };
    if (cardId) headers["X-Card-Id"] = cardId;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = "Bearer " + token;
    return handleApi(new Request("https://starborn-companion.pages.dev/api/v1/" + route, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, NOW);
  };
  const card = (o = {}) => ({ name: "Nyx", chartPositions: { ...V2_POS }, chartVersion: 2, placeLabel: "Perth, Australia", lat: -32, lon: 115.9, hatchedOn: "2026-12-12", ...o });
  const fetchImpl = (input, init = {}) => {
    const headers = { ...(init.headers ?? {}), "CF-Connecting-IP": "198.51.100." + (ip++ % 250) };
    return handleApi(new Request("https://starborn-companion.pages.dev" + input, { method: init.method, headers, body: init.body }), env, NOW);
  };
  /** Insert a v1 row straight into D1 (the API no longer accepts v1 writes). */
  const seedV1 = async (tag, c?) => {
    const cardId = (tag.replace(/[^a-f0-9]/g, "") + "0".repeat(32)).slice(0, 32);
    const ownerToken = (cardId.slice(0, 16) + "f".repeat(48)).slice(0, 64);
    const at = NOW.toISOString();
    const body = c ? buildShareCard(c).body : null;
    const pos = body ? { ...body.chartPositions, ascendant: 194, midheaven: 105 } : { ...V1_POS };
    raw.prepare("INSERT INTO shared_cards (id, owner_token_hash, name, chart_positions, chart_version, place_label, lat, lon, hatched_on, created_at, updated_at, last_activity_at) VALUES (?, ?, ?, ?, 1, 'Perth, Australia', -32, 115.9, '2026-12-12', ?, ?, ?)")
      .run(cardId, await sha256Hex(ownerToken), body ? body.name : "Nyx", JSON.stringify(pos), at, at, at);
    return { cardId, ownerToken };
  };
  beforeEach(() => {
    const d = createTestD1();
    raw = d.raw;
    env = { DB: d.d1, RATE_LIMIT_PEPPER: "test-pepper-not-a-secret" };
  });

  it("floors to the sign's starting degree", () => {
    expect(CHART_VERSION).toBe(2);
    expect(signStartDegree(30)).toBe(30);
    expect(signStartDegree(59)).toBe(30);
    expect(signStartDegree(300)).toBe(300);
    expect(signStartDegree(329)).toBe(300);
    expect(signStartDegree(359)).toBe(330);
    expect(signStartDegree(0)).toBe(0);
    expect(isSignStart(300)).toBe(true);
    expect(isSignStart(301)).toBe(false);
  });

  it("buildShareCard sends ascendant and midheaven as multiples of 30 and the planets as whole degrees", () => {
    for (let day = 1; day <= 28; day++) {
      const c = companion({ born: "1990-0" + (1 + (day % 9)) + "-" + String(day).padStart(2, "0") + "T" + String(day % 24).padStart(2, "0") + ":17:00.000Z" });
      const body = buildShareCard(c).body;
      expect(body.chartVersion).toBe(2);
      expect(body.chartPositions.ascendant % 30).toBe(0);
      expect(body.chartPositions.midheaven % 30).toBe(0);
    }
  });

  it("the server accepts v2 with sign-start Rising and Midheaven", async () => {
    const res = await call("POST", "cards", card());
    expect(res.status).toBe(201);
    expect(raw.prepare("SELECT chart_version FROM shared_cards").get().chart_version).toBe(2);
  });

  for (const [key, value] of [["ascendant", 194], ["ascendant", 181], ["ascendant", 209], ["midheaven", 105], ["midheaven", 91], ["midheaven", 119]]) {
    it("the server rejects (400) a v2 card whose " + key + " is " + value + " (not a multiple of 30)", async () => {
      const res = await call("POST", "cards", card({ chartPositions: { ...V2_POS, [key]: value } }));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid_chart_positions" });
      expect(raw.prepare("SELECT COUNT(*) AS n FROM shared_cards").get().n).toBe(0);
    });
  }

  it("the server rejects a v2 PUT that would leak Rising or Midheaven degrees, and keeps the stored card", async () => {
    const created = await (await call("POST", "cards", card())).json();
    const res = await call("PUT", "cards/" + created.cardId, card({ chartPositions: { ...V2_POS, midheaven: 105 } }), created.ownerToken);
    expect(res.status).toBe(400);
    expect(JSON.parse(raw.prepare("SELECT chart_positions FROM shared_cards").get().chart_positions).midheaven).toBe(90);
  });

  it("(a) the server rejects chartVersion 1 on create with chart_version_unsupported", async () => {
    const res = await call("POST", "cards", card({ chartVersion: 1, chartPositions: { ...V1_POS } }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "chart_version_unsupported" });
    // even a v1 body whose asc/mc happen to be multiples of 30 is refused
    expect((await call("POST", "cards", card({ chartVersion: 1 }))).status).toBe(400);
    expect(raw.prepare("SELECT COUNT(*) AS n FROM shared_cards").get().n).toBe(0);
  });

  it("(a) the server rejects chartVersion 1 on update and keeps the stored v2 card", async () => {
    const created = await (await call("POST", "cards", card())).json();
    const res = await call("PUT", "cards/" + created.cardId, card({ chartVersion: 1, chartPositions: { ...V1_POS } }), created.ownerToken);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "chart_version_unsupported" });
    expect(raw.prepare("SELECT chart_version FROM shared_cards WHERE id = ?").get(created.cardId).chart_version).toBe(2);
  });

  it("(a) the client surfaces the server's chart_version_unsupported as \"Starborn has updated. Reload the page, then try sharing again.\"", () => {
    expect(errorText("chart_version_unsupported")).toBe("Starborn has updated. Reload the page, then try sharing again.");
  });

  it("(b) a v1 row already in D1 is served sign-only (ascendant and midheaven floored to multiples of 30)", async () => {
    const owner = await seedV1("owner-v1");
    const friend = await seedV1("friend-v1");
    const circle = await (await call("POST", "circles", { name: "Moon Club", cardId: owner.cardId }, owner.ownerToken)).json();
    expect((await call("POST", "circles/join", { code: circle.inviteCode, cardId: friend.cardId }, friend.ownerToken)).ok).toBe(true);
    const view = await (await call("GET", "circles/" + circle.circleId + "/cards", undefined, owner.ownerToken, owner.cardId)).json();
    expect(view.cards).toHaveLength(2);
    for (const c of view.cards) {
      expect(c.chartVersion).toBe(1);
      expect(c.chartPositions.ascendant).toBe(180);
      expect(c.chartPositions.midheaven).toBe(90);
      expect(c.chartPositions.sun).toBe(353);
      expect(c.signs.ascendant).toBe("Libra");
      expect(c.signs.midheaven).toBe("Cancer");
    }
  });

  it("maintenance on app open refreshes a shared v1 card to v2 with sign-only Rising and Midheaven", async () => {
    const c = companion();
    const created = await seedV1("seeded", c);
    const store = memoryStore();
    store.setItem("starborn.share.v1", JSON.stringify({ version: 1, cards: { [c.id]: { cardId: created.cardId, ownerToken: created.ownerToken, shared: true, chartVersion: 1, circles: [] } }, joinedCircles: [], createdCircles: {}, blocked: [], pendingDeletes: [] }));
    const svc = new ShareService(new ShareApi(fetchImpl), store);
    await svc.maintain([c]);
    const row = raw.prepare("SELECT chart_positions, chart_version FROM shared_cards WHERE id = ?").get(created.cardId);
    expect(row.chart_version).toBe(2);
    const stored = JSON.parse(row.chart_positions);
    expect(stored.ascendant % 30).toBe(0);
    expect(stored.midheaven % 30).toBe(0);
    expect(stored).toEqual(buildShareCard(c).body.chartPositions);
    expect(JSON.parse(store.getItem("starborn.share.v1")).cards[c.id].chartVersion).toBe(2);
  });

  it("maintenance leaves a v1 card alone when its sharing toggle is off", async () => {
    const c = companion();
    const created = await seedV1("seeded-off", c);
    const store = memoryStore();
    store.setItem("starborn.share.v1", JSON.stringify({ version: 1, cards: { [c.id]: { cardId: created.cardId, ownerToken: created.ownerToken, shared: false, chartVersion: 1, circles: [] } }, joinedCircles: [], createdCircles: {}, blocked: [], pendingDeletes: [] }));
    await new ShareService(new ShareApi(fetchImpl), store).maintain([c]);
    expect(raw.prepare("SELECT chart_version FROM shared_cards WHERE id = ?").get(created.cardId).chart_version).toBe(1);
  });

  it("cusp: planets are floored, never rounded across a sign boundary", () => {
    expect(toWholeDegree(29.6)).toBe(29);
    expect(toWholeDegree(59.6)).toBe(59);
    expect(toWholeDegree(59.999)).toBe(59);
    expect(toWholeDegree(359.9)).toBe(359);
    expect(toWholeDegree(360)).toBe(0);
    expect(toWholeDegree(-0.4)).toBe(359);
    expect(toWholeDegree(30 - 1e-12)).toBe(30);
    expect(signOfDegree(toWholeDegree(29.6))).toBe("Aries");
    expect(signOfDegree(toWholeDegree(59.6))).toBe("Taurus");
  });

  it("cusp: Rising and Midheaven are floored from the raw longitude (59.6 stays Taurus, 359.9 stays Pisces)", () => {
    expect(signStartDegree(59.6)).toBe(30);
    expect(signStartDegree(29.6)).toBe(0);
    expect(signStartDegree(359.9)).toBe(330);
    expect(signStartDegree(89.99)).toBe(60);
    expect(signOfDegree(signStartDegree(59.6))).toBe("Taurus");
    expect(signOfDegree(signStartDegree(359.9))).toBe("Pisces");
    const src = readFileSync(path.resolve("src/share/shareCard.ts"), "utf8");
    expect(src).toMatch(/signStartDegree\(lon\)/);
    expect(src).not.toMatch(/signStartDegree\(whole\)/);
  });

  it("buildShareCard keeps every placement in the sign the app itself shows, near cusps included", () => {
    for (let h = 0; h < 24 * 12; h++) {
      const c = companion({ born: new Date(Date.UTC(1990, 0, 1 + Math.floor(h / 24), h % 24, (h * 7) % 60)).toISOString() });
      const body = buildShareCard(c).body;
      const place = { lat: body.lat, lon: body.lon };
      const natal = castChart(new Date(c.born), place.lat, place.lon);
      const norm = (x) => ((x % 360) + 360) % 360;
      for (const [key, name] of [["sun", "Sun"], ["moon", "Moon"], ["mercury", "Mercury"], ["venus", "Venus"], ["mars", "Mars"], ["jupiter", "Jupiter"], ["saturn", "Saturn"]]) {
        expect(signOfDegree(body.chartPositions[key])).toBe(signOfDegree(Math.floor(norm(natal.planets[name].lon))));
      }
      expect(body.chartPositions.ascendant).toBe(Math.floor(norm(natal.ascendant) / 30) * 30);
      expect(body.chartPositions.midheaven).toBe(Math.floor(norm(natal.midheaven) / 30) * 30);
    }
  });

  it("preview and friend cards show Rising and Midheaven as signs only", () => {
    const pos = { ...V2_POS, ascendant: 30, midheaven: 300 };
    const text = describePositions(pos);
    expect(text).toContain("Rising Taurus · Midheaven Aquarius");
    expect(text).not.toMatch(/(Rising|Midheaven) \w+ \d+°/);
    expect(text).not.toContain("(sign only)");
    expect(bigThreeSigns(pos)).not.toContain("(sign only)");
    expect(text).toMatch(/Sun Pisces 23°/);
    expect(bigThreeSigns(pos)).toBe("Sun Pisces · Moon Cancer · Rising Taurus · Midheaven Aquarius");
    const ui = readFileSync(path.resolve("src/share/friendsUi.ts"), "utf8");
    expect(ui).toMatch(/describePositions\(body\.chartPositions\), COPY\.previewChartNote/);
    expect(ui).toMatch(/bigThreeSigns\(card\.chartPositions\)/);
    expect(ui).toMatch(/longDate\(body\.hatchedOn\), COPY\.previewHatchedNote/);
    expect(COPY.previewHatchedNote).toBe("(day created in app)");
  });

  it("uses the new privacy sentence everywhere and drops the 'signs and birth city only' line", () => {
    expect(PRIVACY_SENTENCE).toBe(NEW_SENTENCE);
    const html = readFileSync(path.resolve("public/privacy.html"), "utf8").replace(/\s+/g, " ");
    expect(html).toContain(NEW_SENTENCE);
    for (const f of ["src/share/shareCopy.ts", "public/privacy.html"]) {
      const s = readFileSync(path.resolve(f), "utf8");
      expect(s).not.toContain("rounded planet positions");
      expect(s).not.toMatch(/signs and (its )?birth city only/);
    }
    expect(COPY.previewNote).toBe("Only this basic card is shared.");
    expect(Object.values(COPY).join(" ")).not.toMatch(/signs and birth city only/);
  });

  it("Shared Sky says the gold lines join your own companions only when friend pins show", () => {
    expect(NO_CONNECTIONS).toBe("No gold lines yet. Hatch another companion to see who gets on.");
    expect(NO_CONNECTIONS_FRIENDS).toBe("Gold lines join your own companions. Hatch another to see who gets on.");
    const view = readFileSync(path.resolve("src/room/roomView.ts"), "utf8");
    expect(view).toMatch(/pins\.some\(\(pin\) => pin\.friend\) \? NO_CONNECTIONS_FRIENDS : NO_CONNECTIONS/);
  });
});
