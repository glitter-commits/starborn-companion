// @ts-nocheck
/**
 * @vitest-environment happy-dom
 */
/** Taurus garden and Aries camp: shores data, guilt-free garden care, the nightly camp, the cards, wording and assets. */
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ISLANDS } from "../src/islands/islandConfig";
import { RELEASED_ISLANDS } from "../src/islands/islandRelease";
import { activityFor, shoreFor, validateShores, ZONES } from "../src/islands/shores";
import { CROPS, DRY_DAYS, PLANTED_MODEL, SOIL_MODEL, emptyGarden, harvest, loadGarden, plant, plotView, saveGarden, water, GARDEN_KEY } from "../src/islands/garden";
import { CAMP_MODEL, CAMP_STEPS, campCosy, campTonight, doStep, emptyCamp, loadCamp } from "../src/islands/camp";
import { ISLAND_ACTIVITY_COPY } from "../src/islands/islandActivityCopy";
import { emptyInventory, grantKeepsakes, inventoryItems, loadInventory, saveInventory, INVENTORY_KEY } from "../src/islands/inventory";
import { islandMapModel, renderIslandMap } from "../src/islands/islandMap";

const MAP_BANNED = /\block(ed|s)?\b|\bunlock|you haven't|you have not|missing out|miss out|\bonly\b|\bhurry\b|last chance|limited-time|\bbehind\b|\bmissed\b|\bmiss\b|\bwaiting\b|catch up|neglect|\bstuck\b|\bcan't\b|\bcannot\b|\bmust\b|\bdie(d|s)?\b|\bdead\b|\bpenalt/i;
const memory = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), map };
};

describe("twelve shores and the archipelago", () => {
  it("lines up with the island registry and the release list", () => {
    expect(validateShores(ISLANDS, RELEASED_ISLANDS)).toEqual([]);
    expect(shoreFor(0).archipelagoZone).toBe("volcanic-ridge");
    expect(shoreFor(1).archipelagoZone).toBe("meadow-cottage-clearing");
    expect(ZONES).toHaveLength(4);
  });

  it("puts the garden on Taurus and camping on Aries", () => {
    expect(activityFor(ISLANDS[1])).toBe("garden");
    expect(activityFor(ISLANDS[0])).toBe("camp");
    for (const island of ISLANDS.slice(2)) expect(activityFor(island)).toBeUndefined();
  });
});

describe("garden care is guilt-free", () => {
  it("grows one stage per day of water and harvests into the basket", () => {
    let save = plant(emptyGarden(), 0, "carrot", "2026-12-18");
    expect(plotView(save.plots[0], "2026-12-18").model).toBe(PLANTED_MODEL);
    const days = ["2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22"];
    for (const day of days) {
      save = water(save, 0, day);
      expect(water(save, 0, day)).toBe(save); // once a day
    }
    const view = plotView(save.plots[0], "2026-12-22");
    expect(view.state).toBe("ready");
    expect(view.model).toBe("models/garden/carrot-stage05.glb");
    save = harvest(save, 0, "2026-12-22");
    expect(save.basket.carrot).toBe(1);
    expect(plotView(save.plots[0], "2026-12-22").model).toBe(SOIL_MODEL);
  });

  it("a dry crop only looks withered, and one water revives it at the same stage", () => {
    let save = water(plant(emptyGarden(), 1, "tomato", "2026-12-01"), 1, "2026-12-01");
    save = water(save, 1, "2026-12-02");
    expect(save.plots[1].stage).toBe(2);
    const later = "2026-12-30";
    const dry = plotView(save.plots[1], later);
    expect(dry.state).toBe("withered");
    expect(dry.model).toBe("models/garden/tomato-withered.glb");
    expect(save.plots[1].crop).toBe("tomato");
    save = water(save, 1, later);
    expect(save.plots[1].stage).toBe(2);
    expect(plotView(save.plots[1], later).state).toBe("growing");
    expect(DRY_DAYS).toBeGreaterThan(1);
  });

  it("ready crops never wither, and a broken save loads as an empty garden", () => {
    let save = plant(emptyGarden(), 0, "wheat", "2026-01-01");
    save = { ...save, plots: save.plots.map((p, i) => (i === 0 ? { ...p, stage: 5, wateredDay: "2026-01-01" } : p)) };
    expect(plotView(save.plots[0], "2026-12-31").state).toBe("ready");
    const store = memory();
    store.setItem(GARDEN_KEY, "{not json");
    expect(loadGarden(store)).toEqual(emptyGarden());
    saveGarden(store, save);
    expect(loadGarden(store).plots[0].crop).toBe("wheat");
  });
});

describe("camp by the volcano", () => {
  it("ticks steps in any order, becomes cosy, and starts fresh the next night", () => {
    let save = emptyCamp();
    for (const step of [...CAMP_STEPS].reverse()) save = doStep(save, step.id, "2026-12-18");
    expect(campCosy(save, "2026-12-18")).toBe(true);
    expect(campTonight(save, "2026-12-19")).toEqual([]);
    expect(loadCamp(memory())).toEqual(emptyCamp());
  });
});

