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
import { activityFor, shoreFor } from "./shores";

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

  for (const pin of model.pins) {
    const item = el("li", "isl-item");
    const spot = pinPosition(pin.index);
    item.style.setProperty("--x", spot.x + "%");
    item.style.setProperty("--y", spot.y + "%");
    item.style.setProperty("--a", (-90 + pin.index * 30) + "deg");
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
  map.append(list);
  stage.append(map);
  side.append(panel);
}
