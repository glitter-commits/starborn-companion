/**
 * @vitest-environment happy-dom
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { castChart } from "../src/chart";
import { signIndex } from "../src/format";
import { pilotRoomFor, roomAnchors } from "../src/room/pilot";
import { allRoomLines, VISIT_BACK, VISIT_CLOSED, VISIT_LINES, VISIT_QUIET, VISIT_WELCOME } from "../src/room/roomCopy";
import { propKit, roomScene, type RoomInput } from "../src/room/roomData";
import { renderHome, type HomeContext } from "../src/room/roomView";
import { friendNatal, visitLine, visitRoomScene } from "../src/room/visit";
import type { FriendCard } from "../src/share/api";
import { friendCards, setFriendPins, type FriendPin } from "../src/share/friendCache";
import { gossipTagIds } from "../src/synastry";
import type { Companion } from "../src/storage";

const BANNED = /miss you|missed you|\bsad\b|come back|don't leave|do not leave|\bstreak\b|\bdecay\b|abandoned|\blonely\b|\bugly\b|\bfat\b|\bskinny\b|\bstupid\b|\bhate\b|\bworthless\b|\bpathetic\b|you were gone|while you were away/i;
const PHONE_BANNED = /\bmissed\b|\bmiss\b|\bunread\b|\boverdue\b|waiting for you|\bwaiting\b|you haven't|you have not|\bbehind\b|catch up|\bignored\b|neglect/i;
const PRIVATE_LIFE = /right now|planter|the goal|letter on the table|mood|diary|status/i;

const POSITIONS = {
  sun: 15, moon: 45, mercury: 20, venus: 10, mars: 200, jupiter: 120, saturn: 300, ascendant: 180, midheaven: 90,
};

const place = { label: "Melbourne, Australia", lat: -37.81, lon: 144.96, tz: "Australia/Melbourne" };
const nyx: Companion = {
  id: "nyx",
  name: "Nyx",
  born: "2000-01-01T12:00:00.000Z",
  place,
  hatchedAt: "2026-03-01T04:00:00.000Z",
  lastSeen: "2026-12-13T00:00:00.000Z",
  cheeredDates: [],
};
const now = new Date("2026-12-13T02:00:00.000Z");
const natal = castChart(new Date(nyx.born), nyx.place.lat, nyx.place.lon);

function card(overrides: Partial<FriendCard> = {}): FriendCard {
  return {
    cardId: "vela",
    name: "Vela",
    signs: { sun: "Aries", moon: "Taurus", venus: "Aries" },
    chartPositions: { ...POSITIONS },
    chartVersion: 2,
    birthPlace: { label: "Lisbon, Portugal", lat: 38.72, lon: -9.14 },
    hatchedOn: "2026-06-01",
    ...overrides,
  };
}

function pin(friend = card()): FriendPin {
  return { cardId: friend.cardId, name: friend.name, label: friend.birthPlace.label, lat: friend.birthPlace.lat, lon: friend.birthPlace.lon, circle: "The Night Owls" };
}

function input(chart = natal): RoomInput {
  return {
    name: nyx.name,
    natal: chart,
    band: "morning",
    statusElement: "earth",
    status: "At the window",
    presence: "home",
    moodNote: "",
    goal: "Grow a garden",
    goalStep: 1,
    gossipToday: false,
    pilotControls: false,
  };
}

function context(overrides: Partial<HomeContext> = {}): HomeContext {
  return {
    input: input(),
    current: nyx,
    roster: [nyx],
    friends: [pin()],
    now,
    view: "globe",
    flat: true,
    webgl: true,
    reducedMotion: false,
    onVisit: () => undefined,
    ...overrides,
  };
}

let stage: HTMLElement;
let side: HTMLElement;
let fetchMock: ReturnType<typeof vi.fn>;

beforeAll(() => {
  const proto = HTMLImageElement.prototype;
  Object.defineProperty(proto, "src", {
    configurable: true,
    get() {
      return this.getAttribute("src") ?? "";
    },
    set(value: string) {
      this.setAttribute("src", String(value));
    },
  });
});

afterEach(() => {
  setFriendPins([], []);
  if (stage?.isConnected) renderHome(stage, side, context({ view: "room", friends: [] }));
  document.body.replaceChildren();
  localStorage.clear();
  vi.unstubAllGlobals();
});

function mount(overrides: Partial<HomeContext> = {}): HomeContext {
  fetchMock = vi.fn(() => Promise.reject(new Error("visit fetch")));
  vi.stubGlobal("fetch", fetchMock);
  stage = document.createElement("div");
  side = document.createElement("div");
  document.body.append(stage, side);
  const ctx = context(overrides);
  renderHome(stage, side, ctx);
  return ctx;
}

function openFriendCard(): void {
  const button = side.querySelector<HTMLButtonElement>('button[data-pin="friend-vela"]');
  if (!button) throw new Error("missing friend pin");
  button.click();
}

function lineInput(friend = card(), date = "2026-12-13") {
  const chart = friendNatal(friend);
  return {
    cardId: friend.cardId,
    friendName: friend.name,
    natal: chart,
    companionId: nyx.id,
    companionName: nyx.name,
    companionNatal: natal,
    date,
  };
}

describe("Phase 5A visits", () => {
  it("friendNatal keeps whole degrees and the same Venus room and Big Three look", () => {
    const friend = card();
    const fromCard = friendNatal(friend);
    for (const [key, body] of [["sun", "Sun"], ["moon", "Moon"], ["mercury", "Mercury"], ["venus", "Venus"], ["mars", "Mars"], ["jupiter", "Jupiter"], ["saturn", "Saturn"]] as const) {
      expect(fromCard.planets[body].lon).toBe(friend.chartPositions[key]);
      expect(Number.isInteger(fromCard.planets[body].lon)).toBe(true);
      expect(fromCard.planets[body].retrograde).toBe(false);
    }
    expect(fromCard.ascendant).toBe(180);
    expect(fromCard.midheaven).toBe(90);
    const edge = friendNatal(card({ chartPositions: { ...POSITIONS, sun: 0, saturn: 359 } }));
    expect(edge.planets.Sun.lon).toBe(0);
    expect(edge.planets.Saturn.lon).toBe(359);
    expect(() => friendNatal(card({ chartPositions: { ...POSITIONS, venus: 10.5 } }))).toThrow(RangeError);

    const visit = visitRoomScene(friend.name, fromCard);
    const local = roomScene(input(fromCard));
    expect(visit.pilot.room).toBe(local.pilot.room);
    expect(visit.pilot.room).toBe(pilotRoomFor(signIndex(POSITIONS.venus)));
    expect(visit.look.sun).toBe(signIndex(POSITIONS.sun));
    expect(visit.look.moon).toBe(signIndex(POSITIONS.moon));
    expect(visit.look.rising).toBe(signIndex(POSITIONS.ascendant));
    expect(visit.look.sun).toBe(local.look.sun);
    expect(visit.look.moon).toBe(local.look.moon);
    expect(visit.look.rising).toBe(local.look.rising);
    expect(visit.look.shades).toEqual({ fire: 0, earth: 0, air: 0, water: 0 });
    expect(visit.look.charm).toBeUndefined();
    expect(visit.look.headMode).toBe("crest");
    expect(visit.look.bodyMode).toBe("outfit");
    expect(visit.props.map((prop) => prop.kind)).toEqual(propKit(POSITIONS.venus).map((prop) => prop.kind));
    expect(visit.presence).toBe("home");
    expect(visit.avatarVisible).toBe(true);
    expect(visit.avatar.pose).toBe("standing");
    expect(visit.goalPlants).toBe(0);
    expect(visit.letter).toBe(false);
    expect(visit.listLine).toBe("");
  });

  it("shows Visit {name}'s room only when that card is in the friend cache", () => {
    const friend = card();
    mount();
    openFriendCard();
    expect(side.querySelector("[data-visit]")).toBeNull();
    expect(side.textContent).not.toContain("Visit Vela's room");

    setFriendPins([pin(friend)], [friend]);
    expect(friendCards().map((item) => item.cardId)).toEqual(["vela"]);
    const ctx = mount();
    openFriendCard();
    const visit = side.querySelector<HTMLButtonElement>("[data-visit]");
    expect(visit?.textContent).toBe("Visit Vela's room");
    expect(visit?.dataset.visit).toBe("vela");

    setFriendPins([pin(card({ cardId: "other", name: "Io" }))], [card({ cardId: "other", name: "Io" })]);
    renderHome(stage, side, ctx);
    openFriendCard();
    expect(side.querySelector("[data-visit]")).toBeNull();
  });

  it("never renders a status line, diary line, mood or goal planter for the friend", () => {
    const friend = card();
    setFriendPins([pin(friend)], [friend]);
    const ctx = mount();
    openFriendCard();
    side.querySelector<HTMLButtonElement>("[data-visit]")?.click();

    expect(stage.dataset.visit).toBe("true");
    expect(stage.querySelector("[data-pose]")?.getAttribute("data-pose")).toBe("visiting");
    expect(stage.querySelector("[data-avatar]")?.getAttribute("data-avatar")).toBe("home");
    expect(stage.querySelector(".pr-companion")?.hasAttribute("hidden")).toBe(false);
    const room = roomAnchors(pilotRoomFor(signIndex(POSITIONS.venus))).name;
    expect(stage.getAttribute("aria-label")).toBe(`Vela's room, ${room}.`);
    expect(side.querySelector(".status-line")).toBeNull();
    expect(side.querySelector(".home-facts")).toBeNull();
    expect(side.querySelector(".visit-line")?.textContent ?? "").not.toMatch(PRIVATE_LIFE);
    expect(stage.textContent ?? "").not.toMatch(PRIVATE_LIFE);
    expect(side.textContent).not.toMatch(PRIVATE_LIFE);
    expect(side.textContent).toContain(VISIT_BACK);
    expect(side.querySelector(".shade-picker")).toBeNull();

    expect(stage.dataset.mode).toBe("2d");
    renderHome(stage, side, { ...ctx, flat: false, webgl: true });
    expect(stage.dataset.mode).toBe("3d");
    expect(stage.dataset.visit).toBe("true");
    expect(stage.querySelector(".pr-frame")).toBeTruthy();
    expect(stage.querySelector("canvas.home-canvas")).toBeNull();
    renderHome(stage, side, { ...ctx, flat: false, webgl: false });
    expect(stage.dataset.mode).toBe("2d");
    expect(stage.querySelector(".pr-frame")).toBeTruthy();
  });

  it("keeps the same visit line on two opens the same day, and the copy passes BANNED and PHONE_BANNED", () => {
    const first = visitLine(lineInput());
    const second = visitLine(lineInput());
    expect(second).toBe(first);
    expect(first).not.toMatch(BANNED);
    expect(first).not.toMatch(PHONE_BANNED);
    expect(first).not.toContain("{");

    const welcome = visitLine({ ...lineInput(), companionId: null, companionName: null, companionNatal: null });
    expect(welcome).toContain("Vela");
    expect(welcome).not.toContain("Nyx");
    expect(welcome).not.toMatch(BANNED);
    expect(welcome).not.toMatch(PHONE_BANNED);

    for (const tag of gossipTagIds()) expect(VISIT_LINES[tag]?.length ?? 0).toBeGreaterThan(0);
    const roomSpecific = /\boven\b|\bbread\b|\blamp\b|\bblanket\b|sharp chair|\bthe door\b/i;
    for (const line of Object.values(VISIT_LINES).flat()) expect(line, line).not.toMatch(roomSpecific);
    expect(VISIT_LINES["same-fight"]).toContain("{friend} shows {name} the room, then the good chair.");
    for (const line of [...Object.values(VISIT_LINES).flat(), ...VISIT_QUIET, ...VISIT_WELCOME, ...allRoomLines()]) {
      expect(line, line).not.toMatch(BANNED);
      expect(line, line).not.toMatch(PHONE_BANNED);
    }

    const friend = card();
    setFriendPins([pin(friend)], [friend]);
    const ctx = mount();
    openFriendCard();
    side.querySelector<HTMLButtonElement>("[data-visit]")?.click();
    const shown = side.querySelector(".visit-line")?.textContent;
    expect(shown).toBe(first);
    side.querySelector("button")?.click();
    openFriendCard();
    side.querySelector<HTMLButtonElement>("[data-visit]")?.click();
    expect(side.querySelector(".visit-line")?.textContent).toBe(shown);
    expect(ctx.now.toISOString()).toBe(now.toISOString());
  });

  it("closes back to the Shared Sky with a neutral line when the card drops mid-visit", () => {
    const friend = card();
    setFriendPins([pin(friend)], [friend]);
    const ctx = mount();
    openFriendCard();
    side.querySelector<HTMLButtonElement>("[data-visit]")?.click();
    expect(stage.dataset.visit).toBe("true");
    setFriendPins([], []);
    renderHome(stage, side, { ...ctx, friends: [] });
    expect(stage.dataset.visit).toBeUndefined();
    expect(stage.getAttribute("aria-label")).toBeNull();
    expect(side.querySelector(".visit-line")).toBeNull();
    const notice = side.querySelector<HTMLElement>("[data-visit-closed]");
    expect(notice?.textContent).toBe(VISIT_CLOSED);
    expect(notice?.getAttribute("role")).toBe("status");
    expect(VISIT_CLOSED).not.toMatch(BANNED);
    expect(VISIT_CLOSED).not.toMatch(PHONE_BANNED);
    expect(VISIT_CLOSED).not.toMatch(/left you|they left|gone/i);
  });

  it("Escape closes the visit and returns focus to the Visit button", () => {
    const friend = card();
    setFriendPins([pin(friend)], [friend]);
    mount();
    openFriendCard();
    const trigger = side.querySelector<HTMLButtonElement>("[data-visit]");
    expect(trigger?.textContent).toBe("Visit Vela's room");
    trigger?.click();
    expect(stage.dataset.visit).toBe("true");
    expect(document.activeElement?.textContent).toBe(VISIT_BACK);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(stage.dataset.visit).toBeUndefined();
    const again = side.querySelector<HTMLButtonElement>("[data-visit]");
    expect(again?.textContent).toBe("Visit Vela's room");
    expect(document.activeElement).toBe(again);
  });

  it("makes no network request when opening or closing a visit", () => {
    const friend = card();
    localStorage.setItem("starborn.companions.v2", "untouched");
    setFriendPins([pin(friend)], [friend]);
    mount();
    const before = fetchMock.mock.calls.length;
    openFriendCard();
    side.querySelector<HTMLButtonElement>("[data-visit]")?.click();
    expect(stage.dataset.visit).toBe("true");
    expect(document.activeElement?.textContent).toBe(VISIT_BACK);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(stage.dataset.visit).toBeUndefined();
    expect(document.activeElement?.textContent).toBe("Visit Vela's room");
    expect(fetchMock.mock.calls.length).toBe(before);
    expect(localStorage.getItem("starborn.companions.v2")).toBe("untouched");
    expect(Object.keys(localStorage).join(" ")).not.toMatch(/visit/i);

    setFriendPins([pin(friend)], [friend]);
    const ctx = mount();
    openFriendCard();
    side.querySelector<HTMLButtonElement>("[data-visit]")?.click();
    const callsAtOpen = fetchMock.mock.calls.length;
    setFriendPins([], []);
    renderHome(stage, side, { ...ctx, friends: [] });
    expect(side.textContent).toContain(VISIT_CLOSED);
    expect(stage.dataset.visit).toBeUndefined();
    expect(fetchMock.mock.calls.length).toBe(callsAtOpen);
    expect(VISIT_CLOSED).not.toMatch(BANNED);
    expect(VISIT_CLOSED).not.toMatch(PHONE_BANNED);
  });

  it("keeps the visit view out of the entry chunk", () => {
    const out = mkdtempSync(path.join(tmpdir(), "starborn-5a-"));
    execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--mode", "production", "--outDir", out, "--emptyOutDir", "--bypass-lock"], {
      stdio: "pipe",
      env: { ...process.env, NODE_ENV: "production" },
    });
    const html = readFileSync(path.join(out, "index.html"), "utf8");
    const entryName = html.match(/<script type="module"[^>]*src="(?:\.\/)?assets\/([^"]+)"/)?.[1];
    expect(entryName).toBeTruthy();
    const entry = readFileSync(path.join(out, "assets", entryName!), "utf8");
    for (const needle of ["Back to the Shared Sky", "Visit {name}'s room", "That room is not on the Shared Sky right now."]) {
      expect(entry).not.toContain(needle);
    }
    const files = readdirSync(path.join(out, "assets")).filter((name) => name.endsWith(".js") && name !== entryName);
    const lazy = files.filter((name) => readFileSync(path.join(out, "assets", name), "utf8").includes("Back to the Shared Sky"));
    expect(lazy.length).toBeGreaterThan(0);
    expect(html).not.toContain("roomView-");
  }, 120_000);
});
