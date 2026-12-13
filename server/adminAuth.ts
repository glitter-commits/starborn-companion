/**
 * Admin sign-in (ADMIN-AND-GALLERY-SPEC.md section 2). Cloudflare Access sits in front of /admin* and
 * /api/v1/admin*, and the server checks the Access token itself as well, so a mistake in the Access setup
 * can't open the admin API. No password lives in code. If ACCESS_TEAM_DOMAIN, ACCESS_AUD or ADMIN_EMAILS is
 * missing, adminEmail throws "admin_not_configured" and every admin route answers 503 (fail closed).
 */
import type { Env } from "./env";

type Jwk = JsonWebKey & { kid: string };
const CACHE_MS = 10 * 60_000;
/** A kid we have not seen may mean Access rotated its keys: refetch, but at most once a minute. */
const REFETCH_MS = 60_000;
let jwksCache: { team: string; keys: Jwk[]; at: number } | null = null;

/** Test hook: forget the cached Access signing keys so each test starts clean. */
export function resetAccessKeyCache(): void {
  jwksCache = null;
}

function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

/** Base64url JSON segment, or null when it is not valid base64url or not a JSON object. */
function decodeSegment<T>(segment: string): T | null {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) return null;
  try {
    const value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(b64urlToBytes(segment))) as unknown;
    return value && typeof value === "object" && !Array.isArray(value) ? (value as T) : null;
  } catch {
    return null;
  }
}

async function fetchKeys(team: string): Promise<Jwk[]> {
  const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error("access certs unavailable");
  const body = (await res.json()) as { keys?: Jwk[] };
  const keys = Array.isArray(body.keys) ? body.keys : [];
  jwksCache = { team, keys, at: Date.now() };
  return keys;
}

async function keyFor(team: string, kid: string): Promise<Jwk | null> {
  const fresh = jwksCache && jwksCache.team === team && Date.now() - jwksCache.at < CACHE_MS;
  const keys = fresh ? jwksCache!.keys : await fetchKeys(team);
  const found = keys.find((k) => k.kid === kid);
  if (found) return found;
  if (fresh && Date.now() - jwksCache!.at >= REFETCH_MS) return (await fetchKeys(team)).find((k) => k.kid === kid) ?? null;
  return null;
}

/** Returns the admin's email, or null if the request isn't a valid Access session for an allowed admin. */
export async function adminEmail(request: Request, env: Env, now = new Date()): Promise<string | null> {
  const team = env.ACCESS_TEAM_DOMAIN?.trim().replace(/^https:\/\//, "").replace(/\/+$/, "");
  const aud = env.ACCESS_AUD?.trim();
  const allowed = (env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!team || !aud || allowed.length === 0) throw new Error("admin_not_configured");

  const jwt = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!jwt) return null;
  const parts = jwt.split(".");
  if (parts.length !== 3) return null;
  const [h, p, sig] = parts as [string, string, string];
  if (!h || !p || !sig || !/^[A-Za-z0-9_-]+$/.test(sig)) return null;

  const header = decodeSegment<{ kid?: unknown; alg?: unknown }>(h);
  if (!header || header.alg !== "RS256" || typeof header.kid !== "string") return null;
  const jwk = await keyFor(team, header.kid);
  if (!jwk) return null;

  let ok = false;
  try {
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(sig), new TextEncoder().encode(`${h}.${p}`));
  } catch {
    return null;
  }
  if (!ok) return null;

  const claims = decodeSegment<{ aud?: unknown; exp?: unknown; iss?: unknown; email?: unknown }>(p);
  if (!claims) return null;
  const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!auds.includes(aud)) return null;
  if (typeof claims.exp !== "number" || claims.exp * 1000 <= now.getTime()) return null;
  if (claims.iss !== `https://${team}`) return null;
  const email = typeof claims.email === "string" ? claims.email.trim().toLowerCase() : "";
  return email && allowed.includes(email) ? email : null;
}
