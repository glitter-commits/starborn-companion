import { driftwood, traceSky } from "./campHands";
/**
 * The card under the map for an open island: its shore description, its zone, and its activity (the garden on Taurus,
 * the camp on Aries). Builds DOM and reads or writes only its own small saves (garden.ts, camp.ts).
 * The 3D peek is a lazy chunk (modelPeek.ts), loaded only when WebGL is there. Without it the card works the same.
 */
import { coveComplete, coveKey, coveLine, landRare, rareToday, rareWaiting, readCove, shells, fishing, stops as coveStops } from "./cove";
import type { KeyValueStore } from "../storage";
import { AGATE_MODEL, CAMP_MODEL, CRATER_SKY, CRYSTAL_MODEL, FLAME, FLAME_MATERIALS, TOAST_MS, VOLCANO_ART, campSky, crackReady, loadCamp, openCrack, recordToast, saveCamp, stoke, stokedTonight, toastResult } from "./camp";
import { itemGlyph } from "./itemGlyph";
import { INVENTORY_FILTERS, grantKeepsakes, inventoryDetail, inventoryItems, loadInventory, saveInventory, type InventoryItem, type InventoryKind } from "./inventory";
import { OPEN_INVENTORY_EVENT, watchFinds, type InventoryRequest } from "./pickupPing";
import { islandFor } from "./islandConfig";
import { BACKDROP_MODEL, CAKE_MODEL, COOKIE_MODEL, INSIDE_MODEL, COTTAGE_MODEL, CROPS, WELL_MODEL, cropFor, dayKey, harvest, loadGarden, plant, plotView, saveGarden, water, type CropId, type GardenSave } from "./garden";
import * as C from "./islandActivityCopy";
import { BAZAAR_CATEGORIES, BAZAAR_PRODUCTS, dailyMarket, scoutLetter, shopPrice, coinCount, productFor, WANTED_BONUS, postcards, postcardSheet, STALL_GOODS, availableSeedPackets, isProductOwned, isUnlocked, needLabel, purchaseProduct, sellGood, stallPrice, stallStock, wantedToday, isGemGood, type BazaarProduct, type StallGood } from "./bazaar";
import { loadGems } from "./gems";
import { loadBazaar, saveBazaar, type BazaarWallet } from "./bazaarStore";
import { auraProgress, chooseAura, wornAura } from "./auras";
import { portalPasses } from "./portals";
import { CRATE_FINDS, CRATE_ID, crateFind, crateFinds } from "./crates";
import { chooseRobe, ownsRobe, robeThemes, wornRobe } from "./robes";
import { SHOPS, keeperLine, type ShopId } from "./shops";
import type { ModelPeek } from "./modelPeek";
import { ARCHIPELAGO_NAME, type IslandActivity, type Shore, zoneFor } from "./shores";

export type ActivityDeps = {
  /** The Starling who walks the islands: head and body signs, and the robe colour it wears (Zodiac Starling Robe). */
  walker?: { moon: number; sun: number; robe?: string | null };
  /** This Starling's Sun and Rising signs, for the wares that need its own sign coin. */
  natal?: { sun: number; rising: number };
  store: KeyValueStore | null;
  now: () => Date;
  companionId?: string;
  wallet?: () => BazaarWallet | null;
};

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
function peekBox(alt: string): { node: HTMLElement; show(url: string, tints?: Record<string, string>): void; dispose(): void } {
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
    show(url: string, tints?: Record<string, string>) {
      peek ??= import("./modelPeek").then((mod) => mod.createModelPeek(canvas, reduced)).catch(() => null);
      void peek.then((p) => (p ? p.show("./" + url, tints) : Promise.reject()).then(() => { box.hidden = false; }, () => { box.hidden = true; }));
    },
    dispose() {
      void peek?.then((p) => p?.dispose());
    },
  };
}

import { COTTAGE, WELL, market, type ShoreWalk } from "./shorePath";
import { announceTended } from "../tended";
import { sfxCoin } from "../sfx";
import { scrapbookBox } from "./scrapbook";

function addTrail(root:HTMLElement,deps:ActivityDeps,kind:ShoreWalk|"cove",interact:(i:number)=>HTMLElement[],models=():string[]=>[]){
  if(!hasWebGL()) return ()=>{};
  let disposed=false;
  let close:(()=>void)|undefined;
  const title=kind==="cove"?"Walk Cherry Cove":kind==="garden"?"Walk Prosperity Gardens":"Walk Jojo’s Bazaar";
  const enter=button(title,async()=>{
    enter.disabled=true;
    enter.textContent="Loading island…";
    try{
      if(kind==="cove"){
        const {openCove}=await import("./coveWalk");
        if(disposed)return;
        close=await openCove(root,deps.walker,interact);
      }else{
        const {openShore}=await import("./shoreWalk");
        if(disposed) return;
        close=await openShore(root,kind,deps.walker,interact,models);
      }
      if(disposed) close();
    } catch {
      enter.replaceWith(el("p","hint","3D unavailable. Activities are below."));
    } finally {
      enter.disabled=false;
      enter.textContent=title;
    }
  },"isl-act-btn isl-walk-enter");
  root.prepend(enter);
  return ()=>{disposed=true;close?.();};
}

