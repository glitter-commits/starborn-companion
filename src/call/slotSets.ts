import { coreLine, dayPhrase, goalLine } from "../copy";
import { sentenceCase } from "../format";
import { allMilestoneLines } from "../goals";
import { TOPICS } from "../phone/phoneCopy";
import { allEventSentences } from "../reading";
import { allStatusEntries } from "../status";

/**
 * Everything the app itself can write into a call line's slots, as complete lists built from the
 * same catalogues the app uses. The voice route accepts a slot value only if it is on its list, so
 * a request cannot smuggle its own words into a Starling's sentence.
 */

const MIDPOINTS = Array.from({ length: 12 }, (_unused, index) => index * 30 + 15);

const lowerFirst = (text: string): string => (text.length > 0 ? text.charAt(0).toLowerCase() + text.slice(1) : text);
const sentenceStart = (text: string): string => (text.length > 0 ? text.charAt(0).toUpperCase() + text.slice(1) : text);

let cached: Record<string, ReadonlySet<string>> | null = null;

export function closedSlots(): Record<string, ReadonlySet<string>> {
  if (cached) return cached;
  const goals = MIDPOINTS.map((longitude) => goalLine(longitude));
  const statuses = allStatusEntries().flatMap((entry) => [entry.text, ...(entry.earlier ?? [])]);
  const awayPhrases = ["out", ...allStatusEntries().flatMap((entry) => (entry.awayPhrase ? [entry.awayPhrase] : []))];
  cached = {
    goal: new Set(goals),
    done: new Set(goals),
    stepLabel: new Set(allMilestoneLines()),
    core: new Set([0, 1].flatMap((variant) => MIDPOINTS.map((longitude) => lowerFirst(coreLine(longitude, variant))))),
    mood: new Set(MIDPOINTS.map((longitude) => sentenceCase(dayPhrase(longitude)).toLowerCase())),
    Status: new Set(statuses),
    status: new Set(statuses.map(lowerFirst)),
    away: new Set(awayPhrases),
    Away: new Set(awayPhrases.map(sentenceStart)),
    event: new Set(allEventSentences()),
    interest: new Set(Object.values(TOPICS).map((topic) => topic.clipping)),
  };
  return cached;
}
