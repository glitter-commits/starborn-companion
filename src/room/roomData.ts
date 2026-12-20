import { castChart, type NatalChart } from "../chart";
import type { PackMarsStep } from "../brief";
import { decorLine } from "../copy";
import { elementOf, signIndex, type ElementName } from "../format";
import { awayLineFor, presenceOfLine, statusEntryOfLine, type DayBand, type Presence } from "../status";
import type { Companion } from "../storage";
import { synastryTags } from "../synastry";
import { DEFAULT_SHADES, type AvatarShades, type BodyMode, type CharmPicks, type HeadMode } from "./avatarStore";
import { parseCharmKey, type AvatarLook } from "./bigThreeAvatar";
import { DEFAULT_BODY_SOURCE, DEFAULT_HEAD_SOURCE, type SignSource } from "./signSources";
import type { StarlingSources } from "./avatarStore";
import { pilotRoomFor } from "./pilot";
import type { PilotRoomPref, PilotSign } from "./pilotPrefs";
import { AWAY_LINE, BORN_IN, fillRoom, HELD_STANDING_LINES, PIN_ARIA, POSE_BUSY_EMPTY, POSE_LINES, POSTURE_LINES, ROOM_RIGHT_NOW } from "./roomCopy";

/** Colours are CSS variable names only (DESIGN.md: no new colours). */
export type ColorVar = "--fire" | "--earth" | "--air" | "--water" | "--gold" | "--ember" | "--friend-pin" | "--line" | "--panel" | "--field" | "--ink" | "--dim";
export type Shape = "box" | "cyl" | "sphere" | "cone" | "torus";
/** size: box [w,h,d]; cyl [radius,height]; sphere [radius]; cone [radius,height]; torus [radius,tube]. pos is the centre. */
export type Part = { shape: Shape; size: readonly number[]; pos: readonly [number, number, number]; color: ColorVar };
export type PropKind =
  | "lacquerCabinet" | "sharpChair" | "velvetSofa" | "breadOven" | "plants" | "books" | "chair"
  | "blanket" | "soupPot" | "picture" | "mirror" | "throne" | "jars" | "desk" | "candlesticks"
  | "flowers" | "candles" | "chest" | "maps" | "bootRack" | "clock" | "ledger" | "lampKit"
  | "oddWindow" | "tideGlass" | "gauze" | "stringLights";
export type Slot = "backLeft" | "backRight" | "side";
export type PlacedProp = { kind: PropKind; slot: Slot; parts: Part[] };

export const ELEMENT_VAR: Record<ElementName, ColorVar> = { fire: "--fire", earth: "--earth", air: "--air", water: "--water" };

/** Room is x -2..2, z -2..2, floor at y 0. Back wall at z -2, left wall at x -2. */
export const SLOT_POS: Record<Slot, readonly [number, number, number]> = {
  backLeft: [-1.25, 0, -1.55],
  backRight: [1.25, 0, -1.55],
  side: [-1.55, 0, 0.35],
};

const P = (shape: Shape, size: number[], pos: [number, number, number], color: ColorVar): Part => ({ shape, size, pos, color });

