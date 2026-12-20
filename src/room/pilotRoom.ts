import { PILOT_SIGNS, ROOM_H, ROOM_W, pctX, pctY, roomAnchors, roomLayers, type SpritePose } from "./pilot";
import { charmBoxAt, heldBoxAt, heldLayer, heldUrl, HELD_SHARE } from "./paintedItems";
import { STANDING_HAND, charmAnchor, wearBox, wearPoint } from "./wearable";
import { paintCharmSprite } from "./paintedIcons";
import type { RoomScene } from "./roomData";
import { charmOf } from "./bigThreeAvatar";
import { wearableSprite } from "./spriteArt";
import { bodySignOf, headSignOf } from "./signSources";
import { roomBookControls, roomBookLayer } from "./roomBook";
import { tintRobe } from "../islands/robes";

/**
 * The bespoke layered Venus room, on one 1024x768 grid (all positions are percentages, so the whole painting scales together).
 * Back to front:
 *   live sky (stars, moon; shows through the window cut out of room-back)  ->  room-back.webp  ->  the glowing Starverse Almanac
 *   ->  soft contact shadow + gold foot hoop + the wearable Starling (feet on the room's foot point, at its height):
 *       Sun outfit, chin shadow, Moon head, front collar; the Sun PJs and the closed-eye head when asleep
 *   ->  front-props.webp (the companion can stand partly behind it)  ->  effects.
 * DOM and Canvas 2D only, no three.js. Only this room's two layers and the companion's current pose are fetched.
 */

export type PaintedRoom = {
  frame: HTMLElement;
  /** Buttons over the painting (the Starverse Almanac). Append it to the stage right after the frame. */
  controls: HTMLElement;
  /** Redraw the companion (pose, Sun dressing, charm) from a scene. Other poses load only when they are needed. */
  setSprites(scene: RoomScene): void;
  dispose(): void;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

function layerImage(url: string, className: string, slot: string): HTMLImageElement {
  const img = el("img", className);
  img.src = url;
  img.alt = "";
  img.decoding = "async";
  img.draggable = false;
  img.setAttribute("aria-hidden", "true");
  img.dataset.slot = slot;
  return img;
}

/** Small fixed star field. A seeded generator, so the sky is the same every visit. */
export function starField(count: number): { x: number; y: number; size: number; delay: number; dur: number }[] {
  let seed = 20260612;
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: count }, () => ({
    x: Math.round(next() * 1000) / 10,
    y: Math.round(next() * 1000) / 10,
    size: next() < 0.15 ? 2.4 : next() < 0.5 ? 1.6 : 1.1,
    delay: Math.round(next() * 60) / 10,
    dur: 2.4 + Math.round(next() * 30) / 10,
  }));
}

function place(node: HTMLElement, x: number, y: number, w: number, h: number): void {
  node.style.left = pctX(x) + "%";
  node.style.top = pctY(y) + "%";
  node.style.width = pctX(w) + "%";
  node.style.height = pctY(h) + "%";
}

/** The flat SVG fallback charm floats beside the companion's shoulder, about this many room pixels across. */
export const CHARM_BOX_PX = 44;
/** Kojima's painted charm sprite (256px with soft padding) is drawn this many room pixels across, centred on the same point. */
export const PAINTED_CHARM_PX = 66;

