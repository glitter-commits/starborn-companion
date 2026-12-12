import anchorsJson from "./pilot/anchors.json";
import socketsJson from "./pilot/sockets.json";
import { PILOT_SIGNS, isHexColour, type PilotHeadPref, type PilotRoomPref, type PilotSign, type SculptedSign } from "./pilotPrefs";

/**
 * Painted Rooms for all twelve signs, with the Painterly Matte 3D Companion for Taurus and Pisces.
 * Pure data and maths, no DOM, no three.js, so the main bundle and the tests can both use it.
 * The numbers come from Kojima's packs (pilot/anchors.json and pilot/sockets.json, copied as delivered):
 * a shared 1024x768 painted room, four swappable Venus prop layers per sign, a 2.5D head sprite per sign, 2.5D body
 * poses, and the Draco .glb parts (one body, plus a head for Taurus and Pisces only) with their neck and charm sockets.
 * Signs without a .glb head show their 2.5D head sprite and never request a model.
 */

export { DEFAULT_PILOT_HEAD, DEFAULT_PILOT_ROOM, PILOT_HEADS, PILOT_ROOMS, PILOT_SIGNS, isHexColour } from "./pilotPrefs";
export type { PilotHeadPref, PilotRoomPref, PilotSign, SculptedSign } from "./pilotPrefs";

export const ROOM_W = anchorsJson.roomSize[0] as number;
export const ROOM_H = anchorsJson.roomSize[1] as number;

/** Sign index (0 Aries .. 11 Pisces) of each painted-room sign. */
export const PILOT_SIGN_INDEX = Object.fromEntries(PILOT_SIGNS.map((sign, index) => [sign, index])) as Record<PilotSign, number>;
/** Only these two signs have a sculpted 3D head (.glb). Every other sign shows its 2.5D painted head sprite. */
export const SCULPTED_SIGNS: readonly SculptedSign[] = ["taurus", "pisces"];
export const hasSculptedHead = (sign: PilotSign): sign is SculptedSign => (SCULPTED_SIGNS as readonly string[]).includes(sign);

/** The room a companion lives in (their Venus sign's, unless one is forced), or null for the classic renderer. */
export function pilotRoomFor(venusSign: number, pref: PilotRoomPref = "auto"): PilotSign | null {
  if (pref === "classic") return null;
  if (pref !== "auto") return pref;
  return PILOT_SIGNS[venusSign] ?? null;
}

/** Which head the companion wears: the room's own, unless one is forced. The head is 3D only for Taurus and Pisces. */
export function pilotHeadFor(room: PilotSign, pref: PilotHeadPref = "auto"): PilotSign {
  return pref === "auto" ? room : pref;
}

/* ---------- Wall paint ---------- */

export type WallPaint = { id: string; name: string; hex: string };
export const WALL_PAINTS: readonly WallPaint[] = [
  { id: "stone", name: "Warm Stone", hex: "#d9cbb8" },
  { id: "plum", name: "Twilight Plum", hex: "#8e73a8" },
  { id: "sage", name: "Sage Plaster", hex: "#9fb2a0" },
  { id: "rose", name: "Dusty Rose", hex: "#c79ca3" },
  { id: "slate", name: "Midnight Slate", hex: "#6d7a94" },
  { id: "terracotta", name: "Warm Terracotta", hex: "#c98d72" },
];
/** Each room's own paint when the player has not picked one (anchors.json wallTintSamples). */
export const DEFAULT_WALL_PAINT: Record<PilotSign, string> = anchorsJson.wallTintSamples;
/** The paint the walls wear: the player's pick, or the room's own colour. Always a lowercase #rrggbb. */
export function wallPaintFor(room: PilotSign, picked: string | null | undefined): string {
  return (isHexColour(picked) ? picked : DEFAULT_WALL_PAINT[room]).toLowerCase();
}

/* ---------- Painted room layers ---------- */

export const ART_BASE = "./art/pilot/";
export const PROP_SLOTS = ["back-left", "sofa-rug", "window-dressing", "front-table"] as const;
export type PropSlot = (typeof PROP_SLOTS)[number];

