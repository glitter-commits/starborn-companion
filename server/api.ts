/**
 * Starborn Phase 4A API (PHASE-4-SPEC.md section 4.4). All JSON, all under /api/v1/.
 * The server never receives or stores a birth date, birth time, born_utc, IP address
 * or request log. The one thing it keeps that a browser sends is the short device summary
 * (including the browser's user agent) in a bug report the player chose to send. Errors are { error: "code" } and never echo user input.
 */
import { SIGN_ONLY_FROM_VERSION, SIGN_ONLY_KEYS, signOfDegree, signStartDegree, type ChartPositions } from "../src/share/chartCard";
import { CIRCLE_NAME_MAX, checkSharedName } from "../src/share/names";
import { constantTimeEqual, isId, isToken, newId, newInviteCode, newToken, normaliseInviteCode, sha256Hex } from "./crypto";
import type { D1Database, Env } from "./env";
import { allowRequest, pepperConfigured, type Bucket } from "./rateLimit";
import { handleAdmin } from "./admin";
import { BUG_BODY_MAX_BYTES, BugReportFull, storeBugReport, validateBugReport } from "./bugReport";
import { RANT_BODY_MAX_BYTES, RantFull, storeRant, validateRant } from "./rant";
import { BACKUP_BODY_MAX_BYTES, BackupFull, loadBackup, storeBackup, validateBackupRestore, validateBackupSave } from "./backup";
import { deleteCardsWithHandover, planCreatorHandover } from "./handover";
import { onlyFields, validateCard } from "./validate";
import { synthesiseLine, validateVoiceRequest, voiceConfigured, VoiceError } from "./voice";

export const MAX_BODY_BYTES = 2048;
export const MAX_DELETE_ALL_BODY_BYTES = 8192;
export const MAX_DELETE_ALL_CARDS = 50;
export const MAX_CIRCLE_SIZE = 12;
export const PRODUCTION_ORIGIN = "https://starborn-companion.pages.dev";
const PREVIEW_ORIGIN = /^https:\/\/[a-z0-9-]+\.starborn-companion\.pages\.dev$/;
/**
 * The installed app (Capacitor) is a different origin from the live site.
 * Android serves it at https://localhost (capacitor.config.json: androidScheme + hostname).
 * capacitor://localhost is the iOS shell scheme, allowed so a later iOS shell can call the same API.
 * A port, or plain http://localhost, stays refused unless ALLOWED_ORIGINS names it.
 */
const APP_SHELL_ORIGINS = new Set(["https://localhost", "capacitor://localhost"]);

type CardRow = {
  id: string;
  owner_token_hash: string;
  name: string;
  chart_positions: string;
  chart_version: number;
  place_label: string;
  lat: number;
  lon: number;
  hatched_on: string;
};
type CircleRow = {
  id: string;
  name: string;
  creator_token_hash: string;
  creator_card_id: string | null;
};

class HttpError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

const BASE_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: BASE_HEADERS });
}

