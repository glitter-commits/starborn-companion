/**
 * The card under the map for an open island: its shore description, its zone, and its activity (the garden on Taurus,
 * the camp on Aries). Builds DOM and reads or writes only its own small saves (garden.ts, camp.ts).
 * The 3D peek is a lazy chunk (modelPeek.ts), loaded only when WebGL is there. Without it the card works the same.
 */
import type { KeyValueStore } from "../storage";
import { CAMP_MODEL, CAMP_STEPS, campCosy, campTonight, doStep, loadCamp, saveCamp } from "./camp";
import { grantKeepsakes, inventoryItems, loadInventory, saveInventory } from "./inventory";
import { islandFor } from "./islandConfig";
import { CROPS, cropFor, dayKey, harvest, loadGarden, plant, plotView, saveGarden, water, type CropId, type GardenSave } from "./garden";
import * as C from "./islandActivityCopy";
import type { ModelPeek } from "./modelPeek";
import { ARCHIPELAGO_NAME, type IslandActivity, type Shore, zoneFor } from "./shores";

export type ActivityDeps = { store: KeyValueStore | null; now: () => Date };

const DEFAULT_DEPS: ActivityDeps = {
  store: (() => {
    try {
      return typeof localStorage === "undefined" ? null : localStorage;
    } catch {
      return null;
    }
  })(),
  now: () => new Date(),
};

