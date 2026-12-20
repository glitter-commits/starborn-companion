import { foldLookalikes, normaliseSingleLine } from "../share/names";

// The name rules also ban links and sensitive topics. Don't apply those to conversation.
const strong = /\b(?:mother)?(?:f+[uv]+c*k+|f+c+k+|s+h+i+t+|b+i+t+c+h+|c+u+n+t+(?:less)?|w+a+n+k+|p+i+s+s+)(?:s|es|er|ers|ed|ing|in|y|ty|ting|ted|off|head|wit|face|hole)?\b/;
const words = /\b(?:arse|ass|arsehole|asshole|dick|dickhead|cock|twat|prick|bastard|slut|whore|bullshit|dumbass|faggot|nigger|nigga|bollocks|crap)s?\b/;

export function blockedCallLanguage(raw: string): boolean {
  const text = normaliseSingleLine(raw);
  // Check punctuation as separators first, then as substitutions (e.g. sh!t).
  for (const variant of [text.replace(/[!|+]/g, " "), text]) {
    const folded = foldLookalikes(variant);
    const joined = folded.replace(/[^a-z\s]/g, "").replace(/\b(?:[a-z]\s+){2,}[a-z]\b/g, s => s.replace(/\s/g, ""));
    if (/\b(?:f\s*u\s*c\s*k|s\s*h\s*i\s*t|c\s*u\s*n\s*t|b\s*i\s*t\s*c\s*h)(?:ing|ed|s)?\b/.test(joined)) return true;
    if ([folded, joined].some(s => strong.test(s) || words.test(s))) return true;
  }
  return false;
}
