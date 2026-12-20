/**
 * Admin API (ADMIN-AND-GALLERY-SPEC.md section 3), under /api/v1/admin/. Protected by Cloudflare Access and
 * checked again here (server/adminAuth.ts); not counted against the player rate limits. Same origin only for
 * anything that changes data. Hide, unhide and delete always write an admin_audit row (who, what, when; no card
 * contents). List and gallery looks are logged on page open or tab switch, at most once per 10 minutes, and never for
 * the background poll.
 * The admin view never includes owner token hashes or lat/lon.
 */
import { adminEmail } from "./adminAuth";
import { validateBackupSave } from "./backup";
import { bugReportView, type BugReportRow } from "./bugReport";
import { twelveMonthsBefore } from "./cleanup";
import { isId } from "./crypto";
import type { D1Database, Env } from "./env";
import { deleteCardsWithHandover } from "./handover";

const SIGNS = ["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const sign = (deg: number) => SIGNS[Math.floor((((deg % 360) + 360) % 360) / 30)];

export type AdminRow = { id: string; name: string; chart_positions: string; place_label: string; hatched_on: string;
  created_at: string; showcase: number; showcase_at: string | null; hidden_by_admin: number; circles: number };

/** What the admin sees. Never owner token hashes, never lat/lon. */
export function adminView(r: AdminRow) {
  const c = JSON.parse(r.chart_positions) as { sun: number; moon: number; ascendant: number };
  return { id: r.id, name: r.name, sun: sign(c.sun), moon: sign(c.moon), rising: sign(c.ascendant),
    birthCity: r.place_label, hatchedOn: r.hatched_on, sharedAt: r.created_at,
    gallery: r.showcase === 1, galleryAt: r.showcase_at, hidden: r.hidden_by_admin === 1, circles: Number(r.circles) };
}

const SELECT = `SELECT c.id, c.name, c.chart_positions, c.place_label, c.hatched_on, c.created_at,
  c.showcase, c.showcase_at, c.hidden_by_admin,
  (SELECT COUNT(*) FROM circle_members m WHERE m.card_id = c.id) AS circles FROM shared_cards c`;

/** Whole-table counts for the admin header. Counts only, never names or places. */
const TOTALS = `SELECT COUNT(*) AS shared,
  COALESCE(SUM(CASE WHEN showcase = 1 AND hidden_by_admin = 0 THEN 1 ELSE 0 END), 0) AS gallery,
  COALESCE(SUM(CASE WHEN hidden_by_admin = 1 THEN 1 ELSE 0 END), 0) AS hidden FROM shared_cards`;

type TotalsRow = { shared: number; gallery: number; hidden: number };

async function totals(db: D1Database): Promise<{ shared: number; gallery: number; hidden: number }> {
  const row = await db.prepare(TOTALS).first<TotalsRow>();
  return { shared: Number(row?.shared ?? 0), gallery: Number(row?.gallery ?? 0), hidden: Number(row?.hidden ?? 0) };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "x-robots-tag": "noindex" },
  });

/** A page open or tab switch is logged at most once per admin and action in this window; background polls are never logged. */
export const LOOK_LOG_WINDOW_MS = 10 * 60_000;

/** Log a list or gallery look: skipped for the 30-second poll (?poll=1), and for repeat looks inside the window. Hide, unhide and delete always call audit directly. */
async function auditLook(db: D1Database, email: string, action: "list" | "gallery" | "bugs" | "backups", poll: boolean, now: Date) {
  if (poll) return;
  const since = new Date(now.getTime() - LOOK_LOG_WINDOW_MS).toISOString();
  const recent = await db.prepare("SELECT 1 AS yes FROM admin_audit WHERE admin_email = ? AND action = ? AND at > ? LIMIT 1").bind(email, action, since).first();
  if (!recent) await audit(db, email, action, null, now);
}

async function audit(db: D1Database, email: string, action: string, cardId: string | null, now: Date) {
  await db.prepare("INSERT INTO admin_audit (at, admin_email, action, card_id) VALUES (?, ?, ?, ?)")
    .bind(now.toISOString(), email, action, cardId).run();
}

/**
 * Admin removal of a card that breaks the rules: the same handover + delete path as the owner's single-card
 * delete (server/handover.ts), minus the owner-token check, so every circle keeps a creator.
 */
export async function adminDeleteCard(db: D1Database, id: string, now: Date): Promise<boolean> {
  if (!isId(id)) return false;
  const exists = await db.prepare("SELECT 1 AS yes FROM shared_cards WHERE id = ?").bind(id).first();
  if (!exists) return false;
  await deleteCardsWithHandover(db, [id], now.toISOString());
  return true;
}

/** A word-code backup id: 64 hex characters worked out from the player's code on a device (never the code itself). */
const BACKUP_ID = /^[0-9a-f]{64}$/;