/** Parts in prop-local space (origin on the floor at the slot). */
const PROP_PARTS: Record<PropKind, Part[]> = {
  lacquerCabinet: [P("box", [0.9, 1.1, 0.45], [0, 0.55, 0], "--fire"), P("box", [0.92, 0.04, 0.47], [0, 1.12, 0], "--gold")],
  sharpChair: [P("box", [0.45, 0.06, 0.45], [0, 0.45, 0], "--gold"), P("box", [0.45, 0.6, 0.05], [0, 0.78, -0.2], "--fire"), P("cone", [0.05, 0.45], [0, 0.22, 0], "--gold")],
  velvetSofa: [P("box", [1.1, 0.35, 0.5], [0, 0.25, 0], "--ember"), P("box", [1.1, 0.4, 0.15], [0, 0.6, -0.2], "--ember")],
  breadOven: [P("box", [0.8, 0.8, 0.6], [0, 0.4, 0], "--line"), P("cyl", [0.22, 0.05], [0, 0.45, 0.31], "--ember"), P("cyl", [0.06, 0.5], [0.25, 1.05, -0.1], "--line")],
  plants: [P("cyl", [0.14, 0.25], [-0.2, 0.12, 0], "--line"), P("sphere", [0.22], [-0.2, 0.42, 0], "--earth"), P("cyl", [0.12, 0.2], [0.2, 0.1, 0.1], "--line"), P("cone", [0.16, 0.45], [0.2, 0.42, 0.1], "--earth")],
  books: [P("box", [0.35, 0.12, 0.25], [-0.1, 0.06, 0], "--fire"), P("box", [0.32, 0.12, 0.24], [-0.08, 0.18, 0], "--water"), P("box", [0.3, 0.12, 0.22], [-0.1, 0.3, 0], "--gold"), P("box", [0.3, 0.12, 0.22], [0.3, 0.06, 0.1], "--air")],
  chair: [P("box", [0.45, 0.06, 0.45], [0, 0.45, 0], "--line"), P("box", [0.45, 0.5, 0.05], [0, 0.72, -0.2], "--line"), P("cyl", [0.05, 0.45], [0, 0.22, 0], "--line")],
  blanket: [P("box", [1, 0.18, 0.7], [0, 0.09, 0], "--water"), P("box", [0.7, 0.1, 0.5], [0.1, 0.22, 0], "--air")],
  soupPot: [P("cyl", [0.22, 0.25], [0, 0.55, 0], "--line"), P("box", [0.6, 0.42, 0.45], [0, 0.21, 0], "--panel"), P("torus", [0.18, 0.02], [0, 0.72, 0], "--gold")],
  picture: [P("box", [0.7, 0.5, 0.04], [0, 1.6, 0.0], "--gold"), P("box", [0.6, 0.4, 0.05], [0, 1.6, 0.01], "--water")],
  mirror: [P("torus", [0.38, 0.05], [0, 1.4, 0], "--gold"), P("cyl", [0.33, 0.02], [0, 1.4, 0], "--air")],
  throne: [P("box", [0.7, 0.5, 0.6], [0, 0.25, 0], "--gold"), P("box", [0.7, 1.0, 0.12], [0, 0.85, -0.26], "--gold"), P("sphere", [0.08], [0, 1.4, -0.26], "--ember")],
  jars: [P("box", [0.9, 0.06, 0.35], [0, 0.9, 0], "--line"), P("cyl", [0.09, 0.22], [-0.3, 1.04, 0], "--earth"), P("cyl", [0.09, 0.22], [0, 1.04, 0], "--gold"), P("cyl", [0.09, 0.22], [0.3, 1.04, 0], "--water")],
  desk: [P("box", [1, 0.06, 0.55], [0, 0.75, 0], "--line"), P("box", [0.06, 0.72, 0.5], [-0.45, 0.36, 0], "--line"), P("box", [0.06, 0.72, 0.5], [0.45, 0.36, 0], "--line"), P("box", [0.3, 0.02, 0.22], [0.1, 0.79, 0], "--ink")],
  candlesticks: [P("cyl", [0.05, 0.4], [-0.25, 0.2, 0], "--gold"), P("cyl", [0.05, 0.4], [0.25, 0.2, 0], "--gold"), P("sphere", [0.05], [-0.25, 0.45, 0], "--ember"), P("sphere", [0.05], [0.25, 0.45, 0], "--ember")],
  flowers: [P("cyl", [0.1, 0.3], [0, 0.15, 0], "--water"), P("sphere", [0.09], [-0.08, 0.42, 0], "--fire"), P("sphere", [0.09], [0.08, 0.45, 0.02], "--ember"), P("sphere", [0.08], [0, 0.5, -0.06], "--gold")],
  candles: [P("cyl", [0.06, 0.3], [-0.15, 0.15, 0], "--dim"), P("cyl", [0.06, 0.4], [0.05, 0.2, 0.05], "--dim"), P("sphere", [0.045], [-0.15, 0.34, 0], "--ember"), P("sphere", [0.045], [0.05, 0.44, 0.05], "--ember")],
  chest: [P("box", [0.8, 0.45, 0.45], [0, 0.22, 0], "--line"), P("box", [0.82, 0.05, 0.47], [0, 0.46, 0], "--gold"), P("box", [0.1, 0.12, 0.02], [0, 0.32, 0.23], "--gold")],
  maps: [P("box", [0.9, 0.6, 0.03], [0, 1.5, 0], "--earth"), P("box", [0.5, 0.35, 0.035], [0.1, 1.45, 0.01], "--water")],
  bootRack: [P("box", [0.7, 0.06, 0.3], [0, 0.25, 0], "--line"), P("box", [0.14, 0.3, 0.25], [-0.15, 0.13, 0], "--earth"), P("box", [0.14, 0.3, 0.25], [0.15, 0.13, 0], "--earth")],
  clock: [P("box", [0.4, 1.6, 0.3], [0, 0.8, 0], "--line"), P("cyl", [0.15, 0.03], [0, 1.3, 0.16], "--gold")],
  ledger: [P("box", [0.5, 0.04, 0.35], [0, 0.82, 0], "--ink"), P("box", [0.6, 0.78, 0.4], [0, 0.39, 0], "--line")],
  lampKit: [P("cyl", [0.15, 0.04], [0, 0.02, 0], "--gold"), P("cyl", [0.025, 0.7], [0, 0.37, 0], "--gold"), P("cone", [0.2, 0.22], [0.08, 0.78, 0], "--air"), P("box", [0.18, 0.08, 0.12], [0.3, 0.04, 0.1], "--line")],
  oddWindow: [P("torus", [0.3, 0.04], [0, 1.6, 0], "--gold"), P("cyl", [0.27, 0.02], [0, 1.6, 0], "--air")],
  tideGlass: [P("cyl", [0.12, 0.5], [0, 0.25, 0], "--water"), P("sphere", [0.12], [0, 0.55, 0], "--air")],
  gauze: [P("box", [0.9, 1.6, 0.02], [0, 1.2, 0], "--air")],
  stringLights: [0, 1, 2, 3, 4].map((i) => P("sphere", [0.04], [-0.5 + i * 0.25, 2.1 - Math.abs(2 - i) * 0.05, 0], "--gold")),
};

