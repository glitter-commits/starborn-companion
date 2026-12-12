-- Starborn Phase 4A: shared chart cards and private circles (PHASE-4-SPEC.md section 4.2).
-- D1 enforces foreign keys by default; this pragma states it plainly for local SQLite too.
PRAGMA foreign_keys = ON;

CREATE TABLE circles (
  id                 TEXT PRIMARY KEY,            -- random 128-bit id, hex
  name               TEXT NOT NULL,               -- circle name, 1..40 chars, trimmed single line, word-filtered
  invite_code_hash   TEXT NOT NULL UNIQUE,        -- SHA-256 of the invite code
  creator_token_hash TEXT NOT NULL,               -- SHA-256 of the creator token
  creator_card_id    TEXT,                        -- member card that holds the creator role (for transfer)
  created_at         TEXT NOT NULL,
  code_rotated_at    TEXT,
  last_activity_at   TEXT NOT NULL                -- updated on any circle write or member read; 12-month cleanup
);

-- No birth date, birth time, born_utc, UTC offset or time zone column exists (P6, locked).
CREATE TABLE shared_cards (
  id               TEXT PRIMARY KEY,              -- random 128-bit id, hex
  owner_token_hash TEXT NOT NULL,                 -- SHA-256 of the owner token
  name             TEXT NOT NULL,                 -- 1..32 chars, trimmed single line, word-filtered
  chart_positions  TEXT NOT NULL,                 -- JSON: whole-degree sun, moon, mercury, venus, mars,
                                                  -- jupiter, saturn, ascendant, midheaven (integers 0..359)
  chart_version    INTEGER NOT NULL DEFAULT 1,    -- raised when later placements are added
  place_label      TEXT NOT NULL,                 -- city-level label, 1..60 chars
  lat              REAL NOT NULL,                 -- max 1 decimal place
  lon              REAL NOT NULL,                 -- max 1 decimal place
  hatched_on       TEXT NOT NULL,                 -- YYYY-MM-DD (app hatch date, not a birthday)
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  last_activity_at TEXT NOT NULL                  -- 12-month inactivity removal (P4)
);
CREATE INDEX idx_shared_cards_activity ON shared_cards(last_activity_at);

CREATE TABLE circle_members (
  circle_id  TEXT NOT NULL REFERENCES circles(id)      ON DELETE CASCADE,
  card_id    TEXT NOT NULL REFERENCES shared_cards(id) ON DELETE CASCADE,
  joined_at  TEXT NOT NULL,
  PRIMARY KEY (circle_id, card_id)
);
CREATE INDEX idx_circle_members_card ON circle_members(card_id);

-- Creator removals: stops a removed card rejoining with a code it already knows,
-- until the creator rotates the code or lifts the removal.
CREATE TABLE circle_removals (
  circle_id   TEXT NOT NULL REFERENCES circles(id)      ON DELETE CASCADE,
  card_id     TEXT NOT NULL REFERENCES shared_cards(id) ON DELETE CASCADE,
  removed_at  TEXT NOT NULL,
  PRIMARY KEY (circle_id, card_id)
);
CREATE INDEX idx_circles_activity ON circles(last_activity_at);