function noContent(): Response {
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

const fail = (status: number, code: string): never => {
  throw new HttpError(status, code);
};

/** True for the Capacitor shell and nothing else. The website does not need CORS. */
export function isAppShellOrigin(origin: string | null): origin is string {
  return origin !== null && APP_SHELL_ORIGINS.has(origin);
}

/** A missing Origin is allowed (same-origin GETs, curl, health checks). A present one must match. */
export function originAllowed(origin: string | null, env: Env): boolean {
  if (origin === null) return true;
  if (origin === PRODUCTION_ORIGIN) return true;
  if (isAppShellOrigin(origin)) return true;
  if (env.ALLOW_PREVIEW_ORIGINS !== "false" && PREVIEW_ORIGIN.test(origin)) return true;
  const extra = (env.ALLOWED_ORIGINS ?? "").split(",").map((value) => value.trim()).filter(Boolean);
  return extra.includes(origin);
}

const SHELL_CORS_HEADERS = "Content-Type, Authorization, X-Card-Id";
const SHELL_CORS_METHODS = "GET, POST, PUT, DELETE, OPTIONS";

/** Adds CORS for the installed app only. Website responses are left as they are. */
function withAppShellCors(request: Request, response: Response): Response {
  const origin = request.headers.get("Origin");
  if (!isAppShellOrigin(origin)) return response;
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Vary", "Origin");
  headers.set("Access-Control-Allow-Headers", SHELL_CORS_HEADERS);
  headers.set("Access-Control-Allow-Methods", SHELL_CORS_METHODS);
  headers.set("Access-Control-Max-Age", "86400");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  const declared = Number(request.headers.get("Content-Length") ?? "0");
  if (declared > maxBytes) fail(413, "too_large");
  const type = request.headers.get("Content-Type") ?? "";
  if (!/^application\/json\b/i.test(type)) fail(400, "invalid_json");
  const text = await request.text();
  if (new TextEncoder().encode(text).length > maxBytes) fail(413, "too_large");
  try {
    return JSON.parse(text);
  } catch {
    return fail(400, "invalid_json");
  }
}

function bearer(request: Request): string | null {
  const header = request.headers.get("Authorization") ?? "";
  const match = /^Bearer ([0-9a-f]{64})$/.exec(header);
  return match ? match[1] : null;
}

async function loadCard(db: D1Database, id: string): Promise<CardRow | null> {
  if (!isId(id)) return null;
  return db.prepare("SELECT * FROM shared_cards WHERE id = ?").bind(id).first<CardRow>();
}

async function loadCircle(db: D1Database, id: string): Promise<CircleRow | null> {
  if (!isId(id)) return null;
  return db.prepare("SELECT id, name, creator_token_hash, creator_card_id FROM circles WHERE id = ?").bind(id).first<CircleRow>();
}

async function tokenMatches(token: string | null, hash: string): Promise<boolean> {
  if (!token) return false;
  return constantTimeEqual(await sha256Hex(token), hash);
}

/** The card exists and the bearer is its owner token; otherwise 404 / 401. */
async function requireOwner(db: D1Database, request: Request, cardId: unknown): Promise<CardRow> {
  const card = typeof cardId === "string" ? await loadCard(db, cardId) : null;
  if (!card) return fail(404, "not_found");
  if (!(await tokenMatches(bearer(request), card.owner_token_hash))) fail(401, "bad_token");
  return card;
}

/** Creator token, or the owner token of the card holding the creator role (X-Card-Id). */
async function isCreator(db: D1Database, request: Request, circle: CircleRow): Promise<boolean> {
  const token = bearer(request);
  if (!token) return false;
  const hash = await sha256Hex(token);
  if (constantTimeEqual(hash, circle.creator_token_hash)) return true;
  const actingCard = request.headers.get("X-Card-Id");
  if (!actingCard || !circle.creator_card_id || actingCard !== circle.creator_card_id) return false;
  const card = await loadCard(db, actingCard);
  return Boolean(card && constantTimeEqual(hash, card.owner_token_hash));
}

async function isMember(db: D1Database, circleId: string, cardId: string): Promise<boolean> {
  const row = await db.prepare("SELECT 1 AS yes FROM circle_members WHERE circle_id = ? AND card_id = ?").bind(circleId, cardId).first();
  return row !== null;
}

/** Friends' view (section 1.2a): never a birth date, a birth time or a token hash, and never showcase or hidden_by_admin (friends don't need them). */
export function friendView(card: CardRow) {
  const chartPositions = JSON.parse(card.chart_positions) as ChartPositions;
  // v1 rows stored whole-degree Rising and Midheaven: serve them sign only.
  if (card.chart_version < SIGN_ONLY_FROM_VERSION) {
    for (const key of SIGN_ONLY_KEYS) if (typeof chartPositions[key] === "number") chartPositions[key] = signStartDegree(chartPositions[key]);
  }
  const signs: Record<string, string> = {};
  for (const [key, degree] of Object.entries(chartPositions)) signs[key] = signOfDegree(degree);
  return {
    cardId: card.id,
    name: card.name,
    signs,
    chartPositions,
    chartVersion: card.chart_version,
    birthPlace: { label: card.place_label, lat: card.lat, lon: card.lon },
    hatchedOn: card.hatched_on,
  };
}

function bucketFor(method: string, segments: string[]): Bucket {
  if (method === "GET") return "read";
  if (method === "POST" && segments.length === 1 && segments[0] === "voice") return "voice";
  if (method === "POST" && segments.length === 1 && segments[0] === "bug-report") return "report";
  if (method === "POST" && segments.length === 1 && segments[0] === "rant") return "rant";
  const path = segments.join("/");
  if (method === "POST" && path === "backup/restore") return "strict";
  if (method === "POST" && (path === "cards" || path === "circles" || path === "circles/join" || /^circles\/[^/]+\/rotate-code$/.test(path))) return "strict";
  return "write";
}

// ---------- handlers ----------

async function createCard(db: D1Database, request: Request, now: Date): Promise<Response> {
  const parsed = validateCard(await readJson(request, MAX_BODY_BYTES), now);
  if (!parsed.ok) return fail(400, parsed.error);
  const card = parsed.value;
  const id = newId();
  const ownerToken = newToken();
  const stamp = now.toISOString();
  await db
    .prepare(
      "INSERT INTO shared_cards (id, owner_token_hash, name, chart_positions, chart_version, place_label, lat, lon, hatched_on, created_at, updated_at, last_activity_at, showcase, showcase_at) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(id, await sha256Hex(ownerToken), card.name, JSON.stringify(card.chartPositions), card.chartVersion, card.placeLabel, card.lat, card.lon, card.hatchedOn, stamp, stamp, stamp,
      card.showcase ? 1 : 0, card.showcase ? stamp : null)
    .run();
  return json(201, { cardId: id, ownerToken });
}

async function updateCard(db: D1Database, request: Request, cardId: string, now: Date): Promise<Response> {
  await requireOwner(db, request, cardId);
  const parsed = validateCard(await readJson(request, MAX_BODY_BYTES), now);
  if (!parsed.ok) return fail(400, parsed.error);
  const card = parsed.value;
  const stamp = now.toISOString();
  await db
    .prepare(
      "UPDATE shared_cards SET name = ?, chart_positions = ?, chart_version = ?, place_label = ?, lat = ?, lon = ?, hatched_on = ?, updated_at = ?, last_activity_at = ? WHERE id = ?",
    )
    .bind(card.name, JSON.stringify(card.chartPositions), card.chartVersion, card.placeLabel, card.lat, card.lon, card.hatchedOn, stamp, stamp, cardId)
    .run();
  // Gallery tickbox: left as it is when the body has no showcase field (for example a chart_version refresh).
  // Ticked: showcase_at is set when it changes to 1 and kept while it stays 1. Unticked: 0 and null, so it leaves the gallery at once.
  if (card.showcase !== undefined) {
    const on = card.showcase ? 1 : 0;
    await db
      .prepare("UPDATE shared_cards SET showcase = ?, showcase_at = CASE WHEN ? = 0 THEN NULL WHEN showcase = 1 AND showcase_at IS NOT NULL THEN showcase_at ELSE ? END WHERE id = ?")
      .bind(on, on, stamp, cardId)
      .run();
  }
  return json(200, { cardId, chartVersion: card.chartVersion });
}

async function deleteCard(db: D1Database, request: Request, cardId: string): Promise<Response> {
  await requireOwner(db, request, cardId);
  // (a) single card delete: shared handover for every circle this card leads.
  await deleteCardsWithHandover(db, [cardId]);
  return noContent();
}

/** "Delete everything I've shared" (sections 4.4 and 5.1a). */
async function deleteAll(db: D1Database, request: Request, now: Date): Promise<Response> {
  const body = await readJson(request, MAX_DELETE_ALL_BODY_BYTES);
  if (!onlyFields(body, ["cards"]) || !Array.isArray(body.cards)) return fail(400, "invalid_fields");
  const entries = body.cards as unknown[];
  if (entries.length < 1 || entries.length > MAX_DELETE_ALL_CARDS) return fail(400, "invalid_fields");
  const ids = new Set<string>();
  for (const entry of entries) {
    if (!onlyFields(entry, ["cardId", "ownerToken"]) || !isId(entry.cardId) || !isToken(entry.ownerToken)) return fail(400, "invalid_fields");
    ids.add(entry.cardId);
  }
  // Check every token first: one wrong token deletes nothing. Cards already gone are skipped.
  const owned: string[] = [];
  for (const entry of entries as { cardId: string; ownerToken: string }[]) {
    const card = await loadCard(db, entry.cardId);
    if (!card) continue;
    if (!(await tokenMatches(entry.ownerToken, card.owner_token_hash))) return fail(401, "bad_token");
    if (!owned.includes(card.id)) owned.push(card.id);
  }
  // (d) delete-all: the same shared handover as every other path.
  let handedOver = 0;
  let circlesDeleted = 0;
  if (owned.length > 0) {
    const plan = await deleteCardsWithHandover(db, owned, now.toISOString());
    handedOver = plan.handedOver.length;
    circlesDeleted = plan.circlesDeleted.length;
  }
  return json(200, { cardsDeleted: owned.length, circlesHandedOver: handedOver, circlesDeleted });
}

async function createCircle(db: D1Database, request: Request, now: Date): Promise<Response> {
  const body = await readJson(request, MAX_BODY_BYTES);
  if (!onlyFields(body, ["name", "cardId"])) return fail(400, "invalid_fields");
  const name = checkSharedName(body.name, CIRCLE_NAME_MAX);
  if (!name.ok) return fail(400, name.reason === "blocked" ? "name_not_allowed" : "invalid_name");
  const card = await requireOwner(db, request, body.cardId);
  const circleId = newId();
  const inviteCode = newInviteCode();
  const creatorToken = newToken();
  const stamp = now.toISOString();
  await db.batch([
    db
      .prepare("INSERT INTO circles (id, name, invite_code_hash, creator_token_hash, creator_card_id, created_at, code_rotated_at, last_activity_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?)")
      .bind(circleId, name.name, await sha256Hex(inviteCode), await sha256Hex(creatorToken), card.id, stamp, stamp),
    db.prepare("INSERT INTO circle_members (circle_id, card_id, joined_at) VALUES (?, ?, ?)").bind(circleId, card.id, stamp),
    db.prepare("UPDATE shared_cards SET last_activity_at = ? WHERE id = ?").bind(stamp, card.id),
  ]);
  return json(201, { circleId, inviteCode, creatorToken });
}

async function joinCircle(db: D1Database, request: Request, now: Date): Promise<Response> {
  const body = await readJson(request, MAX_BODY_BYTES);
  if (!onlyFields(body, ["code", "cardId"])) return fail(400, "invalid_fields");
  const card = await requireOwner(db, request, body.cardId);
  const code = normaliseInviteCode(body.code);
  if (!code) return fail(404, "not_found");
  const circle = await db
    .prepare("SELECT id, name FROM circles WHERE invite_code_hash = ?")
    .bind(await sha256Hex(code))
    .first<{ id: string; name: string }>();
  if (!circle) return fail(404, "not_found");
  const stamp = now.toISOString();
  if (await isMember(db, circle.id, card.id)) return json(200, { circleId: circle.id, name: circle.name });
  const removed = await db.prepare("SELECT 1 AS yes FROM circle_removals WHERE circle_id = ? AND card_id = ?").bind(circle.id, card.id).first();
  if (removed) return fail(403, "removed");
  const count = await db.prepare("SELECT COUNT(*) AS n FROM circle_members WHERE circle_id = ?").bind(circle.id).first<{ n: number }>();
  if (Number(count?.n ?? 0) >= MAX_CIRCLE_SIZE) return fail(409, "circle_full");
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO circle_members (circle_id, card_id, joined_at) VALUES (?, ?, ?)").bind(circle.id, card.id, stamp),
    db.prepare("UPDATE circles SET last_activity_at = ? WHERE id = ?").bind(stamp, circle.id),
    db.prepare("UPDATE shared_cards SET last_activity_at = ? WHERE id = ?").bind(stamp, card.id),
  ]);
  return json(200, { circleId: circle.id, name: circle.name });
}

