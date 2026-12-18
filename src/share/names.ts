/**
 * Names other people see (PHASE-4-SPEC.md section 5.5): companion names (1..32) and
 * circle names (1..40). Trimmed single-line plain text, checked by a small word filter.
 * Used on the server in Phase 4A and again on the client in Phase 4B.
 */

export const COMPANION_NAME_MAX = 32;
export const CIRCLE_NAME_MAX = 40;
export const PLACE_LABEL_MAX = 60;

/** Line breaks and tabs become spaces, other control characters go, spaces collapse. */
export function normaliseSingleLine(raw: string): string {
  return raw
    .normalize("NFC")
    .replace(/[\r\n\t\u2028\u2029]+/g, " ")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function codePointLength(text: string): number {
  return Array.from(text).length;
}

// Short words are matched as whole words only, so "Cassie" or "Scunthorpe" pass.
export const WHOLE_WORDS: readonly string[] = [
  "ass", "arse", "anal", "anus", "cum", "fag", "fags", "jap", "kike", "nig", "piss",
  "porn", "sex", "spic", "tit", "tits", "twat", "wank", "wop", "chink", "coon", "dyke", "gook", "hoe", "slut",
  "spaz", "tard", "bitch", "boob", "boobs", "cock", "crap", "damn", "dick", "dildo", "jizz", "knob",
  "milf", "nude", "nudes", "prick", "pussy", "rape", "shit", "shag", "slag", "turd", "whore", "bollocks",
  "bugger", "bastard", "wanker", "tosser", "skank", "thot", "kys",
];
// Longer words are matched anywhere in the squashed name, so "xXfuckXx" is caught.
export const ANYWHERE: readonly string[] = [
  "fuck", "fuk", "fvck", "fck", "cunt", "nigger", "nigga", "faggot", "retard", "bitch", "whore", "porn",
  "penis", "vagina", "rapist", "molest", "pedo", "paedo", "nazi", "hitler", "kkk", "wanker", "motherf",
  "asshole", "arsehole", "dickhead", "bullshit", "tranny", "killyourself", "suicide", "cocksuck", "blowjob",
];

const LOOKALIKES: Record<string, string> = {
  "0": "o", "1": "i", "!": "i", "|": "i", "3": "e", "4": "a", "@": "a", "5": "s", "$": "s", "7": "t", "+": "t",
  "8": "b", "9": "g",
};

export function foldLookalikes(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[0-9!|@$+]/g, (ch) => LOOKALIKES[ch] ?? ch);
}

/** Links, web addresses or domain-looking text. */
export function looksLikeLink(text: string): boolean {
  const lower = text.toLowerCase();
  if (/https?:|ftp:|www\s*\.|:\/\//.test(lower)) return true;
  return /[a-z0-9-]+\s*(\.|\(dot\)|\[dot\])\s*(com|net|org|io|gg|ly|co|me|app|xyz|tv|info|biz|ru|au|uk|us|link|site|online|club|live|shop|dev|tk|to)\b/.test(lower);
}

/** True when a name contains a slur, profanity, or a link. */
export function isBlockedName(raw: string): boolean {
  const name = normaliseSingleLine(raw);
  if (looksLikeLink(name)) return true;
  const folded = foldLookalikes(name);
  const words = folded.split(/[^a-z]+/).filter(Boolean);
  if (words.some((word) => WHOLE_WORDS.includes(word) || WHOLE_WORDS.includes(word.replace(/(.)\1+/g, "$1")))) return true;
  const squashed = folded.replace(/[^a-z]+/g, "");
  const deduped = squashed.replace(/(.)\1+/g, "$1");
  return ANYWHERE.some((bad) => {
    if (squashed.includes(bad)) return true;
    const dedupedBad = bad.replace(/(.)\1+/g, "$1");
    return dedupedBad.length >= 3 && deduped.includes(dedupedBad);
  });
}

export type NameCheck = { ok: true; name: string } | { ok: false; reason: "empty" | "too_long" | "blocked" };

/** Normalise and check a name other people will see. */
export function checkSharedName(raw: unknown, max: number): NameCheck {
  if (typeof raw !== "string") return { ok: false, reason: "empty" };
  const name = normaliseSingleLine(raw);
  if (codePointLength(name) < 1) return { ok: false, reason: "empty" };
  if (codePointLength(name) > max) return { ok: false, reason: "too_long" };
  if (isBlockedName(name)) return { ok: false, reason: "blocked" };
  return { ok: true, name };
}
