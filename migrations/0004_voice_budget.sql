-- Starborn Companion: character budget for Starling call voices (POST /api/v1/voice).
-- Every character sent to the text to speech service is counted here before the request is made,
-- so a daily and a monthly cap bound what the voice can cost. Repeat lines served from the edge
-- cache are never counted. One small row per UTC day; it holds no card data, no text and no address.
CREATE TABLE voice_budget (
  day    TEXT    PRIMARY KEY,   -- UTC day, YYYY-MM-DD
  month  TEXT    NOT NULL,      -- UTC month, YYYY-MM
  chars  INTEGER NOT NULL       -- characters reserved for xAI on that day
);
CREATE INDEX idx_voice_budget_month ON voice_budget(month);
