-- Starborn Companion: "Rant at Ruby" notes (POST /api/v1/rant).
-- The message only. No name, no email, no IP address, no birth data.
-- Notes older than 12 months are deleted by the scheduled cleanup.
CREATE TABLE rants (
  id         TEXT PRIMARY KEY,            -- random 32 hex characters
  created_at TEXT NOT NULL,               -- ISO time the server received it
  message    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'new'  -- 'new' until Ruby has read it
);
CREATE INDEX idx_rants_created ON rants(created_at);
