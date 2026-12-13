-- Starborn: admin view of shared cards + opt-in gallery (ADMIN-AND-GALLERY-SPEC.md section 1).
-- Opt-in gallery and admin moderation. Still no birth date/time column (P6).
ALTER TABLE shared_cards ADD COLUMN showcase INTEGER NOT NULL DEFAULT 0;      -- 1 = owner ticked "Show in the Starborn gallery"
ALTER TABLE shared_cards ADD COLUMN showcase_at TEXT;                          -- when it was last ticked
ALTER TABLE shared_cards ADD COLUMN hidden_by_admin INTEGER NOT NULL DEFAULT 0; -- 1 = hidden from the gallery by the team
CREATE INDEX idx_shared_cards_created  ON shared_cards(created_at);
CREATE INDEX idx_shared_cards_showcase ON shared_cards(showcase, showcase_at);

-- Every admin action is logged (who, what, when). No card contents copied here.
CREATE TABLE admin_audit (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  at          TEXT NOT NULL,
  admin_email TEXT NOT NULL,
  action      TEXT NOT NULL,   -- 'list', 'gallery', 'hide', 'unhide', 'delete'
  card_id     TEXT             -- null for list views
);
CREATE INDEX idx_admin_audit_at ON admin_audit(at);
