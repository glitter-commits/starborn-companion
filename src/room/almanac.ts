import "./almanac.css";
import guideJson from "./art/almanac.json";
import { ART_BASE } from "./pilot";

/**
 * The Starverse Almanac: Kojima's book, opened from the glowing prop in every painted room.
 * Cover flip into the open spread, 6 spreads of 2 planets (one page at a time on narrow screens), a 3D page turn,
 * 12 glyph index tabs, Prev / Next, arrow keys, swipe, Escape. Reduced motion: cross-fades and instant page changes.
 * All page text is live HTML inside the spread's safe areas, so it stays crisp. Loaded only when the book is opened.
 */

export type AlmanacPlanet = {
  name: string;
  glyph: string;
  domainTitle: string;
  controlsInApp: string;
  starverseLore: string;
  elementOrAccentHex: string;
  inApp: boolean;
  comingSoon?: boolean;
};
export type AlmanacGuide = { title: string; subtitle: string; order: string[]; planets: Record<string, AlmanacPlanet> };

export const ALMANAC = guideJson as AlmanacGuide;
export const ALMANAC_TITLE = ALMANAC.title;
export const ALMANAC_ORDER: readonly string[] = ALMANAC.order;
export const ALMANAC_SPREADS = ALMANAC_ORDER.length / 2;
export const COVER_URL = ART_BASE + "book/starverse-book-cover.webp";
export const SPREAD_URL = ART_BASE + "book/starverse-book-spread.webp";
export const COMING_SOON = "Coming soon";
export const LABEL_APP = "In your Starling";
export const LABEL_LORE = "In the Starverse";
export const FLIP_MS = 700;
export const TURN_MS = 550;
const NARROW = "(max-width: 640px)";
const TEXT_STYLE = "\uFE0E";

export function planet(key: string): AlmanacPlanet {
  const found = ALMANAC.planets[key];
  if (!found) throw new Error("No almanac page for " + key);
  return found;
}

/** Single astrological symbols get the text presentation selector so no phone draws them as emoji. "AC" and "MC" stay as letters. */
export function glyphText(glyph: string): string {
  return [...glyph].length === 1 ? glyph + TEXT_STYLE : glyph;
}

export function spreadOf(key: string): number {
  return Math.max(0, Math.floor(ALMANAC_ORDER.indexOf(key) / 2));
}

export function spreadName(spread: number): string {
  const a = planet(ALMANAC_ORDER[spread * 2]!).name;
  const b = planet(ALMANAC_ORDER[spread * 2 + 1]!).name;
  return a + " and " + b + ", spread " + (spread + 1) + " of " + ALMANAC_SPREADS;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** One planet page. side picks the left or right parchment page of the spread. */
export function pageNode(key: string, side: "left" | "right", idSuffix = ""): HTMLElement {
  const p = planet(key);
  const page = el("article", "alm-page");
  page.dataset.side = side;
  page.dataset.planet = key;
  if (p.comingSoon) page.dataset.soon = "true";
  const titleId = "almanac-" + key + idSuffix;
  page.setAttribute("aria-labelledby", titleId);
  const medal = el("div", "alm-medal");
  medal.setAttribute("aria-hidden", "true");
  medal.style.setProperty("--accent", p.elementOrAccentHex);
  medal.append(el("span", "alm-medal-glyph", glyphText(p.glyph)));
  const name = el("h3", "alm-name", p.name);
  name.id = titleId;
  const domain = el("p", "alm-domain", p.domainTitle);
  const rule = el("div", "alm-rule");
  rule.setAttribute("aria-hidden", "true");
  page.append(medal, name, domain);
  if (p.comingSoon) page.append(el("p", "alm-soon", COMING_SOON));
  page.append(rule, el("p", "alm-label", LABEL_APP), el("p", "alm-body", p.controlsInApp), el("p", "alm-label", LABEL_LORE), el("p", "alm-lore", p.starverseLore));
  return page;
}

type Almanac = {
  dialog: HTMLDialogElement;
  book: HTMLElement;
  spread: HTMLElement;
  cover: HTMLImageElement;
  left: HTMLElement;
  right: HTMLElement;
  tabs: HTMLButtonElement[];
  prev: HTMLButtonElement;
  next: HTMLButtonElement;
  count: HTMLElement;
  status: HTMLElement;
  close: HTMLButtonElement;
  /** First visible page, 0..11. On wide screens always even (the left page of a spread). */
  pos: number;
  opener: HTMLElement | null;
  timers: number[];
  finishTurn: (() => void) | null;
};

let book: Almanac | null = null;

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const narrow = () => typeof matchMedia === "function" && matchMedia(NARROW).matches;

function closeIcon(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", "M6 6 18 18M18 6 6 18");
  svg.append(path);
  return svg;
}

function arrow(dir: "prev" | "next"): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", dir === "prev" ? "M15 5 8 12l7 7" : "M9 5l7 7-7 7");
  svg.append(path);
  return svg;
}

