-- Starborn Companion: bug reports from the "Report a bug" button (POST /api/v1/bug-report).
-- Holds only what the player typed plus basic device info (app version, screen, browser, screen size, theme).
-- No IP address, no card id, no birth data. Reports older than 12 months are deleted by the scheduled cleanup.
CREATE TABLE bug_reports (
  id         TEXT PRIMARY KEY,                 -- random 32 hex characters
  created_at TEXT NOT NULL,                    -- ISO time the server received it
  message    TEXT NOT NULL,                    -- "What happened?"
  steps      TEXT,                             -- "What were you doing?" (optional)
  context    TEXT NOT NULL,                    -- JSON: commit, page, screen, userAgent, viewport, screenSize, pixelRatio, theme, sentAt
  status     TEXT NOT NULL DEFAULT 'new'       -- 'new' until the team has looked
);
CREATE INDEX idx_bug_reports_created ON bug_reports(created_at);
