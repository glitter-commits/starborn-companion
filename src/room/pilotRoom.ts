import {
  COMPANION_ANCHOR, ROOM_H, ROOM_W, WINDOW_RECT, pctX, pctY, roomLayers, spriteLayout, type CharmBox, type SpriteBox,
} from "./pilot";
import { charmIconSvg } from "./fallback2d";
import type { RoomScene } from "./roomData";
import { charmOf } from "./bigThreeAvatar";

/**
 * The Painted 2.5D Storybook Room, as stacked layers on one 1024x768 grid (all positions are percentages, so the
 * whole painting scales together). Back to front:
 *   sky (live stars, moon)  ->  walls (neutral plaster, tinted to the wall paint)  ->  floor and rim (never tinted)
 *   ->  the four Venus prop layers  ->  moonlight beam and dust  ->  companion (3D canvas, or 2.5D sprites).
 * DOM only, no three.js. The 3D companion canvas is added by roomView into `.pr-companion`.
 */

export type PaintedRoom = {
  frame: HTMLElement;
  /** Where the transparent WebGL canvas goes. */
  companion: HTMLElement;
  /** Tint the walls. Floor and props stay as painted. */
  setWallPaint(hex: string): void;
  /** Redraw the 2.5D sprites (pose, head, charm) from a scene. */
  setSprites(scene: RoomScene): void;
  /** The 3D companion is on screen, so the sprite stand-in steps aside (or comes back if it fails). */
  setSpritesVisible(visible: boolean): void;
  dispose(): void;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

function layerImage(url: string, className: string, slot?: string): HTMLImageElement {
  const img = el("img", className);
  img.src = url;
  img.alt = "";
  img.decoding = "async";
  img.draggable = false;
  img.setAttribute("aria-hidden", "true");
  if (slot) img.dataset.slot = slot;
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

function placeBox(img: HTMLElement, box: SpriteBox | CharmBox): void {
  img.style.left = pctX(box.x) + "%";
  img.style.top = pctY(box.y) + "%";
  img.style.width = pctX(box.w) + "%";
  img.style.height = pctY(box.h) + "%";
  if (box.rotate) {
    img.style.transformOrigin = `${Math.round((box.originX / box.w) * 1000) / 10}% ${Math.round((box.originY / box.h) * 1000) / 10}%`;
    img.style.transform = `rotate(${box.rotate}deg)`;
  }
}

export function paintedRoom(scene: RoomScene, wallHex: string): PaintedRoom {
  const room = scene.pilot.room ?? "taurus";
  const layers = roomLayers(room);
  const frame = el("div", "pr-frame");
  frame.dataset.room = room;
  const inner = el("div", "pr-inner");
  inner.style.transformOrigin = `${pctX(COMPANION_ANCHOR.x)}% ${pctY(COMPANION_ANCHOR.y - 120)}%`;

  // Layer 0: the night sky behind the room, with a moon in the arched window and a slow twinkle.
  const sky = el("div", "pr-sky");
  sky.setAttribute("aria-hidden", "true");
  for (const star of starField(70)) {
    const dot = el("i", "pr-star");
    dot.style.cssText = `left:${star.x}%;top:${star.y}%;width:${star.size}px;height:${star.size}px;animation-delay:${star.delay}s;animation-duration:${star.dur}s`;
    sky.append(dot);
  }
  const [wx, wy, ww, wh] = WINDOW_RECT as [number, number, number, number];
  const moon = el("div", "pr-moon");
  moon.style.left = pctX(wx + ww * 0.42) + "%";
  moon.style.top = pctY(wy + wh * 0.3) + "%";
  sky.append(moon);

  // Layer 1: neutral plaster walls, multiplied by the wall paint on a canvas so the window cutout stays clear.
  const walls = el("canvas", "pr-walls");
  walls.width = ROOM_W;
  walls.height = ROOM_H;
  walls.setAttribute("aria-hidden", "true");
  const wallImg = new Image();
  let paint = wallHex;
  const drawWalls = () => {
    if (!wallImg.complete || wallImg.naturalWidth === 0) return;
    const ctx = walls.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, ROOM_W, ROOM_H);
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(wallImg, 0, 0, ROOM_W, ROOM_H);
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = paint;
    ctx.fillRect(0, 0, ROOM_W, ROOM_H);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(wallImg, 0, 0, ROOM_W, ROOM_H);
    ctx.globalCompositeOperation = "source-over";
    walls.dataset.paint = paint;
  };
  wallImg.addEventListener("load", drawWalls);
  wallImg.src = layers.walls;
  walls.dataset.paint = paint;

  // Layers 2 and 3: the untinted floor and rim, then the Venus props.
  const floor = layerImage(layers.floor, "pr-layer pr-floor");
  const props = layers.props.map((prop) => layerImage(prop.url, "pr-layer pr-prop", prop.slot));

  // Moonlight through the window onto the floor, with a little dust drifting in it.
  const beam = el("div", "pr-beam");
  beam.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 9; i += 1) {
    const mote = el("i", "pr-mote");
    mote.style.cssText = `left:${12 + ((i * 37) % 70)}%;top:${20 + ((i * 53) % 65)}%;animation-delay:${(i * 0.9).toFixed(1)}s`;
    beam.append(mote);
  }

  // Companion: the 3D canvas goes in here; the sprites show until it is ready (or when 3D is off).
  const companion = el("div", "pr-companion");
  const sprites = el("div", "pr-sprites");
  sprites.setAttribute("role", "presentation");
  const ring = el("div", "pr-glow");
  for (let i = 0; i < 7; i += 1) {
    const mote = el("i", "pr-glow-mote");
    mote.style.cssText = "left:" + (12 + ((i * 31) % 76)) + "%;top:" + (-30 - ((i * 47) % 120)) + "%;animation-delay:" + (i * 1.3).toFixed(1) + "s;animation-duration:" + (6 + (i % 3) * 1.5).toFixed(1) + "s";
    ring.append(mote);
  }
  ring.style.left = pctX(COMPANION_ANCHOR.x) + "%";
  ring.style.top = pctY(COMPANION_ANCHOR.y - 4) + "%";
  sprites.append(ring);
  // The charm is drawn live from the player's chosen charm (the same parts as the 3D view), not a fixed sun picture.
  const charmSlot = el("div", "pr-sprite pr-sprite-charm");
  charmSlot.setAttribute("aria-hidden", "true");
  const spriteImgs = { body: layerImage("", "pr-sprite"), head: layerImage("", "pr-sprite") };
  sprites.append(spriteImgs.body, spriteImgs.head, charmSlot);
  companion.append(sprites);

  inner.append(sky, walls, floor, ...props, beam, companion);
  frame.append(inner);

  // The sprites show for the first frames, then step aside once the 3D companion has drawn.
  let standIn = true;
  let present = scene.avatarVisible;
  const setSprites = (next: RoomScene) => {
    present = next.avatarVisible;
    const pose = next.avatar.pose;
    const layout = spriteLayout(pose, next.pilot.head);
    for (const key of ["body", "head"] as const) {
      const img = spriteImgs[key];
      img.removeAttribute("style");
      img.src = layout[key].url;
      placeBox(img, layout[key]);
    }
    const chosen = charmOf(next.look);
    charmSlot.innerHTML = charmIconSvg(chosen, next.look);
    charmSlot.dataset.charm = chosen.sign + "." + chosen.variant;
    charmSlot.removeAttribute("style");
    placeBox(charmSlot, layout.charm);
    frame.dataset.pose = pose;
    sprites.dataset.pose = pose;
    sprites.hidden = !standIn || !present;
  };
  setSprites(scene);

  return {
    frame,
    companion,
    setWallPaint: (hex) => {
      paint = hex;
      drawWalls();
      walls.dataset.paint = hex;
    },
    setSprites,
    setSpritesVisible: (visible) => {
      standIn = visible;
      sprites.dataset.standIn = visible ? "true" : "false";
      sprites.hidden = !standIn || !present;
    },
    dispose: () => {
      wallImg.removeEventListener("load", drawWalls);
      wallImg.src = "";
    },
  };
}