/** The day a backup goes in the 12-month cleanup unless it is saved, restored or kept before then. */
export function backupRemovalDate(usedAt: string): string {
  const d = new Date(usedAt);
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.toISOString();
}

type BackupRow = { id: string; data: string; updated_at: string; used_at: string };

/**
 * What the admin page gets for one backup. data stays scrambled: only the admin page, holding the code the player gave,
 * can open it in the browser. Looking never counts as the player using it (used_at is untouched).
 */
export function adminBackupView(r: BackupRow) {
  return { id: r.id, savedAt: r.updated_at, usedAt: r.used_at, removeAfter: backupRemovalDate(r.used_at), bytes: r.data.length, data: r.data };
}

/** Counts only for the Starlings tab: how many backups exist, and how many were saved or opened in the last 30 days. */
async function backupTotals(db: D1Database, now: Date) {
  const month = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const soon = new Date(now.getTime() + 30 * 86_400_000);
  const row = await db.prepare(`SELECT COUNT(*) AS backups,
    COALESCE(SUM(CASE WHEN used_at >= ? THEN 1 ELSE 0 END), 0) AS active,
    COALESCE(SUM(CASE WHEN used_at < ? THEN 1 ELSE 0 END), 0) AS expiring FROM backups`)
    .bind(month, twelveMonthsBefore(soon)).first<{ backups: number; active: number; expiring: number }>();
  return { backups: Number(row?.backups ?? 0), active: Number(row?.active ?? 0), expiring: Number(row?.expiring ?? 0) };
}

/** Name search for the shared-card list: a plain "contains", case-insensitive, with % and _ taken literally. */
export function nameLike(q: string): string {
  return "%" + q.replace(/[\\%_]/g, (c) => "\\" + c) + "%";
}

/** Non-GET admin calls must come from a page on the same origin (the admin page itself). */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  if (origin === null || origin !== new URL(request.url).origin) return false;
  const site = request.headers.get("Sec-Fetch-Site");
  return site === null || site === "same-origin";
}

