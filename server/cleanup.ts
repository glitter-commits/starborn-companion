/**
 * Scheduled cleanup (PHASE-4-SPEC.md section 5.6). Hard deletes only.
 * Cards and circles with no activity for 12 months are removed; memberships and
 * removals cascade. Stale rate-limit rows and salts are pruned too.
 */
import type { D1Database } from "./env";

export function twelveMonthsBefore(now: Date): string {
  const cutoff = new Date(now.getTime());
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1);
  return cutoff.toISOString();
}

export type CleanupResult = { cardsDeleted: number; circlesDeleted: number };

export async function runCleanup(db: D1Database, now: Date): Promise<CleanupResult> {
  const cutoff = twelveMonthsBefore(now);
  const day = now.toISOString().slice(0, 10);
  const windowFloor = Math.floor(now.getTime() / 1000) - 120;
  const results = await db.batch([
    db.prepare("DELETE FROM circle_members WHERE card_id IN (SELECT id FROM shared_cards WHERE last_activity_at < ?)").bind(cutoff),
    db.prepare("DELETE FROM circle_removals WHERE card_id IN (SELECT id FROM shared_cards WHERE last_activity_at < ?)").bind(cutoff),
    db.prepare("DELETE FROM shared_cards WHERE last_activity_at < ?").bind(cutoff),
    db.prepare("DELETE FROM circle_members WHERE circle_id IN (SELECT id FROM circles WHERE last_activity_at < ?)").bind(cutoff),
    db.prepare("DELETE FROM circle_removals WHERE circle_id IN (SELECT id FROM circles WHERE last_activity_at < ?)").bind(cutoff),
    db.prepare("DELETE FROM circles WHERE last_activity_at < ?").bind(cutoff),
    db.prepare("UPDATE circles SET creator_card_id = NULL WHERE creator_card_id IS NOT NULL AND creator_card_id NOT IN (SELECT id FROM shared_cards)"),
    db.prepare("DELETE FROM rate_counters WHERE window_start < ?").bind(windowFloor),
    db.prepare("DELETE FROM rate_salts WHERE day < ?").bind(day),
  ]);
  return { cardsDeleted: Number(results[2].meta.changes ?? 0), circlesDeleted: Number(results[5].meta.changes ?? 0) };
}