function renderGarden(root: HTMLElement, deps: ActivityDeps): () => void {
  const store = deps.store ?? memoryStore;
  let save: GardenSave = loadGarden(store);
  let selected = 0;
  let filled = false;
  let bedModels:string[]=[];
  let note = "";
  const backdrop = peekBox(C.PEEK_ALT_BACKDROP);
  // One 3D window for the garden's places (meadow, well, cottage), so a phone never runs more than two.
  const scenes: [string, string][] = [[C.SCENE_MEADOW, BACKDROP_MODEL], [C.SCENE_WELL, WELL_MODEL], [C.SCENE_COTTAGE, COTTAGE_MODEL], [C.SCENE_INSIDE, INSIDE_MODEL]];
  const tabs = el("div", "isl-scene-tabs");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", C.SCENE_LABEL);
  const showScene = (model: string): void => {
    for (const tab of tabs.children) tab.setAttribute("aria-pressed", (tab as HTMLElement).dataset.model === model ? "true" : "false");
    backdrop.show(model);
  };
  for (const [label, model] of scenes) {
    const tab = button(label, () => showScene(model), "isl-scene-tab");
    tab.dataset.model = model;
    tabs.append(tab);
  }
  const tea = el("div", "isl-camp-block isl-tea");
  const teaLine = el("p", "isl-act-caption", C.TEA_INTRO);
  teaLine.setAttribute("aria-live", "polite");
  let treat = Math.floor(deps.now().getTime() / 86_400_000) % C.TEA_TREATS.length;
  tea.append(el("h5", "isl-camp-title", C.TEA_TITLE), teaLine, button(C.TEA_BUTTON, () => {
    teaLine.textContent = C.TEA_TREATS[treat]!;
    // The last treat in the list is the cake; the rest are biscuits.
    showScene(treat === C.TEA_TREATS.length - 1 ? CAKE_MODEL : COOKIE_MODEL);
    treat = (treat + 1) % C.TEA_TREATS.length;
  }));
  const peek = peekBox(C.PEEK_ALT_GARDEN);
  const plots = el("ol", "isl-plots");
  const caption = el("p", "isl-act-caption");
  caption.setAttribute("aria-live", "polite");
  const actions = el("div", "isl-act-actions");
  const basket = el("p", "hint isl-basket");
  root.append(
    el("h4", "isl-act-title", C.GARDEN_TITLE),
    el("p", "hint isl-postcard", C.GARDEN_POSTCARD),
    backdrop.node,
    tabs,
    el("p", "hint", C.GARDEN_INTRO),
    el("p", "hint isl-souvenir", C.GARDEN_SOUVENIR),
    peek.node,
    plots,
    caption,
    actions,
    basket,
    tea,
    el("p", "hint isl-credit", C.CREDIT_GARDEN),
  );

  const commit = (next: GardenSave, line = ""): boolean => {
    if (next === save) {
      note = line;
      draw();
      return false;
    }
    if (!saveGarden(store, next)) {
      note = C.GARDEN_SAVE_FAILED;
      draw();
      return false;
    }
    save = next;
    note = line;
    draw();
    return true;
  };

  const draw = (): void => {
    const today = dayKey(deps.now());
    bedModels=save.plots.map(plot=>plotView(plot,today)).map(view=>view.crop?view.model:"");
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
      caption.textContent = note || C.PLANT_PROMPT + " " + C.EMPTY_BED;
      const bazaar = loadBazaar(store);
      for (const crop of CROPS) {
        const available = bazaar ? availableSeedPackets(bazaar, save, crop.id) : 0;
        const label = available > 0
          ? C.fill(C.PLANT_BUTTON_STOCK, { crop: crop.name, count: available })
          : C.fill(C.PLANT_BUTTON_NO_SEEDS, { crop: crop.name });
        const plantButton = button(label, () => {
          const next = plant(save, selected, crop.id as CropId, dayKey(deps.now()), available);
          if (next === save) {
            note = C.BAZAAR_LEDGER_ERROR;
            draw();
            return;
          }
          commit(next, C.fill(C.PLANT_SUCCESS, { crop: crop.name }));
        });
        plantButton.disabled = available === 0;
        actions.append(plantButton);
      }
    } else {
      caption.textContent = note ? view.caption + " " + note : view.caption;
      if (view.canHarvest) actions.append(button(C.HARVEST_BUTTON, () => {
        if (!commit(harvest(save, selected, dayKey(deps.now())), C.HARVESTED)) return;
        const found = grantOnce(store, "taurus");
        if (found) {
          note = found;
          draw();
        }
      }));
      else if (view.canWater) actions.append(button(C.WATER_BUTTON, () => {
        if(actions.closest(".camp-walk") && !filled){
          caption.textContent="Fill the watering can at the well in the top left first.";
          return;
        }
        showScene(WELL_MODEL);
        const bed = selected;
        if (!commit(water(save, selected, dayKey(deps.now())), C.FROM_WELL + " " + C.wateredLine(dayKey(deps.now())))) return;
        root.dispatchEvent(new CustomEvent("garden-water", { detail: bed }));
        announceTended("water");
        if (!actions.closest(".camp-walk")) pourOver(peek.node);
      }));
      else if (!note.includes(C.wateredLine(today))) actions.append(el("p", "hint", C.wateredLine(today)));
    }
    const items = Object.entries(save.basket).map(([id, n]) => `${n} ${cropFor(id)?.name ?? id}`);
    basket.textContent = items.length ? C.fill(C.BASKET_LINE, { items: items.join(", ") }) : C.BASKET_EMPTY;
  };
  draw();
  showScene(BACKDROP_MODEL);
  const stopWalk=addTrail(root,deps,"garden",i=>{
    if(i===COTTAGE+1){
      showScene(INSIDE_MODEL);
      return [backdrop.node,tea];
    }
    if(i===WELL){
      filled=true;
      showScene(WELL_MODEL);
      const status=el("p","isl-act-caption","Watering can full. You have enough for all five beds this visit.");
      return [backdrop.node,status];
    }
    selected=i;
    note="";
    draw();
    return [caption,actions,basket];
  },()=>bedModels);
  return () => {
    stopWalk();
    backdrop.dispose();
    peek.dispose();
  };
}

/** A little watering can that tips over the bed in the classic view, then tidies itself away. */
function pourOver(box: HTMLElement): void {
  box.querySelector(".isl-watering")?.remove();
  const can = el("span", "isl-watering");
  can.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 6; i++) can.append(el("i", "isl-drop"));
  box.append(can);
  setTimeout(() => can.remove(), 1900);
}

/** Gives an island's keepsakes the first time; returns the line to show, or "" when they were already there. */
function grantOnce(store: KeyValueStore, islandId: "aries" | "taurus" | "cancer"): string {
  const before = loadInventory(store);
  const after = grantKeepsakes(before, islandId);
  if (after === before) return "";
  saveInventory(store, after);
  return C.fill(C.KEEPSAKES_FOUND, { items: islandFor(islandId).keepsakes.map((k) => k.name).join(" and ") });
}

// The supplied 1156 × 864 sheet has a title above three rows of four stamps.
function postcardArt(id: string, name: string, cls: string): HTMLElement {
  const i = postcards.findIndex(card => card.id === id);
  const x = [50,319,588,856][i % 4];
  const y = [149,378,607][Math.floor(i / 4)];
  const art = el("span", "isl-stamp");
  art.style.backgroundImage = 'url("./' + postcardSheet + '")';
  art.style.backgroundSize = (115600 / 250) + "% " + (86400 / 209) + "%";
  art.style.backgroundPosition = (100*x/906) + "% " + (100*y/655) + "%";
  const preview = button("", () => {
    const dialog = el("dialog", "isl-stamp-preview");
    dialog.setAttribute("aria-label", name);
    dialog.append(art.cloneNode(), button("Close", () => dialog.close()));
    dialog.onclose = () => dialog.remove();
    preview.after(dialog);
    dialog.showModal();
  }, cls + " isl-preview-btn");
  preview.setAttribute("aria-label", "View " + name);
  preview.append(art);
  return preview;
}