export function paintedRoom(scene: RoomScene): PaintedRoom {
  const room = scene.pilot.room;
  const anchors = roomAnchors(room);
  const layers = roomLayers(room);
  const frame = el("div", "pr-frame");
  frame.dataset.room = room;
  const inner = el("div", "pr-inner");
  inner.style.transformOrigin = `${pctX(anchors.foot.x)}% ${pctY(anchors.foot.y - anchors.height * 0.45)}%`;

  // Live sky behind the room. room-back.webp has its window glass cut out, so the stars and moon show through it.
  const sky = el("div", "pr-sky");
  sky.setAttribute("aria-hidden", "true");
  for (const star of starField(90)) {
    const dot = el("i", "pr-star");
    dot.style.cssText = `left:${star.x}%;top:${star.y}%;width:${star.size}px;height:${star.size}px;animation-delay:${star.delay}s;animation-duration:${star.dur}s`;
    sky.append(dot);
  }
  const [wx, wy, ww, wh] = anchors.window;
  const moon = el("div", "pr-moon");
  moon.style.left = pctX(wx + ww * 0.5) + "%";
  moon.style.top = pctY(wy + wh * 0.22) + "%";
  sky.append(moon);

  const back = layerImage(layers.back, "pr-layer pr-back", "room-back");
  const front = layerImage(layers.front, "pr-layer pr-front", "front-props");

  // Companion: contact shadow and gold hoop on the rug, then the dressed sprite, then the live Rising charm.
  const companion = el("div", "pr-companion");
  companion.setAttribute("role", "presentation");
  const shadow = el("div", "pr-shadow");
  shadow.setAttribute("aria-hidden", "true");
  const ring = el("div", "pr-glow");
  ring.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 7; i += 1) {
    const mote = el("i", "pr-glow-mote");
    mote.style.cssText = "left:" + (12 + ((i * 31) % 76)) + "%;top:" + (-30 - ((i * 47) % 120)) + "%;animation-delay:" + (i * 1.3).toFixed(1) + "s;animation-duration:" + (6 + (i % 3) * 1.5).toFixed(1) + "s";
    ring.append(mote);
  }
  for (const node of [shadow, ring]) {
    node.style.left = pctX(anchors.foot.x) + "%";
    node.style.top = pctY(anchors.foot.y) + "%";
  }
  const sprite = el("canvas", "pr-sprite");
  sprite.setAttribute("aria-hidden", "true");
  sprite.width = 1;
  sprite.height = 1;
  const charmSlot = el("div", "pr-sprite pr-sprite-charm");
  charmSlot.setAttribute("aria-hidden", "true");
  // Held item (mug, lantern, star-phone) in the lowered hand. Created only when a status line gives one, so it costs nothing otherwise.
  const held = el("img", "pr-sprite pr-held");
  held.alt = "";
  held.decoding = "async";
  held.draggable = false;
  held.hidden = true;
  held.setAttribute("aria-hidden", "true");
  companion.append(shadow, ring, sprite, held, charmSlot);

  // The Starverse Almanac: after the window dressing (room-back), before the companion and the front table.
  const book = roomBookLayer(room);
  inner.append(sky, back, book, companion, front);
  frame.append(inner);
  const controls = roomBookControls(room, inner.style.transformOrigin);

  let alive = true;
  // wanted is the composite being drawn (head sign, pose, body sign). drawn also folds in the head and body type, so any change
  // to the look redraws the sprite from scratch, and a failed load is forgotten so the next change tries again.
  let wanted = "";
  let drawn = "";
  const setSprites = (next: RoomScene) => {
    const pose: SpritePose = next.avatar.pose;
    // The head and body signs: Moon and Sun by default, or whichever of Sun, Moon or Rising the player switched them to.
    const moonSign = headSignOf(next.look);
    const sun = bodySignOf(next.look);
    frame.dataset.pose = pose;
    companion.dataset.pose = pose;
    companion.hidden = !next.avatarVisible;
    const chosen = charmOf(next.look);
    const moonName = PILOT_SIGNS[moonSign]!;
    const sunName = PILOT_SIGNS[sun]!;
    const wearKey = moonSign + "_" + pose + "_" + sun;
    // Every saved body choice wears the Sun outfit in the painted room (the old element-colour robe sprites are gone).
    const box = wearBox(moonName, pose, sunName, room);
    // The charm's centre point, from the pose's charm anchor. The painted sprite puts its balance point there; the SVG fallback is centred on it.
    // Per-pose charm anchor (wearable.json charmAnchors): late floats by the shoulder opposite the lantern.
    const [cx, cy] = wearPoint(moonName, pose, sunName, room, charmAnchor(sunName, pose));
    const placeFallback = () => {
      charmSlot.dataset.painted = "false";
      place(charmSlot, cx - CHARM_BOX_PX / 2, cy - CHARM_BOX_PX / 2, CHARM_BOX_PX, CHARM_BOX_PX);
    };
    charmSlot.dataset.charm = chosen.sign + "." + chosen.variant;
    charmSlot.dataset.painted = "true";
    paintCharmSprite(charmSlot, chosen, next.look, placeFallback);
    const heldKey = next.avatar.held;
    companion.dataset.held = heldKey ?? "";
    if (heldLayer(heldKey, pose) && next.avatarVisible) {
      const src = heldUrl(heldKey);
      if (held.getAttribute("src") !== src) held.src = src;
      held.dataset.held = heldKey;
      held.hidden = false;
      const hb = heldBoxAt(heldKey, ...wearPoint(moonName, pose, sunName, room, STANDING_HAND), roomAnchors(room).height * HELD_SHARE);
      place(held, hb.x, hb.y, hb.w, hb.h);
    } else {
      held.hidden = true;
      delete held.dataset.held;
    }
    if (!next.avatarVisible) return;
    if (charmSlot.dataset.painted === "true") {
      const cb = charmBoxAt(chosen, cx, cy, PAINTED_CHARM_PX);
      place(charmSlot, cb.x, cb.y, cb.w, cb.h);
    } else placeFallback();
    const key = wearKey;
    const signature = key + "_" + (next.look.headMode ?? "crest") + "_" + (next.look.bodyMode ?? "outfit");
    if (signature === drawn) return;
    drawn = signature;
    wanted = key;
    sprite.dataset.ready = "false";
    sprite.dataset.body = "wearable";
    wearableSprite(moonSign, pose, sun)
      .then((canvas) => {
        if (!alive || wanted !== key) return;
        sprite.width = canvas.width;
        sprite.height = canvas.height;
        const ctx = sprite.getContext("2d");
        ctx?.drawImage(canvas, 0, 0);
        // Zodiac Starling Robe: the room sets data-robe-colour on the frame right after painting, before this load resolves.
        const robe = frame.dataset.robeColour;
        if (ctx && robe) tintRobe(ctx, canvas.width, canvas.height, robe);
        place(sprite, box.x, box.y, box.w, box.h);
        sprite.dataset.sprite = key;
        sprite.dataset.ready = "true";
      })
      .catch(() => {
        if (!alive || wanted !== key) return;
        // Never leave the previous Starling on screen: blank the canvas, and let the next change try the load again.
        sprite.width = 1;
        sprite.height = 1;
        sprite.dataset.ready = "failed";
        drawn = "";
      });
  };
  setSprites(scene);

  return {
    frame,
    controls,
    setSprites,
    dispose: () => {
      alive = false;
    },
  };
}

export { ROOM_H, ROOM_W };
