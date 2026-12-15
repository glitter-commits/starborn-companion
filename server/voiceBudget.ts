/**
 * The character budget for call voices. Characters are reserved in D1 before xAI is called, in one
 * atomic statement that checks the daily and the monthly cap together, so two requests at once can
 * never go past either cap. If the database cannot be reached the budget counts as spent (the
 * browser voice speaks instead), because an unchecked bill is worse than a robot voice.
 */
import type { D1Database, Env } from "./env";

/** About 40 calls a day (roughly $0.45) and about 400 a month (roughly $4.50) at $15 per million characters. */
export const DEFAULT_DAILY_CHARS = 30_000;
export const DEFAULT_MONTHLY_CHARS = 300_000;

export type Caps = { daily: number; monthly: number };

function capFrom(value: string | undefined, fallback: number): number {
  if (typeof value !== "string" || !/^\d{1,9}$/.test(value.trim())) return fallback;
  const parsed = Number(value.trim());
  return parsed >= 0 ? parsed : fallback;
}

/** VOICE_DAILY_CHARS and VOICE_MONTHLY_CHARS (plain Pages variables) override the defaults. A bad value falls back. */
export function capsFor(env: Env): Caps {
  return { daily: capFrom(env.VOICE_DAILY_CHARS, DEFAULT_DAILY_CHARS), monthly: capFrom(env.VOICE_MONTHLY_CHARS, DEFAULT_MONTHLY_CHARS) };
}

export function budgetPeriods(now: Date): { day: string; month: string } {
  const day = now.toISOString().slice(0, 10);
  return { day, month: day.slice(0, 7) };
}

const OTHER_DAYS = "(SELECT COALESCE(SUM(chars), 0) FROM voice_budget WHERE month = ? AND day <> ?)";

/** True when the characters fit under both caps and are now reserved. False when either cap would be passed. */
export async function reserveChars(db: D1Database, chars: number, caps: Caps, now: Date): Promise<boolean> {
  const { day, month } = budgetPeriods(now);
  const row = await db
    .prepare(
      "INSERT INTO voice_budget (day, month, chars) SELECT ?, ?, ? WHERE ? <= ? AND " + OTHER_DAYS + " + ? <= ? " +
        "ON CONFLICT (day) DO UPDATE SET chars = chars + excluded.chars " +
        "WHERE chars + excluded.chars <= ? AND " + OTHER_DAYS + " + chars + excluded.chars <= ? RETURNING chars",
    )
    .bind(day, month, chars, chars, caps.daily, month, day, chars, caps.monthly, caps.daily, month, day, caps.monthly)
    .first<{ chars: number }>();
  return row !== null;
}

/** Gives characters back when xAI did not produce audio, so a failed request is not charged to the budget. */
export async function refundChars(db: D1Database, chars: number, now: Date): Promise<void> {
  const { day } = budgetPeriods(now);
  await db.prepare("UPDATE voice_budget SET chars = MAX(0, chars - ?) WHERE day = ?").bind(chars, day).run();
}

export async function charsUsed(db: D1Database, now: Date): Promise<{ day: number; month: number }> {
  const { day, month } = budgetPeriods(now);
  const today = await db.prepare("SELECT COALESCE(SUM(chars), 0) AS n FROM voice_budget WHERE day = ?").bind(day).first<{ n: number }>();
  const thisMonth = await db.prepare("SELECT COALESCE(SUM(chars), 0) AS n FROM voice_budget WHERE month = ?").bind(month).first<{ n: number }>();
  return { day: Number(today?.n ?? 0), month: Number(thisMonth?.n ?? 0) };
}