async function readCircle(db: D1Database, request: Request, circleId: string, now: Date): Promise<Response> {
  const caller = await requireOwner(db, request, request.headers.get("X-Card-Id"));
  const circle = await loadCircle(db, circleId);
  // Not a member looks the same as no circle, so ids cannot be probed.
  if (!circle || !(await isMember(db, circle.id, caller.id))) return fail(404, "not_found");
  const rows = await db
    .prepare(
      "SELECT c.* FROM circle_members m JOIN shared_cards c ON c.id = m.card_id WHERE m.circle_id = ? ORDER BY m.joined_at ASC, c.id ASC",
    )
    .bind(circle.id)
    .all<CardRow>();
  const stamp = now.toISOString();
  await db.batch([
    db.prepare("UPDATE circles SET last_activity_at = ? WHERE id = ?").bind(stamp, circle.id),
    db.prepare("UPDATE shared_cards SET last_activity_at = ? WHERE id = ?").bind(stamp, caller.id),
  ]);
  return json(200, {
    circle: { circleId: circle.id, name: circle.name, creatorCardId: circle.creator_card_id, size: rows.results.length, maxSize: MAX_CIRCLE_SIZE },
    cards: rows.results.map(friendView),
  });
}

async function removeMember(db: D1Database, request: Request, circleId: string, cardId: string, now: Date): Promise<Response> {
  const circle = await loadCircle(db, circleId);
  if (!circle || !isId(cardId)) return fail(404, "not_found");
  const target = await loadCard(db, cardId);
  const leaving = Boolean(target && (await tokenMatches(bearer(request), target.owner_token_hash)));
  if (!leaving && !(await isCreator(db, request, circle))) return fail(401, "bad_token");
  if (!target || !(await isMember(db, circle.id, cardId))) return fail(404, "not_found");
  const stamp = now.toISOString();
  // (b) the creator leaving their own circle: shared handover (or delete if nobody remains).
  const plan = leaving && circle.creator_card_id === cardId
    ? await planCreatorHandover(db, { leaving: { circleId: circle.id, cardId }, stamp })
    : { statements: [] };
  const statements = [
    ...plan.statements,
    db.prepare("DELETE FROM circle_members WHERE circle_id = ? AND card_id = ?").bind(circle.id, cardId),
    db.prepare("UPDATE circles SET last_activity_at = ? WHERE id = ?").bind(stamp, circle.id),
  ];
  if (!leaving) {
    statements.push(db.prepare("INSERT OR REPLACE INTO circle_removals (circle_id, card_id, removed_at) VALUES (?, ?, ?)").bind(circle.id, cardId, stamp));
  }
  await db.batch(statements);
  return noContent();
}

