/** Phase 6.3: the starborn.islands.v1 save and the I1 open-island rule. */
import { describe, expect, it } from "vitest";
import { castChart } from "../src/chart";
import { GOAL_SPAN, finishedGoalCount } from "../src/goals";
import { zodiacSeason } from "../src/islands/skyCalendar";
import {
  ISLANDS_KEY,
  chooseIsland,
  choosableIslands,
  emptyIslandSave,
  hatchIslands,
  isIslandOpen,
  keptOpenIslands,
  loadIslandSave,
  mergeIslandSaves,
  openAtHatch,
  openIslands,
  parseIslandSave,
  recordFinishedGoals,
  saveIslandSave,
  syncIslands,
  type IslandSave,
  type StarlingSigns,
} from "../src/islands/islandSave";
import type { KeyValueStore } from "../src/storage";

const AT = "2026-12-14T12:00:00.000Z";
const LATER = "2027-01-20T12:00:00.000Z";

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return { data, getItem: (key) => (key in data ? data[key]! : null), setItem: (key, value) => void (data[key] = value) };
}

// Sun Aries, Moon Cancer, Rising Libra.
const ARI: StarlingSigns = { id: "a", sun: 0, moon: 3, rising: 6 };
// Sun Taurus, Moon Taurus, Rising Pisces: two of its islands are the same.
const TAU: StarlingSigns = { id: "b", sun: 1, moon: 1, rising: 11 };

describe("hatch", () => {
  it("opens a Starling's Sun, Moon and Rising islands, folding repeats", () => {
    expect(hatchIslands(ARI)).toEqual(["aries", "cancer", "libra"]);
    expect(hatchIslands(TAU)).toEqual(["taurus", "pisces"]);
    const save = openAtHatch(emptyIslandSave(), ARI, AT);
    expect(keptOpenIslands(save)).toEqual(["aries", "cancer", "libra"]);
    expect(save.opened.aries).toEqual({ by: "hatch", at: AT });
  });

  it("skips the Rising island when the birth time is not known", () => {
    expect(hatchIslands({ ...ARI, risingKnown: false })).toEqual(["aries", "cancer"]);
  });

  it("wraps sign indexes and ignores ones that are not numbers", () => {
    expect(hatchIslands({ id: "x", sun: 12, moon: -1, rising: Number.NaN })).toEqual(["aries", "pisces"]);
  });

  it("does not change the save it was given", () => {
    const before = emptyIslandSave();
    openAtHatch(before, ARI, AT);
    expect(before).toEqual(emptyIslandSave());
  });
});

describe("multiple Starlings", () => {
  it("open the union of their islands", () => {
    const save = syncIslands(emptyIslandSave(), [ARI, TAU], {}, AT);
    expect(keptOpenIslands(save)).toEqual(["aries", "taurus", "cancer", "libra", "pisces"]);
  });

  it("an island two Starlings share keeps the first reason and time", () => {
    const first = openAtHatch(emptyIslandSave(), ARI, AT);
    const second = openAtHatch(first, { id: "c", sun: 0, moon: 0, rising: 0 }, LATER);
    expect(second.opened.aries).toEqual({ by: "hatch", at: AT });
  });

  it("each Starling's finished goals add their own choices", () => {
    const save = syncIslands(emptyIslandSave(), [ARI, TAU], { a: 2, b: 1 }, AT);
    expect(save.choices).toBe(3);
    expect(save.goalsCounted).toEqual({ a: 2, b: 1 });
  });
});

