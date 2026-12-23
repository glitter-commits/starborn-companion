/**
 * The island map: twelve painted coins on the slate board from the release (islandRelease.ts).
 * An island is open here only when its number is on that list. A released coin stays in full colour.
 * Every other coin is pewter. The older per-save rules (islandSave.ts) decide nothing here.
 * Each coin is a button with its canonical name and its open state. Tapping one repeats that under the map.
 * Tapping an open coin also shows its shore description and its activity under the map (islandActivityUi.ts): the
 * garden on Taurus and the camp by the volcano on Aries. It does not enter a room.
 * islandMapModel, islandCoinUrl and pinPosition are pure. renderIslandMap only builds DOM; it never reads or writes a save.
 * The art is plain img elements made when the map is drawn, so nothing is fetched until the Islands tab opens.
 */
import { ISLANDS } from "./islandConfig";
import type { IslandId } from "./islandSave";
import { MAP_ARIA, MAP_INTRO, MAP_TITLE, PIN_CLOSED_ARIA, PIN_OPEN_ARIA, PIN_SOON_ARIA, SOON_BANNER, STATE_CLOSED, STATE_OPEN, STATE_SOON, fillMap } from "./islandMapCopy";
import { OPENING_SOON_ISLANDS, RELEASED_ISLANDS, isIslandComingNext, isIslandReleased } from "./islandRelease";
import { renderIslandActivity, type ActivityDeps } from "./islandActivityUi";
import { ZONES, activityFor, shoreFor } from "./shores";
import { renderSanctuarySwitcher } from "../sanctuary/sanctuaryEntry";

export type IslandPin = {
  id: IslandId;
  index: number;
  /** Canonical name from the island data. */
  name: string;
  /** The button's accessible name, including whether the island is open. */
  label: string;
  /** The short line under the name. */
  stateText: string;
  /** True when the island is on the release list. */
  released: boolean;
  /** True when the island is closed but teased with the big "Opening soon" ribbon. */
  soon: boolean;
};

export type IslandMapModel = { pins: IslandPin[] };

/**
 * Everything the map shows: twelve coins in zodiac order, clockwise from the top. Pure, and it reads no save.
 * The release list decides which coins are open. The list argument is for tests.
 */
export function islandMapModel(released: readonly number[] = RELEASED_ISLANDS, soonList: readonly number[] = OPENING_SOON_ISLANDS): IslandMapModel {
  return {
    pins: ISLANDS.map((island): IslandPin => {
      const open = isIslandReleased(island.index, released);
      const soon = isIslandComingNext(island.index, released, soonList);
      return {
        id: island.id,
        index: island.index,
        name: island.name,
        label: fillMap(open ? PIN_OPEN_ARIA : soon ? PIN_SOON_ARIA : PIN_CLOSED_ARIA, { island: island.name }),
        stateText: open ? STATE_OPEN : soon ? STATE_SOON : STATE_CLOSED,
        released: open,
        soon,
      };
    }),
  };
}

/** Painted art for the map, in public/art/islands/: one coin per island (256px wide WebP, numbered 01 to 12) and the slate board (1024px). */
export const ISLAND_ART_BASE = "./art/islands/";
export const ISLAND_BOARD_URL = ISLAND_ART_BASE + "board.webp";

/** The coin's URL for an island's index, 0 to 11. The file is numbered, so its address says nothing about the island. */
export function islandCoinUrl(index: number, base: string = ISLAND_ART_BASE): string {
  return base + "coin-" + String(index + 1).padStart(2, "0") + ".webp";
}

/**
 * Map v2 (19/12/2026): the twelve shores sit in the four realms of the Elemental Archipelago, three to a realm,
 * in the order Fire, Earth, Air, Water. The realm names and their signs come from starborn-elemental-archipelago.json.
 */
