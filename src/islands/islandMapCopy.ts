/**
 * Phase 6.4 island map wording, changed so every island reads as undiscovered. Every line the map shows lives here so it
 * can be read and approved in one place, and tests/island-map.test.ts scans it for banned words. No island is named and
 * none can be visited yet: each tile is a quiet silhouette that says it is not charted yet.
 */

export const MAP_TAB = "Islands";
export const MAP_TITLE = "The twelve islands";
export const MAP_INTRO = "Twelve islands are still to be charted. Each one will appear here when it opens.";
export const MAP_ARIA = "Map of the twelve zodiac islands";

export const NAME_UNDISCOVERED = "Undiscovered";
export const STATE_UNDISCOVERED = "Not charted yet";
export const PIN_UNDISCOVERED_ARIA = "Undiscovered island, not charted yet.";

/** Every line above, for the copy tests. */
export const ISLAND_MAP_COPY: readonly string[] = [
  MAP_TAB, MAP_TITLE, MAP_INTRO, MAP_ARIA,
  NAME_UNDISCOVERED, STATE_UNDISCOVERED, PIN_UNDISCOVERED_ARIA,
];