function build(): Almanac {
  const dialog = el("dialog", "almanac");
  dialog.id = "almanacDialog";
  dialog.setAttribute("aria-labelledby", "almanacTitle");
  const panel = el("div", "alm-panel");
  const head = el("header", "alm-head");
  const title = el("h2", "alm-title", ALMANAC_TITLE);
  title.id = "almanacTitle";
  const sub = el("p", "alm-sub", ALMANAC.subtitle);
  const titles = el("div", "alm-titles");
  titles.append(title, sub);
  const close = el("button", "alm-close");
  close.type = "button";
  close.setAttribute("aria-label", "Close the Starverse Almanac");
  close.append(closeIcon());
  head.append(titles, close);

  const main = el("div", "alm-main");
  const stage = el("div", "alm-stage");
  const bookEl = el("div", "alm-book");
  bookEl.dataset.state = "closed";
  const spread = el("div", "alm-spread");
  const left = el("div", "alm-slot");
  const right = el("div", "alm-slot");
  spread.append(left, right);
  const cover = el("img", "alm-cover");
  cover.alt = "";
  cover.setAttribute("aria-hidden", "true");
  cover.decoding = "async";
  cover.draggable = false;
  bookEl.append(spread, cover);
  stage.append(bookEl);

  const tabList = el("nav", "alm-tabs");
  tabList.setAttribute("aria-label", "Planets");
  const tabs = ALMANAC_ORDER.map((key) => {
    const p = planet(key);
    const tab = el("button", "alm-tab");
    tab.type = "button";
    tab.dataset.planet = key;
    tab.style.setProperty("--accent", p.elementOrAccentHex);
    tab.setAttribute("aria-label", p.comingSoon ? p.name + ", " + COMING_SOON.toLowerCase() : p.name);
    const glyph = el("span", "alm-tab-glyph", glyphText(p.glyph));
    glyph.setAttribute("aria-hidden", "true");
    tab.append(glyph);
    if (p.comingSoon) {
      tab.dataset.soon = "true";
      const soon = el("span", "alm-tab-soon", "Soon");
      soon.setAttribute("aria-hidden", "true");
      tab.append(soon);
    }
    tab.addEventListener("click", () => jumpTo(key));
    tabList.append(tab);
    return tab;
  });
  main.append(stage, tabList);

  const foot = el("footer", "alm-foot");
  const prev = el("button", "alm-nav alm-prev");
  prev.type = "button";
  prev.append(arrow("prev"), el("span", "", "Prev"));
  prev.setAttribute("aria-label", "Previous page");
  const count = el("p", "alm-count");
  const next = el("button", "alm-nav alm-next");
  next.type = "button";
  next.append(el("span", "", "Next"), arrow("next"));
  next.setAttribute("aria-label", "Next page");
  foot.append(prev, count, next);
  const status = el("p", "alm-status");
  status.setAttribute("aria-live", "polite");

  panel.append(head, main, foot, status);
  dialog.append(panel);
  document.body.append(dialog);

  const state: Almanac = { dialog, book: bookEl, spread, cover, left, right, tabs, prev, next, count, status, close, pos: 0, opener: null, timers: [], finishTurn: null };

  close.addEventListener("click", () => closeAlmanac());
  prev.addEventListener("click", () => turn(-1));
  next.addEventListener("click", () => turn(1));
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeAlmanac();
  });
  // A tap on the dim backdrop (outside the panel) closes the book.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeAlmanac();
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      turn(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      turn(-1);
    }
  });
  let startX = 0;
  let startY = 0;
  spread.addEventListener("pointerdown", (event) => {
    startX = event.clientX;
    startY = event.clientY;
  });
  spread.addEventListener("pointerup", (event) => {
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) turn(dx < 0 ? 1 : -1);
  });
  if (typeof matchMedia === "function") matchMedia(NARROW).addEventListener("change", () => render());
  return state;
}

