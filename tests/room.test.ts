// @ts-nocheck
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { castChart } from "../src/chart";
import { decorLine } from "../src/copy";
import { islandLife } from "../src/island";
import { allPhoneLines, LOCK_MORE, lockMoreLine } from "../src/phone/phoneCopy";
import { phoneLife } from "../src/phone/phoneLife";
import { globeSvg, roomSvg } from "../src/room/fallback2d";
import { allRoomLines, BIRTH_PLACES, GLOBE_TITLE, HUB_LABELS, HUB_TITLE } from "../src/room/roomCopy";
import {
  arcPoints, avatarState, chooseMode, faceToward, globeArcs, globePins, latLonToVector, MOOD_NOTES, PROP_KITS,
  propKit, roomScene, vectorToLatLon,
} from "../src/room/roomData";
import { loadRoster, ROSTER_KEY, saveRoster, type Companion } from "../src/storage";

const BANNED = /miss you|missed you|\bsad\b|come back|don't leave|do not leave|\bstreak\b|\bdecay\b|abandoned|\blonely\b|\bugly\b|\bfat\b|\bskinny\b|\bstupid\b|\bhate\b|\bworthless\b|\bpathetic\b|you were gone|while you were away/i;
const PHONE_BANNED = /\bmissed\b|\bmiss\b|\bunread\b|\boverdue\b|waiting for you|\bwaiting\b|you haven't|you have not|\bbehind\b|catch up|\bignored\b|neglect/i;
const ILANDS = /Where Worlds Meet|World We Share/i;
const LIVE_LOCATION = /\blives? in\b|\bis in\b|\bright now in\b|\bcurrent location\b|\blive location\b|\bGPS\b|\bnearby\b/i;

const PLACES = {
  perth: { label: "Perth, Australia", lat: -31.9505, lon: 115.8605, tz: "Australia/Perth" },
  melbourne: { label: "Melbourne, Australia", lat: -37.8136, lon: 144.9631, tz: "Australia/Melbourne" },
  singapore: { label: "Singapore, Singapore", lat: 1.3521, lon: 103.8198, tz: "Asia/Singapore" },
};

function person(id: string, name: string, born: string, place = PLACES.perth): Companion {
  return { id, name, born, place, hatchedAt: "2026-03-01T04:00:00.000Z", lastSeen: "2026-03-12T04:00:00.000Z", cheeredDates: [] };
}

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

function input(natal, overrides = {}) {
  return { name: "Nyx", natal, band: "afternoon", statusElement: "earth", status: "In the garden with both hands busy", moodNote: "", goal: "Grow a garden", goalStep: 1, gossipToday: false, ...overrides };
}

const nyx = person("nyx", "Nyx", "2000-01-01T12:00:00.000Z", PLACES.melbourne);
const io = person("io", "Io", "2001-06-15T03:00:00.000Z", PLACES.perth);
const ari = person("ari", "Ari", "1998-10-03T22:10:00.000Z", PLACES.singapore);
const nyxChart = castChart(new Date(nyx.born), nyx.place.lat, nyx.place.lon);

describe("3B room scene from the natal chart", () => {
  it("maps every one of the 12 Venus signs to a 3-prop kit in fixed slots", () => {
    expect(PROP_KITS).toHaveLength(12);
    for (let sign = 0; sign < 12; sign += 1) {
      const kit = propKit(sign * 30 + 15);
      expect(kit.map((prop) => prop.slot)).toEqual(["backLeft", "backRight", "side"]);
      for (const prop of kit) expect(prop.parts.length).toBeGreaterThan(0);
      expect(decorLine(sign * 30 + 15).length).toBeGreaterThan(0);
    }
    expect(new Set(PROP_KITS.map((kit) => kit.join("|"))).size).toBe(12);
    expect(propKit(45).map((prop) => prop.kind)).toContain("breadOven"); // Taurus: "a bread oven"
    expect(propKit(105).map((prop) => prop.kind)).toContain("soupPot"); // Cancer: "a soup pot"
  });

  it("is deterministic and reads colours from the Sun, Moon and Rising elements", () => {
    const one = roomScene(input(nyxChart));
    const two = roomScene(input(nyxChart));
    expect(JSON.stringify(one)).toBe(JSON.stringify(two));
    expect(one.decor).toBe(decorLine(nyxChart.planets.Venus.lon));
    expect(["--fire", "--earth", "--air", "--water"]).toContain(one.body);
    expect(["--fire", "--earth", "--air", "--water"]).toContain(one.accent);
    expect(["--fire", "--earth", "--air", "--water"]).toContain(one.rug);
    for (const prop of one.props) for (const part of prop.parts) expect(part.color).toMatch(/^--[a-z]+$/);
  });

  it("covers every dayBand × mood note, with night asleep unless the status Moon is air", () => {
    for (const band of ["night", "morning", "afternoon", "evening"]) {
      for (const element of ["fire", "earth", "air", "water"]) {
        for (const note of MOOD_NOTES) {
          const state = avatarState(band, element, note);
          expect(["asleep", "late", "standing", "busy"]).toContain(state.pose);
          expect(["bouncy", "relaxed", "folded", "window"]).toContain(state.posture);
          expect(state.idleSpeed).toBeGreaterThan(0);
          if (band === "night") expect(state.pose).toBe(element === "air" ? "late" : "asleep");
          else expect(state.pose).not.toBe("asleep");
        }
      }
    }
    expect(avatarState("morning", "fire", "A little prickly").posture).toBe("folded");
    expect(avatarState("morning", "fire", "Wanting the room").posture).toBe("window");
    expect(avatarState("morning", "fire", "Reset").posture).toBe("bouncy");
  });

  it("grows the goal planter through the 4 milestones and puts a letter out on gossip days", () => {
    expect([0, 1, 2, 3].map((step) => roomScene(input(nyxChart, { goalStep: step })).goalPlants)).toEqual([1, 2, 3, 4]);
    expect(roomScene(input(nyxChart, { gossipToday: true })).letter).toBe(true);
    expect(roomScene(input(nyxChart)).letter).toBe(false);
    expect(roomScene(input(nyxChart, { band: "night" })).night).toBe(true);
    expect(roomScene(input(nyxChart, { band: "morning" })).night).toBe(false);
  });
});

