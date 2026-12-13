import { PILOT_SIGNS, ROOM_H, ROOM_W, pctX, pctY, roomAnchors, roomLayers, spriteBox, type SpritePose } from "./pilot";
import { charmIconSvg } from "./fallback2d";
import type { RoomScene } from "./roomData";
import { charmOf } from "./bigThreeAvatar";
import { dressedSprite } from "./spriteArt";

/**
 * The bespoke layered Venus room, on one 1024x768 grid (all positions are percentages, so the whole painting scales together).
 * Back to front:
 *   live sky (stars, moon; shows through the window cut out of room-back)  ->  room-back.webp
 *   ->  soft contact shadow + gold foot hoop + full-body companion sprite (feet on the room's foot point, at its height)
 *   ->  front-props.webp (the companion can stand partly behind it)  ->  effects.
 * DOM and Canvas 2D only, no three.js. Only this room's two layers and the companion's current pose are fetched.
 */

export type PaintedRoom = {
  frame: HTMLElement;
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

/** The live charm floats beside the companion's shoulder, about this many room pixels across. */
export const CHARM_BOX_PX = 44;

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
  companion.append(shadow, ring, sprite, charmSlot);

  inner.append(sky, back, companion, front);
  frame.append(inner);

  let alive = true;
  let wanted = "";
  const setSprites = (next: RoomScene) => {
    const pose: SpritePose = next.avatar.pose;
    const { moon: moonSign, sun } = next.look;
    frame.dataset.pose = pose;
    companion.dataset.pose = pose;
    companion.hidden = !next.avatarVisible;
    const chosen = charmOf(next.look);
    charmSlot.innerHTML = charmIconSvg(chosen, next.look);
    charmSlot.dataset.charm = chosen.sign + "." + chosen.variant;
    if (!next.avatarVisible) return;
    const box = spriteBox(pose, PILOT_SIGNS[moonSign]!, room);
    place(charmSlot, box.x + box.w * 0.86, box.y + box.h * 0.36, CHARM_BOX_PX, CHARM_BOX_PX);
    const key = moonSign + "_" + pose + "_" + sun;
    if (key === wanted) return;
    wanted = key;
    sprite.dataset.ready = "false";
    dressedSprite(moonSign, pose, sun)
      .then((canvas) => {
        if (!alive || wanted !== key) return;
        sprite.width = canvas.width;
        sprite.height = canvas.height;
        sprite.getContext("2d")?.drawImage(canvas, 0, 0);
        place(sprite, box.x, box.y, box.w, box.h);
        sprite.dataset.sprite = key;
        sprite.dataset.ready = "true";
      })
      .catch(() => {
        if (alive && wanted === key) sprite.dataset.ready = "failed";
      });
  };
  setSprites(scene);

  return {
    frame,
    setSprites,
    dispose: () => {
      alive = false;
    },
  };
}

export { ROOM_H, ROOM_W };
