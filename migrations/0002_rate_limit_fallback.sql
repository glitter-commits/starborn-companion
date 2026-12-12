-- Starborn Phase 4A: rate-limit fallback (PHASE-4-SPEC.md section 4.5).
-- Cloudflare's rate limiting binding is not offered to Pages Functions, so request counts
-- live here instead. Raw IP addresses are never stored: each key is
-- SHA-256(pepper | daily salt | IP), and the daily salt is random and deleted the next day,
-- so yesterday's keys can no longer be linked to an address. Rows hold no card data and
-- are pruned after two minutes.
CREATE TABLE rate_salts (
  day   TEXT PRIMARY KEY,   -- UTC day, YYYY-MM-DD
  salt  TEXT NOT NULL       -- random 256-bit hex, rotated daily
);

CREATE TABLE rate_counters (
  bucket        TEXT    NOT NULL,   -- strict | write | read
  key_hash      TEXT    NOT NULL,   -- salted SHA-256 of the IP, never the IP itself
  window_start  INTEGER NOT NULL,   -- unix seconds, start of the 60 s window
  count         INTEGER NOT NULL,
  PRIMARY KEY (bucket, key_hash, window_start)
);
CREATE INDEX idx_rate_counters_window ON rate_counters(window_start);