export type IslandCluster = { id: string; name: string; element: string; indices: number[] };
const ELEMENT_ORDER = ["fire", "earth", "air", "water"];
const ELEMENT_LABEL: Record<string, string> = { fire: "Fire", earth: "Earth", air: "Air", water: "Water" };
export function islandClusters(): IslandCluster[] {
  return ELEMENT_ORDER.flatMap((element) => {
    const zone = ZONES.find((entry) => entry.element === element);
    if (!zone) return [];
    const indices = ISLANDS.filter((island) => zone.signs.includes(island.id)).map((island) => island.index);
    return [{ id: zone.id, name: zone.name, element, indices }];
  });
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
  coin.alt = "";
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

/** Draws the map into the stage and its panel into the side. Returns nothing to dispose: it has no timers or listeners outside its own nodes. */
export function renderIslandMap(stage: HTMLElement, side: HTMLElement, model: IslandMapModel, activityDeps?: ActivityDeps): void {
  const map = el("div", "isl-map");
  map.setAttribute("role", "group");
  map.setAttribute("aria-label", MAP_ARIA);
  map.append(boardArt());
  const list = el("ol", "isl-list");
  const buttons = new Map<IslandId, HTMLButtonElement>();

  const panel = el("section", "isl-panel");
  const heading = el("h3", "isl-title", MAP_TITLE);
  heading.id = "islandMapTitle";
  const detail = el("div", "isl-detail");
  detail.id = "islandDetail";
  detail.setAttribute("aria-live", "polite");
  panel.append(heading, el("p", "hint isl-intro", MAP_INTRO), detail);

  let port=1;
  const sea=el("button","sea-start","Sail the Twelve Shores");
  sea.type="button";
  sea.onclick=async()=>{
    sea.disabled=true;
    try{
      const {sail}=await import("./voyage");
      if(panel.isConnected)sail(panel,model,select,port,activityDeps?.walker);
    }catch{
      sea.textContent="3D unavailable · use the island coins";
    }finally{sea.disabled=false;}
  };
  if(typeof WebGL2RenderingContext!=="undefined")heading.after(sea);
  let freeActivity = (): void => undefined;
  const select = (pin: IslandPin): void => {
    if(pin.released)port=pin.index;
    for (const [id, button] of buttons) button.setAttribute("aria-pressed", id === pin.id ? "true" : "false");
    freeActivity();
    freeActivity = () => undefined;
    detail.replaceChildren(el("p", "isl-detail-name", pin.name), el("p", "isl-detail-state", pin.stateText));
    if (pin.soon) detail.append(el("p", "isl-soon-banner", SOON_BANNER));
    detail.dataset.island = pin.id;
    if (pin.released) freeActivity = renderIslandActivity(detail, shoreFor(pin.index), activityFor(pin), activityDeps);
  };

  // The coins stay in zodiac order in the page. Each one is placed into its realm's card by the grid (see islandMap.css).
  const clusters = islandClusters();
  for (const pin of model.pins) {
    const item = el("li", "isl-item");
    const realm = clusters.findIndex((cluster) => cluster.indices.includes(pin.index));
    const c = realm < 0 ? clusters.length : realm;
    const k = realm < 0 ? pin.index % 3 : clusters[realm].indices.indexOf(pin.index);
    item.style.setProperty("--c", String(c));
    item.style.setProperty("--k", String(k));
    item.style.setProperty("--col", String(c % 2));
    item.style.setProperty("--row", String(Math.floor(c / 2)));
    const button = el("button", "isl-pin");
    button.type = "button";
    button.dataset.island = pin.id;
    button.dataset.released = pin.released ? "true" : "false";
    if (pin.soon) {
      button.dataset.soon = "true";
      item.classList.add("isl-item-soon");
    }
    button.setAttribute("aria-label", pin.label);
    button.setAttribute("aria-pressed", "false");
    const copy = el("span", "isl-copy");
    copy.append(el("span", "isl-name", pin.name), el("span", "isl-state", pin.stateText));
    button.append(coinArt(pin), copy);
    if (pin.soon) {
      const ribbon = el("span", "isl-soon-ribbon", SOON_BANNER);
      ribbon.setAttribute("aria-hidden", "true");
      button.append(ribbon);
    }
    button.addEventListener("click", () => {
      select(pin);
      detail.scrollIntoView?.({ block: "nearest" });
    });
    buttons.set(pin.id, button);
    item.append(button);
    list.append(item);
  }
  // One card per realm, drawn behind its three coins, with the realm's name on top.
  clusters.forEach((cluster, c) => {
    const card = el("li", "isl-cluster");
    const title = el("li", "isl-cluster-name", cluster.name);
    title.append(el("span", "isl-cluster-element", ELEMENT_LABEL[cluster.element] ?? cluster.element));
    card.setAttribute("aria-hidden", "true");
    for (const node of [card, title]) {
      node.dataset.element = cluster.element;
      node.style.setProperty("--c", String(c));
      node.style.setProperty("--col", String(c % 2));
      node.style.setProperty("--row", String(Math.floor(c / 2)));
    }
    list.append(card, title);
  });
  map.append(list);
  stage.append(map);
  side.append(panel);
  renderSanctuarySwitcher(side);
}