describe("Shared Sky globe pins (birth places, D5)", () => {
  it("places known cities correctly on the unit sphere", () => {
    const perth = latLonToVector(-31.9505, 115.8605);
    expect(perth.x).toBeCloseTo(0.7634, 3);
    expect(perth.y).toBeCloseTo(-0.5292, 3);
    expect(perth.z).toBeCloseTo(-0.3702, 3);
    const singapore = latLonToVector(1.3521, 103.8198);
    expect(singapore.y).toBeCloseTo(0.0236, 3);
    for (const place of Object.values(PLACES)) {
      const v = latLonToVector(place.lat, place.lon);
      expect(Math.hypot(v.x, v.y, v.z)).toBeCloseTo(1, 9);
      const back = vectorToLatLon(v);
      expect(back.lat).toBeCloseTo(place.lat, 6);
      expect(back.lon).toBeCloseTo(place.lon, 6);
    }
    expect(latLonToVector(0, 0)).toEqual({ x: 0, y: 0, z: 1 });
    expect(latLonToVector(90, 0).y).toBeCloseTo(1, 9);
  });

  it("turns the globe to face the current companion's birth place", () => {
    const facing = faceToward(latLonToVector(PLACES.melbourne.lat, PLACES.melbourne.lon), PLACES.melbourne.lat, PLACES.melbourne.lon);
    expect(facing.x).toBeCloseTo(0, 9);
    expect(facing.y).toBeCloseTo(0, 9);
    expect(facing.z).toBeCloseTo(1, 9);
  });

  it("labels every pin as a birth place and never as a live location", () => {
    const pins = globePins([nyx, io, ari], "nyx");
    expect(pins.map((pin) => pin.label)).toEqual(["Born in Melbourne, Australia", "Born in Perth, Australia", "Born in Singapore, Singapore"]);
    expect(pins[0].aria).toBe("Nyx, born in Melbourne, Australia");
    expect(pins.filter((pin) => pin.current).map((pin) => pin.id)).toEqual(["nyx"]);
    for (const pin of pins) expect(`${pin.label} ${pin.aria}`).not.toMatch(LIVE_LOCATION);
    expect(BIRTH_PLACES).toBe("Birth places");
    expect(GLOBE_TITLE).toBe("Shared Sky");
    const svg = globeSvg(pins, [], PLACES.melbourne.lat, PLACES.melbourne.lon);
    expect(svg).toContain("Nyx · Born in Melbourne, Australia");
  });

  it("keeps companions born in the same city as separate, tappable pins", () => {
    const twin = person("twin", "Twin", "1999-02-02T02:00:00.000Z", PLACES.perth);
    const pins = globePins([io, twin], null);
    expect(pins[0].lat !== pins[1].lat || pins[0].lon !== pins[1].lon).toBe(true);
    expect(pins[1].label).toBe("Born in Perth, Australia");
  });

  it("draws arcs only between pairs that have relationship tags, lifted off the globe", () => {
    const arcs = globeArcs([nyx, io, ari]);
    for (const arc of arcs) expect(arc.tags.length).toBeGreaterThan(0);
    const points = arcPoints(latLonToVector(PLACES.perth.lat, PLACES.perth.lon), latLonToVector(PLACES.melbourne.lat, PLACES.melbourne.lon));
    expect(points).toHaveLength(33);
    const mid = points[16];
    expect(Math.hypot(mid.x, mid.y, mid.z)).toBeGreaterThan(1.1);
  });
});

