-- Starborn Companion: marking bug reports as read in the admin "Bug reports" tab.
-- Safe and additive: one nullable column on the existing table. Reports already stored keep their status ('new').
-- read_at is empty while a report is new, and holds the ISO time it was marked as read.
-- The status column (migration 0005) stays in step: 'new' or 'read'. Reports older than 12 months are still
-- deleted by the scheduled cleanup, read or not.
ALTER TABLE bug_reports ADD COLUMN read_at TEXT;
