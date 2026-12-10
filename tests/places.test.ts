import { describe, expect, it } from "vitest";
import { CITIES, searchCities, suggestedCities } from "../src/places";

describe("city search", () => {
  it("offers a first handful, then matches a typed city", () => {
    expect(suggestedCities().map((city) => city.city)).toContain("Melbourne");
    expect(searchCities("melb")[0]?.city).toBe("Melbourne");
    expect(searchCities("zzz")).toEqual([]);
    const york = searchCities("york").map((city) => city.city);
    expect(york).toContain("New York");
  });

  it("uses real timezones and coordinates", () => {
    const seen = new Set<string>();
    for (const city of CITIES) {
      expect(city.lat).toBeGreaterThanOrEqual(-90);
      expect(city.lat).toBeLessThanOrEqual(90);
      expect(city.lon).toBeGreaterThanOrEqual(-180);
      expect(city.lon).toBeLessThanOrEqual(180);
      expect(() => new Intl.DateTimeFormat("en-US", { timeZone: city.tz })).not.toThrow();
      const key = `${city.city}|${city.region}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });
});
