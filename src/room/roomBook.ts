import { ART_BASE, pctX, pctY, type PilotSign } from "./pilot";
import "./almanac-room.css";

/**
 * Kojima's glowing Starverse Almanac, on the floor of every painted room (1024x768 room px, the same spot in all 12).
 * Kojima's manifest spot (728, 504) was checked against the earlier room paintings. The current rooms' front props
 * cover part of it in most rooms, so each room has its own floor spot nearest to it, checked pixel-clear of that room's
 * front-props.webp and away from the companion (see tests/starverse-almanac.test.ts).
 * The picture (contact shadow, live glow, prop, motes) sits between room-back and the companion. The button that
 * opens it lives in a separate overlay above the painting, because the painting itself is one role="img".
 * The almanac's own code, cover and spread load only when it is opened.
 */
/** Kojima's manifest spot and sizes (1024x768 room px). */
export const BOOK_SIZE = 84;
export const BOOK_DEFAULT = { x: 728, y: 504 } as const;
/** Top-left of the 84px book in each room: the clear floor spot nearest the manifest spot. */
export const BOOK_SPOTS: Record<PilotSign, { x: number; y: number }> = {
  aries: { x: 712, y: 528 },
  taurus: { x: 812, y: 564 },
  gemini: { x: 688, y: 532 },
  cancer: { x: 712, y: 516 },
  leo: { x: 716, y: 520 },
  virgo: { x: 704, y: 504 },
  libra: { x: 728, y: 504 },
  scorpio: { x: 700, y: 504 },
  sagittarius: { x: 712, y: 504 },
  capricorn: { x: 728, y: 504 },
  aquarius: { x: 696, y: 536 },
  pisces: { x: 712, y: 512 },
};

/** The book's boxes in one room. Offsets follow the manifest: tap box (-12, -10, 108x104), glow centred 42/46 px in, shadow 42/78. */
export function bookGeometry(room: PilotSign) {
  const { x, y } = BOOK_SPOTS[room] ?? BOOK_DEFAULT;
  return {
    box: { x, y, w: BOOK_SIZE, h: BOOK_SIZE },
    hit: { x: x - 12, y: y - 10, w: 108, h: 104 },
    glow: { cx: x + 42, cy: y + 46, rx: 52, ry: 40 },
    shadow: { cx: x + 42, cy: y + 78, rx: 35, ry: 6 },
  };
}
export const BOOK_PROP_URL = ART_BASE + "book/starverse-book-prop.webp";
export const BOOK_LABEL = "Open the Starverse Almanac";
export const BOOK_MOTES = 7;

function box(node: HTMLElement, x: number, y: number, w: number, h: number): void {
  node.style.left = pctX(x) + "%";
  node.style.top = pctY(y) + "%";
  node.style.width = pctX(w) + "%";
  node.style.height = pctY(h) + "%";
}

function div(className: string): HTMLDivElement {
  const node = document.createElement("div");
  node.className = className;
  node.setAttribute("aria-hidden", "true");
  return node;
}

/** The picture of the book: drawn after the window dressing (room-back) and before the companion and front table. */
export function roomBookLayer(room: PilotSign): HTMLElement {
  const { box: BOOK_BOX, glow: BOOK_GLOW, shadow: BOOK_SHADOW } = bookGeometry(room);
  const layer = div("pr-book");
  layer.dataset.slot = "starverse-book";
  const shadow = div("pr-book-shadow");
  box(shadow, BOOK_SHADOW.cx - BOOK_SHADOW.rx, BOOK_SHADOW.cy - BOOK_SHADOW.ry, BOOK_SHADOW.rx * 2, BOOK_SHADOW.ry * 2);
  const glow = div("pr-book-glow");
  box(glow, BOOK_GLOW.cx - BOOK_GLOW.rx, BOOK_GLOW.cy - BOOK_GLOW.ry, BOOK_GLOW.rx * 2, BOOK_GLOW.ry * 2);
  const float = div("pr-book-float");
  box(float, BOOK_BOX.x, BOOK_BOX.y, BOOK_BOX.w, BOOK_BOX.h);
  const prop = document.createElement("img");
  prop.className = "pr-book-prop";
  prop.src = BOOK_PROP_URL;
  prop.alt = "";
  prop.width = 256;
  prop.height = 256;
  prop.decoding = "async";
  prop.draggable = false;
  float.append(prop);
  const motes = div("pr-book-motes");
  box(motes, BOOK_BOX.x, BOOK_BOX.y - 20, BOOK_BOX.w, BOOK_BOX.h);
  for (let i = 0; i < BOOK_MOTES; i += 1) {
    const mote = document.createElement("i");
    mote.className = "pr-book-mote";
    mote.style.cssText = "left:" + (14 + ((i * 29) % 72)) + "%;top:" + (30 + ((i * 41) % 50)) + "%;animation-delay:" + (i * 0.55).toFixed(2) + "s";
    motes.append(mote);
  }
  layer.append(shadow, glow, float, motes);
  return layer;
}

/** The overlay with the open button, kept in step with the painting's close-up zoom. */
export function roomBookControls(room: PilotSign, transformOrigin: string): HTMLElement {
  const BOOK_HIT = bookGeometry(room).hit;
  const hits = document.createElement("div");
  hits.className = "pr-hits";
  const inner = document.createElement("div");
  inner.className = "pr-hits-inner";
  inner.style.transformOrigin = transformOrigin;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "pr-book-hit";
  button.setAttribute("aria-label", BOOK_LABEL);
  button.setAttribute("aria-haspopup", "dialog");
  box(button, BOOK_HIT.x, BOOK_HIT.y, BOOK_HIT.w, BOOK_HIT.h);
  const load = () => import("./almanac");
  button.addEventListener("pointerenter", () => void load().catch(() => undefined), { once: true });
  button.addEventListener("click", () => {
    void load()
      .then((mod) => mod.openAlmanac(button))
      .catch(() => undefined);
  });
  inner.append(button);
  hits.append(inner);
  return hits;
}
