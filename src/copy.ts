import { elementOf, signIndex, type ElementName } from "./format";
import type { BodyName } from "./chart";
import livePack from "./data/starborn-live-content-pack.json";

type SignTable = readonly [string, string, string, string, string, string, string, string, string, string, string, string];

const SUN_CLAUSE = [
  "starts the fire, then looks for a race",
  "keeps the good chair, the good bread, and anyone willing to sit",
  "collects three conversations and a rumour before breakfast",
  "knows who is cold, who is hungry, and whose key is under the pot",
  "walks in as if the candles leaned closer to see",
  "fixes the crooked label, and then the crooked plan",
  "sets out a chair for both sides of the argument",
  "keeps one drawer locked, and remembers who asked about it",
  "packs for a question that does not have a harbour yet",
  "builds the staircase, then charges for the view",
  "rewires the lantern so it stops behaving",
  "hears the tide inside other people's sentences",
] as const satisfies SignTable;

const MOON_CLAUSE = [
  "flare, forgive, and flare again",
  "settle once the kettle is on",
  "change the subject when it gets heavy",
  "remember the slight and the soup",
  "brighten when somebody is actually watching",
  "calm down by putting the day in rows",
  "go uneasy if the peace looks staged",
  "go quiet, and mean every inch of it",
  "laugh their way back from a rough hour",
  "get filed, and answered on schedule",
  "get studied from across the room",
  "soak up whatever weather walked in the door",
] as const satisfies SignTable;

const RISING_CLAUSE = [
  "headfirst, already mid-sentence",
  "unhurried, buttoned, and hard to rush",
  "curious, chatty, and slightly everywhere",
  "soft at the door, and careful about who gets past it",
  "as if the entrance was the whole point",
  "neat, alert, and already eyeing the stain",
  "charm first, and the verdict later",
  "as if they already know how the story ends",
  "loud, kind, and a little muddy",
  "buttoned-up, until the dry joke lands",
  "slightly sideways, and on purpose",
  "half in the room and half in the weather",
] as const satisfies SignTable;

const CORE = [
  "Wants the first word and the first hill",
  "Builds slow comfortable things and defends them",
  "Lives on news, jokes, and whatever was just said",
  "Guards the house, the people, and the good pot",
  "Needs an audience, and pays them back in warmth",
  "Sorts, mends, and notices the one thing out of place",
  "Keeps the peace, and the table looking right",
  "Digs for the secret and then keeps it",
  "Chases the far question and the open road",
  "Climbs, plans, and wants the work to outlast them",
  "Invents a stranger way and invites everyone in",
  "Dreams in colour and feels the whole room",
] as const satisfies SignTable;

const MOODS = [
  "Flares hot, cools fast, and keeps no ledger",
  "Steady, as long as there is something warm to eat",
  "Restless, and follows the most interesting voice",
  "Deep water, and a long memory for kindness",
  "Sunny when they feel seen, cloudy when they do not",
  "Settles by tidying the edge of the day",
  "Thrown off by a sharp word more than a hard job",
  "Private, intense, and all in or not at all",
  "Bounces back with a joke and a bigger plan",
  "Keeps feeling behind the schedule, not instead of it",
  "Steps back and thinks the feeling through",
  "Absorbs the mood of whoever is nearest",
] as const satisfies SignTable;

const VIBE = [
  "Bold, quick, and already halfway across the room",
  "Calm cloth, good shoes, and no interest in being hurried",
  "Bright eyes and a question before hello",
  "Gentle at first, and watchful underneath",
  "Makes an entrance without apologising for the space it takes",
  "Neat, watchful, and quietly competent",
  "Polished, pleasant, and hard to corner",
  "Magnetic, and not explaining themselves",
  "Friendly, a bit loud, boots still on",
  "Serious face, dry joke, good coat",
  "Odd in the best way, and fine with that",
  "Dreamy, hard to read, and somehow familiar",
] as const satisfies SignTable;

const TEXTING = [
  "Short texts, and capitals when the idea is winning",
  "Slow replies that are worth the wait",
  "Five messages, then a sixth that has the point",
  "Checks you have eaten, then says the actual thing",
  "Voice notes with the dramatic pause left in",
  "Perfect punctuation, and a correction in the follow-up",
  "Asks what you think, having already decided",
  "One line, and you will be thinking about it later",
  "A link, a dare, and no context",
  "To the point, and somehow already on the calendar",
  "A theory that arrived at an odd hour",
  "A metaphor, an ellipsis, and the truth beside it",
] as const satisfies SignTable;

const DECOR = [
  "Red lacquer, one sharp chair, and nowhere meant for waiting",
  "Velvet, a bread oven, and more plants than floor",
  "Books in speaking piles, and two chairs mid-argument",
  "Soft blankets, a soup pot, and a picture of everyone",
  "A gold mirror and a chair that is clearly a throne",
  "Labelled jars, dried herbs, and a desk that makes sense",
  "Matched candlesticks and flowers that are not an accident",
  "Black candles, a locked chest, and one good secret",
  "Maps, a muddy boot rack, and tickets still inside the souvenirs",
  "Dark wood, a loud clock, and a ledger left open",
  "A half-built lamp and a window that opens the wrong way on purpose",
  "Tide glass, gauze, and lights left on for the weather",
] as const satisfies SignTable;