/** Venus sign → prop kit, read straight from the decorLine home styles in src/copy.ts. */
export const PROP_KITS: readonly (readonly [PropKind, PropKind, PropKind])[] = [
  ["lacquerCabinet", "sharpChair", "candles"], // Red lacquer, one sharp chair
  ["breadOven", "velvetSofa", "plants"], // Velvet, a bread oven, and more plants than floor
  ["books", "chair", "chair"], // Books in speaking piles, two chairs mid-argument
  ["soupPot", "picture", "blanket"], // Soft blankets, a soup pot, a picture of everyone
  ["mirror", "throne", "flowers"], // A gold mirror and a throne
  ["jars", "desk", "plants"], // Labelled jars, dried herbs, a desk
  ["candlesticks", "flowers", "chair"], // Matched candlesticks and flowers
  ["candles", "chest", "picture"], // Black candles, a locked chest
  ["maps", "bootRack", "books"], // Maps, a muddy boot rack
  ["clock", "ledger", "chair"], // Dark wood, a loud clock, a ledger
  ["lampKit", "oddWindow", "desk"], // A half-built lamp and an odd window
  ["tideGlass", "gauze", "stringLights"], // Tide glass, gauze, lights left on
];

export function propParts(kind: PropKind): Part[] {
  return PROP_PARTS[kind].map((part) => ({ ...part, size: [...part.size], pos: [...part.pos] as [number, number, number] }));
}

export function propKit(venusLongitude: number): PlacedProp[] {
  const kit = PROP_KITS[signIndex(venusLongitude)] ?? PROP_KITS[0]!;
  const slots: Slot[] = ["backLeft", "backRight", "side"];
  return kit.map((kind, index) => ({ kind, slot: slots[index]!, parts: propParts(kind) }));
}

