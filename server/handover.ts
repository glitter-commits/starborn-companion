/**
 * One shared creator handover for every way a creator can leave a circle
 * (PR #16 review): (a) single card delete, (b) the creator leaving their own circle,
 * (c) the 12-month cleanup, (d) POST /api/v1/cards/delete-all, and (e) an admin removing a card.
 *
 * When a circle's creator card is deleted or leaves, the creator role goes to the
 * longest-standing remaining member (earliest joined_at, then smallest card id) and the
 * old creator token is replaced by the hash of a token nobody holds. The new creator
 * acts with that card's own owner token plus X-Card-Id (see isCreator in api.ts).
 * A circle is deleted only when no members remain.
 */
import { newToken, sha256Hex } from "./crypto";
import type { D1Database, D1PreparedStatement } from "./env";

/** D1 allows at most 100 bound parameters per query. Every IN (...) list is chunked to stay well below it. */
export const MAX_BOUND_PARAMS = 90;

export function chunk<T>(items: readonly T[], size = MAX_BOUND_PARAMS): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export type Departing = {
  /** Cards being deleted entirely: they leave every circle they are in. */
  deletedCards?: string[];
  /** One card leaving one circle (creator leaving their own circle). */
  leaving?: { circleId: string; cardId: string };
  /** Stamp for last_activity_at on handed-over circles. */
  stamp?: string;
};

export type HandoverPlan = {
  /** Run these before the caller's own membership/card deletes. */
  statements: D1PreparedStatement[];
  handedOver: string[];
  circlesDeleted: string[];
};

export async function planCreatorHandover(db: D1Database, departing: Departing): Promise<HandoverPlan> {
  const gone = [...new Set(departing.deletedCards ?? [])];
  const goneSet = new Set(gone);

  // Circles affected: led by a deleted card, or the circle the leaver is leaving if they lead it.
  const affected = new Map<string, { creator: string | null }>();
  if (gone.length > 0) {
    for (const part of chunk(gone)) {
      const rows = await db
        .prepare("SELECT id, creator_card_id FROM circles WHERE creator_card_id IN (" + part.map(() => "?").join(", ") + ")")
        .bind(...part)
        .all<{ id: string; creator_card_id: string }>();
      for (const row of rows.results) affected.set(row.id, { creator: row.creator_card_id });
    }
    // Also any circle whose creator card no longer exists (left over from earlier versions).
    const dangling = await db
      .prepare("SELECT id FROM circles WHERE creator_card_id IS NOT NULL AND creator_card_id NOT IN (SELECT id FROM shared_cards)")
      .all<{ id: string }>();
    for (const row of dangling.results) if (!affected.has(row.id)) affected.set(row.id, { creator: null });
  }
  if (departing.leaving) {
    const row = await db
      .prepare("SELECT id, creator_card_id FROM circles WHERE id = ? AND creator_card_id = ?")
      .bind(departing.leaving.circleId, departing.leaving.cardId)
      .first<{ id: string; creator_card_id: string }>();
    if (row) affected.set(row.id, { creator: row.creator_card_id });
  }

  const statements: D1PreparedStatement[] = [];
  const handedOver: string[] = [];
  const circlesDeleted: string[] = [];
  // Members of every affected circle, longest-standing first, in a few chunked queries (not one per circle).
  const membersByCircle = new Map<string, string[]>();
  for (const part of chunk([...affected.keys()])) {
    const rows = await db
      .prepare("SELECT circle_id, card_id FROM circle_members WHERE circle_id IN (" + part.map(() => "?").join(", ") + ") ORDER BY joined_at ASC, card_id ASC")
      .bind(...part)
      .all<{ circle_id: string; card_id: string }>();
    for (const row of rows.results) {
      const list = membersByCircle.get(row.circle_id) ?? [];
      list.push(row.card_id);
      membersByCircle.set(row.circle_id, list);
    }
  }
  for (const circleId of [...affected.keys()].sort()) {
    const members = { results: (membersByCircle.get(circleId) ?? []).map((card_id) => ({ card_id })) };
    const leaver = departing.leaving && departing.leaving.circleId === circleId ? departing.leaving.cardId : null;
    const remaining = members.results.map((m) => m.card_id).filter((id) => !goneSet.has(id) && id !== leaver);
    if (remaining.length === 0) {
      circlesDeleted.push(circleId);
      statements.push(db.prepare("DELETE FROM circles WHERE id = ?").bind(circleId));
      continue;
    }
    handedOver.push(circleId);
    statements.push(
      db
        .prepare("UPDATE circles SET creator_card_id = ?, creator_token_hash = ?, last_activity_at = COALESCE(?, last_activity_at) WHERE id = ?")
        .bind(remaining[0], await sha256Hex(newToken()), departing.stamp ?? null, circleId),
    );
  }
  return { statements, handedOver, circlesDeleted };
}

/** Hard delete statements for one card: memberships and removals go with it. Creator roles are settled first by planCreatorHandover. */
export function deleteCardStatements(db: D1Database, cardId: string): D1PreparedStatement[] {
  return [
    db.prepare("DELETE FROM circle_members WHERE card_id = ?").bind(cardId),
    db.prepare("DELETE FROM circle_removals WHERE card_id = ?").bind(cardId),
    db.prepare("DELETE FROM shared_cards WHERE id = ?").bind(cardId),
  ];
}

/**
 * The one delete path for whole cards: shared creator handover for every circle they lead, then the hard
 * deletes, in one batch. Used by the owner's single-card delete, delete-all and the admin remove.
 */
export async function deleteCardsWithHandover(db: D1Database, cardIds: string[], stamp?: string): Promise<HandoverPlan> {
  const plan = await planCreatorHandover(db, { deletedCards: cardIds, stamp });
  await db.batch([...plan.statements, ...cardIds.flatMap((cardId) => deleteCardStatements(db, cardId))]);
  return plan;
}
