/**
 * Minimal Cloudflare D1 and Pages Functions types used by the Phase 4A server.
 * Kept local so the static site needs no new dependency.
 */

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: { changes?: number; [key: string]: unknown };
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>;
}

/** Cloudflare Workers rate limiting binding (Workers only today; used if ever bound). */
export interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  DB?: D1Database;
  /** Extra allowed Origins, comma separated (for example local wrangler dev). */
  ALLOWED_ORIGINS?: string;
  /** "false" refuses preview-deployment Origins. Default allows them. */
  ALLOW_PREVIEW_ORIGINS?: string;
  /** Optional secret mixed into the salted IP hash (set with wrangler secret). */
  RATE_LIMIT_PEPPER?: string;
  RATE_LIMIT_STRICT?: RateLimitBinding;
  RATE_LIMIT_WRITE?: RateLimitBinding;
  RATE_LIMIT_READ?: RateLimitBinding;
  /** Cloudflare Access team domain for the admin view, for example greenxglitter.cloudflareaccess.com. */
  ACCESS_TEAM_DOMAIN?: string;
  /** The Access application's AUD tag. */
  ACCESS_AUD?: string;
  /** Comma-separated emails allowed into the admin view. */
  ADMIN_EMAILS?: string;
  /** xAI API key for Starling call voices. A Pages secret only: never in wrangler.toml, never sent to the browser. */
  XAI_API_KEY?: string;
  /** Optional plain variables: the most characters Starling voices may use per UTC day and per UTC month. See server/voiceBudget.ts. */
  VOICE_DAILY_CHARS?: string;
  VOICE_MONTHLY_CHARS?: string;
}
