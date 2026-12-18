/**
 * "Report a bug" (POST /api/v1/bug-report). The body is { message, steps?, context }: the two things the player
 * typed plus a short allow-list of basic device facts. Unknown fields are rejected, so a birth date, a name or a
 * diary entry cannot ride along in the context. The server adds a time and a random id and keeps no IP address.
 */
import { BUG_MESSAGE_MAX, BUG_STEPS_MAX } from "../src/bugReportCopy";
import { codePointLength } from "../src/share/names";
import { newId } from "./crypto";
import type { D1Database } from "./env";
import { isPlainObject, onlyFields, type Invalid, type Valid } from "./validate";

export { BUG_MESSAGE_MAX, BUG_STEPS_MAX };
/** Four bytes a character at worst, plus the context. */
export const BUG_BODY_MAX_BYTES = 16384;
/** Reports kept per UTC day across everyone: a flood stops here instead of filling the database. */
export const BUG_DAILY_CAP = 500;

export type BugContext = {
  commit?: string;
  page?: string;
  screen?: string;
  userAgent?: string;
  viewport?: string;
  screenSize?: string;
  pixelRatio?: number;
  theme?: "light" | "dark";
  sentAt?: string;
};

export type BugReportInput = { message: string; steps: string | null; context: BugContext };

const CONTEXT_FIELDS = ["commit", "page", "screen", "userAgent", "viewport", "screenSize", "pixelRatio", "theme", "sentAt"] as const;
const SIZE = /^\d{1,5}x\d{1,5}$/;
const COMMIT = /^[0-9a-z.-]{1,40}$/i;
const SAFE_PAGE = /^\/[A-Za-z0-9._~\-/]{0,119}$/;
const SAFE_SCREEN = /^[a-z0-9 +,_-]{1,80}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

/** Trim, turn CRLF into LF, drop control characters other than newline and tab. */
export function cleanText(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim();
}

function validateContext(raw: unknown): Valid<BugContext> | Invalid {
  if (raw === undefined) return { ok: true, value: {} };
  if (!onlyFields(raw, CONTEXT_FIELDS, [])) return { ok: false, error: "invalid_context" };
  const out: BugContext = {};
  const text = (key: "commit" | "page" | "screen" | "userAgent" | "viewport" | "screenSize" | "sentAt", test: (s: string) => boolean): boolean => {
    const value = raw[key];
    if (value === undefined) return true;
    if (typeof value !== "string" || !test(value)) return false;
    out[key] = value;
    return true;
  };
  const okAll =
    text("commit", (s) => COMMIT.test(s)) &&
    text("page", (s) => SAFE_PAGE.test(s)) &&
    text("screen", (s) => SAFE_SCREEN.test(s)) &&
    text("userAgent", (s) => s.length <= 300 && cleanText(s) === s) &&
    text("viewport", (s) => SIZE.test(s)) &&
    text("screenSize", (s) => SIZE.test(s)) &&
    text("sentAt", (s) => ISO.test(s));
  if (!okAll) return { ok: false, error: "invalid_context" };
  if (raw.pixelRatio !== undefined) {
    if (typeof raw.pixelRatio !== "number" || !Number.isFinite(raw.pixelRatio) || raw.pixelRatio <= 0 || raw.pixelRatio > 10) return { ok: false, error: "invalid_context" };
    out.pixelRatio = Math.round(raw.pixelRatio * 100) / 100;
  }
  if (raw.theme !== undefined) {
    if (raw.theme !== "light" && raw.theme !== "dark") return { ok: false, error: "invalid_context" };
    out.theme = raw.theme;
  }
  return { ok: true, value: out };
}

export function validateBugReport(body: unknown): Valid<BugReportInput> | Invalid {
  if (!onlyFields(body, ["message", "steps", "context"], ["message"])) return { ok: false, error: "invalid_fields" };
  if (typeof body.message !== "string") return { ok: false, error: "invalid_message" };
  const message = cleanText(body.message);
  if (message.length === 0 || codePointLength(message) > BUG_MESSAGE_MAX) return { ok: false, error: "invalid_message" };
  let steps: string | null = null;
  if (body.steps !== undefined && body.steps !== null) {
    if (typeof body.steps !== "string") return { ok: false, error: "invalid_steps" };
    const cleaned = cleanText(body.steps);
    if (codePointLength(cleaned) > BUG_STEPS_MAX) return { ok: false, error: "invalid_steps" };
    steps = cleaned.length > 0 ? cleaned : null;
  }
  const context = validateContext(body.context);
  if (!context.ok) return context;
  return { ok: true, value: { message, steps, context: context.value } };
}

export class BugReportFull extends Error {}

/** Store one report and return its id. Throws BugReportFull when today's cap is reached. */
export async function storeBugReport(db: D1Database, input: BugReportInput, now: Date): Promise<string> {
  const day = now.toISOString().slice(0, 10);
  const today = await db.prepare("SELECT COUNT(*) AS n FROM bug_reports WHERE created_at >= ?").bind(day).first<{ n: number }>();
  if (Number(today?.n ?? 0) >= BUG_DAILY_CAP) throw new BugReportFull("full");
  const id = newId();
  await db
    .prepare("INSERT INTO bug_reports (id, created_at, message, steps, context, status) VALUES (?, ?, ?, ?, ?, 'new')")
    .bind(id, now.toISOString(), input.message, input.steps, JSON.stringify(input.context))
    .run();
  return id;
}

export type BugReportRow = { id: string; created_at: string; message: string; steps: string | null; context: string; status: string; read_at?: string | null };

/** The two states a report can be in. Anything else stored is shown as new. */
export type BugStatus = "new" | "read";
export const bugStatus = (status: unknown): BugStatus => (status === "read" ? "read" : "new");

/** What the admin sees. A context that will not parse shows as empty, never an error. */
export function bugReportView(row: BugReportRow) {
  let context: BugContext = {};
  try {
    const parsed: unknown = JSON.parse(row.context);
    if (isPlainObject(parsed)) context = parsed as BugContext;
  } catch {
    context = {};
  }
  const status = bugStatus(row.status);
  return { id: row.id, createdAt: row.created_at, message: row.message, steps: row.steps, context, status, readAt: status === "read" ? row.read_at ?? null : null };
}
