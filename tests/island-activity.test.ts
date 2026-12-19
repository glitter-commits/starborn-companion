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
import { BACKDROP_MODEL, CAKE_MODEL, INSIDE_MODEL, COOKIE_MODEL, COTTAGE_MODEL, WELL_MODEL, CROPS, DRY_DAYS, MUSHROOM_MODEL, PLANTED_MODEL, SOIL_MODEL, emptyGarden, harvest, loadGarden, plant, plotView, saveGarden, water, GARDEN_KEY } from "../src/islands/garden";
import { CAMP_MODEL, CAMP_KEY, CRATER_SKY, CRYSTAL_MODEL, VOLCANO_ART, campSky, crackReady, emptyCamp, loadCamp, openCrack, recordToast, stoke, toastResult } from "../src/islands/camp";
import { BAZAAR_PRODUCTS } from "../src/islands/bazaar";
import { BAZAAR_KEY, loadBazaar, walletWithBazaar } from "../src/islands/bazaarStore";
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

  it("puts the garden on Taurus, camping on Aries and trading on Gemini", () => {
    expect(activityFor(ISLANDS[1])).toBe("garden");
    expect(activityFor(ISLANDS[0])).toBe("camp");
    expect(activityFor(ISLANDS[2])).toBe("bazaar");
    expect(activityFor(ISLANDS[3])).toBe("cove");
    for (const island of ISLANDS.slice(4)) expect(activityFor(island)).toBeUndefined();
  });
});

describe("garden care is guilt-free", () => {
  it("grows one stage per day of water and harvests into the basket", () => {
    let save = plant(emptyGarden(), 0, "carrot", "2026-12-18", 1);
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
    expect(plotView(save.plots[0], "2026-12-22").model).toBe(MUSHROOM_MODEL);
  });

  it("a dry crop only looks withered, and one water revives it at the same stage", () => {
    let save = water(plant(emptyGarden(), 1, "tomato", "2026-12-01", 1), 1, "2026-12-01");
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
    let save = plant(emptyGarden(), 0, "wheat", "2026-01-01", 1);
    save = { ...save, plots: save.plots.map((p, i) => (i === 0 ? { ...p, stage: 5, wateredDay: "2026-01-01" } : p)) };
    expect(plotView(save.plots[0], "2026-12-31").state).toBe("ready");
    const store = memory();
    store.setItem(GARDEN_KEY, "{not json");
    expect(loadGarden(store)).toEqual(emptyGarden());
    saveGarden(store, save);
    expect(loadGarden(store).plots[0].crop).toBe("wheat");
  });

  it("consumes a seed packet when planting and leaves an empty plot unchanged without one", () => {
    const empty = emptyGarden();
    expect(plant(empty, 0, "carrot", "2026-12-19", 0)).toBe(empty);
    const planted = plant(empty, 0, "carrot", "2026-12-19", 1);
    expect(planted.seedUse.carrot).toBe(1);
    expect(plant(planted, 1, "carrot", "2026-12-19", 0)).toBe(planted);
  });
});

describe("volcano camp", () => {
  it("stokes once a night, and the lava cracks open the next day with a crystal, obsidian every third", () => {
    let save = stoke(emptyCamp(), "2026-12-18");
    expect(stoke(save, "2026-12-18")).toBe(save);
    expect(crackReady(save, "2026-12-18")).toBe(false);
    expect(crackReady(save, "2026-12-19")).toBe(true);
    const days = ["2026-12-19", "2026-12-20", "2026-12-21"];
    let shards = 0;
    for (const day of days) {
      const r = openCrack(save, day);
      save = stoke(r.save, day);
      if (r.obsidian) shards += 1;
    }
    expect(save.crystals).toBe(3);
    expect(save.obsidian).toBe(1);
    expect(shards).toBe(1);
    expect(openCrack(save, "2026-12-21").save).toBe(save); // tonight's crack opens tomorrow
  });

  it("toasts pale, golden or charcoal, and counts golden and charcoal without any penalty", () => {
    expect(toastResult(0.2)).toBe("pale");
    expect(toastResult(0.7)).toBe("golden");
    expect(toastResult(0.95)).toBe("charcoal");
    let save = recordToast(recordToast(emptyCamp(), "golden"), "charcoal");
    expect([save.golden, save.charcoal, save.crystals]).toEqual([1, 1, 0]);
  });

  it("reads tonight's real sky: Moon sign, element, phase and retrogrades", () => {
    const sky = campSky(new Date(), (body) => (body === "Moon" ? 35 : 0), (body) => body === "Mercury");
    expect(sky).toEqual({ moonSign: "Taurus", element: "earth", phase: "Waxing Crescent", retrograde: ["Mercury"] });
    const real = campSky(new Date("2026-12-18T12:00:00Z"));
    expect(real.moonSign.length).toBeGreaterThan(0);
  });

  it("keeps crystals from the first camp's saves, and a broken save loads empty", () => {
    const store = memory();
    store.setItem(CAMP_KEY, JSON.stringify({ v: 1, day: "2026-12-18", done: ["tent"], crystals: 2 }));
    expect(loadCamp(store)).toEqual({ ...emptyCamp(), crystals: 2 });
    store.setItem(CAMP_KEY, "{oops");
    expect(loadCamp(store)).toEqual(emptyCamp());
  });
});

