/**
 * The "Glow and richer colours" switch for the 3D walks (20/12/2026). Kept free of three.js so the phone's
 * Settings screen can show it without pulling the 3D chunk into the main bundle.
 * Unset means automatic: on for most phones, off for low-end ones (4 cores or fewer, or 3 GB of memory or less).
 */
export const WALK_GLOW_KEY = "starborn.walkGlow.v1";

export function lowEndDevice(cores?: number, memory?: number): boolean {
  const c = cores ?? (typeof navigator === "undefined" ? 8 : navigator.hardwareConcurrency || 4);
  const m = memory ?? (typeof navigator === "undefined" ? undefined : (navigator as { deviceMemory?: number }).deviceMemory);
  return c <= 4 || (m !== undefined && m <= 3);
}

function store(): Storage | undefined {
  try { return typeof localStorage === "undefined" ? undefined : localStorage; } catch { return undefined; }
}

export function walkGlowOn(cores?: number, memory?: number): boolean {
  const saved = store()?.getItem(WALK_GLOW_KEY);
  if (saved === "on") return true;
  if (saved === "off") return false;
  return !lowEndDevice(cores, memory);
}

export function setWalkGlow(on: boolean): void {
  try { store()?.setItem(WALK_GLOW_KEY, on ? "on" : "off"); } catch { /* private mode: keep the default */ }
}