async function rotateCode(db: D1Database, request: Request, circleId: string, now: Date): Promise<Response> {
  const circle = await loadCircle(db, circleId);
  if (!circle) return fail(404, "not_found");
  if (!(await isCreator(db, request, circle))) return fail(401, "bad_token");
  const inviteCode = newInviteCode();
  const stamp = now.toISOString();
  await db.batch([
    db.prepare("UPDATE circles SET invite_code_hash = ?, code_rotated_at = ?, last_activity_at = ? WHERE id = ?").bind(await sha256Hex(inviteCode), stamp, stamp, circle.id),
    db.prepare("DELETE FROM circle_removals WHERE circle_id = ?").bind(circle.id),
  ]);
  return json(200, { inviteCode });
}

async function transferCreator(db: D1Database, request: Request, circleId: string, now: Date): Promise<Response> {
  const circle = await loadCircle(db, circleId);
  if (!circle) return fail(404, "not_found");
  if (!(await isCreator(db, request, circle))) return fail(401, "bad_token");
  const body = await readJson(request, MAX_BODY_BYTES);
  if (!onlyFields(body, ["cardId"]) || !isId(body.cardId)) return fail(400, "invalid_fields");
  if (!(await isMember(db, circle.id, body.cardId))) return fail(404, "not_member");
  const stamp = now.toISOString();
  // The old creator token is replaced by the hash of a token nobody holds.
  await db
    .prepare("UPDATE circles SET creator_card_id = ?, creator_token_hash = ?, last_activity_at = ? WHERE id = ?")
    .bind(body.cardId, await sha256Hex(newToken()), stamp, circle.id)
    .run();
  return json(200, { circleId: circle.id, creatorCardId: body.cardId });
}