/**
 * The Inventory (20/12/2026 restyle from Ruby's mock-up): a header with Star Shard and island coin chips, filter pills,
 * a grid of cards with a ×N badge, and a detail bar for the picked item. Returns a redraw function, so the camp can refresh it.
 */
function rarityLabel(item: InventoryItem): "Common" | "Uncommon" | "Rare" {
  if (item.kind === "keepsake") return "Rare";
  if (item.kind === "find" || item.kind === "postcard") return "Uncommon";
  return "Common";
}

function renderInventory(root: HTMLElement, store: KeyValueStore, shards: (() => number | null) | null = null): () => void {
  const section = el("section", "isl-inventory");
  const head = el("div", "isl-inv-head");
  const chips = el("div", "isl-inv-chips");
  const tray = el("div", "isl-inv-tray");
  head.append(el("div", undefined), chips);
  head.firstElementChild!.append(el("h4", "isl-act-title", C.INVENTORY_TITLE), el("p", "hint", C.INVENTORY_INTRO), tray);
  const filters = el("div", "isl-inv-filters");
  filters.setAttribute("role", "group");
  filters.setAttribute("aria-label", "Show in the Inventory");
  const grid = el("ul", "isl-inv-grid");
  const empty = el("p", "hint", C.INVENTORY_EMPTY);
  const detail = el("div", "isl-inv-detail isl-inv-inspector");
  detail.setAttribute("aria-live", "polite");
  section.append(head, filters, grid, empty, detail);
  root.append(section);
  let filter: InventoryKind | "all" = "all";
  let picked: string | null = null;
  const icon = (item: InventoryItem, cls: string): HTMLElement => {
    if (item.kind === "postcard") return postcardArt(item.id, item.name, cls);
    const mark = el("span", cls + " isl-inv-mark");
    mark.append(itemGlyph(item));
    if (!item.icon) return mark;
    const img = el("img", "isl-inv-photo");
    img.src = "./" + item.icon;
    img.alt = "";
    img.width = 64;
    img.height = 64;
    img.decoding = "sync";
    img.addEventListener("error", () => img.remove(), { once: true });
    mark.append(img);
    return mark;
  };
  const draw = (): void => {
    const items = readInventory(store);
    const bazaar = loadBazaar(store);
    const shardCount = shards?.() ?? null;
    const emblem = (kind: "star" | "coin"): SVGSVGElement => {
      const node = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      node.setAttribute("viewBox", "0 0 24 24");
      node.setAttribute("aria-hidden", "true");
      node.classList.add("isl-inv-emblem", "isl-inv-emblem-" + kind);
      const shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
      shape.setAttribute("fill", "currentColor");
      shape.setAttribute("d", kind === "star"
        ? "M12 1.6l2.7 6.7 7.2.6-5.5 4.6 1.7 7-6.1-3.7-6.1 3.7 1.7-7L2.1 8.9l7.2-.6z"
        : "M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 3.2a6.8 6.8 0 1 0 0 13.6 6.8 6.8 0 0 0 0-13.6zm0 2.2a4.6 4.6 0 1 1 0 9.2 4.6 4.6 0 0 1 0-9.2z");
      node.append(shape);
      return node;
    };
    const chip = (className: string, text: string, kind: "star" | "coin"): HTMLElement => {
      const node = el("span", "isl-inv-chip " + className);
      const words = el("span", "isl-inv-chip-words", text);
      node.append(emblem(kind), words);
      return node;
    };
    chips.replaceChildren(
      ...(shardCount === null ? [] : [chip("isl-inv-chip-shards", shardCount + (shardCount === 1 ? " Star Shard" : " Star Shards"), "star")]),
      ...(bazaar ? [chip("isl-inv-chip-coins", coinCount(bazaar) + (coinCount(bazaar) === 1 ? " island coin" : " island coins"), "coin")] : []),
    );
    const kinds = new Set(items.map((item) => item.kind));
    if (filter !== "all" && !kinds.has(filter)) filter = "all";
    const pill = (value: InventoryKind | "all", label: string): HTMLButtonElement => {
      const b = button(label, () => { filter = value; draw(); }, "isl-inv-pill");
      b.setAttribute("aria-pressed", filter === value ? "true" : "false");
      return b;
    };
    filters.replaceChildren(pill("all", "All"), ...INVENTORY_FILTERS.filter((f) => kinds.has(f.kind)).map((f) => pill(f.kind, f.label)));
    filters.hidden = items.length === 0;
    const trayCount = el("span", "isl-inv-tray-count", items.length + (items.length === 1 ? " thing kept" : " things kept"));
    const trayPips = el("span", "isl-inv-pips");
    trayPips.setAttribute("aria-hidden", "true");
    for (let pip = 0; pip < 8; pip += 1) {
      const mark = el("i");
      if (pip < Math.min(items.length, 8)) mark.className = "is-on";
      trayPips.append(mark);
    }
    tray.replaceChildren(trayCount, trayPips);
    const shown = filter === "all" ? items : items.filter((item) => item.kind === filter);
    if (!shown.some((item) => item.kind + ":" + item.id === picked)) picked = shown[0] ? shown[0].kind + ":" + shown[0].id : null;
    empty.hidden = items.length > 0;
    grid.hidden = items.length === 0;
    const cells = shown.map((item) => {
      const cell = el("li", "isl-inv-item");
      cell.dataset.kind = item.kind;
      cell.dataset.item = item.id;
      const rarity = rarityLabel(item);
      cell.dataset.rarity = rarity.toLowerCase();
      const key = item.kind + ":" + item.id;
      const card = button("", () => { picked = key; draw(); }, "isl-inv-card");
      card.setAttribute("aria-pressed", picked === key ? "true" : "false");
      card.setAttribute("aria-label", item.count > 1 ? C.fill(C.INVENTORY_COUNT, { name: item.name, count: item.count }) : item.name);
      const badge = el("span", "isl-inv-rarity", rarity);
      badge.dataset.rarity = rarity.toLowerCase();
      card.replaceChildren(icon(item, "isl-inv-icon"), el("span", "isl-inv-name", item.name), el("span", "isl-inv-count", "×" + item.count), badge);
      cell.append(card);
      return cell;
    });
    if (section.closest("dialog")) {
      const target = Math.max(8, Math.ceil(cells.length / 4) * 4);
      for (let slot = cells.length; slot < target; slot += 1) {
        const blank = el("li", "isl-inv-item isl-inv-empty");
        blank.setAttribute("aria-hidden", "true");
        cells.push(blank);
      }
    }
    grid.replaceChildren(...cells);
    const item = shown.find((one) => one.kind + ":" + one.id === picked);
    detail.hidden = !item;
    if (item) {
      const info = inventoryDetail(item);
      const rarity = rarityLabel(item);
      detail.dataset.item = item.id;
      detail.dataset.rarity = rarity.toLowerCase();
      const words = el("div", "isl-inv-detail-words");
      const badge = el("p", "isl-inv-rarity", rarity);
      badge.dataset.rarity = rarity.toLowerCase();
      words.append(badge, el("p", "isl-inv-detail-meta", info.meta), el("p", "isl-inv-detail-title", item.name + (item.count > 1 ? " ×" + item.count : "")), el("p", "isl-inv-detail-text", info.text));
      const art = el("div", "isl-inv-detail-art");
      art.append(icon(item, "isl-inv-icon"));
      detail.replaceChildren(art, words);
    }
  };
  draw();
  return draw;
}

