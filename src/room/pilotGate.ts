/**
 * Dev-only pilot controls (Room, Sculpted head). Shown only with ?dev=1, or on a local or preview host.
 * Production players on starborn-companion.pages.dev see the clean picker and, in a painted room, the Wall Paint swatches.
 */
export function pilotControlsEnabled(search: string, hostname: string, isDevBuild = false): boolean {
  if (new URLSearchParams(search).get("dev") === "1") return true;
  if (isDevBuild) return true;
  const host = hostname.toLowerCase();
  if (host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1" || host.endsWith(".localhost")) return true;
  // Cloudflare Pages preview deployments look like <hash>.starborn-companion.pages.dev; the production host has no prefix.
  return /^[a-z0-9-]+\.starborn-companion\.pages\.dev$/.test(host);
}

export function pilotControlsHere(): boolean {
  try {
    return pilotControlsEnabled(window.location.search, window.location.hostname, Boolean(import.meta.env?.DEV));
  } catch {
    return false;
  }
}

/**
 * Which companion a painted room shows.
 *  - away: nothing
 *  - standing with WebGL: the live painterly matte 3D companion
 *  - asleep, late, busy, or no WebGL: the matching 2.5D painted sprite
 */
export type CompanionRoute = "3d" | "sprite" | "hidden";
export function companionRoute(pose: string, opts: { present: boolean; webgl: boolean }): CompanionRoute {
  if (!opts.present) return "hidden";
  return opts.webgl && pose === "standing" ? "3d" : "sprite";
}
