import { findAspect, type AspectName } from "./aspects";
import { PACK_ASPECT_TRIGGERS, packDailyLine, packSeed, type PackAspect, type SkyFacts } from "./brief";
import { BODIES, isRetrograde, tropicalLongitude, type BodyName, type NatalChart } from "./chart";
import {
  REACTION,
  dayPhrase,
  goalLine,
  helloFor,
  portrait,
  coreLine,
  moodLine,
  vibeLine,
  textingLine,
  decorLine,
  variantFor,
} from "./copy";
import { sentenceCase, signOf } from "./format";
import type { Companion } from "./storage";
import { skyInstant } from "./time";

export type NatalPoint = "Sun" | "Moon" | "Ascendant";

export type SkyAspect = {
  planet: BodyName;
  point: NatalPoint;
  aspect: AspectName;
  orb: number;
};

/**
 * The Moon stays in the mood. These orbs are only for the one daily event.
 * A slow planet has a tighter allowance so it does not occupy the whole season.
 * Ranking uses orb divided by that allowance, so a tight hit beats a loose one.
 */
const EVENT_BODIES = ["Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"] as const;
type EventBody = (typeof EVENT_BODIES)[number];

export const EVENT_ORB: Record<EventBody, number> = {
  Sun: 3,
  Mercury: 3,
  Venus: 3,
  Mars: 3,
  Jupiter: 1.5,
  Saturn: 1.5,
};

const POINT_TOPIC: Record<NatalPoint, string> = {
  Sun: "who they are",
  Moon: "how they feel",
  Ascendant: "how they come across",
};

const POINT_LABEL: Record<NatalPoint, string> = {
  Sun: "Sun",
  Moon: "Moon",
  Ascendant: "rising sign",
};

const PLANET_ACT: Record<BodyName, string> = {
  Sun: "puts a lamp on",
  Moon: "stirs",
  Mercury: "sets the mind going about",
  Venus: "sweetens",
  Mars: "strikes sparks around",
  Jupiter: "opens a door onto",
  Saturn: "asks for patience with",
};

const TEXTURE: Record<AspectName, string> = {
  conjunct: "sitting right on it",
  sextile: "at an easy angle",
  square: "at an awkward angle",
  trine: "in a smooth current",
  opposite: "from across the sky",
};

const MOOD_NOTE: Record<AspectName, string> = {
  conjunct: "Reset",
  sextile: "Easy in their skin",
  square: "A little prickly",
  trine: "Easy in their skin",
  opposite: "Wanting the room",
};

const NATAL_POINTS: readonly NatalPoint[] = ["Sun", "Moon", "Ascendant"];

export type Daily = {
  brief: SkyFacts;
  mood: string;
  moodNote: string;
  moodReason: string;
  eventSentence: string | null;
  message: string;
  why: string;
  characterLine: string;
  mercuryRetrograde: boolean;
  portrait: string;
};

export function pickSkyAspect(sky: Record<BodyName, number>, natal: Record<NatalPoint, number>): SkyAspect | null {
  let best: SkyAspect | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const planet of EVENT_BODIES) {
    const allowance = EVENT_ORB[planet];
    for (const point of NATAL_POINTS) {
      const found = findAspect(sky[planet], natal[point], allowance);
      if (!found) continue;
      const score = found.orb / allowance;
      if (score < bestScore) {
        bestScore = score;
        best = { planet, point, aspect: found.name, orb: found.orb };
      }
    }
  }
  return best;
}

export function scramble(text: string): string {
  let count = 0;
  return text.replace(/[A-Za-z]{5,}/g, (word) => {
    count += 1;
    if (count % 3 !== 0) return word;
    const cut = word.length > 6 ? 2 : 1;
    if (cut + 1 >= word.length) return word;
    return word.slice(0, cut) + word[cut + 1] + word[cut] + word.slice(cut + 2);
  });
}

export function presentMessage(plain: string, mercuryRetrograde: boolean): string {
  if (!mercuryRetrograde) return plain;
  return `${scramble(plain)} Spelling slipped. Mercury is walking backwards.`;
}

function skyLongitudes(when: Date): Record<BodyName, number> {
  const sky = {} as Record<BodyName, number>;
  for (const body of BODIES) sky[body] = tropicalLongitude(body, when);
  return sky;
}

function eventSentence(hit: SkyAspect): string {
  const label = POINT_LABEL[hit.point];
  return `${hit.planet} is ${hit.aspect} their ${label}, ${TEXTURE[hit.aspect]}. It ${PLANET_ACT[hit.planet]} ${POINT_TOPIC[hit.point]}.`;
}