const GOAL = [
  "race the path to the lighthouse before the tide turns",
  "grow a garden that outlasts the salt wind",
  "start the island newsletter and actually finish an issue",
  "keep a lamp lit for every stray creature",
  "headline the night market and earn the applause",
  "catalogue every shell, including the ones that do not match",
  "host a supper both rival coves will attend",
  "find what the old lighthouse is still hiding",
  "map the reef that nobody has named yet",
  "open a shop that is still open in ten winters",
  "build a tide-reader the whole cove can use",
  "write down the songs the island forgot",
] as const satisfies SignTable;

const DAY = [
  "sparking at small things",
  "slow, fed, and staying in",
  "in three conversations at once",
  "misty, and close to home",
  "performing for the gulls",
  "sorting the shells again",
  "wanting the evening to go well",
  "brooding, with the lamp low",
  "itchy for the path",
  "getting on with the work",
  "a little apart, on purpose",
  "dreaming with the windows open",
] as const satisfies SignTable;

/** Variant B of each sign table (starborn-live-content-pack.json), so two Starlings of one sign read differently. */
export const VARIANT_B = livePack.variantB as unknown as Record<string, SignTable>;

/** variant 0 is the original table, 1 is variant B. Any other value falls back to the original. */
function line(table: SignTable, longitude: number, variant = 0, key = ""): string {
  const alt = variant === 1 ? VARIANT_B[key] : undefined;
  const index = signIndex(longitude);
  return alt?.[index] ?? table[index] ?? table[0];
}

/** A stable 0 or 1 for a name, so each Starling keeps the same wording variant every day. */
export function variantFor(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return hash % 2;
}

export const COPY_TABLES: Record<string, SignTable> = {
  sun: SUN_CLAUSE,
  moon: MOON_CLAUSE,
  rising: RISING_CLAUSE,
  core: CORE,
  moods: MOODS,
  vibe: VIBE,
  texting: TEXTING,
  decor: DECOR,
  goal: GOAL,
  day: DAY,
};

export const HELLO: Record<ElementName, string> = {
  fire: "hey. ",
  earth: "Morning. ",
  air: "ok so. ",
  water: "hi. ",
};

export const REACTION: Record<BodyName, string> = {
  Sun: "Feeling very main-character about it.",
  Moon: "The feelings are loud today.",
  Mercury: "The mind will not sit down.",
  Venus: "Moved the candles. They look right now.",
  Mars: "Ready to argue with a seagull.",
  Jupiter: "Something on this island is about to go well.",
  Saturn: "A heavy, useful kind of day.",
};

export function portrait(name: string, sunLon: number, moonLon: number, risingLon: number, variant = 0): string {
  return `${name} ${line(SUN_CLAUSE, sunLon, variant, "sun")}. Feelings ${line(MOON_CLAUSE, moonLon, variant, "moon")}. Up close, they come across ${line(RISING_CLAUSE, risingLon, variant, "rising")}.`;
}

export function coreLine(longitude: number, variant = 0): string {
  return line(CORE, longitude, variant, "core");
}

export function moodLine(longitude: number, variant = 0): string {
  return line(MOODS, longitude, variant, "moods");
}

export function vibeLine(longitude: number, variant = 0): string {
  return line(VIBE, longitude, variant, "vibe");
}

export function textingLine(longitude: number, variant = 0): string {
  return line(TEXTING, longitude, variant, "texting");
}

export function decorLine(longitude: number, variant = 0): string {
  return line(DECOR, longitude, variant, "decor");
}

export function goalLine(longitude: number, variant = 0): string {
  return line(GOAL, longitude, variant, "goal");
}

export function dayPhrase(longitude: number, variant = 0): string {
  return line(DAY, longitude, variant, "day");
}

export function helloFor(mercuryLongitude: number): string {
  return HELLO[elementOf(mercuryLongitude)];
}

/** First-person natal asides, ordered by tropical zodiac sign. */
const NATAL_MOON_COMFORT = [
  "Give me five minutes outside and something to race.",
  "Could we have the same tea as last time? In the big cup?",
  "Tell me something oddly specific. I love oddly specific.",
  "I’m making a nest. Pass the other cushion.",
  "Sit where you can see me. I’m about to do the good bit.",
  "I feel better now the little jars are all facing forwards.",
  "Stay for tea? Everything tastes nicer with two cups on the table.",
  "Can we sit here without talking for a minute?",
  "I need a long view. Can we find a hill?",
  "I like knowing where tomorrow’s socks are.",
  "I need a little space to follow a very peculiar idea.",
  "Put the soft song on. The one that sounds like rain."
] as const satisfies SignTable;
const NATAL_MARS_DRIVE = [
  "I’ll start with the bit that gets my hands moving.",
  "One good, solid piece. Then another.",
  "I’ve got two ideas. I’ll try the quicker one first.",
  "I know who I want to share this with. That helps.",
  "Let’s practise the flourish as well.",
  "I can fix this corner while I think about the rest.",
  "I’m going to lay both versions out side by side.",
  "I want to know why that bit keeps sticking.",
  "I’ve picked a landmark. We can work out the path as we go.",
  "I’ll do the fiddly bit while my hands are steady.",
  "What happens if we start in the middle?",
  "I can picture the ending. I’ll sketch it before it swims away."
] as const satisfies SignTable;
export function natalMoonComfort(longitude: number): string { return NATAL_MOON_COMFORT[signIndex(longitude)]!; }
export function natalMarsDrive(longitude: number): string { return NATAL_MARS_DRIVE[signIndex(longitude)]!; }