function single(): boolean {
  return narrow();
}

function clearTimers(a: Almanac): void {
  for (const id of a.timers) clearTimeout(id);
  a.timers = [];
}

function later(a: Almanac, fn: () => void, ms: number): void {
  a.timers.push(window.setTimeout(fn, ms));
}

function fill(slot: HTMLElement, key: string | undefined, side: "left" | "right"): void {
  slot.replaceChildren();
  if (key) slot.append(pageNode(key, side));
}

/** Draw the pages, tabs, counter and buttons for the current position, with no animation. */
function render(): void {
  const a = book;
  if (!a) return;
  const one = single();
  if (!one) a.pos -= a.pos % 2;
  a.spread.dataset.single = one ? "true" : "false";
  const side = a.pos % 2 === 0 ? "left" : "right";
  a.spread.dataset.side = one ? side : "both";
  if (one) {
    fill(a.left, ALMANAC_ORDER[a.pos], side);
    a.right.replaceChildren();
  } else {
    fill(a.left, ALMANAC_ORDER[a.pos], "left");
    fill(a.right, ALMANAC_ORDER[a.pos + 1], "right");
  }
  marks(a);
}

function marks(a: Almanac): void {
  const one = single();
  const spread = Math.floor(a.pos / 2);
  const shown = one ? [a.pos] : [spread * 2, spread * 2 + 1];
  a.tabs.forEach((tab, i) => {
    if (shown.includes(i)) tab.setAttribute("aria-current", "true");
    else tab.removeAttribute("aria-current");
  });
  const last = one ? ALMANAC_ORDER.length - 1 : ALMANAC_ORDER.length - 2;
  a.prev.disabled = a.pos <= 0;
  a.next.disabled = a.pos >= last;
  a.count.textContent = one ? "Page " + (a.pos + 1) + " of " + ALMANAC_ORDER.length : "Spread " + (spread + 1) + " of " + ALMANAC_SPREADS;
  a.status.textContent = one ? planet(ALMANAC_ORDER[a.pos]!).name + ", page " + (a.pos + 1) + " of " + ALMANAC_ORDER.length : spreadName(spread);
  a.book.dataset.spread = String(spread);
  a.book.dataset.pos = String(a.pos);
}

function face(key: string | undefined, side: "left" | "right", which: "front" | "back"): HTMLElement {
  const node = el("div", "alm-face alm-face-" + which);
  node.dataset.side = side;
  node.style.backgroundImage = 'url("' + new URL(SPREAD_URL, document.baseURI).href + '")';
  if (key) node.append(pageNode(key, side, "-turning"));
  return node;
}

