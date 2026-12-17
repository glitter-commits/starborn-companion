/**
 * The website calls the friends API on its own host. The installed Android app is served from
 * https://localhost (see capacitor.config.json), so it has to name the live site.
 * Keep that origin in step with APP_SHELL_ORIGINS in server/api.ts.
 */
export const LIVE_API_ORIGIN = "https://starborn-companion.pages.dev";

type CapacitorGlobal = { isNativePlatform?: () => boolean };

function capacitorOf(scope: typeof globalThis): CapacitorGlobal | undefined {
  return (scope as { Capacitor?: CapacitorGlobal }).Capacitor;
}

/** True inside the Capacitor shell. False on the website, in tests, and during `npm run dev`. */
export function isNativeApp(scope: typeof globalThis = globalThis): boolean {
  const cap = capacitorOf(scope);
  try {
    return cap?.isNativePlatform?.() === true;
  } catch {
    return false;
  }
}

/** A same-origin path on the website, and an absolute live URL inside the installed app. */
export function apiUrl(path: string, scope: typeof globalThis = globalThis): string {
  if (!isNativeApp(scope) || !path.startsWith("/")) return path;
  return LIVE_API_ORIGIN + path;
}
