import { describe, expect, it } from "vitest";
import { findAspect, shortestArc } from "../src/aspects";
import { castChart, tropicalLongitude } from "../src/chart";
import { COPY_TABLES, REACTION } from "../src/copy";
import { cleanName, formatBirth, formatLongitude, signOf } from "../src/format";
import { composeDaily, pickSkyAspect, presentMessage, scramble, type NatalPoint } from "../src/reading";
import type { BodyName } from "../src/chart";
import type { Companion } from "../src/storage";
import { zonedToUtc } from "../src/time";

const BANNED = /miss you|missed you|\bsad\b|come back|don't leave|\bstreak\b|\bdecay\b|abandoned|\blonely\b/i;

function sky(partial: Partial<Record<BodyName, number>>): Record<BodyName, number> {
  return {
    Sun: 0,
    Moon: 200,
    Mercury: 140,
    Venus: 180,
    Mars: 210,
    Jupiter: 230,
    Saturn: 255,
    ...partial,
  };
}

const natalPoints: Record<NatalPoint, number> = { Sun: 10, Moon: 40, Ascendant: 70 };

describe("aspects", () => {
  it("measures the short way around the wheel", () => {
    expect(shortestArc(350, 10)).toBeCloseTo(20, 6);
    expect(findAspect(0, 10, 3)).toBeNull();
    expect(findAspect(0, 2, 3)?.name).toBe("conjunct");
    expect(findAspect(0, 90, 3)?.name).toBe("square");
    expect(findAspect(10, 190, 3)?.name).toBe("opposite");
  });

  it("ranks by orb over the allowed orb, and keeps the Moon out of the event", () => {
    const tightSaturn = pickSkyAspect(sky({ Saturn: 10.2, Venus: 42.7 }), natalPoints);
    expect(tightSaturn?.planet).toBe("Saturn");
    expect(tightSaturn?.point).toBe("Sun");

    const closerFraction = pickSkyAspect(sky({ Saturn: 11.4, Venus: 42 }), natalPoints);
    expect(closerFraction?.planet).toBe("Venus");
    expect(closerFraction?.point).toBe("Moon");

    expect(pickSkyAspect(sky({ Saturn: 12.2, Venus: 44 }), natalPoints)).toBeNull();
    expect(pickSkyAspect(sky({ Moon: 10 }), natalPoints)).toBeNull();
  });
});

describe("daily text", () => {
  const companion: Companion = {
    id: "nyx",
    name: "Nyx",
    born: "2000-01-01T12:00:00.000Z",
    place: { label: "London, United Kingdom", lat: 51.5072, lon: -0.1276, tz: "Europe/London" },
    hatchedAt: "2024-01-01T00:00:00.000Z",
    lastSeen: "2024-01-01T00:00:00.000Z",
    cheeredDates: [],
  };

  it("scrambles longer words without changing the line on a second pass", () => {
    const plain = "Hello wonderful morning friend";
    const once = scramble(plain);
    expect(once).toBe(scramble(plain));
    expect(once).not.toBe(plain);
    expect(once).toContain("Hello");
  });

  it("says why a text was written, and scrambles only while Mercury is retrograde", () => {
    const retro = composeDaily(companion, castChart(new Date(companion.born), 51.5072, -0.1276), new Date("2024-08-15T12:00:00.000Z"));
    const direct = composeDaily(companion, castChart(new Date(companion.born), 51.5072, -0.1276), new Date("2026-12-10T12:00:00.000Z"));
    expect(retro.mercuryRetrograde).toBe(true);
    expect(retro.message).toContain("Mercury is walking backwards");
    expect(retro.message).not.toBe(presentMessage("untouched", false));
    expect(direct.mercuryRetrograde).toBe(false);
    expect(direct.message).not.toContain("walking backwards");
    expect(retro.why.startsWith("Why they reached out:")).toBe(true);
    expect(direct.why.startsWith("Why they reached out:")).toBe(true);
    expect(retro.characterLine).toBe(`${companion.name} walks the island either way. The story doesn't wait.`);
    expect(direct.characterLine).toBe(retro.characterLine);
    expect(retro.brief.goal.length).toBeGreaterThan(0);
    expect(retro.mood.length).toBeGreaterThan(0);
    for (const text of [retro.message, retro.why, retro.mood, retro.characterLine, retro.moodReason, direct.message]) {
      expect(text).not.toMatch(BANNED);
    }
  });

  it("reads a Perth morning as noon that day in Perth", () => {
    const perth: Companion = {
      id: "perth",
      name: "Quoll",
      born: "2000-01-01T00:00:00.000Z",
      place: { label: "Perth, Australia", lat: -31.9505, lon: 115.8605, tz: "Australia/Perth" },
      hatchedAt: "2024-01-01T00:00:00.000Z",
      lastSeen: "2024-01-01T00:00:00.000Z",
      cheeredDates: [],
    };
    const natal = castChart(new Date(perth.born), perth.place.lat, perth.place.lon);
    const morning = zonedToUtc(2024, 6, 15, 8, 0, "Australia/Perth");
    const noon = zonedToUtc(2024, 6, 15, 12, 0, "Australia/Perth");
    const fromMorning = composeDaily(perth, natal, morning);
    const fromNoon = composeDaily(perth, natal, noon);
    expect(fromMorning.brief.skyIso).toBe(noon.toISOString());
    expect(fromMorning.brief.moonSignToday).toBe(fromNoon.brief.moonSignToday);
    expect(fromMorning.brief.moonSignToday).toBe(signOf(tropicalLongitude("Moon", noon)));
  });
});

describe("copy and formatting", () => {
  it("gives every sign its own line and stays clear of guilt language", () => {
    for (const [name, table] of Object.entries(COPY_TABLES)) {
      expect(table, name).toHaveLength(12);
      expect(new Set(table).size, name).toBe(12);
      for (const line of table) expect(line, name).not.toMatch(BANNED);
    }
    for (const line of Object.values(REACTION)) expect(line).not.toMatch(BANNED);
  });

  it("formats a longitude inside its sign", () => {
    expect(signOf(0)).toBe("Aries");
    expect(signOf(30)).toBe("Taurus");
    expect(formatLongitude(280.368909)).toBe("10°22′ Capricorn");
    expect(cleanName("  Nyx   of   night  ")).toBe("Nyx of night");
    expect(cleanName("a".repeat(40))).toHaveLength(24);
  });

  it("prints a birth clock in the birthplace zone", () => {
    expect(formatBirth("1994-03-27T20:00:00.000Z", "Asia/Hong_Kong")).toContain("28 Mar 1994");
  });
});
