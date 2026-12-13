/**
 * Dev-only pilot controls (force any Venus room). Shown only with ?dev=1, or on a local or preview host.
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

/** Which companion a painted room shows: nothing when away, otherwise the full-body sprite for the current pose (no 3D companion). */
export type CompanionRoute = "sprite" | "hidden";
export function companionRoute(opts: { present: boolean }): CompanionRoute {
  return opts.present ? "sprite" : "hidden";
}
