import { describe, expect, it } from "vitest";
import { loadRoster, saveRoster, type Companion, type KeyValueStore, type Roster } from "../src/storage";

function memory(): KeyValueStore {
  const bag = new Map<string, string>();
  return {
    getItem: (key) => bag.get(key) ?? null,
    setItem: (key, value) => {
      bag.set(key, value);
    },
  };
}

const place = { label: "Perth, Australia", lat: -31.95, lon: 115.86, tz: "Australia/Perth" };

const companion: Companion = {
  id: "one",
  name: "Nyx",
  born: "2000-01-01T12:00:00.000Z",
  place,
  hatchedAt: "2026-12-01T00:00:00.000Z",
  lastSeen: "2026-12-01T00:00:00.000Z",
  cheeredDates: [],
};

describe("roster storage", () => {
  it("round-trips several companions and remembers the current one", () => {
    const store = memory();
    const roster: Roster = {
      list: [companion, { ...companion, id: "two", name: "Io" }],
      currentId: "two",
    };
    expect(saveRoster(store, roster)).toBe(true);
    expect(loadRoster(store)).toEqual(roster);
  });

  it("drops a broken save instead of crashing", () => {
    const store = memory();
    store.setItem("starborn.companions.v1", "{not json");
    expect(loadRoster(store).list).toEqual([]);
    store.setItem("starborn.companions.v1", JSON.stringify({ list: [{ name: "nope" }, companion], currentId: "missing" }));
    const loaded = loadRoster(store, new Date("2026-12-10T00:00:00.000Z"));
    expect(loaded.list.map((item) => item.id)).toEqual(["one"]);
    expect(loaded.currentId).toBe("one");
  });

  it("migrates a v1 chart without replaying back to the birth moment", () => {
    const store = memory();
    store.setItem("starborn.companions.v1", JSON.stringify({
      list: [{ id: "old", name: "Nyx", born: "1991-11-20T00:41:00.000Z", place }],
      currentId: "old",
    }));
    const when = new Date("2026-12-10T21:02:00.000Z");
    const loaded = loadRoster(store, when);
    expect(loaded.list[0]?.born).toBe("1991-11-20T00:41:00.000Z");
    expect(loaded.list[0]?.hatchedAt).toBe(when.toISOString());
    expect(loaded.list[0]?.lastSeen).toBe(when.toISOString());
    expect(loaded.list[0]?.cheeredDates).toEqual([]);
    const later = loadRoster(store, new Date("2027-01-01T00:00:00.000Z"));
    expect(later.list[0]?.hatchedAt).toBe(when.toISOString());
  });
});
