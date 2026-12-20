/**
 * "Save my Starling" word-code backups. The body is { id, data } to save and { id } to restore.
 * id comes from the player's code on their device; data is already scrambled there. The server never sees the code.
 */
import type { D1Database } from "./env";
import { onlyFields, type Invalid, type Valid } from "./validate";

/** The scrambled backup, base64. The device refuses plain backups over 150 KB, which grow by about a third. */
export const BACKUP_DATA_MAX = 220_000;
export const BACKUP_BODY_MAX_BYTES = BACKUP_DATA_MAX + 256;
/** New backups per UTC day across everyone: a flood stops here instead of filling the database. Updates always go through. */
export const BACKUP_DAILY_NEW_CAP = 2000;

const ID = /^[0-9a-f]{64}$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

export type BackupSave = { id: string; data: string };

export function validateBackupSave(body: unknown): Valid<BackupSave> | Invalid {
  if (!onlyFields(body, ["id", "data"], ["id", "data"])) return { ok: false, error: "invalid_fields" };
  if (typeof body.id !== "string" || !ID.test(body.id)) return { ok: false, error: "invalid_id" };
  if (typeof body.data !== "string" || body.data.length < 40 || body.data.length > BACKUP_DATA_MAX || !BASE64.test(body.data)) return { ok: false, error: "invalid_data" };
  return { ok: true, value: { id: body.id, data: body.data } };
}

export function validateBackupRestore(body: unknown): Valid<{ id: string }> | Invalid {
  if (!onlyFields(body, ["id"], ["id"])) return { ok: false, error: "invalid_fields" };
  if (typeof body.id !== "string" || !ID.test(body.id)) return { ok: false, error: "invalid_id" };
  return { ok: true, value: { id: body.id } };
}

export class BackupFull extends Error {}

export async function storeBackup(db: D1Database, input: BackupSave, now: Date): Promise<void> {
  const stamp = now.toISOString();
  const existing = await db.prepare("SELECT id FROM backups WHERE id = ?").bind(input.id).first<{ id: string }>();
  if (!existing) {
    const day = stamp.slice(0, 10);
    const today = await db.prepare("SELECT COUNT(*) AS n FROM backups WHERE updated_at >= ?").bind(day).first<{ n: number }>();
    if (Number(today?.n ?? 0) >= BACKUP_DAILY_NEW_CAP) throw new BackupFull("full");
    await db.prepare("INSERT INTO backups (id, data, updated_at, used_at) VALUES (?, ?, ?, ?)").bind(input.id, input.data, stamp, stamp).run();
    return;
  }
  await db.prepare("UPDATE backups SET data = ?, updated_at = ?, used_at = ? WHERE id = ?").bind(input.data, stamp, stamp, input.id).run();
}

export async function loadBackup(db: D1Database, id: string, now: Date): Promise<string | null> {
  const row = await db.prepare("SELECT data FROM backups WHERE id = ?").bind(id).first<{ data: string }>();
  if (!row) return null;
  await db.prepare("UPDATE backups SET used_at = ? WHERE id = ?").bind(now.toISOString(), id).run();
  return row.data;
}
