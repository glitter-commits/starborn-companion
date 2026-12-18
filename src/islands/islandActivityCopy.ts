/**
 * Wording for the open islands' cards: the Prosperity Gardens plots (Taurus) and the camp by the volcano (Aries).
 * tests/island-activity.test.ts scans every line here, and the crop captions, for banned words. Gentle, no guilt, no rush.
 */
import livePack from "../data/starborn-live-content-pack.json";

export const ZONE_LINE = "Part of {zone}, in {archipelago}.";

export const GARDEN_TITLE = "The garden plots";
export const GARDEN_INTRO = "Plant a seed, water once a day and it grows a stage. A dry crop just looks thirsty. One water perks it straight back up.";
export const PLOT_LABEL = "Plot {n}";
export const PLOT_EMPTY = "Empty soil";
export const PLOT_STATE = {
  planted: "Freshly planted",
  growing: "Growing, stage {stage} of 5",
  withered: "A bit thirsty",
  ready: "Ready to harvest",
} as const;
export const PLANT_PROMPT = "Choose a seed for this plot.";
export const PLANT_BUTTON = "Plant {crop}";
export const WATER_BUTTON = "Water";
export const WATERED_TODAY = "Watered today. It grows a little more tomorrow.";
/** After a water: the plain line plus the gentle watering lines from starborn-live-content-pack.json, one per day. */
export const WATERED_LINES: readonly string[] = [WATERED_TODAY, ...livePack.prosperityGardens.wateringLines];
function dayHash(day: string): number {
  let hash = 0;
  for (let i = 0; i < day.length; i += 1) hash = (hash * 31 + day.charCodeAt(i)) >>> 0;
  return hash;
}
export function wateredLine(day: string): string {
  return WATERED_LINES[dayHash(day) % WATERED_LINES.length] ?? WATERED_TODAY;
}
export const HARVEST_BUTTON = "Harvest";
export const HARVESTED = "Into the basket. The plot is ready for a new seed.";
export const BASKET_EMPTY = "The basket is empty for now.";
export const BASKET_LINE = "Basket: {items}";

export const CAMP_TITLE = "Camp by the volcano";
export const CAMP_INTRO = "An easy evening at the foot of the ridge. Tap the steps in any order. Camp starts fresh each night.";
export const CAMP_COSY = "Camp is cosy tonight. Sweet dreams under the volcano's glow.";
/** A finished camp night: the plain line plus the campfire lines from starborn-live-content-pack.json, one per night. */
export const CAMP_COSY_LINES: readonly string[] = [CAMP_COSY, ...livePack.mountBasquiatCamp.campfireLines];
export function campCosyLine(day: string): string {
  return CAMP_COSY_LINES[dayHash(day) % CAMP_COSY_LINES.length] ?? CAMP_COSY;
}

/** Arrival postcards and souvenirs for the two open islands (starborn-live-content-pack.json). */
const postcardFor = (name: string) => livePack.islands.find((island) => island.name === name)!;
export const GARDEN_POSTCARD = postcardFor("Prosperity Gardens").postcard;
export const GARDEN_SOUVENIR = "Souvenir: " + postcardFor("Prosperity Gardens").souvenir;
export const CAMP_POSTCARD = postcardFor("Mount Basquiat").postcard;
export const CAMP_SOUVENIR = "Souvenir: " + postcardFor("Mount Basquiat").souvenir;

export const INVENTORY_TITLE = "Inventory";
export const INVENTORY_INTRO = "Keepsakes, garden produce and camp finds, kept together. Nothing in here ever runs out.";
export const INVENTORY_EMPTY = "Empty for now. A harvest at Prosperity Gardens or a cosy night at camp adds the first things.";
export const INVENTORY_COUNT = "{name}, {count}";
export const KEEPSAKES_FOUND = "New in the Inventory: {items}.";
export const CRYSTAL_FOUND = "An ember crystal glints by the fire. It is in the Inventory.";

export const PEEK_ALT_GARDEN = "3D view of the selected plot";
export const PEEK_ALT_CAMP = "3D view of the camp";

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
}

export const ISLAND_ACTIVITY_COPY: readonly string[] = [
  ZONE_LINE, GARDEN_TITLE, GARDEN_INTRO, PLOT_LABEL, PLOT_EMPTY, ...Object.values(PLOT_STATE), PLANT_PROMPT, PLANT_BUTTON,
  WATER_BUTTON, ...WATERED_LINES, HARVEST_BUTTON, HARVESTED, BASKET_EMPTY, BASKET_LINE, CAMP_TITLE, CAMP_INTRO, ...CAMP_COSY_LINES, GARDEN_POSTCARD, GARDEN_SOUVENIR, CAMP_POSTCARD, CAMP_SOUVENIR,
  PEEK_ALT_GARDEN, PEEK_ALT_CAMP, INVENTORY_TITLE, INVENTORY_INTRO, INVENTORY_EMPTY, INVENTORY_COUNT, KEEPSAKES_FOUND, CRYSTAL_FOUND,
];
