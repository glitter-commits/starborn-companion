-- Starborn Companion: "Save my Starling" word-code backups (POST /api/v1/backup, /api/v1/backup/restore).
-- The player's four-word code never reaches the server. id is worked out from the code on the device,
-- and data is already scrambled (AES-GCM) with a key from that same code, so the server cannot read it.
-- No name, no email, no IP address. Backups not saved or restored for 12 months are deleted by the scheduled cleanup.
CREATE TABLE backups (
  id         TEXT PRIMARY KEY,   -- 64 hex characters from the code (PBKDF2)
  data       TEXT NOT NULL,      -- base64 of IV + AES-GCM ciphertext
  updated_at TEXT NOT NULL,      -- ISO time it was last saved
  used_at    TEXT NOT NULL       -- ISO time it was last saved or restored
);
CREATE INDEX idx_backups_used ON backups(used_at);
