import { ANYWHERE, foldLookalikes, WHOLE_WORDS } from "./share/names";

/**
 * Chat swear filter for the Starling call (typed or spoken). Uses the same word lists as shared
 * names, but checks one word at a time so "Scunthorpe" or "class" pass. Words about self-harm are
 * left alone on purpose: those need a kind answer, not a "language!".
 */
const NOT_SWEARING = new Set(["suicide", "killyourself", "kys", "hoe"]); // a hoe is a garden tool on Taurus
/** Ordinary words that look like a short swear word plus an ending. */
const SAFE_WORDS = new Set(["spicy", "spicey", "spices", "spiced", "spicer"]);
const WHOLE = WHOLE_WORDS.filter((w) => !NOT_SWEARING.has(w));
const INSIDE = ANYWHERE.filter((w) => !NOT_SWEARING.has(w));

/** Plurals and -ing/-ed forms of whole words: "shits", "shitty", "pissed", "twatface". */
const SUFFIXES = ["s", "es", "ed", "er", "ers", "ing", "ings", "ty", "y", "ey", "head", "heads", "hole", "holes", "face"];
/** Real words and places that happen to contain a swear word. */
const SAFE_INSIDE = ["scunthorpe", "cocktail", "cockatoo", "cockatiel", "cockroach", "peacock", "hancock", "dickens", "shitake", "shiitake", "therapist", "grape"];

function squash(word: string): string {
  return foldLookalikes(word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")).replace(/[^a-z]+/g, "");
}

export function isSwearWord(word: string): boolean {
  const flat = squash(word);
  if (!flat) return false;
  if (SAFE_WORDS.has(flat)) return false;
  const deduped = flat.replace(/(.)\1+/g, "$1");
  if (WHOLE.includes(flat) || WHOLE.includes(deduped)) return true;
  for (const end of SUFFIXES) {
    if (!flat.endsWith(end)) continue;
    const stem = flat.slice(0, -end.length);
    if (stem.length >= 3 && (WHOLE.includes(stem) || WHOLE.includes(stem.replace(/(.)\1+/g, "$1")))) return true;
  }
  if (SAFE_INSIDE.some((ok) => flat.includes(ok))) return false;
  return INSIDE.some((bad) => flat.includes(bad) || (bad.replace(/(.)\1+/g, "$1").length >= 3 && deduped.includes(bad.replace(/(.)\1+/g, "$1"))));
}

/** Tokens: runs of non-space, so "f*ck" and "sh1t" stay one word. */
const TOKEN = /\S+/g;

export function hasSwearing(text: string): boolean {
  return (text.match(TOKEN) ?? []).some(isSwearWord);
}

/** Keeps the first letter and stars the rest of each swear word, leaving punctuation around it. */
export function maskSwearing(text: string): string {
  return text.replace(TOKEN, (token) => {
    if (!isSwearWord(token)) return token;
    const m = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}*]*)$/u.exec(token);
    const [lead, core, tail] = m ? [m[1], m[2], m[3]] : ["", token, ""];
    const chars = Array.from(core);
    return lead + (chars[0] ?? "") + "*".repeat(Math.max(2, chars.length - 1)) + tail;
  });
}
