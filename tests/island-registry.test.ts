/** Zodiac island registry (islands.json) and the real-sky island calendar: zodiac season and lunar phase. */
import { describe, expect, it } from "vitest";
import roomsJson from "../src/room/art/rooms.json";
import { PILOT_SIGNS } from "../src/room/pilotPrefs";
import {
  ISLANDS,
  ISLAND_CONFIG,
  ISLAND_UNLOCKS,
  buildIslands,
  islandFor,
  islandsWithActivity,
  validateIslandConfig,
  type RawIslandConfig,
} from "../src/islands/islandConfig";
import { MOON_EVENT_ORB, MOON_PHASES, lunarPhase, skyCalendarAt, zodiacSeason } from "../src/islands/skyCalendar";

const ROOM_KEYS = Object.keys(roomsJson.rooms);
const BANNED = /miss you|missed you|\bsad\b|come back|don't leave|do not leave|\bstreak\b|\bdecay\b|abandoned|\blonely\b|\bugly\b|\bfat\b|\bskinny\b|\bstupid\b|\bhate\b|\bworthless\b|\bpathetic\b|you were gone|while you were away/i;
const ILANDS = /Where Worlds Meet|World We Share/i;
const copy = (): RawIslandConfig => JSON.parse(JSON.stringify(ISLAND_CONFIG)) as RawIslandConfig;

