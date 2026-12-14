/**
 * The island map: twelve painted island coins on a slate board with a compass and a chain. None of the islands is built
 * yet, so each one shows only its coin: no name, no state, nothing to tap or visit. The coins keep the gold or pewter
 * they were painted with.
 * islandMapModel, islandCoinUrl and pinPosition are pure. renderIslandMap only builds DOM; it never reads or writes a save.
 * The art is plain img elements made when the map is drawn, so nothing is fetched until the Islands tab opens.
 * The island data (islandConfig.ts) and the open and choose rules (islandSave.ts) stay in code for when islands open.
 */
import { ISLANDS } from "./islandConfig";
import type { IslandId } from "./islandSave";
import { MAP_ARIA, MAP_INTRO, MAP_TITLE, coinAlt } from "./islandMapCopy";

export type IslandPin = {
  id: IslandId;
  index: number;
  /** The coin's alt text. Never the island's real name. */
  label: string;
};

export type IslandMapModel = { pins: IslandPin[] };

/** Everything the map shows: twelve unnamed coins in zodiac order, clockwise from the top. Pure, and it reads no save. */
export function islandMapModel(): IslandMapModel {
  return { pins: ISLANDS.map((island): IslandPin => ({ id: island.id, index: island.index, label: coinAlt(island.index + 1) })) };
}

/** Painted art for the map, in public/art/islands/: one coin per island (256px wide WebP, numbered 01 to 12) and the slate board (1024px). */
export const ISLAND_ART_BASE = "./art/islands/";
export const ISLAND_BOARD_URL = ISLAND_ART_BASE + "board.webp";

/** The coin's URL for an island's index, 0 to 11. The file is numbered, so its address says nothing about the island. */
export function islandCoinUrl(index: number, base: string = ISLAND_ART_BASE): string {
  return base + "coin-" + String(index + 1).padStart(2, "0") + ".webp";
}

/**
 * Where each coin sits on the wide map, as percentages: a ring with the first island at the top, going clockwise. The ring
 * is a true circle that follows the chain painted on the board, whose middle sits a touch above the board's centre.
 */
export const RING_CENTRE = { x: 50, y: 49.4 };
export const RING_RADIUS = 37;
export function pinPosition(index: number): { x: number; y: number } {
  const angle = ((-90 + index * 30) * Math.PI) / 180;
  return {
    x: Math.round((RING_CENTRE.x + RING_RADIUS * Math.cos(angle)) * 10) / 10,
    y: Math.round((RING_CENTRE.y + RING_RADIUS * Math.sin(angle)) * 10) / 10,
  };
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function coinArt(pin: IslandPin): HTMLImageElement {
  const coin = el("img", "isl-coin");
  coin.src = islandCoinUrl(pin.index);
  coin.alt = pin.label;
  coin.width = 256;
  coin.height = 227;
  coin.decoding = "async";
  coin.loading = "lazy";
  return coin;
}

/** The slate board with its compass and chain. Decorative. */
function boardArt(): HTMLImageElement {
  const board = el("img", "isl-board");
  board.src = ISLAND_BOARD_URL;
  board.alt = "";
  board.setAttribute("aria-hidden", "true");
  board.width = 1024;
  board.height = 1024;
  board.decoding = "async";
  board.loading = "lazy";
  return board;
}

/** Draws the map into the stage and its panel into the side. Returns nothing to dispose: it has no timers or listeners. */
export function renderIslandMap(stage: HTMLElement, side: HTMLElement, model: IslandMapModel): void {
  const map = el("div", "isl-map");
  map.setAttribute("role", "group");
  map.setAttribute("aria-label", MAP_ARIA);
  map.append(boardArt());
  const list = el("ol", "isl-list");

  for (const pin of model.pins) {
    const item = el("li", "isl-item");
    const spot = pinPosition(pin.index);
    item.style.setProperty("--x", spot.x + "%");
    item.style.setProperty("--y", spot.y + "%");
    // Not a button: there is nothing to open yet, so nothing takes a tap or a keystroke.
    const tile = el("div", "isl-pin");
    tile.dataset.island = pin.id;
    tile.append(coinArt(pin));
    item.append(tile);
    list.append(item);
  }
  map.append(list);
  stage.append(map);

  const panel = el("section", "isl-panel");
  const heading = el("h3", "isl-title", MAP_TITLE);
  heading.id = "islandMapTitle";
  panel.append(heading, el("p", "hint isl-intro", MAP_INTRO));
  side.append(panel);
}