function readInventory(store: KeyValueStore) {
  return inventoryItems(loadInventory(store), loadGarden(store), loadCamp(store), loadBazaar(store), loadGems(store));
}

/** The Inventory in its own pop-up, reachable from every island and from each pick-up ping. */
function openInventory(store: KeyValueStore, shards: (() => number | null) | null = null): void {
  document.querySelector("dialog.isl-bag-dialog")?.remove();
  const dialog = el("dialog", "isl-bag-dialog");
  dialog.setAttribute("aria-label", C.INVENTORY_TITLE);
  const close = button("✕", () => dialog.close(), "icon-button isl-bag-close");
  close.setAttribute("aria-label", "Close the Inventory");
  dialog.append(close);
  renderInventory(dialog, store, shards ?? lastShards);
  dialog.addEventListener("close", () => dialog.remove());
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
  document.body.append(dialog);
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

// The walk's bag button and the top-bar Inventory tab ask for the Inventory by event, so they need no island code of their own.
// The last island visited knows this Starling's Star Shards; the walk's bag button borrows that.
let lastShards: (() => number | null) | null = null;
if (typeof document !== "undefined") document.addEventListener(OPEN_INVENTORY_EVENT, (event) => openInventory(DEFAULT_DEPS.store ?? memoryStore, (event as CustomEvent<InventoryRequest>).detail?.shards ?? null));

function renderBazaar(root: HTMLElement, deps: ActivityDeps): () => void {
  const title = el("h4", "isl-act-title", C.BAZAAR_TITLE);
  const intro = el("p", "hint", C.BAZAAR_INTRO);
  const balance = el("p", "isl-bazaar-balance");
  balance.setAttribute("aria-live", "polite");
  const tabs = el("div", "isl-bazaar-tabs");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", C.BAZAAR_CATEGORY_LABEL);
  const products = el("ul", "isl-bazaar-list");
  const keeper = el("div", "isl-shop-keeper");
  const visited = new Set<ShopId>();
  const note = el("p", "isl-act-caption");
  note.setAttribute("aria-live", "polite");
  const offer=el("div","isl-camp-block");
  root.append(title, intro, balance, tabs, keeper, offer, products, note, el("p", "hint isl-bazaar-seed-help", C.BAZAAR_SEED_HELP));

  let category: ShopId = "keepsakes";
  let message = "";

  const sell = (good: StallGood): void => {
    const saved = loadBazaar(deps.store);
    if (!saved) {
      message = C.BAZAAR_LEDGER_ERROR;
      draw();
      return;
    }
    if (!deps.companionId) {
      message = C.BAZAAR_WALLET_ERROR;
      draw();
      return;
    }
    const store = deps.store ?? memoryStore;
    const result = sellGood(saved, good.id, deps.companionId, dayKey(deps.now()), loadGarden(store), loadCamp(store), readCove(store), loadGems(store));
    if (!result.ok) {
      message = result.reason === "stock" ? C.STALL_NONE_LEFT : C.BAZAAR_PURCHASE_INVALID;
      draw();
      return;
    }
    announceTended("sell");
    if (!saveBazaar(deps.store, result.save)) {
      message = C.STALL_SAVE_FAILED;
      draw();
      return;
    }
    sfxCoin();
    message = C.fill(C.STALL_SOLD, { good: good.name, price: result.shards });
    draw();
  };

  const drawStall = (saved: ReturnType<typeof loadBazaar>): HTMLElement[] => {
    const store = deps.store ?? memoryStore;
    const today = dayKey(deps.now());
    const wanted = wantedToday(today);
    const garden = loadGarden(store);
    const camp = loadCamp(store);
    const cove = readCove(store);
    const gems = loadGems(store);
    const head = el("li", "isl-bazaar-product isl-stall-wanted");
    head.append(el("p", "hint", C.fill(C.STALL_WANTED, { visitor: wanted.visitor, good: wanted.good.name })));
    // Gems from the Mount Basquiat walk only get a row once you have one to trade.
    const goods = STALL_GOODS.filter((good) => !isGemGood(good.id) || (saved ? stallStock(saved, garden, camp, good.id, cove, gems) : 0) > 0);
    const rows = goods.map((good) => {
      const item = el("li", "isl-bazaar-product");
      item.dataset.category = "stall";
      const image = el("img", "isl-bazaar-image");
      image.src = "./" + (good.icon ?? "art/islands/coin-01.webp");
      image.alt = "";
      image.width = 56;
      image.height = 56;
      image.loading = "lazy";
      image.decoding = "async";
      const stock = saved ? stallStock(saved, garden, camp, good.id, cove, gems) : 0;
      const price = stallPrice(good, today);
      const copy = el("div", "isl-bazaar-copy");
      copy.append(el("h5", "isl-bazaar-name", good.name), el("p", "hint isl-bazaar-stock", C.fill(C.BAZAAR_STOCK, { count: stock })));
      const action = button(C.fill(C.STALL_SELL, { price }), () => sell(good));
      action.disabled = !saved || !deps.companionId || stock < 1;
      action.classList.add("isl-bazaar-buy");
      item.append(image, copy, action);
      return item;
    });
    return [head, ...rows];
  };

  const buy = (product: BazaarProduct, mystery=false): void => {
    const saved = loadBazaar(deps.store);
    const wallet = deps.wallet?.() ?? null;
    if (!saved) {
      message = C.BAZAAR_LEDGER_ERROR;
      draw();
      return;
    }
    if (!wallet || !deps.companionId) {
      message = C.BAZAAR_WALLET_ERROR;
      draw();
      return;
    }
    const result = purchaseProduct(saved, mystery?"seed-surprise":product.id, deps.companionId, dayKey(deps.now()), wallet.balance, deps.natal);
    if (!result.ok) {
      message = result.reason === "owned" ? C.BAZAAR_NOT_OWNED
        : result.reason === "locked" ? C.fill(C.BAZAAR_LOCKED, { need: needLabel(product, deps.natal) })
        : result.reason === "funds" ? C.BAZAAR_NO_FUNDS
          : C.BAZAAR_PURCHASE_INVALID;
      draw();
      return;
    }
    if (!saveBazaar(deps.store, result.save)) {
      message = C.BAZAAR_SAVE_FAILED;
      draw();
      return;
    }
    sfxCoin();
    const actual=productFor(result.save.purchases[result.save.purchases.length-1].productId)!;
    message=SHOPS[actual.category==="curios"?"stall":actual.category].purchase+" "+C.fill(C.BAZAAR_PURCHASED,{product:actual.name});
    if(actual.category==="postcards") message+=" “"+scoutLetter(actual.id)+"” — Scout";
    if(actual.id===CRATE_ID){const find=crateFind(result.save.purchases[result.save.purchases.length-1]);message+=" Inside: "+find.name+" ("+find.kind+").";}
    draw();
  };

  const draw = (): void => {
    const saved = loadBazaar(deps.store);
    const wallet = saved ? deps.wallet?.() ?? null : null;
    balance.textContent = !saved ? C.BAZAAR_LEDGER_ERROR
      : !wallet ? C.BAZAAR_WALLET_ERROR
        : C.fill(C.BAZAAR_BALANCE, { balance: wallet.balance });
    note.textContent = message;
    for (const tab of tabs.children) {
      const button = tab as HTMLButtonElement;
      button.setAttribute("aria-pressed", button.dataset.category === category ? "true" : "false");
    }
    const today=dayKey(deps.now());
    const deal=dailyMarket(today);
    offer.replaceChildren();
    if(category==="keepsakes" && saved){
      const count=coinCount(saved);
      offer.append(el("strong","",count+" / 12 island coins · "+deal.coin.name+" is 3 shards off today"),
        el("span","",count===12?"Full set! You’re a Master Collector.":count>=3?"Collector reward · 1 extra shard off every island coin.":"Collect three island coins for a permanent discount."));
      // Elemental Room Auras: three coins of one element light up the Starling's room.
      const worn=wornAura(deps.store);
      const auras=el("div","isl-auras");
      auras.append(el("strong","","Elemental room auras"));
      for(const aura of auraProgress(saved)){
        const row=el("p","isl-aura");
        row.dataset.aura=aura.id;
        row.append(el("span","",aura.name+" aura · "+aura.owned+" / 3 coins"+(aura.earned?" · "+aura.line:"")));
        if(aura.earned){
          const on=worn===aura.id;
          const wear=button(on?"Take off":"Wear in the room",()=>{chooseAura(deps.store,on?"off":aura.id);message=on?"The "+aura.name+" aura is put away.":"Your Starling’s room now glows with the "+aura.name+" aura.";draw();});
          wear.setAttribute("aria-pressed",on?"true":"false");
          row.append(wear);
        }
        auras.append(row);
      }
      offer.append(auras);
    }else if(category==="seeds"){
      const surprise=button("Mystery packet · 2 shards",()=>buy(deal.seed,true));
      surprise.disabled=!wallet||!saved||wallet.balance<2;
      offer.append(el("strong","",deal.season+" pick · "+deal.seed.name+" is 1 shard off"),el("span","",deal.tip),surprise);
    }else if(category==="postcards"){
      offer.append(el("strong","","Scout’s mail · "+deal.letter.name),el("span","","“"+scoutLetter(deal.letter.id)+"”"));
      // Postcard Scrapbook (20/12/2026): snapshots from Photo Mode on the 3D walks.
      offer.append(scrapbookBox());
      // Outer Shore Portal Pass: a free pass for every shore past the mist whose coin you hold.
      if(saved){
        const passes=portalPasses(saved),attuned=passes.filter(pass=>pass.attuned);
        const box=el("div","isl-portals");
        box.append(el("strong","","Outer Shore Portal Pass · "+attuned.length+" / "+passes.length+" shores attuned"),
          el("span","",attuned.length?"Free with the matching coin. Each route opens the day its shore does. Until then, here’s a glimpse through the portal.":"Mint the coin of a shore past the mist at The Mint and I’ll attune the portal to it, free."));
        for(const pass of attuned){
          const row=el("p","isl-portal");
          row.dataset.portal=pass.sign;
          row.append(postcardArt(pass.postcardId,pass.island,"isl-bazaar-image"),el("span","",pass.island+" · portal attuned ✦ "+pass.glimpse));
          box.append(row);
        }
        offer.append(box);
      }
    }else if(category==="stall"){
      offer.append(el("strong","","Pearl’s request · "+wantedToday(today).good.name+" earns "+WANTED_BONUS+" extra shards today."));
      if(saved){
        const finds=crateFinds(saved,deps.companionId??"");
        const box=el("div","isl-crates");
        box.append(el("strong","","Crate finds · "+finds.length+" / "+CRATE_FINDS.length),
          el("span","",finds.length?finds.map(({find,count})=>find.name+(count>1?" ×"+count:"")).join(" · "):"Open a Mystery Tidepool Crate to start your collection of furniture, rugs and wall art."));
        offer.append(box);
        // Zodiac Starling Robe: once bought, pick which owned island coin it is themed after.
        const who=deps.companionId??"";
        if(ownsRobe(saved,who)){
          const worn=wornRobe(deps.store,who);
          const robes=el("div","isl-robes");
          robes.append(el("strong","","Zodiac robe · "+(worn?worn.island+" · "+worn.line:"put away")));
          for(const theme of robeThemes(saved,who)){
            const on=worn?.sign===theme.sign;
            const pick=button(on?"Take off":theme.island,()=>{chooseRobe(deps.store,who,on?"off":theme.sign);message=on?"The robe is folded away.":"Your Starling now wears the "+theme.island+" robe in the room.";draw();});
            pick.setAttribute("aria-pressed",on?"true":"false");
            pick.dataset.robe=theme.sign;
            pick.style.setProperty("--robe",theme.colour);
            robes.append(pick);
          }
          offer.append(robes);
        }
      }
    }
    const shop = SHOPS[category];
    keeper.replaceChildren(
      el("h5", "isl-shop-sign", shop.name),
      el("p", "hint isl-shop-sign-art", shop.sign),
      el("p", "isl-shop-line", C.fill(C.SHOP_KEEPER, { keeper: shop.keeper, shop: shop.name }) + ": \u201c" + keeperLine(shop, visited.has(category)) + "\u201d"),
      el("p", "hint isl-shop-quest", C.fill(C.SHOP_QUEST, { quest: shop.quest })),
    );
    visited.add(category);
    const shelf = category === "stall" ? "curios" : category;
    const wares = BAZAAR_PRODUCTS.filter((product) => product.category === shelf && !product.retired).map((product) => {
      const item = el("li", "isl-bazaar-product");
      item.dataset.category = product.category;
      const image = el("img", "isl-bazaar-image");
      if (product.category !== "postcards") image.src = "./" + (product.image ?? "art/islands/coin-03.webp");
      image.alt = "";
      image.width = 56;
      image.height = 56;
      image.loading = "lazy";
      image.decoding = "async";
      const copy = el("div", "isl-bazaar-copy");
      copy.append(el("h5", "isl-bazaar-name", product.name), el("p", "hint isl-bazaar-description", product.description));
      const price=saved?shopPrice(product,saved,today):product.price;
      if(product===deal.coin||product===deal.seed)copy.append(el("strong","","Today’s special"));
      const owned = saved ? isProductOwned(saved, product) : false;
      if(owned&&product.category==="postcards")copy.append(el("p","hint","“"+scoutLetter(product.id)+"” — Scout"));
      const stock = saved && product.cropId ? availableSeedPackets(saved, loadGarden(deps.store ?? memoryStore), product.cropId) : null;
      if (stock !== null) copy.append(el("p", "hint isl-bazaar-stock", C.fill(C.BAZAAR_STOCK, { count: stock })));
      const status = !saved ? C.BAZAAR_LEDGER_ERROR
        : !wallet ? C.BAZAAR_WALLET_ERROR
          : owned ? C.BAZAAR_OWNED
            : !isUnlocked(saved, product, deps.natal) ? C.fill(C.BAZAAR_LOCKED, { need: needLabel(product, deps.natal) })
            : wallet.balance < price ? C.fill(C.BAZAAR_NEED, { amount: price - wallet.balance })
              : "";
      const action = button(owned ? C.BAZAAR_OWNED : C.fill(C.BAZAAR_BUY, { price }), () => buy(product));
      action.disabled = !saved || !wallet || owned || !isUnlocked(saved, product, deps.natal) || wallet.balance < price;
      action.classList.add("isl-bazaar-buy");
      item.append(product.category === "postcards" ? postcardArt(product.id, product.name, "isl-bazaar-image") : image, copy, action);
      if (status) item.append(el("p", "hint isl-bazaar-status", status));
      return item;
    });
    products.replaceChildren(...wares, ...(category === "stall" ? [el("li", "isl-bazaar-product isl-stall-head", C.STALL_HEAD), ...drawStall(saved)] : []));
  };

  for (const entry of BAZAAR_CATEGORIES) {
    const tab = button(entry.label, () => {
      category = entry.id;
      message = "";
      draw();
    }, "isl-act-btn");
    tab.dataset.category = entry.id;
    tab.setAttribute("aria-pressed", "false");
    tabs.append(tab);
  }
  const stallTab = button(C.STALL_TAB, () => {
    category = "stall";
    message = "";
    draw();
  }, "isl-act-btn");
  stallTab.dataset.category = "stall";
  stallTab.setAttribute("aria-pressed", "false");
  tabs.append(stallTab);
  draw();
  root.append(el("p","hint isl-credit", C.CREDIT_BAZAAR));
  return addTrail(root,deps,"bazaar",i=>{
    category=market[i];
    message="";
    draw();
    return [keeper,balance,note,offer,products];
  });
}

const aOrAn=(name:string):string=>(/^[aeiou]/i.test(name)?"an ":"a ")+name;
function renderCove(root:HTMLElement,deps:ActivityDeps):()=>void{
  const store=deps.store??memoryStore;
  const summary=el("p","isl-act-caption");
  const feedback=el("p","isl-act-caption");
  feedback.setAttribute("aria-live","polite");
  const classic=el("div","isl-act-actions");
  const actions=el("div","isl-act-actions");
  root.append(el("h4","isl-act-title","Cherry Cove"),summary,feedback,actions,classic,
    el("p","hint isl-credit","Cottage by Jungle Jim · CC BY 4.0"));
  let timer:ReturnType<typeof setTimeout>|undefined;
  function show(){
    const data=readCove(store);
    summary.textContent=data?"Shells "+data.shells.length+"/3 · "+fishing.map((name,i)=>name+" × "+data.catches[i]).join(" · ")+" · Rare catches × "+(data.rare?.length??0):"Couldn’t read your cove collection.";
    if(data&&coveComplete(data))summary.textContent+=" · Cove collection complete ✦";
  }
  function visit(i:number){
    clearTimeout(timer);
    actions.replaceChildren();
    const data=readCove(store);
    if(!data){feedback.textContent="Collection unavailable. Your save is unchanged.";return;}
    function persist(){
      try{store.setItem(coveKey,JSON.stringify(data));show();return true;}
      catch{feedback.textContent="Couldn’t save this find. Please try again.";return false;}
    }
    if(i===0){
      const day=dayKey(deps.now());
      feedback.textContent=coveLine("jetty")+" Cast your line. Reel in when the float dips."+
        (rareWaiting(data,day)?" Today’s rare catch: "+aOrAn(rareToday(day))+". The first fish you land today is it.":"");
      const cast=button("Cast",()=>{
        cast.disabled=true;
        cast.textContent="Waiting for a bite…";
        const float=el("div","cove-float");
        float.setAttribute("aria-hidden","true");
        actions.prepend(float);
        timer=setTimeout(()=>{
          feedback.textContent="The float dipped!";
          const retry=()=>visit(0);
          float.classList.add("bite");
          actions.replaceChildren(float,button("Reel in!",()=>{
            clearTimeout(timer);
            const rare=rareWaiting(data,day);
            const fish=Math.floor(Math.random()*fishing.length);
            if(rare)Object.assign(data,landRare(data,day));
            else data.catches[fish]++;
            if(persist()){
              feedback.textContent=rare?"Today’s rare catch! You landed "+aOrAn(rareToday(day))+". Pearl’s stall pays extra for it.":"You landed a "+fishing[fish]+"! Look at that flash of silver!";
              if(rare) feedback.textContent += " Hold very still. I want to remember every colour.";
              announceTended("fish");
            }
            actions.replaceChildren(button("Fish again",retry));
          }));
          timer=setTimeout(()=>{
            feedback.textContent="The fish slipped away.";
            actions.replaceChildren(button("Try again",retry));
          },4500);
        },1100+Math.random()*1500);
      });
      actions.append(cast);
    }else if(i===5){
      if(data.shells.length<3)feedback.textContent=coveLine("chest")+" Three shell-shaped hollows. Search the strand, the rock pool and the flowering tree.";
      else {
        data.chest=true;
        if(persist())feedback.textContent=(grantOnce(store,"cancer")||"The Listening Shell and Cosmic Paintbrush are in your Inventory.")+" "+coveLine(Math.random()<.5?"listeningShell":"cosmicPaintbrush");
      }
    }else{
      const found=data.shells.includes(i-1);
      if(!found){data.shells.push(i-1);announceTended("shell");}
      if(found||persist())feedback.textContent=(found?"Already collected · ":"You found a ")+shells[i-1]+
        (data.shells.length===3?"! Take all three to the cottage chest.":" · Look for the other shells.")+" "+coveLine("shells");
    }
  }
  coveStops.forEach((stop,i)=>classic.append(button(i===4?"Cottage chest":stop.label,()=>visit(i===4?5:i))));
  show();
  const close=addTrail(root,deps,"cove",i=>{visit(i);return [summary,feedback,actions];});
  return ()=>{clearTimeout(timer);close();};
}

function renderCamp(root: HTMLElement, deps: ActivityDeps): () => void {
  const store = deps.store ?? memoryStore;
  const redrawInventory = renderInventory(root, store);
  let save = loadCamp(store);
  const sky = campSky(deps.now());
  const flame = FLAME[sky.element];
  const art = el("img", "isl-volcano");
  art.src = "./" + VOLCANO_ART;
  art.alt = C.VOLCANO_ALT;
  art.width = 621;
  art.height = 640;
  art.loading = "lazy";
  art.decoding = "async";
  const peek = peekBox(C.PEEK_ALT_CAMP);
  root.append(
    el("h4", "isl-act-title", C.CAMP_TITLE),
    el("p", "hint isl-postcard", C.CAMP_POSTCARD),
    art,
    el("p", "hint", C.CAMP_INTRO),
    el("p", "hint isl-souvenir", C.CAMP_SOUVENIR),
    peek.node,
  );
  root.style.setProperty("--flame", flame.colour);
  const fallback = el("div", "camp-fallback");
  root.append(fallback);

  const block = (title: string, className: string): { box: HTMLElement; line: HTMLElement; actions: HTMLElement } => {
    const box = el("div", "isl-camp-block " + className);
    const line = el("p", "isl-act-caption");
    line.setAttribute("aria-live", "polite");
    const actions = el("div", "isl-act-actions");
    box.append(el("h5", "isl-camp-title", title), line, actions);
    fallback.append(box);
    return { box, line, actions };
  };
  const fire = block(C.FIRE_TITLE, "isl-fire");
  const toast = block(C.TOAST_TITLE, "isl-toast");
  const crack = block(C.CRACK_TITLE, "isl-crack");
  const gaze = block(C.GAZE_TITLE, "isl-gaze");
  gaze.box.style.setProperty("--sky", `url("./${CRATER_SKY}")`);
  const crystals = peekBox(C.PEEK_ALT_CRYSTALS);
  crack.box.insertBefore(crystals.node, crack.line);
  const agate = peekBox(C.PEEK_ALT_AGATE);
  crack.box.insertBefore(agate.node, crack.line);
  root.append(el("p", "hint isl-credit", C.CREDIT_CAMP));
  const persist = (next: typeof save): void => {
    save = next;
    saveCamp(store, save);
    redrawInventory();
  };
  const today = (): string => dayKey(deps.now());
  const showModel = (): void => peek.show(CAMP_MODEL, stokedTonight(save, today()) ? Object.fromEntries(FLAME_MATERIALS.map((m) => [m, flame.colour])) : undefined);

  // Lava-glow campfire.
  const drawFire = (extra = ""): void => {
    const lit = stokedTonight(save, today());
    fire.box.dataset.lit = lit ? "true" : "false";
    fire.line.textContent = C.fill(lit ? C.FIRE_LIT : C.FIRE_UNLIT, { flame: flame.name, sign: sky.moonSign }) +
      " " + C.campCosyLine(today()) + (extra ? " " + extra : "");
    const light = () => {
      if (stokedTonight(save, today())) return;
      persist(stoke(save, today()));
      announceTended("stoke");
      const found = grantOnce(store, "aries");
      redrawInventory();
      drawFire(found);
      drawCrack();
      if (!fallback.hidden) showModel();
    };
    fire.actions.replaceChildren(...(lit ? [] : [button(C.FIRE_STOKE, light), driftwood(light)]));
  };

  // Marshmallows on the lava: a meter fills while it toasts; pull it out in the golden window.
  let started = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  const meter = el("div", "isl-toast-meter");
  const fill = el("span", "isl-toast-fill");
  meter.append(fill);
  meter.setAttribute("role", "progressbar");
  meter.setAttribute("aria-label", C.TOAST_TITLE);
  meter.hidden = true;
  toast.box.insertBefore(meter, toast.actions);
  const tally = el("p", "hint isl-toast-tally");
  toast.box.append(tally);
  const progress = (): number => Math.min(1, (Date.now() - started) / TOAST_MS);
  const stopTimer = (): void => {
    if (timer) clearInterval(timer);
    timer = null;
  };
  const drawTally = (): void => {
    tally.textContent = save.golden || save.charcoal ? C.fill(C.TOAST_TALLY, { golden: save.golden, charcoal: save.charcoal }) : "";
  };
  const hold = button("Hold to toast · Release on gold", () => {}, "camp-hold");
  toast.actions.before(hold);
  let finger: number | undefined;
  const pull = (): void => {
    finger = undefined;
    hold.textContent = "Hold to toast · Release on gold";
    delete hold.dataset.roast;
    const result = toastResult(progress());
    stopTimer();
    persist(recordToast(save, result));
    meter.hidden = true;
    toast.box.dataset.toast = result;
    toast.line.textContent = C.TOAST_LINES[result];
    toast.actions.replaceChildren(button(C.TOAST_START, start));
    drawTally();
  };
  function start(): void {
    started = Date.now();
    fill.style.width = "0%";
    meter.hidden = false;
    delete toast.box.dataset.toast;
    toast.line.textContent = "";
    toast.actions.replaceChildren(button(C.TOAST_PULL, pull));
    stopTimer();
    timer = setInterval(() => {
      const p = progress();
      hold.dataset.roast = toastResult(p);
      hold.textContent = p < .55 ? "Warming…" : p <= .82 ? "Golden! Release now" : "Getting smoky…";
      fill.style.width = Math.round(p * 100) + "%";
      meter.setAttribute("aria-valuenow", String(Math.round(p * 100)));
      if (!meter.isConnected || p >= 1) {
        if (!meter.isConnected) stopTimer();
        else pull();
      }
    }, 80);
  }
  hold.onpointerdown = e => {
    if (timer || e.button !== 0) return;
    finger = e.pointerId;
    hold.setPointerCapture(finger);
    start();
  };
  hold.onpointerup = e => { if (finger === e.pointerId) pull(); };
  hold.onlostpointercapture = hold.onpointercancel = e => {
    if (finger !== e.pointerId) return;
    finger = undefined;
    stopTimer();
    meter.hidden = true;
    hold.textContent = "Hold to toast · Release on gold";
    delete hold.dataset.roast;
    toast.actions.replaceChildren(button(C.TOAST_START, start));
  };
  hold.onclick = e => { if (e.detail === 0) timer ? pull() : start(); };
  toast.actions.append(button(C.TOAST_START, start));
  drawTally();

  // Ember crystal hunt.
  function drawCrack(line = ""): void {
    const ready = crackReady(save, today());
    crack.box.dataset.ready = ready ? "true" : "false";
    crack.line.textContent = line || (ready ? C.CRACK_READY : save.pendingCrack ? C.CRACK_WAIT : C.CRACK_LATER);
    crack.actions.replaceChildren(...(ready ? [button(C.CRACK_OPEN, () => {
      const result = openCrack(save, today());
      persist(result.save);
      announceTended("crack");
      drawCrack(result.obsidian ? C.CRACK_OBSIDIAN : C.CRACK_FOUND);
    })] : []));
  }

  gaze.box.append(traceSky());
  // Stargazing from the crater rim: the real sky tonight.
  gaze.line.textContent = C.fill(C.GAZE_MOON, { phase: moonPhrase(sky.phase), sign: sky.moonSign }) + " " +
    (sky.retrograde.length ? C.fill(C.GAZE_RETRO, { planets: sky.retrograde.join(", ") }) : C.GAZE_NO_RETRO);

  drawFire();
  drawCrack();
  let disposed = false;
  let closeWalk: (() => void) | undefined;
  const classic = (): void => {
    fallback.hidden = false;
    showModel();
    crystals.show(CRYSTAL_MODEL);
    agate.show(AGATE_MODEL);
  };
  const enter = button("Walk Mount Basquiat", async () => {
    enter.disabled = true;
    enter.textContent = "Loading the trail…";
    try {
      const [{ openWalk }, { configureGemHunt }] = await Promise.all([import("./campWalk"), import("./campGems")]);
      configureGemHunt({ store, today: () => dayKey(deps.now()), onPick: redrawInventory });
      if (disposed) return;
      closeWalk = await openWalk(root, deps.walker, [fire.box, toast.box, crack.box, gaze.box, root.querySelector<HTMLElement>(".isl-inventory")!]);
      if (disposed) closeWalk();
      enter.textContent = "Walk Mount Basquiat";
    } catch {
      if (disposed) return;
      enter.replaceWith(el("p", "hint", "3D unavailable. Camp activities are below."));
      classic();
    } finally {
      enter.disabled = false;
    }
  }, "isl-act-btn isl-walk-enter");
  if (hasWebGL()) {
    fallback.hidden = true;
    root.prepend(enter);
    peek.node.hidden = true;
    crystals.node.hidden = true;
    agate.node.hidden = true;
  } else classic();
  return () => {
    disposed = true;
    closeWalk?.();
    stopTimer();
    crystals.dispose();
    agate.dispose();
    peek.dispose();
  };
}

/** "Waxing Crescent" reads as "A waxing crescent Moon"; "Full Moon" as "A full Moon". */
function moonPhrase(phase: string): string {
  const words = phase.replace(/ Moon$/, "").toLowerCase();
  return "A " + words + " Moon";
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
  // Every open island has an Inventory button, and anything new that lands in the Inventory pops a ping.
  const baseStore = deps.store ?? memoryStore;
  const wallet = deps.wallet;
  if (wallet) lastShards = () => wallet()?.balance ?? null;
  const open = (): void => openInventory(baseStore);
  if (deps.store) deps = { ...deps, store: watchFinds(deps.store, readInventory, open) };
  const bag = button(C.INVENTORY_OPEN, open, "isl-act-btn isl-bag-btn");
  root.append(bag);
  const card = el("section", "isl-activity");
  card.dataset.activity = activity;
  root.append(card);
  const free = activity === "cove" ? renderCove(card,deps) : activity === "garden" ? renderGarden(card, deps) : activity === "camp" ? renderCamp(card, deps) : renderBazaar(card, deps);
  walkFirst(card);
  return free;
}

/**
 * Islands are walked, not clicked: with WebGL, the walk opens as soon as the island is picked, and the old panels are
 * tucked into a closed "Classic view" (the walk still borrows their blocks for its activities). Without WebGL nothing changes.
 */
function walkFirst(card: HTMLElement): void {
  const enter = card.querySelector<HTMLButtonElement>(":scope > .isl-walk-enter");
  if (!enter) return;
  const classic = el("details", "isl-classic");
  classic.append(el("summary", undefined, C.CLASSIC_VIEW));
  for (const node of [...card.childNodes]) if (node !== enter) classic.append(node);
  card.append(classic);
  setTimeout(() => { if (enter.isConnected && !enter.disabled) enter.click(); }, 0);
}