export async function handleAdmin(request: Request, env: Env, segments: string[], now = new Date()): Promise<Response> {
  let email: string | null;
  try { email = await adminEmail(request, env, now); } catch { return json({ error: "admin_not_configured" }, 503); }
  if (!email) return json({ error: "not_found" }, 404); // looks the same as a missing route

  const method = request.method.toUpperCase();
  if (method !== "GET" && !sameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const db = env.DB;
  if (!db) return json({ error: "unavailable" }, 503);

  try {
    const url = new URL(request.url);
    const limit = Math.min(Math.max(Math.floor(Number(url.searchParams.get("limit"))) || 50, 1), 100);
    const before = url.searchParams.get("before");
    const poll = url.searchParams.get("poll") === "1";
    const [a, id, verb, extra] = segments; // e.g. ["cards"], ["gallery"], ["cards", id, "hide"], ["bug-reports", id, "read"]
    if (extra !== undefined) return json({ error: "not_found" }, 404);

    if (method === "GET" && a === "cards" && !id) {
      const search = (url.searchParams.get("q") ?? "").trim().slice(0, 32);
      const where: string[] = [];
      const binds: unknown[] = [];
      if (search) { where.push("c.name LIKE ? ESCAPE '\\'"); binds.push(nameLike(search)); }
      if (before) { where.push("c.created_at < ?"); binds.push(before); }
      const q = `${SELECT}${where.length ? " WHERE " + where.join(" AND ") : ""} ORDER BY c.created_at DESC, c.id DESC LIMIT ?`;
      const rows = await db.prepare(q).bind(...binds, limit).all<AdminRow>();
      await auditLook(db, email, "list", poll, now);
      return json({ cards: rows.results.map(adminView), totals: await totals(db) });
    }
    if (method === "GET" && a === "gallery" && !id) {
      const where = `WHERE c.showcase = 1 AND c.hidden_by_admin = 0${before ? " AND c.showcase_at < ?" : ""}`;
      const q = `${SELECT} ${where} ORDER BY c.showcase_at DESC, c.id DESC LIMIT ?`;
      const rows = await (before ? db.prepare(q).bind(before, limit) : db.prepare(q).bind(limit)).all<AdminRow>();
      await auditLook(db, email, "gallery", poll, now);
      return json({ cards: rows.results.map(adminView), totals: await totals(db) });
    }
    if (method === "GET" && a === "bug-reports" && !id) {
      // ?filter=new lists only reports not yet marked as read. newCount is across every report, not just this page.
      const onlyNew = url.searchParams.get("filter") === "new";
      const where = [onlyNew ? "status = 'new'" : "", before ? "created_at < ?" : ""].filter(Boolean);
      const q = `SELECT id, created_at, message, steps, context, status, read_at FROM bug_reports${where.length ? " WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC, id DESC LIMIT ?`;
      const rows = await (before ? db.prepare(q).bind(before, limit) : db.prepare(q).bind(limit)).all<BugReportRow>();
      const count = await db.prepare("SELECT COUNT(*) AS n FROM bug_reports WHERE status = 'new'").first<{ n: number }>();
      await auditLook(db, email, "bugs", poll, now);
      return json({ reports: rows.results.map(bugReportView), newCount: Number(count?.n ?? 0) });
    }
    if (method === "POST" && a === "bug-reports" && id && verb === "read") {
      // Mark a report as read ({ read: true }) or back to new ({ read: false }). Same Access check and same-origin rule as above.
      if (!isId(id)) return json({ error: "not_found" }, 404);
      const body = (await request.json().catch(() => null)) as { read?: unknown } | null;
      if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some((k) => k !== "read") || typeof body.read !== "boolean") {
        return json({ error: "bad_request" }, 400);
      }
      const status = body.read ? "read" : "new";
      const readAt = body.read ? now.toISOString() : null;
      const r = await db.prepare("UPDATE bug_reports SET status = ?, read_at = ? WHERE id = ?").bind(status, readAt, id).run();
      if (!r.meta.changes) return json({ error: "not_found" }, 404);
      await audit(db, email, body.read ? "bug_read" : "bug_new", id, now);
      return json({ ok: true, status, readAt });
    }
    if (a === "backups") {
      if (method === "GET" && !id) {
        await auditLook(db, email, "backups", poll, now);
        return json({ totals: await backupTotals(db, now) });
      }
      if (!id || !BACKUP_ID.test(id)) return json({ error: "not_found" }, 404);
      if (method === "GET" && !verb) {
        const r = await db.prepare("SELECT id, data, updated_at, used_at FROM backups WHERE id = ?").bind(id).first<BackupRow>();
        await audit(db, email, "backup-look", id, now);
        return r ? json({ backup: adminBackupView(r) }) : json({ error: "not_found" }, 404);
      }
      if (method === "POST" && verb === "keep") {
        const r = await db.prepare("UPDATE backups SET used_at = ? WHERE id = ?").bind(now.toISOString(), id).run();
        if (!r.meta.changes) return json({ error: "not_found" }, 404);
        await audit(db, email, "backup-keep", id, now);
        return json({ ok: true, removeAfter: backupRemovalDate(now.toISOString()) });
      }
      if (method === "DELETE" && !verb) {
        const r = await db.prepare("DELETE FROM backups WHERE id = ?").bind(id).run();
        if (!r.meta.changes) return json({ error: "not_found" }, 404);
        await audit(db, email, "backup-delete", id, now);
        return json({ ok: true });
      }
      if (method === "PUT" && !verb) {
        // Undo a delete made from this page: put the same scrambled backup back. Never overwrites one that exists.
        const body = (await request.json().catch(() => null)) as { data?: unknown } | null;
        const checked = validateBackupSave(body && typeof body === "object" ? { id, data: body.data } : null);
        if (!checked.ok || Object.keys(body ?? {}).some((k) => k !== "data")) return json({ error: "bad_request" }, 400);
        const exists = await db.prepare("SELECT 1 AS yes FROM backups WHERE id = ?").bind(id).first();
        if (exists) return json({ error: "exists" }, 409);
        const stamp = now.toISOString();
        await db.prepare("INSERT INTO backups (id, data, updated_at, used_at) VALUES (?, ?, ?, ?)").bind(id, checked.value.data, stamp, stamp).run();
        await audit(db, email, "backup-undo", id, now);
        return json({ ok: true });
      }
      return json({ error: "not_found" }, 404);
    }
    if (method === "POST" && a === "cards" && id && verb === "hide") {
      if (!isId(id)) return json({ error: "not_found" }, 404);
      const body = (await request.json().catch(() => null)) as { hidden?: unknown } | null;
      if (!body || typeof body !== "object" || Object.keys(body).some((k) => k !== "hidden") || typeof body.hidden !== "boolean") {
        return json({ error: "bad_request" }, 400);
      }
      const r = await db.prepare("UPDATE shared_cards SET hidden_by_admin = ? WHERE id = ?").bind(body.hidden ? 1 : 0, id).run();
      if (!r.meta.changes) return json({ error: "not_found" }, 404);
      await audit(db, email, body.hidden ? "hide" : "unhide", id, now);
      return json({ ok: true });
    }
    if (method === "DELETE" && a === "cards" && id && !verb) {
      const deleted = await adminDeleteCard(db, id, now);
      if (!deleted) return json({ error: "not_found" }, 404);
      await audit(db, email, "delete", id, now);
      return json({ ok: true });
    }
    return json({ error: "not_found" }, 404);
  } catch {
    return json({ error: "server_error" }, 500);
  }
}
