/**
 * Island map wording. Every line the map shows lives here so it can be read and approved in one place, and
 * tests/island-map.test.ts scans it for banned words. Names come from the island data, not from these lines.
 * An island is open when it is on the release list. The chart, the season and a goal do not open one.
 */

export const MAP_TAB = "Islands";
export const MAP_TITLE = "The twelve islands";
export const MAP_INTRO = "Tap a coin to read its name under the map. Gold coins are open. The others are not open yet.";
export const MAP_ARIA = "Map of the twelve zodiac islands";

export const STATE_OPEN = "Open";
export const STATE_CLOSED = "Not open yet";
export const STATE_SOON = "Opening soon";
/** The big ribbon over a teased island's coin and in its panel. */
export const SOON_BANNER = "OPENING SOON";

export const PIN_OPEN_ARIA = "{island}, open";
export const PIN_CLOSED_ARIA = "{island}, not open yet";
export const PIN_SOON_ARIA = "{island}, opening soon";

/** Fills {island}-style slots. A slot with no value is left as written so a missing value is easy to spot. */
export function fillMap(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
}

/** Every fixed line above, for the copy tests. */
export const ISLAND_MAP_COPY: readonly string[] = [
  MAP_TAB, MAP_TITLE, MAP_INTRO, MAP_ARIA,
  STATE_OPEN, STATE_CLOSED, STATE_SOON, SOON_BANNER, PIN_OPEN_ARIA, PIN_CLOSED_ARIA, PIN_SOON_ARIA,
];