export type RoomLayers = { walls: string; floor: string; props: { slot: PropSlot; url: string }[] };

/** Image paths, back to front: walls (tinted), floor, then the four Venus prop layers. Shipped as lossless WebP. */
export function roomLayers(room: PilotSign, base: string = ART_BASE): RoomLayers {
  const webp = (png: string) => base + png.replace(/\.png$/, ".webp");
  const slots = anchorsJson.propSlots[room] as Record<PropSlot, string>;
  return {
    walls: base + "room-walls-neutral.webp",
    floor: base + "room-floor-rim.webp",
    props: PROP_SLOTS.map((slot) => ({ slot, url: webp(slots[slot]) })),
  };
}

/** Window opening in room pixels: x, y, width, height. The live sky shows through it. */
export const WINDOW_RECT = anchorsJson.windowRect as readonly number[];
/** Where the companion's feet touch the painted floor, in room pixels. */
export const COMPANION_ANCHOR = anchorsJson.companionRoomAnchor as { x: number; y: number };
export const COMPANION_SPRITE_SCALE = anchorsJson.companionRoomScale as number;

/** Room pixel to percent of the room box, for positioning layers that scale with it. */
export const pctX = (x: number): number => Math.round((x / ROOM_W) * 1e4) / 100;
export const pctY = (y: number): number => Math.round((y / ROOM_H) * 1e4) / 100;

/* ---------- 2.5D sprite companion (the flat fallback and the loading stand-in) ---------- */

export type SpritePose = "standing" | "busy" | "asleep" | "late";
export type SpriteBox = { url: string; x: number; y: number; w: number; h: number; rotate: number; originX: number; originY: number };
type PoseData = { file: string; size: number[]; footAnchor: number[]; headAnchor: number[]; charmAnchor: number[]; headScale: number; headRotationDeg: number };
type HeadData = { file: string; size: number[]; neckAnchor: number[] };

/** The charm is drawn live (the same silhouettes as the picker and the 3D view), so its box has no image url. */
export type CharmBox = Omit<SpriteBox, "url">;
export type SpriteLayout = { body: SpriteBox; head: SpriteBox; charm: CharmBox };

/**
 * The square the live charm icon is drawn in, in room pixels: the icon's viewBox spans 0.72 avatar units, and the 3D
 * charm is scaled by FIT (0.98 / 1.15) at PILOT_PX_PER_UNIT room pixels per unit, so the flat charm matches its size (59 px by that sum, trimmed to 48 to match what the 3D camera shows).
 */
export const CHARM_BOX_PX = 48;

/**
 * Where each sprite goes, in room pixels, following anchors.json: the head's neck anchor sits on the pose's head
 * anchor (scaled by headScale, turned by headRotationDeg about the neck), the live charm icon's centre sits on the charm
 * anchor, and the pose's foot anchor lands on the room's companion anchor after companionRoomScale.
 */
export function spriteLayout(pose: SpritePose, head: PilotSign, base: string = ART_BASE): SpriteLayout {
  const k = COMPANION_SPRITE_SCALE;
  const p = (anchorsJson.poses as Record<SpritePose, PoseData>)[pose];
  const h = (anchorsJson.heads as Record<PilotSign, HeadData>)[head];
  const url = (file: string) => base + file.replace(/\.png$/, ".webp");
  const bodyX = COMPANION_ANCHOR.x - p.footAnchor[0]! * k;
  const bodyY = COMPANION_ANCHOR.y - p.footAnchor[1]! * k;
  const hs = p.headScale;
  const headX = bodyX + (p.headAnchor[0]! - h.neckAnchor[0]! * hs) * k;
  const headY = bodyY + (p.headAnchor[1]! - h.neckAnchor[1]! * hs) * k;
  return {
    body: { url: url(p.file), x: bodyX, y: bodyY, w: p.size[0]! * k, h: p.size[1]! * k, rotate: 0, originX: 0, originY: 0 },
    head: { url: url(h.file), x: headX, y: headY, w: h.size[0]! * hs * k, h: h.size[1]! * hs * k, rotate: p.headRotationDeg, originX: h.neckAnchor[0]! * hs * k, originY: h.neckAnchor[1]! * hs * k },
    charm: { x: bodyX + p.charmAnchor[0]! * k - CHARM_BOX_PX / 2, y: bodyY + p.charmAnchor[1]! * k - CHARM_BOX_PX / 2, w: CHARM_BOX_PX, h: CHARM_BOX_PX, rotate: 0, originX: 0, originY: 0 },
  };
}


