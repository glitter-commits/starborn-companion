import { describe, expect, it } from "vitest";
import { loadRoster, saveRoster, type KeyValueStore, type Roster } from "../src/storage";

function memory(): KeyValueStore & { dump(): string | null } {
  const bag = new Map<string, string>();
  return {
    getItem: (key) => bag.get(key) ?? null,
    setItem: (key, value) => {
      bag.set(key, value);
    },
    dump: () => bag.get("starborn.companions.v1") ?? null,
  };
}

const companion = {
  id: "one",
  name: "Nyx",
  born: "2000-01-01T12:00:00.000Z",
  place: { label: "Perth, Australia", lat: -31.95, lon: 115.86, tz: "Australia/Perth" },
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
    const loaded = loadRoster(store);
    expect(loaded.list).toEqual([companion]);
    expect(loaded.currentId).toBe("one");
  });
});