export type Pose = "asleep" | "late" | "standing" | "busy";
export type Posture = "bouncy" | "relaxed" | "folded" | "window";
export type HeldProp = "notebook" | "mug" | "lantern" | "star-phone" | null;
/** `held` is the prop in the avatar's hands. It comes from the status line, so a busy avatar may hold nothing. */
export type AvatarState = { pose: Pose; posture: Posture; idleSpeed: number; held: HeldProp };
const POSTURE_SPEED: Record<Posture, number> = { bouncy: 2.2, relaxed: 1, folded: 0.6, window: 0.8 };
export const MOOD_NOTES = ["", "Reset", "Easy in their skin", "A little prickly", "Wanting the room"] as const;

/**
 * Posture and idle speed from Daily.moodNote. Pose and held are fallbacks only: roomScene takes
 * them from the status line (status.ts) whenever the line is known. The fallback keeps the old
 * dayBand rule (night: air stays up late, otherwise asleep; afternoon: busy; else standing).
 */
export function avatarState(band: DayBand, statusElement: ElementName, moodNote: string): AvatarState {
  const pose: Pose = band === "night" ? (statusElement === "air" ? "late" : "asleep") : band === "afternoon" ? "busy" : "standing";
  const posture: Posture = moodNote === "Reset" ? "bouncy" : moodNote === "A little prickly" ? "folded" : moodNote === "Wanting the room" ? "window" : "relaxed";
  return { pose, posture, idleSpeed: pose === "asleep" ? 0.4 : POSTURE_SPEED[posture], held: pose === "busy" ? "notebook" : null };
}

export type RoomInput = {
  name: string;
  natal: NatalChart;
  band: DayBand;
  statusElement: ElementName;
  status: string;
  /** Optional: presence of the status line. When missing it is looked up from `status`. */
  presence?: Presence;
  moodNote: string;
  goal: string;
  goalStep: number;
  /**
   * The Mars-sign goal prop for this step (src/brief.ts packMarsStep), set only while the Mars goal is showing.
   * The room line then reads the prop's own roomCopy, so the room and the goal match. Background stays Sun/Rising.
   */
  goalProp?: Pick<PackMarsStep, "propId" | "propLabel" | "roomCopy" | "stageAsset"> | null;
  gossipToday: boolean;
  /** The player's chosen shade for each element (starborn.avatar.v1). Defaults when missing. */
  shades?: AvatarShades;
  /** The player's charm pick per Rising sign (starborn.avatar.v1). Missing means the Rising sign's own charm. */
  charms?: CharmPicks;
  /** Moon head: "crest" (default) or the literal zodiac "animal". */
  headMode?: HeadMode;
  /** Sun body: the sign's "outfit" (default) or the clean "minimal" Element Colour cloak. */
  bodyMode?: BodyMode;
  /** Which Big Three sign dresses the painted head (default "moon") and body (default "sun"). */
  headSource?: SignSource;
  bodySource?: SignSource;
  /** Per-Starling head and body sources, keyed by Starling id, for drawing other saved Starlings (Gallery). */
  starlingSources?: Record<string, StarlingSources>;
  /** Device-wide starting sources, used for a Starling with no pick of its own. */
  deviceSources?: StarlingSources;
  /** False when the birth time is not known, so there is no Rising to offer. Missing means known. */
  risingKnown?: boolean;
  /** False on production for normal players: a saved dev toggle (forced room) is ignored then. */
  pilotControls?: boolean;
  pilotRoom?: PilotRoomPref;
  /** Phase 6.4: the island being visited from the island map. Its painted room is shown instead of the Venus room. */
  islandRoom?: PilotSign;
};

/** Which bespoke layered Venus room the companion lives in. */
export type PilotScene = { room: PilotSign };

export type RoomScene = {
  sign: number;
  decor: string;
  props: PlacedProp[];
  body: ColorVar;
  accent: ColorVar;
  rug: ColorVar;
  /** Big Three look: Sun sign body, Moon sign head crest and scarf, Rising sign aura and charm, plus shades. */
  look: AvatarLook;
  avatar: AvatarState;
  /** From the status line (status.ts). "away" hides the avatar in both the 3D and flat views. */
  presence: Presence;
  avatarVisible: boolean;
  /** First room list line: "Right now: {status}." at home, "{name} is out on the reef." when away. */
  listLine: string;
  /** Second room list line (pose and posture). Empty when away, since the avatar is not in the room. */
  poseLine: string;
  band: DayBand;
  night: boolean;
  /** Goal prop: a planter that gains one plant per milestone (1..4). */
  goalPlants: number;
  letter: boolean;
  /** The bespoke layered Venus room (full-body sprites, no 3D companion). */
  pilot: PilotScene;
};

