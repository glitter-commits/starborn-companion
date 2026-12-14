import type { ElementName } from "../format";
import type { KeyValueStore } from "../storage";
import { DEFAULT_PILOT_ROOM, PILOT_ROOMS, type PilotRoomPref } from "./pilotPrefs";
import { DEFAULT_BODY_SOURCE, DEFAULT_HEAD_SOURCE, isSignSource, type SignSource } from "./signSources";

/**
 * Which shade of each element the player likes for their companions' avatars (Phase 3B Big Three).
 * Its own key on purpose: `starborn.companions.v2`, `starborn.phone.v1` and `starborn.call.v1` are never
 * touched, and removing this key simply puts every element back on its default shade.
 * Tiny on purpose: it lives in the main bundle, the avatar geometry does not.
 */
export const AVATAR_KEY = "starborn.avatar.v1";

/** Fired on window when the player changes their appearance picks, so other views (the Your Starlings strip) can repaint. */
export const AVATAR_PREFS_EVENT = "starborn:avatar-prefs";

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
  /** Which Big Three sign dresses the head (default Moon) and the body (default Sun) in the painted room. */
  /**
   * Device-wide head and body sources. They are the starting value for every Starling that has no pick of its own,
   * so a pick saved before per-Starling picks existed still applies to all of them.
   */
  headSource: SignSource;
  bodySource: SignSource;
  /** Per-Starling head and body sources, keyed by the Starling's stable id. */
  sourcesByStarling: Record<string, StarlingSources>;
  /** Dev control: which Venus room to show. "auto" is the companion's own Venus sign. */
  pilotRoom: PilotRoomPref;
};


const CHARM_KEY = /^(\d|1[01])\.([012])$/;

export type StarlingSources = { headSource: SignSource; bodySource: SignSource };

/** The head and body sources one Starling wears: its own pick, else the device-wide starting value. */
export function sourcesForStarling(prefs: Pick<AvatarPrefs, "headSource" | "bodySource" | "sourcesByStarling">, id: string): StarlingSources {
  const own = Object.prototype.hasOwnProperty.call(prefs.sourcesByStarling ?? {}, id) ? prefs.sourcesByStarling[id] : undefined;
  return { headSource: own?.headSource ?? prefs.headSource, bodySource: own?.bodySource ?? prefs.bodySource };
}

export function emptyPrefs(): AvatarPrefs {
  return { shades: { ...DEFAULT_SHADES }, charms: {}, headMode: DEFAULT_HEAD_MODE, bodyMode: DEFAULT_BODY_MODE, headSource: DEFAULT_HEAD_SOURCE, bodySource: DEFAULT_BODY_SOURCE, sourcesByStarling: {}, pilotRoom: DEFAULT_PILOT_ROOM };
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
    const headSource = (parsed as { headSource?: unknown }).headSource;
    if (isSignSource(headSource)) prefs.headSource = headSource;
    const bodySource = (parsed as { bodySource?: unknown }).bodySource;
    if (isSignSource(bodySource)) prefs.bodySource = bodySource;
    const byStarling = (parsed as { sourcesByStarling?: unknown }).sourcesByStarling;
    if (byStarling && typeof byStarling === "object" && !Array.isArray(byStarling)) {
      for (const [id, value] of Object.entries(byStarling as Record<string, unknown>)) {
        if (!id || id === "__proto__" || !value || typeof value !== "object") continue;
        const head = (value as { headSource?: unknown }).headSource;
        const body = (value as { bodySource?: unknown }).bodySource;
        prefs.sourcesByStarling[id] = {
          headSource: isSignSource(head) ? head : prefs.headSource,
          bodySource: isSignSource(body) ? body : prefs.bodySource,
        };
      }
    }
    const room = (parsed as { pilotRoom?: unknown }).pilotRoom;
    if (PILOT_ROOMS.includes(room as PilotRoomPref)) prefs.pilotRoom = room as PilotRoomPref;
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
    if (isSignSource(prefs.headSource)) clean.headSource = prefs.headSource;
    if (isSignSource(prefs.bodySource)) clean.bodySource = prefs.bodySource;
    if (PILOT_ROOMS.includes(prefs.pilotRoom)) clean.pilotRoom = prefs.pilotRoom;
    for (const [id, value] of Object.entries(prefs.sourcesByStarling ?? {})) {
      if (!id || id === "__proto__" || !value) continue;
      clean.sourcesByStarling[id] = {
        headSource: isSignSource(value.headSource) ? value.headSource : clean.headSource,
        bodySource: isSignSource(value.bodySource) ? value.bodySource : clean.bodySource,
      };
    }
    // The pilot and sign-source keys are only written when they differ from the defaults, so an untouched save looks exactly as it did before.
    store.setItem(AVATAR_KEY, JSON.stringify({
      version: 1, shades: clean.shades, charms: clean.charms, headMode: clean.headMode, bodyMode: clean.bodyMode,
      ...(clean.headSource !== DEFAULT_HEAD_SOURCE ? { headSource: clean.headSource } : {}),
      ...(clean.bodySource !== DEFAULT_BODY_SOURCE ? { bodySource: clean.bodySource } : {}),
      ...(Object.keys(clean.sourcesByStarling).length > 0 ? { sourcesByStarling: clean.sourcesByStarling } : {}),
      ...(clean.pilotRoom !== DEFAULT_PILOT_ROOM ? { pilotRoom: clean.pilotRoom } : {}),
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