describe("2D fallback", () => {
  it("chooses flat when WebGL is missing, the 3D chunk fails, the context is lost, or the player asks", () => {
    expect(chooseMode({ webgl: true, flat: false })).toEqual({ mode: "3d", reason: "none" });
    expect(chooseMode({ webgl: false, flat: false })).toEqual({ mode: "2d", reason: "no-webgl" });
    expect(chooseMode({ webgl: true, flat: false, loadFailed: true })).toEqual({ mode: "2d", reason: "no-webgl" });
    expect(chooseMode({ webgl: true, flat: false, lost: true })).toEqual({ mode: "2d", reason: "lost" });
    expect(chooseMode({ webgl: true, flat: true })).toEqual({ mode: "2d", reason: "chosen" });
  });

  it("draws a self-contained SVG room and globe for every sign and day band without throwing", () => {
    for (let sign = 0; sign < 12; sign += 1) {
      for (const band of ["night", "morning", "afternoon", "evening"]) {
        const natal = { ...nyxChart, planets: { ...nyxChart.planets, Venus: { ...nyxChart.planets.Venus, lon: sign * 30 + 10 } } };
        const svg = roomSvg(roomScene(input(natal, { band, gossipToday: sign % 2 === 0 })), "<svg viewBox=\"0 0 120 120\"></svg>");
        expect(svg.startsWith("<svg")).toBe(true);
        expect(svg).not.toMatch(/NaN|undefined|https?:/);
      }
    }
    const globe = globeSvg(globePins([nyx, io, ari], "io"), globeArcs([nyx, io, ari]), PLACES.perth.lat, PLACES.perth.lon);
    expect(globe).not.toMatch(/NaN|undefined|https?:/);
    expect(globe).toContain('data-pin="io"');
  });
});

describe("3B wording and saves", () => {
  it("uses only the app's own names (D4) and passes the no-guilt rules", () => {
    expect(HUB_TITLE).toBe("Sky & Room");
    expect([...HUB_LABELS]).toEqual(["The goal", "From the chart", "Natal chart", "Their phone"]);
    for (const line of allRoomLines()) {
      expect(line).not.toMatch(BANNED);
      expect(line).not.toMatch(PHONE_BANNED);
      expect(line).not.toMatch(ILANDS);
    }
    const html = readFileSync(path.resolve("index.html"), "utf8");
    for (const label of ["Sky &amp; Room", "Shared Sky", ...HUB_LABELS]) expect(html).toContain(label);
  });

  it("has no iLands wording anywhere in src, index.html, public or the docs", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|html|css|md|json|svg|mjs)$/.test(name)) files.push(full);
      }
    };
    walk(path.resolve("src"));
    walk(path.resolve("public"));
    walk(path.resolve("scripts"));
    files.push(path.resolve("index.html"), path.resolve("README.md"), path.resolve("PHASE-3-SPEC.md"));
    // The guard regexes themselves (const ILANDS = ...) are the only allowed mention.
    for (const file of files) {
      const text = readFileSync(file, "utf8").split("\n").filter((line) => !/const ILANDS =/.test(line)).join("\n");
      expect(text, file).not.toMatch(ILANDS);
    }
  });

  it("never touches companion saves while building Sky & Room or Shared Sky", () => {
    const map = new Map<string, string>();
    const store = { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value) };
    saveRoster(store, { list: [nyx, io, ari], currentId: "nyx" });
    const before = map.get(ROSTER_KEY);
    const roster = deepFreeze(loadRoster(store));
    const current = roster.list[0];
    const natal = castChart(new Date(current.born), current.place.lat, current.place.lon);
    const scene = roomScene(input(natal));
    roomSvg(scene, "<svg></svg>");
    const pins = globePins(roster.list, roster.currentId);
    const arcs = globeArcs(roster.list);
    globeSvg(pins, arcs, current.place.lat, current.place.lon);
    expect(map.get(ROSTER_KEY)).toBe(before);
    expect([...map.keys()]).toEqual([ROSTER_KEY]);
  });

});

describe("Claude's 3A follow-ups", () => {
  it("1: the lock screen says how many more are inside when more are new than shown", () => {
    expect(lockMoreLine(7)).toBe("And 4 more inside.");
    expect(lockMoreLine(3)).toBeNull();
    expect(lockMoreLine(0)).toBeNull();
    expect(lockMoreLine(4)).toBe("And 1 more inside.");
    expect(LOCK_MORE).not.toMatch(PHONE_BANNED);
    for (const line of allPhoneLines()) expect(line).not.toMatch(PHONE_BANNED);
  });

  it("2: the home screen has a newest item and a newest photo to show", () => {
    const at = new Date("2026-03-20T04:00:00.000Z");
    const life = phoneLife(nyx, [nyx, io], islandLife(nyx, [nyx, io], at), at);
    expect(life.notifications[0]).toBeTruthy();
    expect(life.photos[life.photos.length - 1]).toBeTruthy();
    for (let index = 1; index < life.notifications.length; index += 1) expect(life.notifications[index - 1].date >= life.notifications[index].date).toBe(true);
  });
});