/** Room wording for the pose line, shared by the visible list and the aria label. */
export function poseLineFor(name: string, avatar: AvatarState): string {
  const held = avatar.held;
  const template = avatar.pose === "busy" && held !== "notebook"
    ? POSE_BUSY_EMPTY
    : avatar.pose === "standing" && held !== null && held !== "notebook"
      ? HELD_STANDING_LINES[held]
      : POSE_LINES[avatar.pose];
  return `${fillRoom(template, { name })} ${avatar.pose === "asleep" ? "" : POSTURE_LINES[avatar.posture]}`.trim();
}

export function roomScene(input: RoomInput): RoomScene {
  const venus = input.natal.planets.Venus.lon;
  const base = avatarState(input.band, input.statusElement, input.moodNote);
  // The status line decides the pose and what is held, the same way it decides home or away.
  const entry = statusEntryOfLine(input.status);
  const pose = entry ? entry.pose : base.pose;
  const avatar: AvatarState = {
    ...base,
    pose,
    held: entry ? entry.held : null,
    idleSpeed: pose === "asleep" ? 0.4 : POSTURE_SPEED[base.posture],
  };
  const presence: Presence = input.presence ?? presenceOfLine(input.status);
  const awayNow = presence === "away";
  const listLine = awayNow
    ? (input.status.trim() ? awayLineFor(input.status, input.name) : fillRoom(AWAY_LINE, { name: input.name, away: "out" }))
    : fillRoom(ROOM_RIGHT_NOW, { status: input.status });
  const poseLine = awayNow ? "" : poseLineFor(input.name, avatar);
  const rising = signIndex(input.natal.ascendant);
  const charm = parseCharmKey(input.charms?.[rising]);
  const devControls = input.pilotControls ?? true;
  const pilotRoom = input.islandRoom ?? pilotRoomFor(signIndex(venus), devControls ? input.pilotRoom ?? "auto" : "auto");
  return {
    pilot: { room: pilotRoom },
    presence,
    avatarVisible: !awayNow,
    listLine,
    poseLine,
    sign: signIndex(venus),
    decor: decorLine(venus),
    props: propKit(venus),
    body: ELEMENT_VAR[elementOf(input.natal.planets.Sun.lon)],
    accent: ELEMENT_VAR[elementOf(input.natal.planets.Moon.lon)],
    rug: ELEMENT_VAR[elementOf(input.natal.ascendant)],
    look: {
      sun: signIndex(input.natal.planets.Sun.lon),
      moon: signIndex(input.natal.planets.Moon.lon),
      rising: signIndex(input.natal.ascendant),
      shades: input.shades ?? { ...DEFAULT_SHADES },
      ...(charm ? { charm } : {}),
      headMode: input.headMode ?? "crest",
      bodyMode: input.bodyMode ?? "outfit",
      headSource: input.headSource ?? DEFAULT_HEAD_SOURCE,
      bodySource: input.bodySource ?? DEFAULT_BODY_SOURCE,
      risingKnown: input.risingKnown !== false && Number.isFinite(input.natal.ascendant),
    },
    avatar,
    band: input.band,
    night: input.band === "night" || input.band === "evening",
    goalPlants: Math.min(4, Math.max(1, Math.floor(input.goalStep) + 1)),
    letter: input.gossipToday,
  };
}

/* ---------- Shared Sky globe ---------- */

export type Vec3 = { x: number; y: number; z: number };

/** y is north. Longitude 0 faces +z (the camera at rest), east is +x. */
export function latLonToVector(lat: number, lon: number, radius = 1): Vec3 {
  const phi = (lat * Math.PI) / 180;
  const lambda = (lon * Math.PI) / 180;
  return { x: radius * Math.cos(phi) * Math.sin(lambda), y: radius * Math.sin(phi), z: radius * Math.cos(phi) * Math.cos(lambda) };
}