/* ---------- Painterly matte 3D companion ---------- */

export const MODEL_BASE = "./models/pilot/";
export const DRACO_PATH = "./draco/";
export const BODY_GLB = MODEL_BASE + "body-base-draco.glb";
export const HEAD_GLB: Record<SculptedSign, string> = {
  taurus: MODEL_BASE + "head-taurus-draco.glb",
  pisces: MODEL_BASE + "head-pisces-draco.glb",
};
/** Every .glb loaded for a given head: the body and that head for Taurus and Pisces, and nothing for the other ten signs. */
export function modelUrls(head: PilotSign): string[] {
  return hasSculptedHead(head) ? [BODY_GLB, HEAD_GLB[head]] : [];
}

type V3 = readonly [number, number, number];
/** Sockets in the shared rig space (glTF, Y up, front +Z). Head parts are authored at this origin and snap on without an offset. */
export const SOCKETS = {
  neck: socketsJson.neck_socket as unknown as V3,
  charm: socketsJson.charm_socket as unknown as V3,
};
/** Names of the nodes baked into body-base.glb for its own sun charm. The live Rising charm replaces them. */
export const BAKED_CHARM_PREFIX = "charm_";

/** The locked isometric camera (orthographic). Only the gentle zoom changes. */
export const PILOT_CAMERA = {
  yawDeg: socketsJson.camera.yaw_deg,
  pitchDeg: socketsJson.camera.pitch_deg,
  target: socketsJson.camera.target as unknown as V3,
  zoomMin: 1,
  zoomMax: 1.28,
};
/**
 * Screen pixels (in the 1024x768 room) per world unit. Sized so the sculpted companion stands about as tall as
 * the 2.5D sprite did. The manifest's own frustum belongs to Kojima's Blender framing, not this room.
 */
export const PILOT_PX_PER_UNIT = 96;

/** The Blender preview ran 35-40% hot on the face, so the room's lights run this much softer. */
/** Kojima's parity note: Three.js no longer multiplies punctual lights by pi, so the manifest intensities are scaled by pi (the 0.22 flat fill stays). */
export const LIGHT_SOFTEN = Math.PI;
export type PilotLight = { name: string; color: string; position: V3; intensity: number };
/**
 * The moon light stands behind the companion and grazes every silhouette edge. At the manifest's strength (1.8 x pi = 5.7) it
 * burns the cream face, ears, hair and horns to a pale halo along their edges, so it only gives a faint cool separation here.
 */
export const MOON_RIM_SOFTEN = 0.25;
export const PILOT_LIGHTS: readonly PilotLight[] = socketsJson.lights_threejs
  .filter((light) => light.type !== "HemisphereLight")
  .map((light) => ({ name: light.name, color: light.color as string, position: light.position as unknown as V3, intensity: Math.round(light.suggested_three_intensity! * LIGHT_SOFTEN * (light.name === "moon_rim" ? MOON_RIM_SOFTEN : 1) * 1000) / 1000 }));
const hemi = socketsJson.lights_threejs.find((light) => light.type === "HemisphereLight")!;
export const PILOT_AMBIENT = { sky: hemi.sky as string, ground: hemi.ground as string, intensity: Math.round(hemi.intensity! * LIGHT_SOFTEN * 1000) / 1000 };

/** Drag distance to turn: pixels to radians. Turning spins only the companion. */
export const SPIN_PER_PX = 0.011;
