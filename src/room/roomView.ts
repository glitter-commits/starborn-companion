import type { NatalChart } from "../chart";
import { castChart } from "../chart";
import { statusNow } from "../status";
import type { Companion } from "../storage";
import { sigilSvg } from "../wheel";
import { globeSvg, roomSvg } from "./fallback2d";
import {
  AWAY_ROOM, BIRTH_NOTE, BIRTH_PLACES, CONNECTIONS, FALLBACK_CHOSEN, FALLBACK_LOST, FALLBACK_NO_3D, fillRoom, GLOBE_ARIA,
  GLOBE_TITLE, LOADING_3D, NO_CONNECTIONS, ROOM_ARIA, ROOM_GOAL, ROOM_HOME,
  ROOM_LETTER, SHOWING_NOW, VISIT,
} from "./roomCopy";
import { chooseMode, globeArcs, globePins, roomScene, type FallbackReason, type RoomInput } from "./roomData";

/** Lazy chunk (no three.js). Decides 3D or flat, and owns the pin list. Never writes any save. */

export type HomeView = "room" | "globe";
export type HomeContext = {
  input: RoomInput;
  current: Companion;
  roster: readonly Companion[];
  now: Date;
  view: HomeView;
  flat: boolean;
  webgl: boolean;
  reducedMotion: boolean;
  onVisit: (id: string) => void;
};

type Disposer = { dispose(): void };
let active: Disposer | null = null;
let lostOnce = false;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const NOTES: Record<FallbackReason, string> = { none: "", chosen: FALLBACK_CHOSEN, "no-webgl": FALLBACK_NO_3D, lost: FALLBACK_LOST };

export function disposeHome(): void {
  active?.dispose();
  active = null;
}

export function renderHome(stage: HTMLElement, side: HTMLElement, ctx: HomeContext, loadFailed = false): void {
  disposeHome();
  stage.replaceChildren();
  side.replaceChildren();
  const picked = chooseMode({ webgl: ctx.webgl, flat: ctx.flat, lost: lostOnce, loadFailed });
  stage.dataset.mode = picked.mode;
  stage.dataset.view = ctx.view;
  const note = el("p", "hint home-note", NOTES[picked.reason]);
  note.id = "homeNote";
  note.hidden = picked.reason === "none";

  if (ctx.view === "room") paintRoom(stage, side, ctx, picked.mode, note);
  else paintGlobe(stage, side, ctx, picked.mode, note);
}

function fallBack(stage: HTMLElement, side: HTMLElement, ctx: HomeContext, lost: boolean): void {
  if (lost) lostOnce = true;
  renderHome(stage, side, ctx, !lost);
}

function paintRoom(stage: HTMLElement, side: HTMLElement, ctx: HomeContext, mode: "3d" | "2d", note: HTMLElement): void {
  const scene = roomScene(ctx.input);
  const name = ctx.input.name;
  // Wording comes from roomScene, so the 3D and flat views say the same thing about home or away.
  const label = scene.avatarVisible ? fillRoom(ROOM_ARIA, { name, pose: scene.poseLine }) : fillRoom(AWAY_ROOM, { name });
  const facts = el("ul", "home-facts");
  facts.append(el("li", "", scene.listLine));
  if (scene.avatarVisible) facts.append(el("li", "", scene.poseLine));
  facts.append(
    el("li", "", fillRoom(ROOM_HOME, { decor: scene.decor })),
    el("li", "", fillRoom(ROOM_GOAL, { goal: ctx.input.goal.toLowerCase(), prop: "planter", step: scene.goalPlants })),
  );
  if (scene.letter) facts.append(el("li", "", ROOM_LETTER));
  side.append(facts, note);

  if (mode === "2d") {
    const flat = el("div", "home-flat");
    flat.setAttribute("role", "img");
    flat.setAttribute("aria-label", label);
    flat.dataset.avatar = scene.avatarVisible ? "home" : "away";
    flat.innerHTML = roomSvg(scene, sigilSvg(ctx.input.natal));
    stage.append(flat);
    return;
  }
  const canvas = el("canvas", "home-canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", label);
  canvas.dataset.avatar = scene.avatarVisible ? "home" : "away";
  const loading = el("p", "hint home-loading", LOADING_3D);
  stage.append(canvas, loading);
  let alive = true;
  active = { dispose: () => { alive = false; } };
  import("./scene3d")
    .then((mod) => {
      if (!alive) return;
      loading.remove();
      const handle = mod.createRoom3d(canvas, scene, { reducedMotion: ctx.reducedMotion, onLost: () => fallBack(stage, side, ctx, true) });
      active = handle;
    })
    .catch(() => {
      if (alive) fallBack(stage, side, ctx, false);
    });
}

