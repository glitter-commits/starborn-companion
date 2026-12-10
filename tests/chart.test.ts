import { describe, expect, it } from "vitest";
import {
  ascendantLongitude,
  castChart,
  isRetrograde,
  midheavenLongitude,
  tropicalLongitude,
  trueObliquity,
  type BodyName,
} from "../src/chart";
import { signOf } from "../src/format";

/**
 * Geocentric apparent ecliptic-of-date longitudes from the JPL Horizons
 * observer table (centre 500@399, quantity 31), as published in the Horizons
 * column of https://asterwise.com/accuracy/ on 10 December 2026.
 * A wrong equinox, a heliocentric longitude, or the old low-precision formula
 * misses these by a large margin. Checked on 10 December 2026, the wrapper
 * stayed inside 10 arcseconds of these values. The tolerance below is 0.01°
 * (36 arcseconds), which still leaves a margin and rejects a wrong equinox.
 */
const JPL: { iso: string; longitudes: Record<BodyName, number> }[] = [
  {
    iso: "1950-01-01T00:00:00.000Z",
    longitudes: {
      Sun: 280.00483,
      Moon: 61.415409,
      Mercury: 299.447252,
      Venus: 316.979477,
      Mars: 182.211197,
      Jupiter: 306.505325,
      Saturn: 169.437422,
    },
  },
  {
    iso: "1969-07-20T20:17:00.000Z",
    longitudes: {
      Sun: 117.91073,
      Moon: 187.873753,
      Mercury: 115.842899,
      Venus: 75.037409,
      Mars: 242.773283,
      Jupiter: 180.746224,
      Saturn: 38.097996,
    },
  },
  {
    iso: "2000-01-01T12:00:00.000Z",
    longitudes: {
      Sun: 280.368909,
      Moon: 223.323786,
      Mercury: 271.88927,
      Venus: 241.565779,
      Mars: 327.963292,
      Jupiter: 25.253069,
      Saturn: 40.395637,
    },
  },
  {
    iso: "2024-04-08T18:17:00.000Z",
    longitudes: {
      Sun: 19.397794,
      Moon: 19.360251,
      Mercury: 24.799554,
      Venus: 4.441779,
      Mars: 343.049334,
      Jupiter: 49.045141,
      Saturn: 344.454938,
    },
  },
  {
    iso: "2026-09-05T00:00:00.000Z",
    longitudes: {
      Sun: 162.466148,
      Moon: 81.376294,
      Mercury: 170.075734,
      Venus: 206.256921,
      Mars: 105.9192,
      Jupiter: 134.5344,
      Saturn: 13.446053,
    },
  },
];

const BODIES: BodyName[] = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];

function circularDelta(actual: number, expected: number): number {
  const delta = Math.abs(actual - expected) % 360;
  return delta > 180 ? 360 - delta : delta;
}

describe("tropical longitudes against JPL Horizons", () => {
  for (const row of JPL) {
    it(row.iso, () => {
      const date = new Date(row.iso);
      for (const body of BODIES) {
        const actual = tropicalLongitude(body, date);
        const expected = row.longitudes[body];
        const delta = circularDelta(actual, expected);
        expect(delta, `${body} got ${actual} expected ${expected}`).toBeLessThan(0.01);
      }
    });
  }

  it("puts the J2000 noon Sun in Capricorn and the Moon in Scorpio", () => {
    const date = new Date("2000-01-01T12:00:00.000Z");
    expect(signOf(tropicalLongitude("Sun", date))).toBe("Capricorn");
    expect(signOf(tropicalLongitude("Moon", date))).toBe("Scorpio");
  });
});

describe("retrograde", () => {
  it("never marks the Sun or the Moon retrograde", () => {
    const date = new Date("2000-01-01T12:00:00.000Z");
    expect(isRetrograde("Sun", date)).toBe(false);
    expect(isRetrograde("Moon", date)).toBe(false);
  });

  it("matches published Mercury stations and Saturn's motion at J2000", () => {
    expect(isRetrograde("Mercury", new Date("2024-08-15T12:00:00.000Z"))).toBe(true);
    expect(isRetrograde("Mercury", new Date("2024-09-15T12:00:00.000Z"))).toBe(false);
    expect(isRetrograde("Mercury", new Date("2025-11-20T12:00:00.000Z"))).toBe(true);
    expect(isRetrograde("Mercury", new Date("2026-07-10T12:00:00.000Z"))).toBe(true);
    expect(isRetrograde("Mercury", new Date("2026-12-10T12:00:00.000Z"))).toBe(false);
    expect(isRetrograde("Saturn", new Date("2000-01-01T12:00:00.000Z"))).toBe(true);
    expect(isRetrograde("Jupiter", new Date("2000-01-01T12:00:00.000Z"))).toBe(false);
    expect(isRetrograde("Mercury", new Date("2000-01-01T12:00:00.000Z"))).toBe(false);
  });
});

