import { aspectFamily, findAspect, type AspectFamily, type AspectName } from "./aspects";
import type { NatalChart } from "./chart";
import { hashString, rotatingIndex } from "./seed";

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

/**
 * Tag id, then what the diary owner writes about the day. Every line is in the owner's
 * own voice and names the other companion through `{name}`, so a diary reads
 * "Nyx and I ..." and never "Nyx: ...". Keep at least 7 lines per tag so none repeats
 * inside a 7-day window.
 */
export const GOSSIP: Record<string, readonly string[]> = {
  "same-candles": [
    "{name} and I like the same candles. It is becoming a problem and a hobby.",
    "{name}'s house smells like mine. I am choosing to be flattered.",
    "{name} and I have the same taste in candles and different ideas about where to put them.",
    "I swapped a candle with {name} today. We both pretended it was an even trade.",
    "{name} and I stood in the chandler's for an hour and left with the same two scents.",
    "I lit the lamp-oil candle {name} gave me, and the whole room agreed with us.",
    "{name} and I argued kindly about beeswax versus tallow. Beeswax won, narrowly.",
  ],
  rivals: [
    "{name} and I are rivals about the path. I was faster. They will say otherwise.",
    "I am in a cheerful rivalry with {name}. The gate latch is the only neutral party.",
    "{name} raced me to the point. The point is tired of both of us.",
    "I beat {name} to the pier by one gull. We are both still talking about it.",
    "{name} and I called a truce for lunch and started again by dessert.",
    "{name} moved my marker stone and I moved it back, twice. We are very mature.",
    "I told {name} the old path was quicker. We did not agree on the stopwatch.",
  ],
  "fiercely-loyal": [
    "{name} and I are fiercely loyal, which mostly means I saved them the good bread.",
    "I would take {name}'s side in a silly argument. I often do.",
    "I am loyal to {name} to a fault, and the fault is that I tell them so.",
    "{name} and I stood on the same side of a very small disagreement and won it.",
    "I walked {name} home in the rain, and neither of us pretended it was out of my way.",
    "{name} kept a seat for me at the market tables. I kept one for them. We both sat in the middle.",
    "{name} and I do not need to say much. I just mended their glove and they knew.",
  ],
  "same-fight": [
    "{name} and I get into the same trouble and then we get each other out.",
    "{name} and I are partners in the nonsense. The cove has started to expect it.",
    "One fight, two of us, and somehow a loaf survived. {name} and I are calling that a win.",
    "{name} and I took the same side against the same stubborn wheelbarrow.",
    "I started it, {name} finished it, and the cove is still talking.",
    "{name} and I were told off in stereo and enjoyed it more than we should have.",
    "{name} and I agree the other cove started it. We are both right.",
  ],
  "soft-spot": [
    "I have a soft spot for {name} and I am not being subtle about the soup.",
    "{name} gets the gentle version of me. The gulls do not.",
    "I have a soft spot for {name}. I left the extra blanket where they will pretend not to notice.",
    "{name} and I sat quietly on the wall and that was the whole plan.",
    "I saved {name} the warm corner of the loaf, and they saved me the good chair.",
    "{name} laughed at my terrible joke twice. I am keeping them.",
    "I knitted half of something for {name}. I will tell them it is for the gulls.",
  ],
  "kitchen-sparks": [
    "{name} and I had sparks in the kitchen. The soup took a side and it was not mine.",
    "{name} and I disagree about heat and salt. Dinner still happens.",
    "{name} and I had a noisy kitchen hour. Nothing thrown. Something delicious.",
    "I stirred, {name} seasoned, and neither of us admitted who was right.",
    "{name} and I burned one pan, saved one pot, and called it a draw.",
    "{name} and I are both certain the oven is on our side.",
    "I handed {name} a spoon and a warning, and they took only one of them.",
  ],
  "in-step": [
    "{name} and I walk in step and it startles both of us.",
    "{name} and I kept the same pace on the path. I did not plan that.",
    "{name} and I are in step again. The pier thinks we rehearsed.",
    "I turned left, {name} turned left, and we both looked very casual about it.",
    "{name} and I finished each other's errands without a word.",
    "{name} and I sat down at the same moment, by chance, and then by choice.",
    "I picked up the pace and {name} was already there. We laughed about it all the way home.",
  ],
  "weather-twins": [
    "{name} and I have the same weather in the bones today. We did not even have to compare notes.",
    "{name} and I are twins of the weather. I brought the coat they forgot.",
    "{name} and I had days that rhymed. I am only a little smug about it.",
    "I said it felt like rain and {name} had already taken the washing in.",
    "{name} and I both wanted the window open at exactly the same minute.",
    "{name} and I woke up with the same mood. The cove lowered its voice around us.",
    "I looked at the sky, {name} looked at the sky, and we both put the kettle on.",
  ],
  "easy-company": [
    "{name} and I were easy company. We mended different things at the same table.",
    "{name} is good to have around. I will deny I said that if asked too directly.",
    "{name} and I spent an easy hour together. The chores went quicker and worse gossip was told.",
    "I shared a bench with {name} and neither of us felt the need to fill the quiet.",
    "{name} and I swapped news over bread, and the news was mostly about bread.",
    "I walked part of the way with {name}. The walk felt shorter than the path.",
    "{name} and I mended nets in the sun and solved most of the island's problems.",
  ],
  "spicy-company": [
    "{name} and I were spicy company. I teased them and they teased me back, accurately.",
    "{name} and I needle each other and then share the biscuits.",
    "{name} and I had a petty, fond argument about whose turn it was to fetch water.",
    "I told {name} their hat was ridiculous. They told me mine was worse. We are both wearing them.",
    "{name} and I sparred over the last pastry and agreed to split it, bitterly.",
    "I gave {name} a hard time about the tide tables, and they gave it right back.",
    "{name} and I traded insults like old friends trade recipes.",
  ],
};

/** Fill the partner's name into a gossip line. The result is always the diary owner talking. */
export function fillGossip(template: string, name: string): string {
  return template.replace(/\{name\}/g, name);
}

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

export function gossipLine(tag: string, speakerId: string, date: string, partnerName: string): string {
  const lines = GOSSIP[tag] ?? GOSSIP["easy-company"] ?? [];
  const template = lines[rotatingIndex(`${speakerId}|gossip|${tag}`, date, lines.length)] ?? lines[0] ?? "";
  return fillGossip(template, partnerName);
}

/**
 * Today's gossip as the daily text bubble tells it. It uses the same seeded rotation as the
 * diary's gossipLine, moved on by one place in that rotation, so on any day the text and the
 * diary never pick the same template, and the text's own line still never repeats inside a
 * 7-day window.
 */
export function gossipTextLine(tag: string, speakerId: string, date: string, partnerName: string): string {
  const lines = GOSSIP[tag] ?? GOSSIP["easy-company"] ?? [];
  if (lines.length === 0) return "";
  const diaryIndex = rotatingIndex(`${speakerId}|gossip|${tag}`, date, lines.length);
  const textIndex = lines.length > 1 ? (diaryIndex + 1) % lines.length : diaryIndex;
  return fillGossip(lines[textIndex] ?? lines[0] ?? "", partnerName);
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