export function vectorToLatLon(v: Vec3): { lat: number; lon: number } {
  const r = Math.hypot(v.x, v.y, v.z) || 1;
  return { lat: (Math.asin(v.y / r) * 180) / Math.PI, lon: (Math.atan2(v.x, v.z) * 180) / Math.PI };
}

export type GlobePin = {
  id: string;
  name: string;
  place: string;
  lat: number;
  lon: number;
  position: Vec3;
  current: boolean;
  /** "Born in Melbourne, Australia". Always a birth place, never a live location (D5). */
  label: string;
  aria: string;
  /** Circle name when this is a friend's companion (Phase 4B). */
  friend?: string;
};

export function globePins(roster: readonly Companion[], currentId: string | null): GlobePin[] {
  const seen = new Map<string, number>();
  return roster.map((companion) => {
    const key = `${companion.place.lat.toFixed(2)}|${companion.place.lon.toFixed(2)}`;
    const twin = seen.get(key) ?? 0;
    seen.set(key, twin + 1);
    // Companions born in the same city sit on a tiny ring so every pin stays tappable.
    const angle = twin * 2.1;
    const lat = companion.place.lat + (twin ? Math.sin(angle) * 1.4 : 0);
    const lon = companion.place.lon + (twin ? Math.cos(angle) * 1.4 : 0);
    return {
      id: companion.id,
      name: companion.name,
      place: companion.place.label,
      lat,
      lon,
      position: latLonToVector(lat, lon, 1.02),
      current: companion.id === currentId,
      label: fillRoom(BORN_IN, { place: companion.place.label }),
      aria: fillRoom(PIN_ARIA, { name: companion.name, place: companion.place.label }),
    };
  });
}

/** Friends' companions as globe pins: rounded birth city only, nudged so they never hide a local pin. */
export function friendGlobePins(friends: readonly { cardId: string; name: string; label: string; lat: number; lon: number; circle: string }[]): GlobePin[] {
  return friends.map((friend, index) => {
    const angle = index * 2.4 + 1;
    const lat = Math.max(-89, Math.min(89, friend.lat + Math.sin(angle) * 0.8));
    const lon = friend.lon + Math.cos(angle) * 0.8;
    return {
      id: "friend-" + friend.cardId,
      name: friend.name,
      place: friend.label,
      lat,
      lon,
      position: latLonToVector(lat, lon, 1.02),
      current: false,
      label: fillRoom(BORN_IN, { place: friend.label }),
      aria: fillRoom(PIN_ARIA, { name: friend.name, place: friend.label }),
      friend: friend.circle,
    };
  });
}

export type GlobeArc = { from: string; to: string; tags: string[] };

export function globeArcs(roster: readonly Companion[]): GlobeArc[] {
  const charts = new Map<string, NatalChart>();
  for (const companion of roster) {
    try {
      charts.set(companion.id, castChart(new Date(companion.born), companion.place.lat, companion.place.lon));
    } catch {
      /* A broken save just gets no lines. */
    }
  }
  const arcs: GlobeArc[] = [];
  for (let i = 0; i < roster.length; i += 1) {
    for (let j = i + 1; j < roster.length; j += 1) {
      const a = charts.get(roster[i]!.id);
      const b = charts.get(roster[j]!.id);
      if (!a || !b) continue;
      const tags = synastryTags(a, b);
      if (tags.length > 0) arcs.push({ from: roster[i]!.id, to: roster[j]!.id, tags });
    }
  }
  return arcs;
}