describe("ascendant and midheaven", () => {
  it("puts the ascendant a quarter circle from the midheaven on the equator", () => {
    expect(midheavenLongitude(0, 23.44)).toBeCloseTo(0, 6);
    expect(ascendantLongitude(0, 0, 23.44)).toBeCloseTo(90, 6);
    expect(midheavenLongitude(90, 23.44)).toBeCloseTo(90, 6);
    expect(ascendantLongitude(90, 0, 23.44)).toBeCloseTo(180, 6);
  });

  it("moves the ascendant with latitude", () => {
    const north = ascendantLongitude(0, 51, 23.44);
    const south = ascendantLongitude(0, -51, 23.44);
    expect(north).toBeGreaterThan(90);
    expect(north).toBeLessThan(150);
    expect(south).toBeGreaterThan(30);
    expect(south).toBeLessThan(90);
    expect(north).not.toBeCloseTo(south, 1);
  });

  it("rejects a polar latitude", () => {
    expect(() => castChart(new Date("2000-01-01T12:00:00.000Z"), 90, 0)).toThrow(RangeError);
  });

  it("keeps the Sun and changes the ascendant when the place changes", () => {
    const when = new Date("2026-12-10T12:00:00.000Z");
    const london = castChart(when, 51.5072, -0.1276);
    const sydney = castChart(when, -33.8688, 151.2093);
    expect(london.planets.Sun.lon).toBeCloseTo(sydney.planets.Sun.lon, 6);
    expect(circularDelta(london.ascendant, sydney.ascendant)).toBeGreaterThan(1);
  });

  it("matches the published Jackson Wang chart", () => {
    // 28 March 1994, 04:00 Asia/Hong_Kong = 27 March 1994 20:00 UTC.
    // Planets from astrotheme and astro-charts, which agree to about an arcminute.
    // Angles are 20°41′ Aquarius and 1°20′ Sagittarius on astrotheme; astro-charts
    // is two arcminutes earlier, so the angle gate allows the unpublished atlas point.
    const when = new Date("1994-03-27T20:00:00.000Z");
    const chart = castChart(when, 22.3193, 114.1694);
    const expected: Record<BodyName, number> = {
      Sun: 6 + 55 / 60,
      Moon: 180 + 12 + 9 / 60,
      Mercury: 330 + 10 + 48 / 60,
      Venus: 23 + 52 / 60,
      Mars: 330 + 16,
      Jupiter: 210 + 13 + 31 / 60,
      Saturn: 330 + 6 + 52 / 60,
    };
    for (const body of BODIES) {
      const delta = circularDelta(chart.planets[body].lon, expected[body]);
      expect(delta, body).toBeLessThan(0.05);
    }
    expect(chart.planets.Jupiter.retrograde).toBe(true);
    expect(circularDelta(chart.ascendant, 300 + 20 + 41 / 60)).toBeLessThan(0.1);
    expect(circularDelta(chart.midheaven, 240 + 1 + 20 / 60)).toBeLessThan(0.1);
    expect(signOf(chart.ascendant)).toBe("Aquarius");
    expect(signOf(chart.midheaven)).toBe("Sagittarius");
  });

  it("matches the published Singapore rising example near the equator", () => {
    // 12 April 1994, 07:42 Asia/Singapore. AstralHoro publishes 1°43′ Taurus
    // for this worked example. It is a regression for the horizon formula.
    const when = new Date("1994-04-11T23:42:00.000Z");
    const chart = castChart(when, 1.3521, 103.8198);
    expect(signOf(chart.ascendant)).toBe("Taurus");
    expect(circularDelta(chart.ascendant, 30 + 1 + 43 / 60)).toBeLessThan(0.05);
  });

  it("matches the Melbourne natal fixture for 20 November 1991, 11:41", () => {
    // Australia/Melbourne was on AEDT (UTC+11), so 11:41 local is 00:41 UTC.
    const when = new Date("1991-11-20T00:41:00.000Z");
    const chart = castChart(when, -37.8136, 144.9631);
    const arcminutes = (value: number) => value / 60;
    expect(circularDelta(chart.planets.Sun.lon, 210 + 27 + 11 / 60)).toBeLessThan(arcminutes(2));
    expect(circularDelta(chart.planets.Moon.lon, 30 + 1 + 40 / 60)).toBeLessThan(arcminutes(6));
    expect(circularDelta(chart.ascendant, 300 + 14 + 33 / 60)).toBeLessThan(arcminutes(2));
    expect(circularDelta(chart.midheaven, 210 + 6 + 4 / 60)).toBeLessThan(arcminutes(2));
    expect(signOf(chart.planets.Sun.lon)).toBe("Scorpio");
    expect(signOf(chart.planets.Moon.lon)).toBe("Taurus");
    expect(signOf(chart.ascendant)).toBe("Aquarius");
    expect(signOf(chart.midheaven)).toBe("Scorpio");
  });
});

describe("obliquity", () => {
  it("returns about 23.44 degrees for 2026", () => {
    const obliquity = trueObliquity(new Date("2026-06-01T00:00:00.000Z"));
    expect(obliquity).toBeGreaterThan(23.43);
    expect(obliquity).toBeLessThan(23.45);
  });
});
