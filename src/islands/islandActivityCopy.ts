/**
 * Wording for the open islands' cards: the Prosperity Gardens plots (Taurus) and the camp by the volcano (Aries).
 * tests/island-activity.test.ts scans every line here, and the crop captions, for banned words. Gentle, no guilt, no rush.
 */
export const ZONE_LINE = "Part of {zone}, in the {archipelago}.";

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
export const HARVEST_BUTTON = "Harvest";
export const HARVESTED = "Into the basket. The plot is ready for a new seed.";
export const BASKET_EMPTY = "The basket is empty for now.";
export const BASKET_LINE = "Basket: {items}";

export const CAMP_TITLE = "Camp by the volcano";
export const CAMP_INTRO = "An easy evening at the foot of the ridge. Tap the steps in any order. Camp starts fresh each night.";
export const CAMP_COSY = "Camp is cosy tonight. Sweet dreams under the volcano's glow.";

export const PEEK_ALT_GARDEN = "3D view of the selected plot";
export const PEEK_ALT_CAMP = "3D view of the camp";

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
}

export const ISLAND_ACTIVITY_COPY: readonly string[] = [
  ZONE_LINE, GARDEN_TITLE, GARDEN_INTRO, PLOT_LABEL, PLOT_EMPTY, ...Object.values(PLOT_STATE), PLANT_PROMPT, PLANT_BUTTON,
  WATER_BUTTON, WATERED_TODAY, HARVEST_BUTTON, HARVESTED, BASKET_EMPTY, BASKET_LINE, CAMP_TITLE, CAMP_INTRO, CAMP_COSY,
  PEEK_ALT_GARDEN, PEEK_ALT_CAMP,
];