/** Every sky event sentence the app can write, for the voice route's list of allowed words. */
export function allEventSentences(): string[] {
  const out: string[] = [];
  for (const planet of Object.keys(PLANET_ACT) as BodyName[]) {
    for (const aspect of Object.keys(TEXTURE) as AspectName[]) {
      for (const point of NATAL_POINTS) out.push(eventSentence({ planet, aspect, point } as SkyAspect));
    }
  }
  return out;
}

export function characterLine(name: string): string {
  return `${name} walks the island either way. The story doesn't wait.`;
}

/**
 * `goal` is the goal showing on the goal card today. Pass it so the text, the chart row and the voice
 * brief all follow the same goal, including after one is finished and the next begins. Without it,
 * the first goal (Mars) is used.
 */
export function composeDaily(companion: Companion, natal: NatalChart, when: Date, goal = goalLine(natal.planets.Mars.lon)): Daily {
  const atNoon = skyInstant(when, companion.place.tz);
  const sky = skyLongitudes(atNoon);
  const natalPoints: Record<NatalPoint, number> = {
    Sun: natal.planets.Sun.lon,
    Moon: natal.planets.Moon.lon,
    Ascendant: natal.ascendant,
  };
  const hit = pickSkyAspect(sky, natalPoints);
  const moonSign = signOf(sky.Moon);
  const moonAspect = findAspect(sky.Moon, natal.planets.Moon.lon, 6);
  const phrase = dayPhrase(sky.Moon);
  const mood = sentenceCase(phrase);
  const moodNote = moonAspect ? MOOD_NOTE[moonAspect.name] : "";
  let moodReason = `The Moon is in ${moonSign} today.`;
  if (moonAspect) {
    moodReason += ` It is ${moonAspect.name} their natal Moon, ${TEXTURE[moonAspect.name]}.`;
  }
  const plain = `${helloFor(natal.planets.Mercury.lon)}Moon's in ${moonSign}, so today feels ${phrase}. ${hit ? REACTION[hit.planet] : "Nothing sharp in the sky, so the ordinary work continues."} Still working to ${goal}.`;
  const mercuryRetrograde = isRetrograde("Mercury", atNoon);
  const why = hit
    ? `Why they reached out: ${hit.planet} is ${hit.aspect} their natal ${POINT_LABEL[hit.point]}.`
    : `Why they reached out: the Moon is in ${moonSign}, and that was reason enough.`;
  const event = hit ? eventSentence(hit) : null;
  const voice = characterLine(companion.name);
  const natalLon: Record<string, number> = Object.fromEntries(
    (Object.keys(natal.planets) as (keyof typeof natal.planets)[]).map((body) => [`natal_${String(body).toLowerCase()}`, natal.planets[body].lon]),
  );
  const packAspects: PackAspect[] = PACK_ASPECT_TRIGGERS.filter((trigger) => {
    const body = (Object.keys(sky) as (keyof typeof sky)[]).find((name) => String(name).toLowerCase() === trigger.planet);
    const target = natalLon[trigger.target];
    if (body === undefined || target === undefined) return false;
    return findAspect(sky[body], target, 6)?.name === trigger.aspect;
  });
  const planetSigns: Record<string, string> = Object.fromEntries(
    (Object.keys(sky) as BodyName[]).map((body) => [String(body).toLowerCase(), signOf(sky[body]).toLowerCase()]),
  );
  const packDaily = packDailyLine({ moonSignToday: moonSign, mercuryRetrograde, aspects: packAspects, planetSigns }, packSeed(`${companion.id}:${atNoon.toISOString().slice(0, 10)}`));
  const wording = variantFor(companion.name);
  const brief: SkyFacts = {
    name: companion.name,
    bornIso: companion.born,
    placeLabel: companion.place.label,
    sunSign: signOf(natal.planets.Sun.lon),
    moonSign: signOf(natal.planets.Moon.lon),
    risingSign: signOf(natal.ascendant),
    core: coreLine(natal.planets.Sun.lon, wording),
    moods: moodLine(natal.planets.Moon.lon, wording),
    vibe: vibeLine(natal.ascendant, wording),
    texting: textingLine(natal.planets.Mercury.lon, wording),
    decor: decorLine(natal.planets.Venus.lon, wording),
    goal,
    skyIso: atNoon.toISOString(),
    moonSignToday: moonSign,
    mood,
    moodReason,
    mercuryRetrograde,
    eventSentence: event,
    why,
    characterLine: voice,
    marsSign: signOf(natal.planets.Mars.lon).toLowerCase(),
    packDaily,
  };
  return {
    brief,
    mood,
    moodNote,
    moodReason,
    eventSentence: event,
    message: presentMessage(plain, mercuryRetrograde),
    why,
    characterLine: voice,
    mercuryRetrograde,
    portrait: portrait(companion.name, natal.planets.Sun.lon, natal.planets.Moon.lon, natal.ascendant, wording),
  };
}