async function deleteCircle(db: D1Database, request: Request, circleId: string): Promise<Response> {
  const circle = await loadCircle(db, circleId);
  if (!circle) return fail(404, "not_found");
  if (!(await isCreator(db, request, circle))) return fail(401, "bad_token");
  await db.batch([
    db.prepare("DELETE FROM circle_members WHERE circle_id = ?").bind(circle.id),
    db.prepare("DELETE FROM circle_removals WHERE circle_id = ?").bind(circle.id),
    db.prepare("DELETE FROM circles WHERE id = ?").bind(circle.id),
  ]);
  return noContent();
}

/** "Rant at Ruby": the message only. Browsers only. No name, no email, no IP stored. */
async function createRant(db: D1Database, request: Request, now: Date): Promise<Response> {
  if (request.headers.get("Origin") === null) return fail(403, "origin_not_allowed");
  const parsed = validateRant(await readJson(request, RANT_BODY_MAX_BYTES));
  if (!parsed.ok) return fail(400, parsed.error);
  try {
    return json(201, { id: await storeRant(db, parsed.value, now) });
  } catch (error) {
    if (error instanceof RantFull) return fail(503, "rants_full");
    throw error;
  }
}

/** "Save my Starling": store a backup the device already scrambled. Browsers only. */
async function saveBackupRoute(db: D1Database, request: Request, now: Date): Promise<Response> {
  if (request.headers.get("Origin") === null) return fail(403, "origin_not_allowed");
  const parsed = validateBackupSave(await readJson(request, BACKUP_BODY_MAX_BYTES));
  if (!parsed.ok) return fail(400, parsed.error);
  try {
    await storeBackup(db, parsed.value, now);
    return noContent();
  } catch (error) {
    if (error instanceof BackupFull) return fail(503, "backups_full");
    throw error;
  }
}

