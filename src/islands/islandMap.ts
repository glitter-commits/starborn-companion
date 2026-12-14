/**
 * Phase 6.4: the line-work island map (I7). Twelve islands in the DESIGN.md illustration style: fine gold line-work on
 * the night field. Open islands enter their painted room; an island that is not open yet says how it opens.
 * islandMapModel and islandShapePath are pure. renderIslandMap only builds DOM; it never reads or writes a save.
 */
import { SIGNS } from "../format";
import { ISLANDS } from "./islandConfig";
import { isIslandOpen, type IslandId, type IslandSave } from "./islandSave";
import {
  CHOICE_MANY, CHOICE_ONE, CHOOSE_BUTTON, CHOSEN_LINE, HOW_IT_OPENS, MAP_ARIA, MAP_INTRO, MAP_TITLE,
  PIN_CLOSED_ARIA, PIN_OPEN_ARIA, PIN_SEASON_ARIA, STATE_CLOSED, STATE_OPEN, STATE_SEASON, fillMap,
} from "./islandMapCopy";

const SVG_NS = "http://www.w3.org/2000/svg";

export type PinState = "open" | "season" | "closed";

export type IslandPin = {
  id: IslandId;
  index: number;
  name: string;
  /** The sign's name, for example "Leo". */
  sign: string;
  state: PinState;
  /** The short line under the island's name. */
  stateText: string;
  /** The button's accessible name. */
  label: string;
  /** How a closed island opens. Null for an open one. */
  how: string | null;
};

export type IslandMapModel = {
  pins: IslandPin[];
  season: IslandId | null;
  /** Unspent island choices from finished goals. */
  choices: number;
  /** The choice line, or null when there is no choice to make. */
  choiceLine: string | null;
};

/** Everything the map shows, from the islands save and the current season. Pure. */
export function islandMapModel(save: IslandSave, season: IslandId | null): IslandMapModel {
  const pins = ISLANDS.map((island): IslandPin => {
    const sign = SIGNS[island.index]!;
    const kept = Boolean(save.opened[island.id]);
    const open = isIslandOpen(save, island.id, season);
    const state: PinState = kept ? "open" : open ? "season" : "closed";
    const values = { island: island.name, sign };
    return {
      id: island.id,
      index: island.index,
      name: island.name,
      sign,
      state,
      stateText: state === "open" ? STATE_OPEN : state === "season" ? fillMap(STATE_SEASON, values) : STATE_CLOSED,
      label: fillMap(state === "open" ? PIN_OPEN_ARIA : state === "season" ? PIN_SEASON_ARIA : PIN_CLOSED_ARIA, values),
      how: state === "closed" ? fillMap(HOW_IT_OPENS, values) : null,
    };
  });
  const choices = Math.max(0, save.choices);
  const choiceLine = choices < 1 ? null : choices === 1 ? CHOICE_ONE : fillMap(CHOICE_MANY, { count: choices });
  return { pins, season, choices, choiceLine };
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
  art.append(
    svg("path", { d: outline, class: "isl-shore" }),
    svg("path", { d: outline, class: "isl-surf", transform: "translate(50 38) scale(1.14) translate(-50 -38)" }),
  );
  // A small peak and two trees, nudged per island, as the line-work landmark.
  const px = 38 + ((pin.index * 7) % 20);
  art.append(
    svg("path", { d: "M" + (px - 9) + " 44 L" + px + " 26 L" + (px + 9) + " 44", class: "isl-mark" }),
    svg("path", { d: "M" + (px + 18) + " 46 v-8 m-4 3 l4 -6 l4 6", class: "isl-mark" }),
    svg("path", { d: "M" + (px - 18) + " 47 v-7 m-3 3 l3 -5 l3 5", class: "isl-mark" }),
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

export type IslandMapHandlers = {
  /** An open island was tapped. */
  onEnter: (id: IslandId) => void;
  /** The player spent a goal choice on a closed island. */
  onChoose: (id: IslandId) => void;
};

export type IslandMapOptions = {
  /** The island to show in the side panel when the map opens (for example the one just chosen). */
  selected?: IslandId | null;
  /** The island whose button should take focus (coming back from its room, or just chosen). */
  focus?: IslandId | null;
  /** A line to show first in the side panel, for example that a chosen island is now open. */
  notice?: string | null;
};

/** Draws the map into the stage and its panel into the side. Returns nothing to dispose: it has no timers or listeners outside its own nodes. */
export function renderIslandMap(stage: HTMLElement, side: HTMLElement, model: IslandMapModel, handlers: IslandMapHandlers, options: IslandMapOptions = {}): void {
  const map = el("div", "isl-map");
  map.setAttribute("role", "group");
  map.setAttribute("aria-label", MAP_ARIA);
  map.append(seaArt());
  const list = el("ol", "isl-list");
  const buttons = new Map<IslandId, HTMLButtonElement>();

  const panel = el("section", "isl-panel");
  panel.setAttribute("aria-live", "polite");
  const heading = el("h3", "isl-title", MAP_TITLE);
  heading.id = "islandMapTitle";
  const intro = el("p", "hint isl-intro", MAP_INTRO);
  const detail = el("div", "isl-detail");
  detail.id = "islandDetail";
  panel.append(heading, intro);
  if (options.notice) panel.append(el("p", "isl-notice", options.notice));
  if (model.choiceLine) panel.append(el("p", "isl-choice-line", model.choiceLine));
  panel.append(detail);

  const select = (pin: IslandPin) => {
    for (const [id, button] of buttons) button.setAttribute("aria-expanded", id === pin.id && pin.state === "closed" ? "true" : "false");
    detail.replaceChildren();
    detail.dataset.island = pin.id;
    detail.append(el("h4", "isl-detail-name", pin.name), el("p", "isl-how", pin.how ?? ""));
    if (model.choices > 0) {
      const choose = el("button", "button primary isl-choose", fillMap(CHOOSE_BUTTON, { island: pin.name }));
      choose.type = "button";
      choose.addEventListener("click", () => handlers.onChoose(pin.id));
      detail.append(choose);
    }
  };

  for (const pin of model.pins) {
    const item = el("li", "isl-item");
    const spot = pinPosition(pin.index);
    item.style.setProperty("--x", spot.x + "%");
    item.style.setProperty("--y", spot.y + "%");
    const button = el("button", "isl-pin");
    button.type = "button";
    button.dataset.island = pin.id;
    button.dataset.state = pin.state;
    button.setAttribute("aria-label", pin.label);
    if (pin.state === "closed") {
      button.setAttribute("aria-controls", detail.id);
      button.setAttribute("aria-expanded", "false");
    }
    button.append(islandArt(pin), el("span", "isl-name", pin.name), el("span", "isl-state", pin.stateText));
    button.addEventListener("click", () => {
      if (pin.state === "closed") {
        select(pin);
        // On a phone the panel sits under the map, so bring the answer into view.
        detail.scrollIntoView?.({ block: "nearest" });
      }
      else handlers.onEnter(pin.id);
    });
    buttons.set(pin.id, button);
    item.append(button);
    list.append(item);
  }
  map.append(list);
  stage.append(map);
  side.append(panel);

  const chosen = options.selected ? model.pins.find((pin) => pin.id === options.selected && pin.state === "closed") : undefined;
  if (chosen) select(chosen);
  if (options.focus) buttons.get(options.focus)?.focus({ preventScroll: true });
}

/** The panel line after a choice. */
export function chosenLine(name: string): string {
  return fillMap(CHOSEN_LINE, { island: name });
}
