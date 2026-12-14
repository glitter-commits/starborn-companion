/**
 * Island map wording. Every line the map shows lives here so it can be read and approved in one place, and
 * tests/island-map.test.ts scans it for banned words. No island is named and none can be visited yet: each one is
 * a painted coin with a neutral description.
 */

export const MAP_TAB = "Islands";
export const MAP_TITLE = "The twelve islands";
export const MAP_INTRO = "Twelve islands are still to be charted. Each one will appear here when it opens.";
export const MAP_ARIA = "Map of the twelve zodiac islands";

/** The coin's alt text: a number in the ring, never a name. */
export function coinAlt(number: number): string {
  return "Undiscovered island " + number;
}

/** Every fixed line above, for the copy tests. */
export const ISLAND_MAP_COPY: readonly string[] = [MAP_TAB, MAP_TITLE, MAP_INTRO, MAP_ARIA];
