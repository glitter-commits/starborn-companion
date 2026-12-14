/**
 * Phase 6.4: the line-work island map (I7). Twelve islands in the DESIGN.md illustration style. None is built yet, so
 * every island is drawn as a misty silhouette that says "Undiscovered": no name, no sign, nothing to tap or visit.
 * islandMapModel and islandShapePath are pure. renderIslandMap only builds DOM; it never reads or writes a save.
 * The island data (islandConfig.ts) and the open and choose rules (islandSave.ts) stay in code for when islands open.
 */
import { ISLANDS } from "./islandConfig";
import type { IslandId } from "./islandSave";
import { MAP_ARIA, MAP_INTRO, MAP_TITLE, NAME_UNDISCOVERED, PIN_UNDISCOVERED_ARIA, STATE_UNDISCOVERED } from "./islandMapCopy";

const SVG_NS = "http://www.w3.org/2000/svg";

export type PinState = "undiscovered";

export type IslandPin = {
  id: IslandId;
  index: number;
  /** What the tile says in place of a name. Never the island's real name. */
  name: string;
  state: PinState;
  /** The short line under the name. */
  stateText: string;
  /** The tile's accessible name. */
  label: string;
};

export type IslandMapModel = { pins: IslandPin[] };

/** Everything the map shows: twelve undiscovered tiles in zodiac order. Pure, and it reads no save. */
export function islandMapModel(): IslandMapModel {
  return {
    pins: ISLANDS.map((island): IslandPin => ({
      id: island.id,
      index: island.index,
      name: NAME_UNDISCOVERED,
      state: "undiscovered",
      stateText: STATE_UNDISCOVERED,
      label: PIN_UNDISCOVERED_ARIA,
    })),
  };
}

/**
 * A hand-drawn-looking island outline for an index, in a 100 by 70 box: a closed curve whose bumps differ per island,
 * so the twelve read as different places. Pure and deterministic.
 */
export function islandShapePath(index: number): string {
  const points = 11;
  const cx = 50;
  const cy = 38;
  const coords: [number, number][] = [];
  for (let k = 0; k < points; k += 1) {
    const angle = (k / points) * Math.PI * 2;
    const wobble = 1 + 0.16 * Math.sin(angle * 3 + index * 1.7) + 0.09 * Math.cos(angle * 5 + index * 0.9);
    coords.push([cx + Math.cos(angle) * 40 * wobble, cy + Math.sin(angle) * 22 * wobble]);
  }
  const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const round = (value: number) => Math.round(value * 10) / 10;
  const start = mid(coords[points - 1]!, coords[0]!);
  let d = "M" + round(start[0]) + " " + round(start[1]);
  for (let k = 0; k < points; k += 1) {
    const here = coords[k]!;
    const end = mid(here, coords[(k + 1) % points]!);
    d += " Q" + round(here[0]) + " " + round(here[1]) + " " + round(end[0]) + " " + round(end[1]);
  }
  return d + " Z";
}

/** Where each island sits on the wide map, as percentages: a ring with Aries at the top, going clockwise. */
export function pinPosition(index: number): { x: number; y: number } {
  const angle = ((-90 + index * 30) * Math.PI) / 180;
  return { x: Math.round((50 + 37 * Math.cos(angle)) * 10) / 10, y: Math.round((50 + 38 * Math.sin(angle)) * 10) / 10 };
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function islandArt(pin: IslandPin): SVGSVGElement {
  const art = svg("svg", { viewBox: "0 0 100 76", class: "isl-art", "aria-hidden": "true", focusable: "false" });
  const outline = islandShapePath(pin.index);
  // A soft silhouette and a faint mist ring: the shape of a place, with nothing drawn on it yet.
  art.append(
    svg("path", { d: outline, class: "isl-mist", transform: "translate(50 38) scale(1.2) translate(-50 -38)" }),
    svg("path", { d: outline, class: "isl-shore" }),
  );
  return art;
}

function seaArt(): SVGSVGElement {
  const sea = svg("svg", { viewBox: "0 0 100 100", class: "isl-sea", "aria-hidden": "true", focusable: "false", preserveAspectRatio: "none" });
  sea.append(
    svg("ellipse", { cx: 50, cy: 50, rx: 37, ry: 38, class: "isl-route" }),
    svg("circle", { cx: 50, cy: 50, r: 9, class: "isl-compass" }),
    svg("path", { d: "M50 36 L52 48 L64 50 L52 52 L50 64 L48 52 L36 50 L48 48 Z", class: "isl-compass" }),
  );
  return sea;
}

/** Draws the map into the stage and its panel into the side. Returns nothing to dispose: it has no timers or listeners. */
export function renderIslandMap(stage: HTMLElement, side: HTMLElement, model: IslandMapModel): void {
  const map = el("div", "isl-map");
  map.setAttribute("role", "group");
  map.setAttribute("aria-label", MAP_ARIA);
  map.append(seaArt());
  const list = el("ol", "isl-list");

  for (const pin of model.pins) {
    const item = el("li", "isl-item");
    const spot = pinPosition(pin.index);
    item.style.setProperty("--x", spot.x + "%");
    item.style.setProperty("--y", spot.y + "%");
    // Not a button: there is nothing to open yet, so nothing takes a tap or a keystroke.
    const tile = el("div", "isl-pin");
    tile.dataset.island = pin.id;
    tile.dataset.state = pin.state;
    tile.setAttribute("role", "img");
    tile.setAttribute("aria-label", pin.label);
    tile.append(islandArt(pin), el("span", "isl-name", pin.name), el("span", "isl-state", pin.stateText));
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
