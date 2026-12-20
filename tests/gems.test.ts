import { describe, expect, it } from "vitest";
import { existsSync, statSync } from "node:fs";
import { onTrail, radius, stops, trailStart } from "../src/islands/campPath";
import { GEMS, GEM_SPOTS, GEMS_PER_DAY, emptyGems, gemsToday, gemsWaiting, loadGems, pickGem, saveGems } from "../src/islands/gems";
import { STALL_GOODS, sellGood, stallStock, wantedToday } from "../src/islands/bazaar";
import { emptyBazaar } from "../src/islands/bazaarStore";
import { emptyGarden } from "../src/islands/garden";
import { emptyCamp } from "../src/islands/camp";
import { emptyInventory, inventoryItems } from "../src/islands/inventory";

const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

describe("Mount Basquiat gems", () => {
  it("hides every spot on the walkable trail, reachable from the start, clear of the stops and the lookout", () => {
    // Flood-fill the trail on a fine grid from the start.
    const step = 0.05, key = (x: number, z: number) => `${Math.round(x / step)},${Math.round(z / step)}`;
    const seen = new Set([key(trailStart.x, trailStart.z)]);
    const queue = [[trailStart.x, trailStart.z]];
    while (queue.length) {
      const [x, z] = queue.pop()!;
      for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const nx = x + dx, nz = z + dz, k = key(nx, nz);
        if (!seen.has(k) && onTrail(nx, nz)) { seen.add(k); queue.push([nx, nz]); }
      }
    }
    for (const spot of GEM_SPOTS) {
      expect(onTrail(spot.x, spot.z), spot.id).toBe(true);
      expect(seen.has(key(spot.x, spot.z)), spot.id).toBe(true);
      expect(radius(spot.x, spot.z), spot.id).toBeGreaterThan(3.1 + 0.15);
      for (const stop of stops) expect(Math.hypot(spot.x - stop.x, spot.z - stop.z), spot.id).toBeGreaterThan(1.1);
    }
  });

  it("puts five different gems in five different spots each day, the same all day", () => {
    const today = gemsToday("2026-12-20");
    expect(today).toHaveLength(GEMS_PER_DAY);
    expect(new Set(today.map((d) => d.spot)).size).toBe(GEMS_PER_DAY);
    expect(new Set(today.map((d) => d.gem.id)).size).toBe(GEMS_PER_DAY);
    expect(gemsToday("2026-12-20")).toEqual(today);
    expect(gemsToday("2026-12-21").map((d) => d.spot)).not.toEqual(today.map((d) => d.spot));
  });

  it("collects each gem once a day and brings them all back the next day, keeping what was found", () => {
    const day = "2026-12-20";
    let save = emptyGems();
    for (const drop of gemsToday(day)) {
      const result = pickGem(save, drop.spot, day);
      expect(result.gem?.id).toBe(drop.gem.id);
      save = result.save;
      expect(pickGem(save, drop.spot, day)).toEqual({ save, gem: null });
    }
    expect(gemsWaiting(save, day)).toEqual([]);
    expect(Object.values(save.found).reduce((a, b) => a + b, 0)).toBe(GEMS_PER_DAY);
    expect(gemsWaiting(save, "2026-12-21")).toHaveLength(GEMS_PER_DAY);
    const next = gemsToday("2026-12-21")[0]!;
    const after = pickGem(save, next.spot, "2026-12-21").save;
    expect(after.picked).toEqual([next.spot]);
    expect(Object.values(after.found).reduce((a, b) => a + b, 0)).toBe(GEMS_PER_DAY + 1);
  });

  it("saves and loads, and reads a broken save as empty without throwing", () => {
    const store = memory();
    const drop = gemsToday("2026-12-20")[0]!;
    const save = pickGem(emptyGems(), drop.spot, "2026-12-20").save;
    saveGems(store, save);
    expect(loadGems(store)).toEqual(save);
    store.setItem("starborn.gems.v1", "{nope");
    expect(loadGems(store)).toEqual(emptyGems());
    store.setItem("starborn.gems.v1", JSON.stringify({ v: 1, day: "2026-12-20", picked: ["fake", drop.spot], found: { "gem-opal": -3, "gem-amethyst": 2, junk: 9 } }));
    expect(loadGems(store)).toEqual({ v: 1, day: "2026-12-20", picked: [drop.spot], found: { "gem-amethyst": 2 } });
  });

  it("trades gems for star-shards at the Tidepool Trade and shows them in the Inventory", () => {
    const gems = { ...emptyGems(), found: { "gem-opal": 2 } };
    const camp = emptyCamp(), garden = emptyGarden();
    expect(STALL_GOODS.some((g) => g.id === "gem-opal")).toBe(true);
    const sold = sellGood(emptyBazaar(), "gem-opal", "raven", "2026-12-20", garden, camp, null, gems);
    expect(sold).toMatchObject({ ok: true, shards: 4 });
    if (!sold.ok) return;
    expect(stallStock(sold.save, garden, camp, "gem-opal", null, gems)).toBe(1);
    expect(inventoryItems(emptyInventory(), garden, camp, sold.save, gems)).toContainEqual({ id: "gem-opal", name: "Opal", kind: "find", count: 1, icon: null });
    expect(sellGood(emptyBazaar(), "gem-opal", "raven", "2026-12-20", garden, camp)).toEqual({ ok: false, reason: "stock" });
  });

  it("never makes a gem the visitor's wanted good", () => {
    for (let d = 1; d <= 60; d++) {
      const date = `2027-01-${String(((d - 1) % 28) + 1).padStart(2, "0")}`;
      expect(wantedToday(date).good.id.startsWith("gem-")).toBe(false);
    }
  });

  it("ships small gem models", () => {
    for (const gem of GEMS) {
      const file = `public/${gem.model}`;
      expect(existsSync(file), file).toBe(true);
      expect(statSync(file).size, file).toBeLessThan(100_000);
    }
  });
});