/** "Save my Starling": hand back the scrambled backup for an id. Only the device holding the code can open it. */
async function restoreBackupRoute(db: D1Database, request: Request, now: Date): Promise<Response> {
  if (request.headers.get("Origin") === null) return fail(403, "origin_not_allowed");
  const parsed = validateBackupRestore(await readJson(request, 256));
  if (!parsed.ok) return fail(400, parsed.error);
  const data = await loadBackup(db, parsed.value.id, now);
  return data === null ? fail(404, "not_found") : json(200, { data });
}

/** "Report a bug": what the player typed plus a short allow-list of device facts. Browsers only. */
async function createBugReport(db: D1Database, request: Request, now: Date): Promise<Response> {
  if (request.headers.get("Origin") === null) return fail(403, "origin_not_allowed");
  const parsed = validateBugReport(await readJson(request, BUG_BODY_MAX_BYTES));
  if (!parsed.ok) return fail(400, parsed.error);
  try {
    return json(201, { id: await storeBugReport(db, parsed.value, now) });
  } catch (error) {
    if (error instanceof BugReportFull) return fail(503, "reports_full");
    throw error;
  }
}

async function route(db: D1Database, request: Request, segments: string[], now: Date): Promise<Response> {
  const method = request.method.toUpperCase();
  const [a, b, c, d] = segments;
  const n = segments.length;
  if (a === "bug-report" && n === 1 && method === "POST") return createBugReport(db, request, now);
  if (a === "rant" && n === 1 && method === "POST") return createRant(db, request, now);
  if (a === "backup" && n === 1 && method === "POST") return saveBackupRoute(db, request, now);
  if (a === "backup" && n === 2 && b === "restore" && method === "POST") return restoreBackupRoute(db, request, now);
  if (a === "cards") {
    if (n === 1 && method === "POST") return createCard(db, request, now);
    if (n === 2 && b === "delete-all" && method === "POST") return deleteAll(db, request, now);
    if (n === 2 && method === "PUT") return updateCard(db, request, b, now);
    if (n === 2 && method === "DELETE") return deleteCard(db, request, b);
  }
  if (a === "circles") {
    if (n === 1 && method === "POST") return createCircle(db, request, now);
    if (n === 2 && b === "join" && method === "POST") return joinCircle(db, request, now);
    if (n === 2 && method === "DELETE") return deleteCircle(db, request, b);
    if (n === 3 && c === "cards" && method === "GET") return readCircle(db, request, b, now);
    if (n === 3 && c === "rotate-code" && method === "POST") return rotateCode(db, request, b, now);
    if (n === 3 && c === "transfer-creator" && method === "POST") return transferCreator(db, request, b, now);
    if (n === 4 && c === "members" && method === "DELETE") return removeMember(db, request, b, d, now);
  }
  return fail(404, "not_found");
}