function chartOf(companion: Companion): NatalChart | null {
  try {
    return castChart(new Date(companion.born), companion.place.lat, companion.place.lon);
  } catch {
    return null;
  }
}

function paintGlobe(stage: HTMLElement, side: HTMLElement, ctx: HomeContext, mode: "3d" | "2d", note: HTMLElement): void {
  const pins = globePins(ctx.roster, ctx.current.id);
  const arcs = globeArcs(ctx.roster);
  const facing = { lat: ctx.current.place.lat, lon: ctx.current.place.lon };
  const heading = el("h3", "home-globe-title", GLOBE_TITLE);
  const legend = el("p", "home-legend");
  const dot = el("span", "home-legend-dot");
  dot.setAttribute("aria-hidden", "true");
  legend.append(dot, document.createTextNode(BIRTH_PLACES));
  const birthNote = el("p", "hint", BIRTH_NOTE);
  const lines = el("p", "hint", arcs.length > 0 ? CONNECTIONS : NO_CONNECTIONS);
  const listTitle = el("h4", "home-list-title", BIRTH_PLACES);
  listTitle.id = "birthPlacesTitle";
  const list = el("ul", "home-pins");
  list.setAttribute("aria-labelledby", "birthPlacesTitle");
  const card = el("div", "home-pin-card");
  card.id = "pinCard";
  card.setAttribute("aria-live", "polite");

  const show = (id: string) => {
    const pin = pins.find((item) => item.id === id);
    const companion = ctx.roster.find((item) => item.id === id);
    if (!pin || !companion) return;
    list.querySelectorAll("button").forEach((button) => button.setAttribute("aria-pressed", button.dataset.pin === id ? "true" : "false"));
    card.replaceChildren();
    const top = el("div", "home-pin-top");
    const sigil = el("div", "home-pin-sigil");
    const chart = chartOf(companion);
    if (chart) sigil.innerHTML = sigilSvg(chart);
    const words = el("div");
    words.append(el("p", "home-pin-name", pin.name), el("p", "hint", pin.label), el("p", "status-line", statusNow(ctx.now, companion.place.tz).line));
    top.append(sigil, words);
    card.append(top);
    const tags = arcs.filter((arc) => arc.from === ctx.current.id && arc.to === id || arc.to === ctx.current.id && arc.from === id).flatMap((arc) => arc.tags);
    if (tags.length > 0 && id !== ctx.current.id) card.append(el("p", "hint", tags.map((tag) => tag.replaceAll("-", " ")).join(" · ")));
    if (id === ctx.current.id) card.append(el("p", "hint", fillRoom(SHOWING_NOW, { name: pin.name })));
    else {
      const visit = el("button", "button", fillRoom(VISIT, { name: pin.name }));
      visit.type = "button";
      visit.addEventListener("click", () => ctx.onVisit(id));
      card.append(visit);
    }
  };

  for (const pin of pins) {
    const item = el("li");
    const button = el("button", "home-pin-button");
    button.type = "button";
    button.dataset.pin = pin.id;
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-label", pin.aria);
    button.append(el("span", "home-pin-name", pin.name), el("span", "hint", pin.label));
    button.addEventListener("click", () => show(pin.id));
    item.append(button);
    list.append(item);
  }
  side.append(heading, legend, birthNote, lines, note, listTitle, list, card);
  show(ctx.current.id);

  const label = fillRoom(GLOBE_ARIA, { count: pins.length });
  if (mode === "2d") {
    const flat = el("div", "home-flat");
    flat.setAttribute("role", "img");
    flat.setAttribute("aria-label", label);
    flat.innerHTML = globeSvg(pins, arcs, facing.lat, facing.lon);
    flat.querySelectorAll<SVGGElement>("[data-pin]").forEach((node) => node.addEventListener("click", () => show(node.dataset.pin ?? "")));
    stage.append(flat);
    return;
  }
  const wrap = el("div", "home-globe-wrap");
  const canvas = el("canvas", "home-canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", label);
  const overlay = el("div", "globe-labels");
  overlay.setAttribute("aria-hidden", "true");
  const loading = el("p", "hint home-loading", LOADING_3D);
  wrap.append(canvas, overlay);
  stage.append(wrap, loading);
  let alive = true;
  active = { dispose: () => { alive = false; } };
  import("./scene3d")
    .then((mod) => {
      if (!alive) return;
      loading.remove();
      active = mod.createGlobe3d(canvas, overlay, pins, arcs, {
        reducedMotion: ctx.reducedMotion,
        facing,
        onLost: () => fallBack(stage, side, ctx, true),
        onPick: (id) => show(id),
      });
    })
    .catch(() => {
      if (alive) fallBack(stage, side, ctx, false);
    });
}
