/**
 * Phase 6.4 island map wording. Every line the map shows lives here so it can be read and approved in one place,
 * and tests/island-map.test.ts scans it for banned words. Warm and invitational: an island that is not open yet
 * says how it opens, never that anything is shut away.
 */

export const MAP_TAB = "Islands";
export const MAP_TITLE = "The twelve islands";
export const MAP_INTRO = "Tap an open island to step into its painted room.";
export const MAP_ARIA = "Map of the twelve zodiac islands";

export const STATE_OPEN = "Open";
export const STATE_SEASON = "Open for {sign} season";
export const STATE_CLOSED = "Not open yet";

export const PIN_OPEN_ARIA = "{island}, open. Enter its room.";
export const PIN_SEASON_ARIA = "{island}, open for {sign} season. Enter its room.";
export const PIN_CLOSED_ARIA = "{island}, not open yet. Show how it opens.";

export const HOW_IT_OPENS = "{island} opens when a Starling with {sign} as their Sun, Moon or Rising hatches, when {sign} season comes round each year, or with a finished goal.";
export const CHOICE_ONE = "A finished goal has given you one island of your choice.";
export const CHOICE_MANY = "Finished goals have given you {count} islands of your choice.";
export const CHOOSE_BUTTON = "Open {island}";
export const CHOSEN_LINE = "{island} is open now, and it stays open.";
/** Shown when a goal choice could not open the island, for example because it opened in another tab meanwhile. */
export const CHOOSE_ALREADY_OPEN = "{island} is open already. The map is up to date.";
export const CHOOSE_NO_CHOICE = "That choice has been used, so the map is up to date.";
export const CHOOSE_NOT_OPENED = "{island} could not be opened just now. Please try again.";

export const ISLAND_VISIT_LINE = "{name} is visiting {island}.";
export const ISLAND_BACK = "Back to the island map";
export const ISLAND_ROOM_ARIA = "{name} on {island}. {pose}";
export const ISLAND_ROOM_EMPTY = "The room on {island}, quiet for now.";

/** Fills {name}-style slots. A slot with no value is left as written so a missing value is easy to spot. */
export function fillMap(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
}

/** Every template above, for the copy tests. */
export const ISLAND_MAP_COPY: readonly string[] = [
  MAP_TAB, MAP_TITLE, MAP_INTRO, MAP_ARIA,
  STATE_OPEN, STATE_SEASON, STATE_CLOSED,
  PIN_OPEN_ARIA, PIN_SEASON_ARIA, PIN_CLOSED_ARIA,
  HOW_IT_OPENS, CHOICE_ONE, CHOICE_MANY, CHOOSE_BUTTON, CHOSEN_LINE,
  CHOOSE_ALREADY_OPEN, CHOOSE_NO_CHOICE, CHOOSE_NOT_OPENED,
  ISLAND_VISIT_LINE, ISLAND_BACK, ISLAND_ROOM_ARIA, ISLAND_ROOM_EMPTY,
];