const dot3 = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross3 = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
function unit3(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

/** A unit vector at right angles to `a`, picked deterministically. */
export function perpendicularTo(a: Vec3): Vec3 {
  const u = unit3(a);
  let c = cross3(u, { x: 0, y: 1, z: 0 });
  if (Math.hypot(c.x, c.y, c.z) < 1e-6) c = cross3(u, { x: 1, y: 0, z: 0 });
  return unit3(c);
}

/** Near-antipodal pins have no single great circle (sin omega is about 0): route through a fixed midpoint. */
export const ANTIPODAL_DOT = -0.9999;

function antipodalPoints(a: Vec3, b: Vec3, segments: number, lift: number): Vec3[] {
  const ua = unit3(a);
  const mid = perpendicularTo(ua);
  // The far end of a half-turn from `a` through `mid`. Use `b` itself unless it is (almost) exactly -a.
  const ub = unit3(b);
  const end = dot3(ua, ub) < -0.999999 ? { x: -ua.x, y: -ua.y, z: -ua.z } : ub;
  const points: Vec3[] = [];
  for (let s = 0; s <= segments; s += 1) {
    const t = s / segments;
    let v: Vec3;
    if (t <= 0.5) {
      const angle = t * Math.PI; // quarter turn at t = 0.5
      v = { x: Math.cos(angle) * ua.x + Math.sin(angle) * mid.x, y: Math.cos(angle) * ua.y + Math.sin(angle) * mid.y, z: Math.cos(angle) * ua.z + Math.sin(angle) * mid.z };
    } else {
      const angle = (t - 0.5) * Math.PI;
      v = { x: Math.cos(angle) * mid.x + Math.sin(angle) * end.x, y: Math.cos(angle) * mid.y + Math.sin(angle) * end.y, z: Math.cos(angle) * mid.z + Math.sin(angle) * end.z };
    }
    const n = unit3(v);
    const r = 1.02 + Math.sin(Math.PI * t) * lift;
    points.push({ x: n.x * r, y: n.y * r, z: n.z * r });
  }
  return points;
}

/** Great-circle points between two unit vectors, lifted off the surface in the middle. */
export function arcPoints(a: Vec3, b: Vec3, segments = 32, lift = 0.18): Vec3[] {
  const dot = Math.max(-1, Math.min(1, dot3(a, b)));
  const omega = Math.acos(dot);
  if (dot < ANTIPODAL_DOT) return antipodalPoints(a, b, segments, lift);
  const points: Vec3[] = [];
  for (let s = 0; s <= segments; s += 1) {
    const t = s / segments;
    let x: number, y: number, z: number;
    if (omega < 1e-6) {
      x = a.x; y = a.y; z = a.z;
    } else {
      const k1 = Math.sin((1 - t) * omega) / Math.sin(omega);
      const k2 = Math.sin(t * omega) / Math.sin(omega);
      x = k1 * a.x + k2 * b.x; y = k1 * a.y + k2 * b.y; z = k1 * a.z + k2 * b.z;
    }
    const len = Math.hypot(x, y, z) || 1;
    const r = 1.02 + Math.sin(Math.PI * t) * lift;
    points.push({ x: (x / len) * r, y: (y / len) * r, z: (z / len) * r });
  }
  return points;
}

/** Rotate a point so the globe faces (lat0, lon0): yaw by -lon0, then pitch by lat0. */
export function faceToward(v: Vec3, lat0: number, lon0: number): Vec3 {
  const l = (-lon0 * Math.PI) / 180;
  const x1 = v.x * Math.cos(l) + v.z * Math.sin(l);
  const z1 = -v.x * Math.sin(l) + v.z * Math.cos(l);
  const p = (lat0 * Math.PI) / 180;
  const y2 = v.y * Math.cos(p) - z1 * Math.sin(p);
  const z2 = v.y * Math.sin(p) + z1 * Math.cos(p);
  return { x: x1, y: y2, z: z2 };
}

export type RenderMode = "3d" | "2d";
export type FallbackReason = "none" | "no-webgl" | "chosen" | "lost";

export function chooseMode(opts: { webgl: boolean; flat: boolean; lost?: boolean; loadFailed?: boolean }): { mode: RenderMode; reason: FallbackReason } {
  if (opts.flat) return { mode: "2d", reason: "chosen" };
  if (opts.lost) return { mode: "2d", reason: "lost" };
  if (!opts.webgl || opts.loadFailed) return { mode: "2d", reason: "no-webgl" };
  return { mode: "3d", reason: "none" };
}