describe("Aries inventory", () => {
  it("collects keepsakes once, garden produce and ember crystals from cosy camp nights", () => {
    let inv = grantKeepsakes(emptyInventory(), "aries");
    expect(grantKeepsakes(inv, "aries")).toBe(inv);
    inv = grantKeepsakes(inv, "taurus");
    let camp = emptyCamp();
    for (const day of ["2026-12-18", "2026-12-19"]) for (const step of CAMP_STEPS) camp = doStep(camp, step.id, day);
    camp = doStep(camp, CAMP_STEPS[0].id, "2026-12-19"); // a repeat tap finds nothing more
    expect(camp.crystals).toBe(2);
    const garden = { ...emptyGarden(), basket: { carrot: 3 } };
    const items = inventoryItems(inv, garden, camp);
    expect(items.map((i) => i.id)).toEqual(["aries-backpack", "aries-chest", "taurus-anzac-biscuits", "taurus-greenhouse-seed-cabinet", "carrot", "ember-crystal"]);
    expect(items.find((i) => i.id === "carrot").count).toBe(3);
    for (const item of items) if (item.icon) expect(existsSync(path.resolve("public", item.icon)), item.icon).toBe(true);
    const store = memory();
    saveInventory(store, inv);
    expect(loadInventory(store)).toEqual(inv);
    store.setItem(INVENTORY_KEY, JSON.stringify({ v: 1, keepsakes: ["nope", "aries-chest"] }));
    expect(loadInventory(store).keepsakes).toEqual(["aries-chest"]);
  });
});

describe("island cards", () => {
  function tap(index) {
    const stage = document.createElement("div");
    const side = document.createElement("div");
    renderIslandMap(stage, side, islandMapModel());
    stage.querySelectorAll("button.isl-pin")[index].click();
    return side;
  }

  it("Taurus shows the shore, the zone and four garden plots with seeds to plant", () => {
    const side = tap(1);
    expect(side.querySelector(".isl-detail-state").textContent).toBe("Open");
    expect(side.querySelector(".isl-shore-desc").textContent).toContain("garden");
    expect(side.querySelector(".isl-activity").dataset.activity).toBe("garden");
    expect(side.querySelectorAll(".isl-plot")).toHaveLength(4);
    expect(side.querySelectorAll(".isl-act-actions button")).toHaveLength(CROPS.length);
  });

  it("Aries shows the Inventory, and a cosy camp night adds its keepsakes and an ember crystal", () => {
    localStorage.clear();
    const side = tap(0);
    expect(side.querySelector(".isl-inventory .isl-act-title").textContent).toBe("Inventory");
    expect(side.querySelectorAll(".isl-inv-item")).toHaveLength(0);
    for (const step of side.querySelectorAll(".isl-step")) step.click();
    const ids = [...side.querySelectorAll(".isl-inv-item")].map((n) => n.dataset.item);
    expect(ids).toEqual(["aries-backpack", "aries-chest", "ember-crystal"]);
    expect(side.querySelector(".isl-act-caption").textContent).toContain("ember crystal");
    localStorage.clear();
  });

  it("Aries shows the camp steps, and tapping one marks it done", () => {
    localStorage.clear();
    const side = tap(0);
    expect(side.querySelector(".isl-activity").dataset.activity).toBe("camp");
    const steps = side.querySelectorAll(".isl-step");
    expect(steps).toHaveLength(CAMP_STEPS.length);
    steps[0].click();
    expect(side.querySelector(".isl-step").getAttribute("aria-pressed")).toBe("true");
    expect(side.querySelector(".isl-act-caption").textContent).toBe(CAMP_STEPS[0].done);
  });
});

describe("wording and assets", () => {
  it("keeps every line gentle, with no pressure words or emoji", () => {
    const lines = [...ISLAND_ACTIVITY_COPY, ...CAMP_STEPS.flatMap((s) => [s.label, s.done]), ...CROPS.flatMap((c) => [c.name, ...Object.values(c.captions)])];
    for (const line of lines) {
      expect(line, line).not.toMatch(MAP_BANNED);
      expect(line, line).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(line, line).not.toMatch(/pink|cherry blossom|sakura/i);
    }
  });

  it("ships every model and icon the garden and camp use, each small", () => {
    const files = [PLANTED_MODEL, SOIL_MODEL, CAMP_MODEL, ...CROPS.flatMap((c) => [c.produceIcon, c.witheredModel, ...c.stages])];
    for (const file of files) {
      const full = path.resolve("public", file);
      expect(existsSync(full), file).toBe(true);
      expect(statSync(full).size, file).toBeLessThan(250_000);
    }
  });
});