describe("Aries inventory", () => {
  it("collects keepsakes once, garden produce, ember crystals and obsidian shards", () => {
    let inv = grantKeepsakes(emptyInventory(), "aries");
    expect(grantKeepsakes(inv, "aries")).toBe(inv);
    inv = grantKeepsakes(inv, "taurus");
    const camp = { ...emptyCamp(), crystals: 2, obsidian: 1 };
    const garden = { ...emptyGarden(), basket: { carrot: 3 } };
    const items = inventoryItems(inv, garden, camp);
    expect(items.map((i) => i.id)).toEqual([
      "aries-backpack", "aries-chest", "taurus-anzac-biscuits", "taurus-greenhouse-seed-cabinet",
      "seed-cabbage", "seed-carrot", "seed-pumpkin", "seed-tomato", "seed-wheat",
      "carrot", "ember-crystal", "obsidian-shard",
    ]);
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
  function tap(index, activityDeps) {
    const stage = document.createElement("div");
    const side = document.createElement("div");
    renderIslandMap(stage, side, islandMapModel(), activityDeps);
    stage.querySelectorAll("button.isl-pin")[index].click();
    return side;
  }

  it("Taurus shows the shore, the zone and five garden plots with seeds to plant", () => {
    const side = tap(1);
    expect(side.querySelector(".isl-detail-state").textContent).toBe("Open");
    expect(side.querySelector(".isl-shore-desc").textContent).toContain("garden");
    expect(side.querySelector(".isl-activity").dataset.activity).toBe("garden");
    expect(side.querySelectorAll(".isl-plot")).toHaveLength(5);
    expect(side.querySelectorAll(".isl-act-actions button")).toHaveLength(CROPS.length);
  });

  it("Gemini sells keepsakes, seed packets and postcards, recording a real local Wallet receipt", () => {
    const store = memory();
    const baseWallet = { balance: 20, receipts: [] };
    const deps = {
      store,
      now: () => new Date(2026, 11, 19, 12),
      companionId: "raven",
      wallet: () => {
        const bazaar = loadBazaar(store);
        return bazaar ? walletWithBazaar(baseWallet, bazaar, "raven") : null;
      },
    };
    const side = tap(2, deps);
    expect(side.querySelector(".isl-activity").dataset.activity).toBe("bazaar");
    expect(side.querySelector(".isl-act-title").textContent).toBe("Jojo's Bazaar");
    expect(side.querySelectorAll(".isl-bazaar-product")).toHaveLength(15) // 14 keepsakes and coins + the wall coin case;
    side.querySelectorAll(".isl-bazaar-tabs button")[1].click();
    expect(side.querySelectorAll(".isl-bazaar-product")).toHaveLength(CROPS.length + 4);
    side.querySelectorAll(".isl-bazaar-tabs button")[0].click();
    [...side.querySelectorAll(".isl-bazaar-buy")].find((button) => button.textContent.includes("12")).click();
    const bazaar = loadBazaar(store);
    expect(bazaar.purchases).toHaveLength(1);
    expect(bazaar.purchases[0].productId).toBe("gemini-ladybug-coin");
    expect(walletWithBazaar(baseWallet, bazaar, "raven").balance).toBe(8);
    expect(side.querySelector(".isl-act-caption").textContent).toContain("receipt is in the Wallet");
    expect(loadBazaar(store)).toEqual(JSON.parse(store.getItem(BAZAAR_KEY)));
    const camp = tap(0, deps);
    expect(camp.querySelector('[data-item="gemini-ladybug-coin"]')).not.toBeNull();
  });

  it("Aries shows the Inventory, the volcano and the four camp activities; stoking adds its keepsakes", () => {
    localStorage.clear();
    const side = tap(0);
    expect(side.querySelector(".isl-activity").dataset.activity).toBe("camp");
    expect(side.querySelector(".isl-inventory .isl-act-title").textContent).toBe("Inventory");
    expect(side.querySelector("img.isl-volcano").getAttribute("src")).toBe("./" + VOLCANO_ART);
    expect([...side.querySelectorAll(".isl-camp-title")].map((n) => n.textContent)).toEqual(["Lava-glow campfire", "Marshmallows on the lava", "Ember crystal hunt", "Stargazing from the crater rim"]);
    expect(side.querySelectorAll(".isl-inv-item")).toHaveLength(CROPS.length);
    side.querySelector(".isl-fire button").click();
    expect(side.querySelector(".isl-fire").dataset.lit).toBe("true");
    expect(side.querySelector(".isl-fire .isl-act-caption").textContent).toMatch(/burns .+ tonight, for the Moon in /);
    expect([...side.querySelectorAll(".isl-inv-item")].map((n) => n.dataset.item)).toEqual([
      "aries-backpack", "aries-chest", "seed-cabbage", "seed-carrot", "seed-pumpkin", "seed-tomato", "seed-wheat",
    ]);
    expect(side.querySelector(".isl-crack .isl-act-caption").textContent).toContain("opens tomorrow");
    expect(side.querySelector(".isl-gaze .isl-act-caption").textContent).toMatch(/Moon in \w+ tonight\./);
    localStorage.clear();
  });

  it("a crack from last night opens into an ember crystal in the Inventory", () => {
    localStorage.setItem(CAMP_KEY, JSON.stringify({ ...emptyCamp(), stokedDay: "2026-01-01", pendingCrack: "2026-01-01" }));
    const side = tap(0);
    side.querySelector(".isl-crack button").click();
    expect(side.querySelector(".isl-crack .isl-act-caption").textContent).toBe("An ember crystal. It is in the Inventory.");
    expect([...side.querySelectorAll(".isl-inv-item")].map((n) => n.dataset.item)).toContain("ember-crystal");
    localStorage.clear();
  });

  it("toasting starts a meter and pulling it out says how it came out", () => {
    localStorage.clear();
    const side = tap(0);
    side.querySelector(".isl-toast button").click();
    expect(side.querySelector(".isl-toast-meter").hidden).toBe(false);
    side.querySelector(".isl-toast button").click();
    expect(side.querySelector(".isl-toast").dataset.toast).toBe("pale");
    localStorage.clear();
  });
});

describe("wording and assets", () => {
  it("keeps every line gentle, with no pressure words or emoji", () => {
    const lines = [...ISLAND_ACTIVITY_COPY, ...BAZAAR_PRODUCTS.flatMap((product) => [product.name, product.description]), ...CROPS.flatMap((c) => [c.name, ...Object.values(c.captions)])];
    for (const line of lines) {
      expect(line, line).not.toMatch(MAP_BANNED);
      expect(line, line).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });

  it("ships every model and icon the garden and camp use, each small", () => {
    const files = [PLANTED_MODEL, SOIL_MODEL, BACKDROP_MODEL, MUSHROOM_MODEL, WELL_MODEL, COTTAGE_MODEL, COOKIE_MODEL, INSIDE_MODEL, CAKE_MODEL, CRYSTAL_MODEL, CRATER_SKY, CAMP_MODEL, VOLCANO_ART, ...CROPS.flatMap((c) => [c.produceIcon, c.witheredModel, ...c.stages]), ...BAZAAR_PRODUCTS.flatMap((product) => product.image ? [product.image] : [])];
    for (const file of files) {
      const full = path.resolve("public", file);
      expect(existsSync(full), file).toBe(true);
      // The meadow, cottage and well are whole scenes, so they get a larger cap than a single crop or prop.
      expect(statSync(full).size, file).toBeLessThan([BACKDROP_MODEL, COTTAGE_MODEL, WELL_MODEL, INSIDE_MODEL].includes(file) ? 650_000 : 250_000);
    }
  });
});

describe("five Taurus plots", () => {
  it("loads an old four-plot save with an empty fifth plot", () => {
    const store = new Map<string, string>();
    const kv = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    const old = { v: 1, plots: [{ crop: "wheat", stage: 2, plantedDay: "2026-12-18", wateredDay: null }, {}, {}, {}], basket: {}, seedUse: {} };
    kv.setItem(GARDEN_KEY, JSON.stringify(old));
    const save = loadGarden(kv);
    expect(save.plots).toHaveLength(5);
    expect(save.plots[0].crop).toBe("wheat");
    expect(save.plots[4].crop).toBeNull();
  });
});
