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
export const CAMP_INTRO = "A little camp on the warm black rock of Mount Basquiat. Come by any night: nothing here runs out or goes wrong.";
export const VOLCANO_ALT = "Mount Basquiat, a smoking volcano with glowing lava streams";
export const CAMP_COSY = "Camp is cosy tonight. Sweet dreams under the volcano's glow.";
/** A finished camp night: the plain line plus the campfire lines from starborn-live-content-pack.json, one per night. */
export const CAMP_COSY_LINES: readonly string[] = [CAMP_COSY, ...livePack.mountBasquiatCamp.campfireLines];
export function campCosyLine(day: string): string {
  return CAMP_COSY_LINES[dayHash(day) % CAMP_COSY_LINES.length] ?? CAMP_COSY;
}

export const FIRE_TITLE = "Lava-glow campfire";
export const FIRE_STOKE = "Stoke the fire";
export const FIRE_LIT = "The fire burns {flame} tonight, for the Moon in {sign}.";
export const FIRE_UNLIT = "Tonight's flame will burn {flame}, for the Moon in {sign}.";
export const FIRE_FIRST = "New in the Inventory: {items}.";

export const TOAST_TITLE = "Marshmallows on the lava";
export const TOAST_START = "Toast a marshmallow";
export const TOAST_PULL = "Pull it out";
export const TOAST_LINES = {
  pale: "Barely warm. Still a perfectly good marshmallow.",
  golden: "Golden all over. Chef's kiss.",
  charcoal: "Pure charcoal. It still tastes like a campfire story.",
} as const;
export const TOAST_TALLY = "Golden so far: {golden}. Charcoal for laughs: {charcoal}.";

export const CRACK_TITLE = "Ember crystal hunt";
export const CRACK_OPEN = "Open the lava crack";
export const CRACK_READY = "Last night's lava has cooled into a crack. Something glints inside.";
export const CRACK_LATER = "Stoke the fire tonight and the lava cools into a crack by tomorrow.";
export const CRACK_WAIT = "The lava is still cooling. The crack opens tomorrow.";
export const CRACK_FOUND = "An ember crystal. It is in the Inventory.";
export const CRACK_OBSIDIAN = "An ember crystal and an obsidian shard. Both are in the Inventory, and the shard can be traded once Jojo's Bazaar opens.";

export const GAZE_TITLE = "Stargazing from the crater rim";
export const GAZE_MOON = "{phase} in {sign} tonight.";
export const GAZE_RETRO = "In retrograde: {planets}.";
export const GAZE_NO_RETRO = "No planets in retrograde tonight.";

/** Arrival postcards and souvenirs for the two open islands (starborn-live-content-pack.json). */
const postcardFor = (name: string) => livePack.islands.find((island) => island.name === name)!;
export const GARDEN_POSTCARD = postcardFor("Prosperity Gardens").postcard;
export const GARDEN_SOUVENIR = "Souvenir: " + postcardFor("Prosperity Gardens").souvenir;
export const CAMP_POSTCARD = postcardFor("Mount Basquiat").postcard;
export const CAMP_SOUVENIR = "Souvenir: " + postcardFor("Mount Basquiat").souvenir;

export const INVENTORY_TITLE = "Inventory";
export const INVENTORY_INTRO = "Keepsakes, garden produce and camp finds, kept together. Nothing in here ever runs out.";
export const INVENTORY_EMPTY = "Empty for now. Stoke the campfire or harvest at Prosperity Gardens to add the first things.";
export const INVENTORY_COUNT = "{name}, {count}";
export const KEEPSAKES_FOUND = "New in the Inventory: {items}.";

export const PEEK_ALT_GARDEN = "3D view of the selected plot";
export const PEEK_ALT_CAMP = "3D view of the camp";
export const PEEK_ALT_BACKDROP = "3D view of the garden: the meadow, the stone well, the cottage or inside it";
export const PEEK_ALT_CRYSTALS = "3D view of the ember crystals";
export const SCENE_MEADOW = "Meadow";
export const SCENE_WELL = "Stone well";
export const SCENE_COTTAGE = "Cottage";
export const SCENE_INSIDE = "Inside";
export const SCENE_LABEL = "What to look at";
export const FROM_WELL = "Drawn fresh from the stone well.";
export const TEA_TITLE = "Tea at the cottage";
export const TEA_INTRO = "Pop into the cottage for a cuppa between waterings.";
export const TEA_BUTTON = "Have a tea treat";
export const TEA_TREATS: readonly string[] = [
  "A ginger biscuit and a cup of chamomile.",
  "Shortbread with a pot of peppermint tea.",
  "A choc-chip cookie, still warm, with Earl Grey.",
  "A jam drop and a mug of rooibos.",
  "An oat biscuit dunked in milky tea.",
  "A slice of celebration cake, just because.",
];
export const EMPTY_BED = "Little mushrooms keep the empty bed company until you plant.";
/** CC BY 4.0 needs the artist named; the full list is in public/models/CREDITS.md. */
export const CREDIT_GARDEN = "Meadow by nico_hartl, mushrooms by QumoDone, well by Pigcraft, cottage by Jungle Jim, cake by charalamboscharalambous8 (CC BY 4.0). Biscuits by Bagel, cottage inside by dasy444.";
export const CREDIT_CAMP = "Crystals by sofyamakingart, night sky by Jungle Jim (CC BY 4.0).";

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
}

export const ISLAND_ACTIVITY_COPY: readonly string[] = [
  ZONE_LINE, GARDEN_TITLE, GARDEN_INTRO, PLOT_LABEL, PLOT_EMPTY, ...Object.values(PLOT_STATE), PLANT_PROMPT, PLANT_BUTTON,
  WATER_BUTTON, ...WATERED_LINES, HARVEST_BUTTON, HARVESTED, BASKET_EMPTY, BASKET_LINE, CAMP_TITLE, CAMP_INTRO, VOLCANO_ALT, ...CAMP_COSY_LINES,
  GARDEN_POSTCARD, GARDEN_SOUVENIR, CAMP_POSTCARD, CAMP_SOUVENIR,
  FIRE_TITLE, FIRE_STOKE, FIRE_LIT, FIRE_UNLIT, FIRE_FIRST, TOAST_TITLE, TOAST_START, TOAST_PULL, ...Object.values(TOAST_LINES), TOAST_TALLY,
  CRACK_TITLE, CRACK_OPEN, CRACK_READY, CRACK_LATER, CRACK_WAIT, CRACK_FOUND, CRACK_OBSIDIAN, GAZE_TITLE, GAZE_MOON, GAZE_RETRO, GAZE_NO_RETRO,
  PEEK_ALT_GARDEN, PEEK_ALT_CAMP, PEEK_ALT_BACKDROP, PEEK_ALT_CRYSTALS, SCENE_MEADOW, SCENE_WELL, SCENE_COTTAGE, SCENE_INSIDE, SCENE_LABEL, FROM_WELL, TEA_TITLE, TEA_INTRO, TEA_BUTTON, ...TEA_TREATS, EMPTY_BED, CREDIT_GARDEN, CREDIT_CAMP, INVENTORY_TITLE, INVENTORY_INTRO, INVENTORY_EMPTY, INVENTORY_COUNT, KEEPSAKES_FOUND,
];