describe("season", () => {
  const sunIn = (sign: number) => zodiacSeason(sign * 30 + 10).island.id;

  it("the current season's island is open while its season lasts", () => {
    const save = openAtHatch(emptyIslandSave(), ARI, AT);
    const season = sunIn(9); // Capricorn season
    expect(season).toBe("capricorn");
    expect(isIslandOpen(save, "capricorn", season)).toBe(true);
    expect(openIslands(save, season)).toEqual(["aries", "cancer", "libra", "capricorn"]);
    // Being in season does not write anything into the save.
    expect(save.opened.capricorn).toBeUndefined();
  });

  it("on a season change the new island opens and the old one closes unless it was opened another way", () => {
    const save = openAtHatch(emptyIslandSave(), ARI, AT);
    expect(isIslandOpen(save, "capricorn", sunIn(9))).toBe(true);
    expect(isIslandOpen(save, "capricorn", sunIn(10))).toBe(false);
    expect(isIslandOpen(save, "aquarius", sunIn(10))).toBe(true);
    // Cancer season ends, but Cancer is this Starling's Moon island, so it stays.
    expect(isIslandOpen(save, "cancer", sunIn(3))).toBe(true);
    expect(isIslandOpen(save, "cancer", sunIn(4))).toBe(true);
  });

  it("a season island chosen with a goal stays after its season", () => {
    let save = recordFinishedGoals(openAtHatch(emptyIslandSave(), ARI, AT), { a: 1 });
    expect(choosableIslands(save)).toContain("capricorn");
    const result = chooseIsland(save, "capricorn", AT);
    expect(result.ok).toBe(true);
    save = result.save;
    expect(isIslandOpen(save, "capricorn", sunIn(10))).toBe(true);
  });

  it("with no season known, only kept islands are open", () => {
    expect(openIslands(openAtHatch(emptyIslandSave(), TAU, AT), null)).toEqual(["taurus", "pisces"]);
  });
});

describe("goal choices", () => {
  it("a finished goal gives exactly one choice, and recording the same count again gives nothing more", () => {
    let save = recordFinishedGoals(emptyIslandSave(), { a: 1 });
    expect(save.choices).toBe(1);
    save = recordFinishedGoals(save, { a: 1 });
    expect(save.choices).toBe(1);
    save = recordFinishedGoals(save, { a: 3 });
    expect(save.choices).toBe(3);
  });

  it("a count that drops never takes a choice back", () => {
    const save = recordFinishedGoals(recordFinishedGoals(emptyIslandSave(), { a: 2 }), { a: 0 });
    expect(save.choices).toBe(2);
    expect(save.goalsCounted.a).toBe(2);
  });

  it("ignores counts that are not real numbers", () => {
    const save = recordFinishedGoals(emptyIslandSave(), { a: Number.NaN, b: -4, c: 1.9 });
    expect(save.choices).toBe(1);
  });

  it("the player's choice opens the island for good and spends the choice once", () => {
    const start = recordFinishedGoals(openAtHatch(emptyIslandSave(), ARI, AT), { a: 1 });
    const first = chooseIsland(start, "virgo", LATER);
    expect(first.ok).toBe(true);
    expect(first.save.opened.virgo).toEqual({ by: "goal", at: LATER });
    expect(first.save.choices).toBe(0);
    const second = chooseIsland(first.save, "scorpio", LATER);
    expect(second).toEqual({ ok: false, save: first.save, reason: "no-choice" });
    expect(second.save.opened.scorpio).toBeUndefined();
  });

  it("an island already kept open cannot be chosen, and the choice is not spent", () => {
    const start = recordFinishedGoals(openAtHatch(emptyIslandSave(), ARI, AT), { a: 1 });
    expect(choosableIslands(start)).not.toContain("aries");
    const result = chooseIsland(start, "aries", LATER);
    expect(result).toEqual({ ok: false, save: start, reason: "already-open" });
    expect(result.save.choices).toBe(1);
  });

  it("an island that is not one of the twelve cannot be chosen", () => {
    const start = recordFinishedGoals(emptyIslandSave(), { a: 1 });
    expect(chooseIsland(start, "atlantis", AT)).toMatchObject({ ok: false, reason: "unknown-island" });
    expect(chooseIsland(start, "__proto__", AT)).toMatchObject({ ok: false, reason: "unknown-island" });
  });

  it("finishedGoalCount follows the goal span and stops at the last goal", () => {
    const natal = castChart(new Date("1990-06-15T10:30:00Z"), -31.95, 115.86);
    expect(finishedGoalCount(natal, 0)).toBe(0);
    expect(finishedGoalCount(natal, GOAL_SPAN - 0.01)).toBe(0);
    expect(finishedGoalCount(natal, GOAL_SPAN)).toBe(1);
    expect(finishedGoalCount(natal, GOAL_SPAN * 2.5)).toBe(2);
    const most = finishedGoalCount(natal, 10_000);
    expect(most).toBeGreaterThanOrEqual(1);
    expect(most).toBeLessThanOrEqual(7);
    expect(finishedGoalCount(natal, Number.NaN)).toBe(0);
  });
});

