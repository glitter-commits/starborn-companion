import { aspectFamily, findAspect, type AspectFamily, type AspectName } from "./aspects";
import type { NatalChart } from "./chart";
import { hashString, pickIndex } from "./seed";

export const SYN_POINTS = ["Sun", "Moon", "Venus", "Mars", "Ascendant"] as const;
export type SynPoint = (typeof SYN_POINTS)[number];

export type SynHits = {
  tags: string[];
};

const POINT_ORB: Record<SynPoint, number> = {
  Sun: 8,
  Moon: 8,
  Venus: 6,
  Mars: 6,
  Ascendant: 6,
};

/** Tag id, then lines a companion might actually say. Speakers pick different lines. */
export const GOSSIP: Record<string, readonly string[]> = {
  "same-candles": [
    "We like the same candles. It is becoming a problem and a hobby.",
    "Their house smells like mine. I am choosing to be flattered.",
    "Same taste in candles, different taste in where to put them.",
  ],
  rivals: [
    "We are rivals about the path. I was faster. They will say otherwise.",
    "A cheerful rivalry. The gate latch is the only neutral party.",
    "They raced me to the point. The point is tired of both of us.",
  ],
  "fiercely-loyal": [
    "Fiercely loyal, the pair of us, which mostly means I saved them the good bread.",
    "I would take their side in a silly argument. I often do.",
    "Loyal to a fault, and the fault is that I tell them so.",
  ],
  "same-fight": [
    "We get into the same trouble and then we get each other out.",
    "Partners in the nonsense. The cove has started to expect it.",
    "One fight, two people, and somehow a loaf survived.",
  ],
  "soft-spot": [
    "I have a soft spot for them and I am not being subtle about the soup.",
    "They get the gentle version of me. The gulls do not.",
    "A soft spot. I left the extra blanket where they will pretend not to notice.",
  ],
  "kitchen-sparks": [
    "Sparks in the kitchen. The soup took a side and it was not mine.",
    "We disagree about heat and salt. Dinner still happens.",
    "A noisy kitchen hour. Nothing thrown. Something delicious.",
  ],
  "in-step": [
    "We walk in step and it startles both of us.",
    "Same pace on the path. I did not plan that.",
    "In step again. The pier thinks we rehearsed.",
  ],
  "weather-twins": [
    "Same weather in the bones today. We did not even have to compare notes.",
    "Twins of the weather. I brought the coat they forgot.",
    "Our days rhymed. I am only a little smug about it.",
  ],
  "easy-company": [
    "Easy company. We mended different things at the same table.",
    "Good to have around. I will deny I said that if asked too directly.",
    "An easy hour together. The chores went quicker and worse gossip was told.",
  ],
  "spicy-company": [
    "Spicy company. I teased them and they teased me back, accurately.",
    "We needle each other and then share the biscuits.",
    "A petty, fond argument about whose turn it was to fetch water.",
  ],
};

type Rule = {
  id: string;
  pair: readonly [SynPoint, SynPoint];
  family: AspectFamily | "any";
};

const RULES: readonly Rule[] = [
  { id: "same-candles", pair: ["Venus", "Venus"], family: "any" },
  { id: "rivals", pair: ["Mars", "Mars"], family: "hard" },
  { id: "same-fight", pair: ["Mars", "Mars"], family: "conjunct" },
  { id: "fiercely-loyal", pair: ["Moon", "Sun"], family: "conjunct" },
  { id: "soft-spot", pair: ["Moon", "Venus"], family: "easy" },
  { id: "kitchen-sparks", pair: ["Sun", "Mars"], family: "hard" },
  { id: "in-step", pair: ["Ascendant", "Ascendant"], family: "any" },
  { id: "weather-twins", pair: ["Sun", "Sun"], family: "any" },
];

function pointLongitude(chart: NatalChart, point: SynPoint): number {
  switch (point) {
    case "Ascendant":
      return chart.ascendant;
    case "Sun":
    case "Moon":
    case "Venus":
    case "Mars":
      return chart.planets[point].lon;
    default: {
      const unexpected: never = point;
      throw new Error(`Unknown point ${String(unexpected)}`);
    }
  }
}

function samePair(a: SynPoint, b: SynPoint, pair: readonly [SynPoint, SynPoint]): boolean {
  return (a === pair[0] && b === pair[1]) || (a === pair[1] && b === pair[0]);
}

function tagFor(left: SynPoint, right: SynPoint, family: AspectFamily): string {
  for (const rule of RULES) {
    if (!samePair(left, right, rule.pair)) continue;
    if (rule.family === "any" || rule.family === family) return rule.id;
  }
  switch (family) {
    case "easy":
      return "easy-company";
    case "hard":
      return "spicy-company";
    case "conjunct":
      return "easy-company";
    default: {
      const unexpected: never = family;
      throw new Error(`Unknown family ${String(unexpected)}`);
    }
  }
}

type Hit = { tag: string; score: number };

export function synastryTags(a: NatalChart, b: NatalChart): string[] {
  const hits: Hit[] = [];
  for (const left of SYN_POINTS) {
    for (const right of SYN_POINTS) {
      const found = findAspect(pointLongitude(a, left), pointLongitude(b, right), Math.max(POINT_ORB[left], POINT_ORB[right]));
      if (!found) continue;
      const family = aspectFamily(found.name);
      const allowance = Math.max(POINT_ORB[left], POINT_ORB[right]);
      hits.push({ tag: tagFor(left, right, family), score: found.orb / allowance });
    }
  }
  hits.sort((one, two) => one.score - two.score || one.tag.localeCompare(two.tag));
  const tags: string[] = [];
  for (const hit of hits) {
    if (tags.includes(hit.tag)) continue;
    tags.push(hit.tag);
    if (tags.length === 2) break;
  }
  return tags.sort((one, two) => one.localeCompare(two));
}

export function gossipLine(tag: string, speakerId: string, date: string): string {
  const lines = GOSSIP[tag] ?? GOSSIP["easy-company"];
  return lines[pickIndex(`${speakerId}|${date}|${tag}`, lines.length)] ?? lines[0];
}

export function gossipDay(idA: string, idB: string, date: string): boolean {
  const pair = [idA, idB].sort((a, b) => a.localeCompare(b)).join("|");
  return hashString(`${pair}|${date}`) % 3 === 0;
}

export function allGossipLines(): string[] {
  return Object.values(GOSSIP).flatMap((lines) => [...lines]);
}

export function gossipTagIds(): string[] {
  return Object.keys(GOSSIP);
}

export function aspectNameFamily(name: AspectName): AspectFamily {
  return aspectFamily(name);
}
