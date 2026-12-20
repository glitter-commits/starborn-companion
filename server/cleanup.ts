/**
 * Scheduled cleanup (PHASE-4-SPEC.md section 5.6). Hard deletes only.
 * Cards and circles with no activity for 12 months are removed; memberships and
 * removals cascade. A circle whose creator card is removed passes to the
 * longest-standing remaining member through the shared handover (server/handover.ts),
 * and is deleted only if no members remain. No query binds more than 90 parameters
 * (D1 allows 100): card ids are only ever matched through subqueries or chunked lists. Stale rate-limit rows and salts are pruned too,
 * and admin_audit rows, bug reports and Rant at Ruby notes older than 12 months are deleted.
 */
import type { D1Database } from "./env";
import { planCreatorHandover } from "./handover";

export function twelveMonthsBefore(now: Date): string {
  const cutoff = new Date(now.getTime());
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1);
  return cutoff.toISOString();
}

export type CleanupResult = { cardsDeleted: number; circlesDeleted: number; circlesHandedOver: number };

export async function runCleanup(db: D1Database, now: Date): Promise<CleanupResult> {
  const cutoff = twelveMonthsBefore(now);
  const day = now.toISOString().slice(0, 10);
  const windowFloor = Math.floor(now.getTime() / 1000) - 120;
  const inactive = await db.prepare("SELECT id FROM shared_cards WHERE last_activity_at < ?").bind(cutoff).all<{ id: string }>();
  const inactiveIds = inactive.results.map((row) => row.id);

  // (c) 12-month cleanup: shared handover before the inactive cards go.
  const plan = await planCreatorHandover(db, { deletedCards: inactiveIds });
  if (plan.statements.length > 0) await db.batch(plan.statements);

  const results = await db.batch([
    db.prepare("DELETE FROM circle_members WHERE card_id IN (SELECT id FROM shared_cards WHERE last_activity_at < ?)").bind(cutoff),
    db.prepare("DELETE FROM circle_removals WHERE card_id IN (SELECT id FROM shared_cards WHERE last_activity_at < ?)").bind(cutoff),
    db.prepare("DELETE FROM shared_cards WHERE last_activity_at < ?").bind(cutoff),
    db.prepare("DELETE FROM circle_members WHERE circle_id IN (SELECT id FROM circles WHERE last_activity_at < ?)").bind(cutoff),
    db.prepare("DELETE FROM circle_removals WHERE circle_id IN (SELECT id FROM circles WHERE last_activity_at < ?)").bind(cutoff),
    db.prepare("DELETE FROM circles WHERE last_activity_at < ?").bind(cutoff),
    db.prepare("DELETE FROM rate_counters WHERE window_start < ?").bind(windowFloor),
    db.prepare("DELETE FROM rate_salts WHERE day < ?").bind(day),
    db.prepare("DELETE FROM admin_audit WHERE at < ?").bind(cutoff),
    db.prepare("DELETE FROM bug_reports WHERE created_at < ?").bind(cutoff),
    db.prepare("DELETE FROM rants WHERE created_at < ?").bind(cutoff),
    db.prepare("DELETE FROM backups WHERE used_at < ?").bind(cutoff),
  ]);
  return {
    cardsDeleted: inactiveIds.length,
    circlesDeleted: plan.circlesDeleted.length + Number(results[5].meta.changes ?? 0),
    circlesHandedOver: plan.handedOver.length,
  };
}