describe("zodiac island registry", () => {
  it("is sound: twelve islands in zodiac order, each on a painted room, no problems reported", () => {
    expect(validateIslandConfig(ISLAND_CONFIG, ROOM_KEYS)).toEqual([]);
    expect(ISLANDS.map((island) => island.id)).toEqual([...PILOT_SIGNS]);
    ISLANDS.forEach((island, index) => expect(island.index).toBe(index));
  });

  it("follows the zodiac's element, modality and traditional ruler pattern", () => {
    expect(ISLANDS.map((i) => i.element).slice(0, 4)).toEqual(["fire", "earth", "air", "water"]);
    expect(ISLANDS.map((i) => i.modality).slice(0, 3)).toEqual(["cardinal", "fixed", "mutable"]);
    expect(islandFor("scorpio").ruler).toBe("Mars");
    expect(islandFor("aquarius").ruler).toBe("Saturn");
    expect(islandFor("pisces").ruler).toBe("Jupiter");
  });

  it("resolves activity ids into the shared catalogue, so islands reuse one definition", () => {
    for (const island of ISLANDS) {
      for (const activity of island.activities) expect(ISLAND_CONFIG.activities[activity.id]?.name).toBe(activity.name);
    }
    expect(islandsWithActivity("gather")).toHaveLength(12);
    expect(islandsWithActivity("tea-making").map((i) => i.id)).toEqual(["taurus", "cancer", "libra"]);
    expect(islandsWithActivity("no-such-thing")).toEqual([]);
  });

  it("keeps every find and keepsake id unique across all islands", () => {
    const ids = ISLANDS.flatMap((island) => [...island.finds.map((f) => f.id), ...island.keepsakes.map((k) => k.id)]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("wraps any sign index and falls back to Aries for an unknown name", () => {
    expect(islandFor(0).id).toBe("aries");
    expect(islandFor(11).id).toBe("pisces");
    expect(islandFor(12).id).toBe("aries");
    expect(islandFor(-1).id).toBe("pisces");
    expect(islandFor("nope" as never).id).toBe("aries");
  });

  it("reports each kind of broken config in plain words", () => {
    const outOfOrder = copy();
    [outOfOrder.islands[0], outOfOrder.islands[1]] = [outOfOrder.islands[1]!, outOfOrder.islands[0]!];
    expect(validateIslandConfig(outOfOrder, ROOM_KEYS).join(" ")).toMatch(/should be "aries"/);

    const noRoom = copy();
    noRoom.islands[3]!.room = "atlantis";
    expect(validateIslandConfig(noRoom, ROOM_KEYS).join(" ")).toMatch(/"atlantis", which has no painted art/);

    const unknownActivity = copy();
    unknownActivity.islands[5]!.activities.push("skydiving");
    expect(validateIslandConfig(unknownActivity, ROOM_KEYS).join(" ")).toMatch(/"skydiving", which is not in the catalogue/);

    const duplicate = copy();
    duplicate.islands[2]!.finds[0]!.id = duplicate.islands[0]!.finds[0]!.id;
    expect(validateIslandConfig(duplicate, ROOM_KEYS).join(" ")).toMatch(/used twice/);

    const wrongElement = copy();
    wrongElement.islands[0]!.element = "water";
    expect(validateIslandConfig(wrongElement, ROOM_KEYS).join(" ")).toMatch(/element should be fire/);

    const short = copy();
    short.islands.pop();
    expect(validateIslandConfig(short, ROOM_KEYS).join(" ")).toMatch(/Expected 12 islands, found 11/);

    const badKind = copy();
    badKind.activities.gather!.kind = "grind";
    expect(validateIslandConfig(badKind, ROOM_KEYS).join(" ")).toMatch(/unknown kind "grind"/);
  });

it("gives every island exactly two keepsakes and the system it unlocks, with ids slugged from the names", () => {
    expect(ISLANDS).toHaveLength(12);
    ISLANDS.forEach((island, index) => {
      expect(island.keepsakes, island.id).toHaveLength(2);
      expect(island.keepsake, island.id).toEqual(island.keepsakes[0]);
      expect(island.unlocks, island.id).toBe(ISLAND_UNLOCKS[index]);
      for (const keepsake of island.keepsakes) {
        const slug = keepsake.name.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        expect(keepsake.id, keepsake.name).toBe(island.id + "-" + slug);
      }
    });
    expect(ISLANDS[11]!.keepsakes[1]).toEqual({ id: "pisces-deadmau5-head", name: "Deadmau5 Head" });
    expect(new Set(ISLANDS.map((island) => island.unlocks)).size).toBe(12);
  });

  it("reports an island without two keepsakes, or with the wrong unlock, in plain words", () => {
    const one = copy();
    one.islands[4]!.keepsakes.pop();
    expect(validateIslandConfig(one, ROOM_KEYS).join(" ")).toMatch(/should have exactly 2 keepsakes, found 1/);

    const none = copy();
    delete (none.islands[0] as { keepsakes?: unknown }).keepsakes;
    expect(validateIslandConfig(none, ROOM_KEYS).join(" ")).toMatch(/should have exactly 2 keepsakes, found 0/);

    const wrong = copy();
    wrong.islands[2]!.unlocks = "Gardening";
    expect(validateIslandConfig(wrong, ROOM_KEYS).join(" ")).toMatch(/unlocks should be "Trading"/);

    const clash = copy();
    clash.islands[1]!.keepsakes[1]!.id = clash.islands[0]!.keepsakes[0]!.id;
    expect(validateIslandConfig(clash, ROOM_KEYS).join(" ")).toMatch(/used twice/);
  });

  it("builds islands from any valid config, not only the shipped one", () => {
    const renamed = copy();
    renamed.islands[0]!.name = "Test Rock";
    expect(buildIslands(renamed)[0]!.name).toBe("Test Rock");
    expect(ISLANDS[0]!.name).not.toBe("Test Rock");
  });

  it("uses guilt-free names only", () => {
    const words = ISLANDS.flatMap((i) => [i.name, ...i.finds.map((f) => f.name), ...i.keepsakes.map((k) => k.name), i.unlocks, ...i.activities.map((a) => a.name)]);
    for (const word of words) {
      expect(word).not.toMatch(BANNED);
      expect(word).not.toMatch(ILANDS);
    }
  });
});

describe("island calendar: zodiac season", () => {
  it("is the Sun's tropical sign, with how far through the season it is", () => {
    expect(zodiacSeason(0).island.id).toBe("aries");
    expect(zodiacSeason(29.99).island.id).toBe("aries");
    expect(zodiacSeason(30).island.id).toBe("taurus");
    expect(zodiacSeason(359.5).island.id).toBe("pisces");
    expect(zodiacSeason(-0.5).island.id).toBe("pisces");
    expect(zodiacSeason(720 + 45).island.id).toBe("taurus");
    const mid = zodiacSeason(255);
    expect(mid.island.id).toBe("sagittarius");
    expect(mid.degree).toBeCloseTo(15, 9);
    expect(mid.progress).toBeCloseTo(0.5, 9);
  });
});

describe("island calendar: lunar phase", () => {
  it("names all eight phases at their centres", () => {
    MOON_PHASES.forEach((name, index) => {
      const phase = lunarPhase(100, 100 + index * 45);
      expect(phase.name).toBe(name);
      expect(phase.index).toBe(index);
    });
  });

  it("splits phases half-way between centres, wrapping New Moon across 0", () => {
    expect(lunarPhase(0, 22.4).name).toBe("New Moon");
    expect(lunarPhase(0, 22.6).name).toBe("Waxing Crescent");
    expect(lunarPhase(0, 337.6).name).toBe("New Moon");
    expect(lunarPhase(0, 337.4).name).toBe("Waning Crescent");
    expect(lunarPhase(350, 10).elongation).toBeCloseTo(20, 9);
  });

  it("lights the disc from the elongation and knows waxing from waning", () => {
    expect(lunarPhase(0, 0).illumination).toBeCloseTo(0, 9);
    expect(lunarPhase(0, 90).illumination).toBeCloseTo(0.5, 9);
    expect(lunarPhase(0, 180).illumination).toBeCloseTo(1, 9);
    expect(lunarPhase(0, 90).waxing).toBe(true);
    expect(lunarPhase(0, 270).waxing).toBe(false);
  });

  it("flags the nights of new and full Moon within the orb, and nothing else", () => {
    expect(lunarPhase(0, MOON_EVENT_ORB).event).toBe("new");
    expect(lunarPhase(0, 360 - MOON_EVENT_ORB).event).toBe("new");
    expect(lunarPhase(0, 180 + MOON_EVENT_ORB).event).toBe("full");
    expect(lunarPhase(0, MOON_EVENT_ORB + 0.1).event).toBeNull();
    expect(lunarPhase(0, 90).event).toBeNull();
  });
});

describe("island calendar: the real sky", () => {
  it("passes injected longitudes straight through", () => {
    const at = new Date("2030-01-01T00:00:00Z");
    const sky = skyCalendarAt(at, (body) => (body === "Sun" ? 95 : 275));
    expect(sky.at).toBe(at);
    expect(sky.season.island.id).toBe("cancer");
    expect(sky.moon.name).toBe("Full Moon");
    expect(sky.moon.event).toBe("full");
  });

  it("finds the Sun in Aries just after the March 2026 equinox, and in Pisces the day before", () => {
    expect(skyCalendarAt(new Date("2026-03-19T12:00:00Z")).season.island.id).toBe("pisces");
    expect(skyCalendarAt(new Date("2026-03-21T12:00:00Z")).season.island.id).toBe("aries");
  });

  it("sees the full Moon of the 3 March 2026 total lunar eclipse and the new Moon of the 12 August 2026 solar eclipse", () => {
    const full = skyCalendarAt(new Date("2026-03-03T11:33:00Z")).moon;
    expect(full.name).toBe("Full Moon");
    expect(full.event).toBe("full");
    expect(full.illumination).toBeGreaterThan(0.99);
    const fresh = skyCalendarAt(new Date("2026-08-12T17:46:00Z")).moon;
    expect(fresh.name).toBe("New Moon");
    expect(fresh.event).toBe("new");
    expect(fresh.illumination).toBeLessThan(0.01);
  });
});
