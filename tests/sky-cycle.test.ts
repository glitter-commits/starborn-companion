// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { SKY_CYCLE_KEY, autoWeather, blendAt, hourFor, loadSky, phaseOf, saveSky, weatherFor } from "../src/islands/skyCycleSetting";
import { DAY_LOOKS, lookFor, soften, weatherLook } from "../src/islands/skyCycle";

describe("time of day", () => {
  it("sits on a mood between its keyframes and blends between them", () => {
    expect(blendAt(11)).toEqual({ from: "morning", to: "morning", k: 0 });
    expect(phaseOf(blendAt(17.5))).toBe("golden");
    expect(phaseOf(blendAt(19.4))).toBe("twilight");
    expect(phaseOf(blendAt(23))).toBe("night");
    expect(phaseOf(blendAt(2))).toBe("night");
    const dusk = blendAt(16.5);
    expect(dusk.from).toBe("morning");
    expect(dusk.to).toBe("golden");
    expect(dusk.k).toBeGreaterThan(0);
    expect(dusk.k).toBeLessThan(1);
  });

  it("blends continuously, with no jumps at keyframes or midnight", () => {
    let prev = lookFor(blendAt(0));
    for (let h = 0.05; h <= 24; h += 0.05) {
      const look = lookFor(blendAt(h));
      expect(Math.abs(look.sun - prev.sun)).toBeLessThan(.05);
      expect(Math.abs(look.stars - prev.stars)).toBeLessThan(.06);
      prev = look;
    }
  });

  it("pins chosen moods and follows the clock by default", () => {
    expect(phaseOf(blendAt(hourFor("golden")))).toBe("golden");
    expect(phaseOf(blendAt(hourFor("night")))).toBe("night");
    expect(hourFor("clock", new Date(2026, 11, 20, 18, 30))).toBeCloseTo(18.5);
    const h = hourFor("cycle");
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThan(24);
  });

  it("brings out stars, glow and fireflies only after dark", () => {
    expect(DAY_LOOKS.morning.fireflies).toBe(0);
    expect(DAY_LOOKS.golden.stars).toBe(0);
    expect(DAY_LOOKS.night.fireflies).toBe(1);
    expect(DAY_LOOKS.night.glow).toBeGreaterThan(DAY_LOOKS.twilight.glow);
    expect(DAY_LOOKS.twilight.glow).toBeGreaterThan(DAY_LOOKS.morning.glow);
  });

  it("is gentler on islands that are already dark, without dimming their stars", () => {
    const night = DAY_LOOKS.night;
    const soft = soften(night, 1);
    expect(soft.sun).toBeGreaterThan(night.sun);
    expect(soft.skyTint[0]).toBeGreaterThan(night.skyTint[0]);
    expect(soft.stars).toBe(night.stars);
    expect(soften(night, 0).sun).toBeCloseTo(night.sun);
  });
});

describe("weather", () => {
  it("thickens the fog and rains only in drizzle", () => {
    expect(weatherLook("drizzle").fog).toBeGreaterThan(1);
    expect(weatherLook("drizzle").rain).toBe(1);
    expect(weatherLook("clear").rain).toBe(0);
    expect(weatherLook("stars").meteors).toBe(1);
  });

  it("keeps shooting stars for the evening in auto mode", () => {
    for (let d = 1; d <= 60; d++) for (let h = 5; h < 18; h++) expect(autoWeather(new Date(2026, 0, d, h))).not.toBe("stars");
    const kinds = new Set<string>();
    for (let d = 1; d <= 60; d++) for (const h of [9, 20, 23]) kinds.add(autoWeather(new Date(2026, 0, d, h)));
    expect(kinds).toEqual(new Set(["clear", "drizzle", "stars"]));
    expect(weatherFor("drizzle")).toBe("drizzle");
  });
});

describe("settings", () => {
  beforeEach(() => localStorage.clear());
  it("defaults to the clock and surprise weather, and keeps a choice", () => {
    expect(loadSky()).toEqual({ time: "clock", weather: "auto" });
    saveSky({ time: "night", weather: "stars" });
    expect(loadSky()).toEqual({ time: "night", weather: "stars" });
    localStorage.setItem(SKY_CYCLE_KEY, '{"time":"noon","weather":"hail"}');
    expect(loadSky()).toEqual({ time: "clock", weather: "auto" });
  });
});