/** Entry point for functions/api/v1/[[path]].ts. */
export async function handleApi(request: Request, env: Env, now: Date = new Date()): Promise<Response> {
  const finish = (response: Response): Response => withAppShellCors(request, response);
  try {
    // Admin routes (ADMIN-AND-GALLERY-SPEC.md section 3): before the player Origin check and the rate limiter.
    // Protected by Cloudflare Access, checked again in handleAdmin, which also requires same-origin for non-GET.
    // The installed app does not get CORS on admin.
    const adminPath = new URL(request.url).pathname;
    if (adminPath === "/api/v1/admin" || adminPath.startsWith("/api/v1/admin/")) {
      return await handleAdmin(request, env, adminPath.slice("/api/v1/admin".length).split("/").filter(Boolean), now);
    }
    if (request.method.toUpperCase() === "OPTIONS") {
      if (!isAppShellOrigin(request.headers.get("Origin"))) return finish(json(403, { error: "origin_not_allowed" }));
      return finish(new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } }));
    }
    if (!originAllowed(request.headers.get("Origin"), env)) return finish(fail(403, "origin_not_allowed"));
    const isVoice = new URL(request.url).pathname === "/api/v1/voice";
    if (isVoice) {
      // Paid text to speech: browsers only (a real Origin), POST only, and only when the Pages secret is set.
      if (request.method.toUpperCase() !== "POST") return finish(fail(404, "not_found"));
      if (request.headers.get("Origin") === null) return finish(fail(403, "origin_not_allowed"));
      if (!voiceConfigured(env)) return finish(fail(503, "voice_unavailable"));
    }
    const db = env.DB;
    if (!db) return finish(fail(503, "unavailable"));
    if (!pepperConfigured(env)) {
      console.error("Starborn API refused to run: RATE_LIMIT_PEPPER is missing or empty. Set it with: npx wrangler pages secret put RATE_LIMIT_PEPPER");
      return finish(fail(503, "rate_limit_pepper_missing"));
    }
    const url = new URL(request.url);
    const prefix = "/api/v1/";
    if (!url.pathname.startsWith(prefix)) return finish(fail(404, "not_found"));
    const segments = url.pathname.slice(prefix.length).split("/").filter(Boolean);
    const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
    if (!(await allowRequest(env, db, ip, bucketFor(request.method.toUpperCase(), segments), now))) return finish(fail(429, "rate_limited"));
    if (isVoice) {
      const parsed = validateVoiceRequest(await readJson(request, MAX_BODY_BYTES));
      if (!parsed.ok) return finish(fail(400, parsed.error));
      return finish(await synthesiseLine(parsed.value, env, { db, now }));
    }
    return finish(await route(db, request, segments, now));
  } catch (error) {
    if (error instanceof VoiceError) return finish(json(error.status, { error: error.code }));
    if (error instanceof HttpError) return finish(json(error.status, { error: error.code }));
    return finish(json(500, { error: "server_error" }));
  }
}
