import { SIGNS } from "../format";
import { spokenText } from "./callSpeech";
import { closedSlots } from "./slotSets";
import { ambientSentence, INT_SLOTS, MAX_SEGS, NUDGES, placeholdersOf, TEMPLATES } from "./lineParts";
import { applyCadence, lowerAfterLead, REDO } from "./mercurySpeech";

/**
 * Server side of the call voice: checks a line spec from the client and rebuilds the exact spoken
 * words from the shared templates. Nothing the client sends is ever spoken as text. Each parameter
 * slot is checked against what the app can really produce: the sign slots against the twelve signs,
 * numbers against a range, and the app's own phrases (statuses, goals, milestones, moods, sky events,
 * interests) against the full lists of what the app writes. Only the Starling's name, which the
 * player types, is free text, and it is short and limited to letters, digits and plain punctuation.
 * The birth place is never accepted: lines that say it stay with the browser voice.
 */

const SIGN_SLOTS = new Set(["sun", "moon", "natalMoon", "rising", "mercury"]);
/** The one slot the player types themselves: the Starling's name. */
export const FREE_SLOT_MAX: Record<string, number> = { name: 32 };
const TEXT_CHARS = /^[\p{L}\p{N}][\p{L}\p{N} .,'\u2019"!?:;()\-\u2013\u2014\u2026&/%+]*$/u;

/** Every slot name any template uses, for the test that checks each one has a rule. */
export function allPlaceholders(): string[] {
  return [...new Set([...TEMPLATES.values()].flatMap(placeholdersOf))];
}

export function slotIsKnown(key: string): boolean {
  return SIGN_SLOTS.has(key) || key in INT_SLOTS || key === "nudge" || key in FREE_SLOT_MAX || key in closedSlots();
}

function slotValue(key: string, value: unknown): string | null {
  if (SIGN_SLOTS.has(key)) return typeof value === "string" && (SIGNS as readonly string[]).includes(value) ? value : null;
  const range = INT_SLOTS[key];
  if (range) return typeof value === "number" && Number.isInteger(value) && value >= range[0] && value <= range[1] ? String(value) : null;
  if (key === "nudge") return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < NUDGES.length ? (NUDGES[value] as string) : null;
  const closed = closedSlots()[key];
  if (closed) return typeof value === "string" && closed.has(value) ? value : null;
  const max = FREE_SLOT_MAX[key];
  if (max === undefined) return null;
  return typeof value === "string" && value.length >= 1 && value.length <= max && TEXT_CHARS.test(value) ? value : null;
}

export type RenderResult = { ok: true; text: string } | { ok: false; error: "invalid_line" | "unknown_line" | "invalid_params" };

const bad = (error: "invalid_line" | "unknown_line" | "invalid_params"): RenderResult => ({ ok: false, error });

function isPlain(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function onlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

/**
 * Rebuilds the spoken line from a spec, checking every part of it. Anything that is not a known
 * template id, or whose parameters do not fit their slot exactly, is refused.
 */
export function renderLine(spec: unknown): RenderResult {
  if (!isPlain(spec) || !onlyKeys(spec, ["segs", "soft", "redo"])) return bad("invalid_line");
  const { segs, soft, redo } = spec;
  if (!Array.isArray(segs) || segs.length < 1 || segs.length > MAX_SEGS) return bad("invalid_line");
  if (soft !== undefined && soft !== true) return bad("invalid_line");
  if (redo !== undefined && !(typeof redo === "number" && Number.isInteger(redo) && redo >= 0 && redo < REDO.length)) return bad("invalid_line");
  const pieces: string[] = [];
  for (const seg of segs as unknown[]) {
    if (!isPlain(seg) || !onlyKeys(seg, ["id", "p", "lower", "ambient"])) return bad("invalid_line");
    if (typeof seg.id !== "string") return bad("invalid_line");
    const template = TEMPLATES.get(seg.id);
    if (template === undefined) return bad("unknown_line");
    if ((seg.lower !== undefined && seg.lower !== true) || (seg.ambient !== undefined && seg.ambient !== true)) return bad("invalid_line");
    const keys = placeholdersOf(template);
    const given = seg.p === undefined ? {} : seg.p;
    if (!isPlain(given) || Object.keys(given).length !== keys.length || !keys.every((key) => Object.hasOwn(given, key))) return bad("invalid_params");
    const values: Record<string, string> = {};
    for (const key of keys) {
      const value = slotValue(key, given[key]);
      if (value === null) return bad("invalid_params");
      values[key] = value;
    }
    let text = template.replace(/\{(\w+)\}/g, (_whole, key: string) => values[key] ?? "");
    if (seg.lower === true) text = lowerAfterLead(text);
    if (seg.ambient === true) text = ambientSentence(text);
    pieces.push(text);
  }
  let text = pieces.join(" ");
  if (soft === true) text = applyCadence(text, "soft");
  if (typeof redo === "number") text = `${REDO[redo]} ${text}`;
  return { ok: true, text: spokenText(text) };
}