/** Move to page target (0..11) with a page turn, or instantly under reduced motion. */
function goTo(target: number): void {
  const a = book;
  if (!a) return;
  a.finishTurn?.();
  const one = single();
  if (!one) target -= target % 2;
  const last = one ? ALMANAC_ORDER.length - 1 : ALMANAC_ORDER.length - 2;
  target = Math.max(0, Math.min(last, target));
  if (target === a.pos) return;
  const from = a.pos;
  const forward = target > from;
  a.pos = target;
  if (reduced() || a.book.dataset.state !== "open") {
    render();
    return;
  }
  const leaf = el("div", "alm-leaf");
  leaf.setAttribute("aria-hidden", "true");
  leaf.dataset.dir = forward ? "next" : "prev";
  if (one) {
    // One page at a time: the old page lifts away from the spine edge (next), or the new page lays down over it (prev).
    const fromSide = from % 2 === 0 ? "left" : "right";
    const toSide = target % 2 === 0 ? "left" : "right";
    leaf.dataset.single = "true";
    if (forward) {
      leaf.dataset.side = fromSide;
      leaf.append(face(ALMANAC_ORDER[from], fromSide, "front"));
      render();
    } else {
      leaf.dataset.side = toSide;
      leaf.append(face(ALMANAC_ORDER[target], toSide, "front"));
    }
  } else if (forward) {
    // The right page turns over to the left: its front is the old right page, its back the new left page.
    leaf.dataset.side = "right";
    leaf.append(face(ALMANAC_ORDER[from + 1], "right", "front"), face(ALMANAC_ORDER[target], "left", "back"));
    fill(a.right, ALMANAC_ORDER[target + 1], "right");
  } else {
    leaf.dataset.side = "left";
    leaf.append(face(ALMANAC_ORDER[from], "left", "front"), face(ALMANAC_ORDER[target + 1], "right", "back"));
    fill(a.left, ALMANAC_ORDER[target], "left");
  }
  marks(a);
  a.spread.append(leaf);
  void leaf.offsetWidth;
  leaf.dataset.turning = "true";
  const done = () => {
    if (a.finishTurn !== done) return;
    a.finishTurn = null;
    leaf.remove();
    render();
  };
  a.finishTurn = done;
  later(a, done, TURN_MS + 20);
}

function turn(step: 1 | -1): void {
  const a = book;
  if (!a) return;
  goTo(single() ? a.pos + step : a.pos + step * 2);
}

function jumpTo(key: string): void {
  const index = ALMANAC_ORDER.indexOf(key);
  if (index >= 0) goTo(index);
}

function waitFor(img: HTMLImageElement, ms: number): Promise<void> {
  if (img.complete && img.naturalWidth > 0) return Promise.resolve();
  return new Promise((resolve) => {
    const id = setTimeout(resolve, ms);
    const go = () => {
      clearTimeout(id);
      resolve();
    };
    img.addEventListener("load", go, { once: true });
    img.addEventListener("error", go, { once: true });
  });
}

/** Open the book from the room. The cover and spread pictures are fetched on the first open only. */
export async function openAlmanac(opener: HTMLElement | null = null): Promise<void> {
  if (!book) book = build();
  const a = book;
  if (a.dialog.open) return;
  clearTimers(a);
  a.finishTurn = null;
  a.spread.querySelectorAll(".alm-leaf").forEach((node) => node.remove());
  a.opener = opener;
  if (!a.cover.getAttribute("src")) {
    a.cover.src = COVER_URL;
    a.spread.style.backgroundImage = 'url("' + SPREAD_URL + '")';
  }
  a.book.dataset.state = "closed";
  a.dialog.dataset.leaving = "false";
  render();
  a.dialog.showModal();
  a.next.disabled ? a.close.focus() : a.next.focus();
  if (reduced()) {
    a.book.dataset.state = "open";
    return;
  }
  await waitFor(a.cover, 1500);
  if (!a.dialog.open) return;
  later(a, () => {
    a.book.dataset.state = "opening";
    later(a, () => {
      a.book.dataset.state = "open";
    }, FLIP_MS);
  }, 260);
}

export function closeAlmanac(): void {
  const a = book;
  if (!a || !a.dialog.open) return;
  clearTimers(a);
  a.finishTurn?.();
  const finish = () => {
    a.dialog.close();
    a.dialog.dataset.leaving = "false";
    a.book.dataset.state = "closed";
    if (a.opener?.isConnected) a.opener.focus();
  };
  if (reduced()) return finish();
  a.dialog.dataset.leaving = "true";
  later(a, finish, 220);
}

/** For tests: the live dialog, if the book has been opened. */
export function almanacDialog(): HTMLDialogElement | null {
  return book?.dialog ?? null;
}