describe("once open, always open", () => {
  it("no sequence of rule calls closes an island", () => {
    let save = syncIslands(emptyIslandSave(), [ARI], { a: 2 }, AT);
    save = chooseIsland(save, "gemini", AT).save;
    const kept = keptOpenIslands(save);
    // A Starling going away, goals dropping, more syncs and refused choices.
    save = syncIslands(save, [], {}, LATER);
    save = recordFinishedGoals(save, { a: 0 });
    save = chooseIsland(save, "aries", LATER).save;
    save = syncIslands(save, [TAU], { b: 0 }, LATER);
    for (const id of kept) expect(save.opened[id]).toBeDefined();
    for (let sign = 0; sign < 12; sign += 1) {
      for (const id of kept) expect(isIslandOpen(save, id, zodiacSeason(sign * 30 + 1).island.id)).toBe(true);
    }
  });

  it("syncing twice changes nothing", () => {
    const once = syncIslands(emptyIslandSave(), [ARI, TAU], { a: 1 }, AT);
    expect(syncIslands(once, [ARI, TAU], { a: 1 }, LATER)).toEqual(once);
  });

  it("merging two copies keeps every island either one opened", () => {
    const a = chooseIsland(recordFinishedGoals(openAtHatch(emptyIslandSave(), ARI, AT), { a: 1 }), "leo", AT).save;
    const b = openAtHatch(emptyIslandSave(), TAU, LATER);
    const merged = mergeIslandSaves(b, a);
    expect(keptOpenIslands(merged)).toEqual(["aries", "taurus", "cancer", "leo", "libra", "pisces"]);
    expect(merged.choices).toBe(0);
  });

  it("saving over a stale copy never closes an island another tab opened", () => {
    const store = memoryStore();
    const tabA = openAtHatch(emptyIslandSave(), ARI, AT);
    expect(saveIslandSave(store, tabA)).toBe(true);
    const tabB = openAtHatch(emptyIslandSave(), TAU, AT);
    expect(saveIslandSave(store, tabB)).toBe(true);
    expect(keptOpenIslands(loadIslandSave(store))).toEqual(["aries", "taurus", "cancer", "libra", "pisces"]);
  });

  it("a choice spent in one tab stays spent when another tab saves", () => {
    const store = memoryStore();
    const shared = recordFinishedGoals(emptyIslandSave(), { a: 1 });
    saveIslandSave(store, shared);
    saveIslandSave(store, chooseIsland(shared, "leo", AT).save);
    saveIslandSave(store, shared);
    const after = loadIslandSave(store);
    expect(after.opened.leo?.by).toBe("goal");
    expect(after.choices).toBe(0);
  });
});

