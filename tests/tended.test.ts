import { describe, expect, it } from "vitest";
import { dayCredit, TEND_BONUS } from "../src/goals";
import { islandLife } from "../src/island";
import type { Companion } from "../src/storage";
import { loadRoster } from "../src/storage";
import { addTended, cleanTended, TEND_KEEP } from "../src/tended";

function nyx(tendedDates?: Companion["tendedDates"]): Companion {
  return {
    id: "nyx",
    name: "Nyx",
    born: "2000-01-01T12:00:00.000Z",
    place: { label: "Perth, Australia", lat: -31.9505, lon: 115.8605, tz: "Australia/Perth" },
    hatchedAt: "2026-03-01T04:00:00.000Z",
    lastSeen: "2026-03-10T04:00:00.000Z",
    cheeredDates: [],
    ...(tendedDates ? { tendedDates } : {}),
  };
}

const today = new Date("2026-03-20T04:00:00.000Z");

describe("island chores your Starling notices", () => {
  it("gives a tended day a small goal nudge that stacks with a cheer", () => {
    expect(dayCredit(0, false, true) - dayCredit(0, false)).toBeCloseTo(TEND_BONUS);
    expect(dayCredit(0.5, true, true) - dayCredit(0.5, true)).toBeCloseTo(TEND_BONUS);
  });

  it("moves the goal further and writes a thank-you in that day's diary", () => {
    const plain = islandLife(nyx(), [nyx()], today);
    const cared = nyx({ "2026-03-15": "water", "2026-03-18": "fish" });
    const life = islandLife(cared, [cared], today);
    expect(life.progress).toBeCloseTo(plain.progress + 2 * TEND_BONUS);
    const watered = life.entries.find((entry) => entry.date === "2026-03-15");
    const fished = life.entries.find((entry) => entry.date === "2026-03-18");
    expect(watered?.careNote).toMatch(/water|well|soil/i);
    expect(fished?.careNote).toMatch(/fish|catch|line/i);
    expect(life.entries.filter((entry) => entry.careNote).length).toBe(2);
    expect(plain.entries.every((entry) => entry.careNote === null)).toBe(true);
  });

  it("keeps the first chore of the day and ignores bad input", () => {
    const first = addTended(undefined, "2026-03-15", "stoke");
    expect(addTended(first, "2026-03-15", "sell")).toBe(first);
    expect(addTended(first, "not-a-date", "sell")).toBe(first);
    expect(addTended(first, "2026-03-16", "dance" as never)).toBe(first);
    expect(addTended(first, "2026-03-16", "sell")).toEqual({ "2026-03-15": "stoke", "2026-03-16": "sell" });
  });

  it("cleans a saved map and keeps only the newest days", () => {
    expect(cleanTended({ "2026-03-15": "water", bad: "water", "2026-03-16": "nope" })).toEqual({ "2026-03-15": "water" });
    expect(cleanTended(["2026-03-15"])).toEqual({});
    const many: Record<string, string> = {};
    for (let i = 0; i < TEND_KEEP + 10; i++) many[new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10)] = "water";
    const kept = Object.keys(cleanTended(many));
    expect(kept).toHaveLength(TEND_KEEP);
    expect(kept[0]).toBe(new Date(Date.UTC(2024, 0, 11)).toISOString().slice(0, 10));
  });

  it("survives a save and load, and old saves without it still load", () => {
    const store = new Map<string, string>();
    const kv = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    const saved = { ...nyx({ "2026-03-15": "crack" }), tendedDates: { "2026-03-15": "crack", junk: "x" } };
    store.set("starborn.companions.v2", JSON.stringify({ list: [saved, { ...nyx(), id: "vega" }], currentId: "nyx" }));
    const roster = loadRoster(kv);
    expect(roster.list).toHaveLength(2);
    expect(roster.list[0]?.tendedDates).toEqual({ "2026-03-15": "crack" });
    expect(roster.list[1]?.tendedDates).toBeUndefined();
  });
});
