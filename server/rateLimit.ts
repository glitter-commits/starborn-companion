/**
 * Per-IP rate limits (PHASE-4-SPEC.md section 4.5).
 *
 * 4A check: Cloudflare's rate limiting binding is a Workers binding and is not listed among
 * Pages Functions bindings, so Pages Functions use the D1 fallback below. If a
 * RATE_LIMIT_* binding is ever present, it is used instead (with the same hashed key).
 *
 * Raw IP addresses are never stored or kept in memory beyond the request: the key is
 * SHA-256(pepper | daily salt | IP). The salt is random, one per UTC day, and is deleted
 * after the day ends. Counter rows hold no card data and are pruned after two minutes.
 */
import { newToken, sha256Hex } from "./crypto";
import type { D1Database, Env, RateLimitBinding } from "./env";

export type Bucket = "strict" | "write" | "read" | "voice" | "report" | "rant";

/** Requests per 60-second window per IP. */
export const RATE_LIMITS: Record<Bucket, number> = { strict: 10, write: 30, read: 60, voice: 20, report: 5, rant: 5 };
export const WINDOW_SECONDS = 60;

export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** Today's random salt, created on first use; older salts are deleted. */
export async function dailySalt(db: D1Database, now: Date): Promise<string> {
  const day = utcDay(now);
  const existing = await db.prepare("SELECT salt FROM rate_salts WHERE day = ?").bind(day).first<{ salt: string }>();
  if (existing) return existing.salt;
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO rate_salts (day, salt) VALUES (?, ?)").bind(day, newToken()),
    db.prepare("DELETE FROM rate_salts WHERE day < ?").bind(day),
  ]);
  const created = await db.prepare("SELECT salt FROM rate_salts WHERE day = ?").bind(day).first<{ salt: string }>();
  return created?.salt ?? newToken();
}

/**
 * RATE_LIMIT_PEPPER is required: the daily salt lives in the same D1 database, so without a
 * secret kept outside D1 a same-day leak would let IPv4 addresses be brute-forced from hashes.
 */
export function pepperConfigured(env: Env): env is Env & { RATE_LIMIT_PEPPER: string } {
  return typeof env.RATE_LIMIT_PEPPER === "string" && env.RATE_LIMIT_PEPPER.trim().length > 0;
}

export async function hashedClientKey(ip: string, salt: string, pepper: string): Promise<string> {
  return sha256Hex(pepper + "|" + salt + "|" + ip);
}

function bindingFor(env: Env, bucket: Bucket): RateLimitBinding | undefined {
  if (bucket === "voice" || bucket === "report" || bucket === "rant") return undefined;
  if (bucket === "strict") return env.RATE_LIMIT_STRICT;
  if (bucket === "write") return env.RATE_LIMIT_WRITE;
  return env.RATE_LIMIT_READ;
}

/** True when the request may go ahead. */
export async function allowRequest(env: Env, db: D1Database, ip: string, bucket: Bucket, now: Date): Promise<boolean> {
  if (!pepperConfigured(env)) throw new Error("RATE_LIMIT_PEPPER is missing or empty; the rate limiter refuses to run without it.");
  const salt = await dailySalt(db, now);
  const key = await hashedClientKey(ip, salt, env.RATE_LIMIT_PEPPER);
  const binding = bindingFor(env, bucket);
  if (binding) return (await binding.limit({ key: bucket + ":" + key })).success;

  const nowSeconds = Math.floor(now.getTime() / 1000);
  const windowStart = nowSeconds - (nowSeconds % WINDOW_SECONDS);
  const [, counted] = await db.batch([
    db.prepare("DELETE FROM rate_counters WHERE window_start < ?").bind(windowStart - 2 * WINDOW_SECONDS),
    db
      .prepare(
        "INSERT INTO rate_counters (bucket, key_hash, window_start, count) VALUES (?, ?, ?, 1) " +
          "ON CONFLICT (bucket, key_hash, window_start) DO UPDATE SET count = count + 1 RETURNING count",
      )
      .bind(bucket, key, windowStart),
  ]);
  const count = Number((counted.results[0] as { count?: number } | undefined)?.count ?? 1);
  return count <= RATE_LIMITS[bucket];
}
