import type { ElementName } from "../format";
import type { KeyValueStore } from "../storage";
import { DEFAULT_PILOT_HEAD, DEFAULT_PILOT_ROOM, PILOT_HEADS, PILOT_ROOMS, isHexColour, type PilotHeadPref, type PilotRoomPref } from "./pilotPrefs";

/**
 * Which shade of each element the player likes for their companions' avatars (Phase 3B Big Three).
 * Its own key on purpose: `starborn.companions.v2`, `starborn.phone.v1` and `starborn.call.v1` are never
 * touched, and removing this key simply puts every element back on its default shade.
 * Tiny on purpose: it lives in the main bundle, the avatar geometry does not.
 */
export const AVATAR_KEY = "starborn.avatar.v1";

export type ShadeIndex = 0 | 1 | 2;
export type AvatarShades = Record<ElementName, ShadeIndex>;

export const DEFAULT_SHADES: Readonly<AvatarShades> = Object.freeze({ fire: 0, earth: 0, air: 0, water: 0 });

const ELEMENT_KEYS: readonly ElementName[] = ["fire", "earth", "air", "water"];

function isShade(value: unknown): value is ShadeIndex {
  return value === 0 || value === 1 || value === 2;
}

/**
 * The charm a player picked for companions with a given Rising sign (0 Aries .. 11 Pisces). The value is
 * "sign.variant", for example "7.1" (Scorpio's crystal shard); any of the 36 charms may be picked.
 * A Rising sign with no entry wears its own default charm.
 */
export type CharmPicks = Partial<Record<number, string>>;

export type HeadMode = "crest" | "animal";
export type BodyMode = "outfit" | "minimal";
export const DEFAULT_HEAD_MODE: HeadMode = "crest";
export const DEFAULT_BODY_MODE: BodyMode = "outfit";

/** Moon head: crest or literal animal. Sun body: the sign's outfit or a clean Element Colour cloak. */
export type AvatarPrefs = {
  shades: AvatarShades;
  charms: CharmPicks;
  headMode: HeadMode;
  bodyMode: BodyMode;
  /** Painted-room pilot: the wall paint as #rrggbb, or null for the room's own colour. */
  wallPaint: string | null;
  /** Painted-room pilot: which room to show. "auto" picks the painted room for Venus in Taurus or Pisces. */
  pilotRoom: PilotRoomPref;
  /** Painted-room pilot: which sculpted head to put on the companion. "auto" matches the room. */
  pilotHead: PilotHeadPref;
};


const CHARM_KEY = /^(\d|1[01])\.([012])$/;

export function emptyPrefs(): AvatarPrefs {
  return { shades: { ...DEFAULT_SHADES }, charms: {}, headMode: DEFAULT_HEAD_MODE, bodyMode: DEFAULT_BODY_MODE, wallPaint: null, pilotRoom: DEFAULT_PILOT_ROOM, pilotHead: DEFAULT_PILOT_HEAD };
}

/** A missing, broken or unknown save gives the defaults. Individual bad entries fall back one by one. */
export function loadAvatarPrefs(store: KeyValueStore): AvatarPrefs {
  const prefs = emptyPrefs();
  try {
    const raw = store.getItem(AVATAR_KEY);
    if (!raw) return prefs;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || (parsed as { version?: unknown }).version !== 1) return prefs;
    const saved = (parsed as { shades?: unknown }).shades;
    if (saved && typeof saved === "object") {
      for (const element of ELEMENT_KEYS) {
        const value = (saved as Record<string, unknown>)[element];
        if (isShade(value)) prefs.shades[element] = value;
      }
    }
    const charms = (parsed as { charms?: unknown }).charms;
    if (charms && typeof charms === "object" && !Array.isArray(charms)) {
      for (let rising = 0; rising < 12; rising += 1) {
        const value = (charms as Record<string, unknown>)[String(rising)];
        if (typeof value === "string" && CHARM_KEY.test(value)) prefs.charms[rising] = value;
      }
    }
    const head = (parsed as { headMode?: unknown }).headMode;
    if (head === "crest" || head === "animal") prefs.headMode = head;
    const body = (parsed as { bodyMode?: unknown }).bodyMode;
    if (body === "outfit" || body === "minimal") prefs.bodyMode = body;
    const paint = (parsed as { wallPaint?: unknown }).wallPaint;
    if (isHexColour(paint)) prefs.wallPaint = paint.toLowerCase();
    const room = (parsed as { pilotRoom?: unknown }).pilotRoom;
    if (PILOT_ROOMS.includes(room as PilotRoomPref)) prefs.pilotRoom = room as PilotRoomPref;
    const pilotHead = (parsed as { pilotHead?: unknown }).pilotHead;
    if (PILOT_HEADS.includes(pilotHead as PilotHeadPref)) prefs.pilotHead = pilotHead as PilotHeadPref;
  } catch {
    /* A broken save just means the defaults. */
  }
  return prefs;
}

export function saveAvatarPrefs(store: KeyValueStore, prefs: AvatarPrefs): boolean {
  try {
    const clean = emptyPrefs();
    for (const element of ELEMENT_KEYS) if (isShade(prefs.shades[element])) clean.shades[element] = prefs.shades[element];
    for (let rising = 0; rising < 12; rising += 1) {
      const value = prefs.charms[rising];
      if (typeof value === "string" && CHARM_KEY.test(value)) clean.charms[rising] = value;
    }
    if (prefs.headMode === "crest" || prefs.headMode === "animal") clean.headMode = prefs.headMode;
    if (prefs.bodyMode === "outfit" || prefs.bodyMode === "minimal") clean.bodyMode = prefs.bodyMode;
    if (isHexColour(prefs.wallPaint)) clean.wallPaint = prefs.wallPaint.toLowerCase();
    if (PILOT_ROOMS.includes(prefs.pilotRoom)) clean.pilotRoom = prefs.pilotRoom;
    if (PILOT_HEADS.includes(prefs.pilotHead)) clean.pilotHead = prefs.pilotHead;
    // The pilot keys are only written when they differ from the defaults, so an untouched save looks exactly as it did before the pilot.
    store.setItem(AVATAR_KEY, JSON.stringify({
      version: 1, shades: clean.shades, charms: clean.charms, headMode: clean.headMode, bodyMode: clean.bodyMode,
      ...(clean.wallPaint ? { wallPaint: clean.wallPaint } : {}),
      ...(clean.pilotRoom !== DEFAULT_PILOT_ROOM ? { pilotRoom: clean.pilotRoom } : {}),
      ...(clean.pilotHead !== DEFAULT_PILOT_HEAD ? { pilotHead: clean.pilotHead } : {}),
    }));
    return true;
  } catch {
    return false;
  }
}

/** Shades only. Keeps any saved charm picks as they are. */
export function loadAvatarShades(store: KeyValueStore): AvatarShades {
  return loadAvatarPrefs(store).shades;
}

export function saveAvatarShades(store: KeyValueStore, shades: AvatarShades): boolean {
  return saveAvatarPrefs(store, { ...loadAvatarPrefs(store), shades });
}

/** The device's own storage, or null when the browser blocks it (private mode and so on). */
export function deviceStore(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