const MEMORY = new Map<string, string>();
const memoryStore: KeyValueStore = { getItem: (k) => MEMORY.get(k) ?? null, setItem: (k, v) => void MEMORY.set(k, v) };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text: string, onClick: () => void, className = "isl-act-btn"): HTMLButtonElement {
  const b = el("button", className, text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/** A canvas that shows a model once the lazy 3D chunk loads. Hidden when WebGL is missing or the chunk fails. */
function peekBox(alt: string): { node: HTMLElement; show(url: string): void; dispose(): void } {
  const box = el("div", "isl-peek");
  box.hidden = true;
  if (!hasWebGL()) return { node: box, show: () => undefined, dispose: () => undefined };
  const canvas = el("canvas", "isl-peek-canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", alt);
  box.append(canvas);
  box.hidden = false; // Keep the space from the start so the card does not jump when the model arrives.
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let peek: Promise<ModelPeek | null> | null = null;
  return {
    node: box,
    show(url: string) {
      peek ??= import("./modelPeek").then((mod) => mod.createModelPeek(canvas, reduced)).catch(() => null);
      void peek.then((p) => (p ? p.show("./" + url) : Promise.reject()).then(() => { box.hidden = false; }, () => { box.hidden = true; }));
    },
    dispose() {
      void peek?.then((p) => p?.dispose());
    },
  };
}

function renderGarden(root: HTMLElement, deps: ActivityDeps): () => void {
  const store = deps.store ?? memoryStore;
  let save: GardenSave = loadGarden(store);
  let selected = 0;
  let note = "";
  const peek = peekBox(C.PEEK_ALT_GARDEN);
  const plots = el("ol", "isl-plots");
  const caption = el("p", "isl-act-caption");
  caption.setAttribute("aria-live", "polite");
  const actions = el("div", "isl-act-actions");
  const basket = el("p", "hint isl-basket");
  root.append(el("h4", "isl-act-title", C.GARDEN_TITLE), el("p", "hint isl-postcard", C.GARDEN_POSTCARD), el("p", "hint", C.GARDEN_INTRO), peek.node, plots, caption, actions, basket);

  const commit = (next: GardenSave, line = ""): void => {
    save = next;
    note = line;
    saveGarden(store, save);
    draw();
  };

  const draw = (): void => {
    const today = dayKey(deps.now());
    plots.replaceChildren(...save.plots.map((plot, i) => {
      const view = plotView(plot, today);
      const item = el("li");
      const state = view.state === "empty" ? C.PLOT_EMPTY : C.fill(C.PLOT_STATE[view.state], { stage: plot.stage });
      const b = button("", () => { selected = i; note = ""; draw(); }, "isl-plot");
      b.dataset.state = view.state;
      b.setAttribute("aria-pressed", i === selected ? "true" : "false");
      if (view.crop) {
        const icon = el("img", "isl-plot-icon");
        icon.src = "./" + view.crop.produceIcon;
        icon.alt = "";
        icon.width = 40;
        icon.height = 40;
        b.append(icon);
      }
      b.append(el("span", "isl-plot-name", C.fill(C.PLOT_LABEL, { n: i + 1 }) + (view.crop ? ": " + view.crop.name : "")), el("span", "isl-plot-state", state));
      item.append(b);
      return item;
    }));

    const plot = save.plots[selected]!;
    const view = plotView(plot, today);
    peek.show(view.model);
    actions.replaceChildren();
    if (view.state === "empty") {
      caption.textContent = note || C.PLANT_PROMPT;
      for (const crop of CROPS) actions.append(button(C.fill(C.PLANT_BUTTON, { crop: crop.name }), () => commit(plant(save, selected, crop.id as CropId, dayKey(deps.now())))));
    } else {
      caption.textContent = view.caption;
      if (view.canHarvest) actions.append(button(C.HARVEST_BUTTON, () => {
        const found = grantOnce(store, "taurus");
        commit(harvest(save, selected, dayKey(deps.now())), found ? C.HARVESTED + " " + found : C.HARVESTED);
      }));
      else if (view.canWater) actions.append(button(C.WATER_BUTTON, () => commit(water(save, selected, dayKey(deps.now())))));
      else actions.append(el("p", "hint", C.wateredLine(dayKey(deps.now()))));
    }
    const items = Object.entries(save.basket).map(([id, n]) => `${n} ${cropFor(id)?.name ?? id}`);
    basket.textContent = items.length ? C.fill(C.BASKET_LINE, { items: items.join(", ") }) : C.BASKET_EMPTY;
  };
  draw();
  return peek.dispose;
}

/** Gives an island's keepsakes the first time; returns the line to show, or "" when they were already there. */
function grantOnce(store: KeyValueStore, islandId: "aries" | "taurus"): string {
  const before = loadInventory(store);
  const after = grantKeepsakes(before, islandId);
  if (after === before) return "";
  saveInventory(store, after);
  return C.fill(C.KEEPSAKES_FOUND, { items: islandFor(islandId).keepsakes.map((k) => k.name).join(" and ") });
}

/** The Inventory grid. Returns a redraw function, so the camp can refresh it after a find. */
function renderInventory(root: HTMLElement, store: KeyValueStore): () => void {
  const section = el("section", "isl-inventory");
  const grid = el("ul", "isl-inv-grid");
  const empty = el("p", "hint", C.INVENTORY_EMPTY);
  section.append(el("h4", "isl-act-title", C.INVENTORY_TITLE), el("p", "hint", C.INVENTORY_INTRO), grid, empty);
  root.append(section);
  const draw = (): void => {
    const items = inventoryItems(loadInventory(store), loadGarden(store), loadCamp(store));
    empty.hidden = items.length > 0;
    grid.hidden = items.length === 0;
    grid.replaceChildren(...items.map((item) => {
      const cell = el("li", "isl-inv-item");
      cell.dataset.kind = item.kind;
      cell.dataset.item = item.id;
      cell.setAttribute("aria-label", item.count > 1 ? C.fill(C.INVENTORY_COUNT, { name: item.name, count: item.count }) : item.name);
      if (item.icon) {
        const img = el("img", "isl-inv-icon");
        img.src = "./" + item.icon;
        img.alt = "";
        img.width = 56;
        img.height = 56;
        img.loading = "lazy";
        img.decoding = "async";
        cell.append(img);
      } else cell.append(el("span", "isl-inv-icon isl-inv-gem"));
      cell.append(el("span", "isl-inv-name", item.name));
      if (item.count > 1) cell.append(el("span", "isl-inv-count", "×" + item.count));
      return cell;
    }));
  };
  draw();
  return draw;
}

function renderCamp(root: HTMLElement, deps: ActivityDeps): () => void {
  const store = deps.store ?? memoryStore;
  const redrawInventory = renderInventory(root, store);
  let save = loadCamp(store);
  const peek = peekBox(C.PEEK_ALT_CAMP);
  const steps = el("ul", "isl-steps");
  const caption = el("p", "isl-act-caption");
  caption.setAttribute("aria-live", "polite");
  root.append(el("h4", "isl-act-title", C.CAMP_TITLE), el("p", "hint isl-postcard", C.CAMP_POSTCARD), el("p", "hint", C.CAMP_INTRO), peek.node, steps, caption);
  peek.show(CAMP_MODEL);

  const draw = (last?: string, extra = ""): void => {
    const today = dayKey(deps.now());
    const done = campTonight(save, today);
    steps.replaceChildren(...CAMP_STEPS.map((step) => {
      const item = el("li");
      const b = button(step.label, () => {
        const today = dayKey(deps.now());
        const wasCosy = campCosy(save, today);
        save = doStep(save, step.id, today);
        saveCamp(store, save);
        let extra = "";
        if (!wasCosy && campCosy(save, today)) extra = [C.CRYSTAL_FOUND, grantOnce(store, "aries")].filter(Boolean).join(" ");
        redrawInventory();
        draw(step.id, extra);
      }, "isl-act-btn isl-step");
      b.dataset.step = step.id;
      b.setAttribute("aria-pressed", done.includes(step.id) ? "true" : "false");
      item.append(b);
      return item;
    }));
    if (campCosy(save, today)) {
      const cosy = C.campCosyLine(today);
      caption.textContent = extra ? cosy + " " + extra : cosy;
    } else caption.textContent = CAMP_STEPS.find((step) => step.id === last)?.done ?? "";
  };
  draw();
  return peek.dispose;
}

/**
 * Fills the detail area for an open island. `activity` is undefined for an open island with no activity yet.
 * Returns a function that frees the 3D peek; call it before the detail is redrawn.
 */
export function renderIslandActivity(root: HTMLElement, shore: Shore | undefined, activity: IslandActivity | undefined, deps: ActivityDeps = DEFAULT_DEPS): () => void {
  if (shore) {
    root.append(el("p", "isl-shore-desc", shore.description));
    const zone = zoneFor(shore);
    if (zone) root.append(el("p", "hint isl-zone", C.fill(C.ZONE_LINE, { zone: zone.name, archipelago: ARCHIPELAGO_NAME })));
  }
  if (!activity) return () => undefined;
  const card = el("section", "isl-activity");
  card.dataset.activity = activity;
  root.append(card);
  return activity === "garden" ? renderGarden(card, deps) : renderCamp(card, deps);
}
