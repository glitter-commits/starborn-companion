// @ts-nocheck
/** PR #18 Option B (P6 note, 12 Dec 2026): chart_version 2, sign-only Rising and Midheaven. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { handleApi } from "../server/api";
import { CHART_VERSION, isSignStart, signStartDegree } from "../src/share/chartCard";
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
  const call = (method, route, body, token) => {
    const headers = { "CF-Connecting-IP": "203.0.113." + (ip++ % 250) };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = "Bearer " + token;
    return handleApi(new Request("https://starborn-companion.pages.dev/api/v1/" + route, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, NOW);
  };
  const card = (o = {}) => ({ name: "Nyx", chartPositions: { ...V2_POS }, chartVersion: 2, placeLabel: "Perth, Australia", lat: -32, lon: 115.9, hatchedOn: "2026-12-12", ...o });
  const fetchImpl = (input, init = {}) => {
    const headers = { ...(init.headers ?? {}), "CF-Connecting-IP": "198.51.100." + (ip++ % 250) };
    return handleApi(new Request("https://starborn-companion.pages.dev" + input, { method: init.method, headers, body: init.body }), env, NOW);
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

  it("the server still accepts v1 cards with whole-degree Rising and Midheaven", async () => {
    const res = await call("POST", "cards", card({ chartVersion: 1, chartPositions: { ...V1_POS } }));
    expect(res.status).toBe(201);
  });

  it("maintenance on app open refreshes a shared v1 card to v2 with sign-only Rising and Midheaven", async () => {
    // A card shared by the 4B app before Option B: stored as v1 with whole-degree Rising and Midheaven.
    const c = companion();
    const created = await (await call("POST", "cards", card({ chartVersion: 1, chartPositions: { ...V1_POS } }))).json();
    const store = memoryStore();
    store.setItem("starborn.share.v1", JSON.stringify({ version: 1, cards: { [c.id]: { cardId: created.cardId, ownerToken: created.ownerToken, shared: true, chartVersion: 1, circles: [] } }, joinedCircles: [], createdCircles: {}, blocked: [], pendingDeletes: [] }));
    const before = store.getItem("starborn.share.v1");
    const svc = new ShareService(new ShareApi(fetchImpl), store);
    await svc.maintain([c]);
    const row = raw.prepare("SELECT chart_positions, chart_version FROM shared_cards WHERE id = ?").get(created.cardId);
    expect(row.chart_version).toBe(2);
    const stored = JSON.parse(row.chart_positions);
    expect(stored.ascendant % 30).toBe(0);
    expect(stored.midheaven % 30).toBe(0);
    expect(stored).toEqual(buildShareCard(c).body.chartPositions);
    const saved = JSON.parse(store.getItem("starborn.share.v1"));
    expect(saved.cards[c.id].chartVersion).toBe(2);
    expect(before).not.toBe(store.getItem("starborn.share.v1"));
  });

  it("maintenance leaves a v1 card alone when its sharing toggle is off", async () => {
    const c = companion();
    const created = await (await call("POST", "cards", card({ chartVersion: 1, chartPositions: { ...V1_POS } }))).json();
    const store = memoryStore();
    store.setItem("starborn.share.v1", JSON.stringify({ version: 1, cards: { [c.id]: { cardId: created.cardId, ownerToken: created.ownerToken, shared: false, chartVersion: 1, circles: [] } }, joinedCircles: [], createdCircles: {}, blocked: [], pendingDeletes: [] }));
    await new ShareService(new ShareApi(fetchImpl), store).maintain([c]);
    expect(raw.prepare("SELECT chart_version FROM shared_cards WHERE id = ?").get(created.cardId).chart_version).toBe(1);
  });

  it("preview and friend cards show Rising and Midheaven as signs only", () => {
    const pos = { ...V2_POS, ascendant: 30, midheaven: 300 };
    const text = describePositions(pos);
    expect(text).toContain("Rising Taurus · Midheaven Aquarius (sign only)");
    expect(text).not.toMatch(/(Rising|Midheaven) \w+ \d+°/);
    expect(text).toMatch(/Sun Pisces 23°/);
    expect(bigThreeSigns(pos)).toBe("Sun Pisces · Moon Cancer · Rising Taurus · Midheaven Aquarius (sign only)");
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
