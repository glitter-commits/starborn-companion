import "./gallery.css";
import type { Companion, KeyValueStore } from "../storage";
import { PILOT_SIGNS } from "./pilot";
import { wearableSprite } from "./spriteArt";
import { AVATAR_PREFS_EVENT } from "./avatarStore";
import { bodySignOf, headSignOf, type SignSource } from "./signSources";
import { headData, wearLayout } from "./wearable";
import { bigThreeOf, chartFor, rosterLiveStatus } from "./starlingInfo";

/**
 * Variant A: the "Your Starlings" portrait strip that upgrades the saved-Starlings bar (#roster).
 * One tap on a portrait switches Starling straight away. The strip folds shut with Hide and opens with Show,
 * remembered in its own key (starborn.rosterStrip.v1). It never writes the companions save.
 */
export const STRIP_KEY = "starborn.rosterStrip.v1";
export const STRIP_TITLE = "Your Starlings";
export const STRIP_HATCH = "Hatch Starling";
export const STRIP_OPEN = "Open";

export type RosterStripDeps = {
  nav: HTMLElement;
  store: KeyValueStore;
  list: () => readonly Companion[];
  currentId: () => string | null;
  showingCompanion: () => boolean;
  now: () => Date;
  pick: (id: string) => void;
  hatch: () => void;
  /** Which sign dresses one Starling's head and body (that Starling's own pick). Missing means Moon head and Sun body. */
  signSources?: (companion: Companion) => { headSource: SignSource; bodySource: SignSource };
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Head-and-shoulders square of a wearable standing Starling: from the top of its head, centred on the head. */
export function wearablePortraitCrop(moon: number, sun: number): { x: number; y: number; size: number } {
  const m = PILOT_SIGNS[moon]!, sn = PILOT_SIGNS[sun]!;
  const lay = wearLayout(m, "standing", sn);
  const size = Math.round(lay.foot[1] * 0.66);
  const headCentre = lay.neck[0] + (headData(m).size[0] / 2 - lay.neckAnchor[0]);
  const x = Math.max(0, Math.min(lay.w - size, Math.round(headCentre - size / 2)));
  return { x, y: 0, size };
}

/** Draws the wearable standing Starling's head and shoulders into a small canvas. Leaves the glow showing if it fails. */
export function paintPortrait(canvas: HTMLCanvasElement, moon: number, sun: number): void {
  wearableSprite(moon, "standing", sun)
    .then((sprite) => {
      const crop = wearablePortraitCrop(moon, sun);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(sprite, crop.x, crop.y, crop.size, crop.size, 0, 0, canvas.width, canvas.height);
      canvas.dataset.painted = "true";
    })
    .catch(() => undefined);
}

export function mountRosterStrip(deps: RosterStripDeps): { render(): void } {
  const { nav } = deps;
  nav.classList.add("roster-strip");
  nav.classList.remove("roster");
  let collapsed = false;
  try {
    collapsed = deps.store.getItem(STRIP_KEY) === "collapsed";
  } catch {
    collapsed = false;
  }
  const head = el("div", "roster-head");
  const title = el("h2", "roster-title");
  const count = el("span", "roster-count");
  const toggle = el("button", "roster-toggle");
  toggle.type = "button";
  toggle.setAttribute("aria-controls", "rosterCards");
  const scroller = el("div", "roster-scroll");
  const cards = el("div", "roster-cards");
  cards.id = "rosterCards";
  const fade = el("span", "roster-fade");
  fade.setAttribute("aria-hidden", "true");
  scroller.append(cards, fade);
  head.append(title, toggle);
  nav.replaceChildren(head, scroller);

  const updateOverflow = () => {
    const more = cards.scrollWidth - cards.clientWidth - cards.scrollLeft > 4;
    scroller.dataset.more = more ? "true" : "false";
    scroller.dataset.scrolled = cards.scrollLeft > 4 ? "true" : "false";
  };
  cards.addEventListener("scroll", updateOverflow, { passive: true });
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(updateOverflow).observe(cards);

  const applyCollapse = () => {
    toggle.textContent = collapsed ? "Show" : "Hide";
    toggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
    toggle.setAttribute("aria-label", (collapsed ? "Show" : "Hide") + " your Starlings");
    scroller.hidden = collapsed;
    nav.dataset.collapsed = collapsed ? "true" : "false";
  };
  toggle.addEventListener("click", () => {
    collapsed = !collapsed;
    try {
      deps.store.setItem(STRIP_KEY, collapsed ? "collapsed" : "open");
    } catch {
      // Remembered for this visit only.
    }
    applyCollapse();
    if (!collapsed) updateOverflow();
  });

  function render(): void {
    const list = deps.list();
    nav.hidden = list.length === 0;
    count.textContent = "(" + list.length + ")";
    title.replaceChildren(document.createTextNode(STRIP_TITLE + " "), count);
    cards.replaceChildren();
    const now = deps.now();
    for (const companion of list) {
      const active = companion.id === deps.currentId() && deps.showingCompanion();
      const button = el("button", "roster-button roster-card");
      button.type = "button";
      button.dataset.id = companion.id;
      button.setAttribute("aria-pressed", active ? "true" : "false");
      const natal = chartFor(companion);
      const three = natal ? bigThreeOf(natal) : null;
      const status = rosterLiveStatus(list, companion, now);
      const portrait = el("span", "roster-portrait");
      portrait.dataset.element = three?.element ?? "air";
      portrait.setAttribute("aria-hidden", "true");
      const canvas = el("canvas", "roster-portrait-art");
      canvas.width = 132;
      canvas.height = 132;
      portrait.append(canvas);
      const sources = deps.signSources?.(companion);
      if (three) paintPortrait(canvas, headSignOf({ ...three, ...sources }), bodySignOf({ ...three, ...sources }));
      const info = el("span", "roster-info");
      const name = el("span", "roster-name", companion.name);
      const signs = el("span", "roster-signs", three?.glyphs ?? "");
      signs.setAttribute("aria-hidden", "true");
      const pill = el("span", "roster-pill", status.short);
      pill.dataset.kind = status.kind;
      info.append(name, signs, pill);
      if (active) {
        const tag = el("span", "roster-open-tag", STRIP_OPEN);
        tag.setAttribute("aria-hidden", "true");
        button.append(tag);
      }
      button.append(portrait, info);
      button.setAttribute("aria-label", companion.name + (three ? ". " + three.label : "") + ". " + status.short + (active ? ". Open now" : ""));
      button.addEventListener("click", () => deps.pick(companion.id));
      cards.append(button);
    }
    const hatch = el("button", "roster-hatch");
    hatch.type = "button";
    const plus = el("span", "roster-hatch-plus", "+");
    plus.setAttribute("aria-hidden", "true");
    hatch.append(plus, el("span", "", STRIP_HATCH));
    hatch.addEventListener("click", () => deps.hatch());
    cards.append(hatch);
    applyCollapse();
    requestAnimationFrame(updateOverflow);
  }

  // The Colours picker in Sky & Room switches heads and bodies between Sun, Moon and Rising. The portraits follow it.
  // Guard: bind this listener once per strip element, even if mountRosterStrip is ever called again on the same nav.
  if (nav.dataset.sourcesListener !== "true") {
    nav.dataset.sourcesListener = "true";
    window.addEventListener(AVATAR_PREFS_EVENT, () => render());
  }

  return { render };
}

/**
 * Where the Your Starlings strip sits (Ruby, 19/12/2026: the room goes first). While a Starling is open it sits right
 * under the Sky & Room card; on the hatch form it sits above the page, as before. Moving the node keeps its listeners.
 */
export function placeRosterStrip(nav: HTMLElement, homeCard: HTMLElement, main: HTMLElement, inRoom: boolean): void {
  // The Starlings modal is holding the strip. Leave it there until that dialog closes.
  if (nav.closest("dialog")) return;
  if (inRoom) {
    if (nav.previousElementSibling !== homeCard) homeCard.after(nav);
  } else if (nav.nextElementSibling !== main) main.before(nav);
}