describe("starborn.islands.v1 save, migration and broken data", () => {
  const roundTrip = (save: IslandSave): IslandSave => {
    const store = memoryStore();
    saveIslandSave(store, save);
    return loadIslandSave(store);
  };

  it("uses its own versioned key and round-trips", () => {
    const save = chooseIsland(syncIslands(emptyIslandSave(), [ARI], { a: 2 }, AT), "virgo", LATER).save;
    const store = memoryStore();
    saveIslandSave(store, save);
    expect(Object.keys(store.data)).toEqual([ISLANDS_KEY]);
    expect(ISLANDS_KEY).toBe("starborn.islands.v1");
    expect(JSON.parse(store.data[ISLANDS_KEY]!).version).toBe(1);
    expect(roundTrip(save)).toEqual(save);
  });

  it("a device with no islands save starts empty and does not write on load", () => {
    const store = memoryStore({ "starborn.companions.v2": JSON.stringify({ list: [], currentId: null }) });
    expect(loadIslandSave(store)).toEqual(emptyIslandSave());
    expect(Object.keys(store.data)).toEqual(["starborn.companions.v2"]);
  });

  it("existing Starlings from before islands existed get their islands and goal choices on first sync", () => {
    const save = syncIslands(loadIslandSave(memoryStore()), [ARI, TAU], { a: 1, b: 0 }, AT);
    expect(keptOpenIslands(save)).toEqual(["aries", "taurus", "cancer", "libra", "pisces"]);
    expect(save.choices).toBe(1);
  });

  it("never touches the other saves", () => {
    const companions = JSON.stringify({ list: [{ id: "a" }], currentId: "a" });
    const avatar = JSON.stringify({ version: 1, shades: { fire: 1, earth: 0, air: 0, water: 0 } });
    const store = memoryStore({ "starborn.companions.v2": companions, "starborn.avatar.v1": avatar });
    saveIslandSave(store, openAtHatch(emptyIslandSave(), ARI, AT));
    expect(store.data["starborn.companions.v2"]).toBe(companions);
    expect(store.data["starborn.avatar.v1"]).toBe(avatar);
  });

  it("broken JSON, wrong types and a blocked store give an empty save without throwing", () => {
    for (const raw of ["{not json", "null", "42", "[]", "\"text\"", JSON.stringify({ version: 1, opened: 7, choices: "two" })]) {
      expect(loadIslandSave(memoryStore({ [ISLANDS_KEY]: raw }))).toEqual(emptyIslandSave());
    }
    const throwing: KeyValueStore = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(loadIslandSave(throwing)).toEqual(emptyIslandSave());
    expect(loadIslandSave(null)).toEqual(emptyIslandSave());
    expect(saveIslandSave(throwing, emptyIslandSave())).toBe(false);
    expect(saveIslandSave(null, emptyIslandSave())).toBe(false);
  });

  it("drops bad entries one by one and keeps every island it can still name", () => {
    const raw = {
      version: 1,
      opened: { aries: { by: "hatch", at: AT }, leo: { by: "goal", at: "not a date" }, atlantis: { by: "goal", at: AT }, virgo: "yes", __proto__: { by: "goal" } },
      goalsCounted: { a: 2, b: -1, c: "3", d: 1.7 },
      choices: -3,
    };
    const save = parseIslandSave(raw, LATER);
    expect(keptOpenIslands(save)).toEqual(["aries", "leo", "virgo"]);
    expect(save.opened.leo).toEqual({ by: "goal", at: LATER });
    expect(save.opened.virgo).toEqual({ by: "hatch", at: LATER });
    expect(save.goalsCounted).toEqual({ a: 2, d: 1 });
    expect(save.choices).toBe(0);
  });

  it("an older or newer shape still keeps its islands open: a bare id list or another version number", () => {
    expect(keptOpenIslands(parseIslandSave({ opened: ["pisces", "aries", "nope"] }, AT))).toEqual(["aries", "pisces"]);
    const newer = parseIslandSave({ version: 2, opened: { gemini: { by: "goal", at: AT } }, choices: 2 }, AT);
    expect(keptOpenIslands(newer)).toEqual(["gemini"]);
    expect(newer.choices).toBe(2);
    expect(newer.version).toBe(1);
  });
});
