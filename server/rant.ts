/**
 * "Rant at Ruby" (POST /api/v1/rant). The body is { message } and nothing else, so a name, an email,
 * a birth date or a diary line cannot ride along. The server adds a time and a random id and keeps no IP address.
 */
import { RANT_MESSAGE_MAX } from "../src/rantCopy";
import { codePointLength } from "../src/share/names";
import { newId } from "./crypto";
import type { D1Database } from "./env";
import { onlyFields, type Invalid, type Valid } from "./validate";
import { cleanText } from "./bugReport";

export { RANT_MESSAGE_MAX };
/** Four bytes a character at worst. */
export const RANT_BODY_MAX_BYTES = 8192;
/** Notes kept per UTC day across everyone: a flood stops here instead of filling the database. */
export const RANT_DAILY_CAP = 200;

export type RantInput = { message: string };

export function validateRant(body: unknown): Valid<RantInput> | Invalid {
  if (!onlyFields(body, ["message"], ["message"])) return { ok: false, error: "invalid_fields" };
  if (typeof body.message !== "string") return { ok: false, error: "invalid_message" };
  const message = cleanText(body.message);
  if (message.length === 0 || codePointLength(message) > RANT_MESSAGE_MAX) return { ok: false, error: "invalid_message" };
  return { ok: true, value: { message } };
}

export class RantFull extends Error {}

/** Store one note and return its id. Throws RantFull when today's cap is reached. */
export async function storeRant(db: D1Database, input: RantInput, now: Date): Promise<string> {
  const day = now.toISOString().slice(0, 10);
  const today = await db.prepare("SELECT COUNT(*) AS n FROM rants WHERE created_at >= ?").bind(day).first<{ n: number }>();
  if (Number(today?.n ?? 0) >= RANT_DAILY_CAP) throw new RantFull("full");
  const id = newId();
  await db.prepare("INSERT INTO rants (id, created_at, message, status) VALUES (?, ?, ?, 'new')").bind(id, now.toISOString(), input.message).run();
  return id;
}
