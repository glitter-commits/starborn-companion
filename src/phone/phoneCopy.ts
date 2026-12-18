import type { ElementName } from "../format";
import { scramble } from "../reading";
import livePack from "../data/starborn-live-content-pack.json";

const PACK_PHONE = livePack.phone;

/**
 * The dock pill that opens the phone reads "<Name>'s Phone" once a Starling is showing
 * (phoneUi sets it); this is the fallback wording before that. The hub labels are the
 * Sky & Room shortcuts only, now that the phone has its own dock. The app's own names.
 */
export const PHONE_LABEL = "Their Phone";
export const HUB_LABELS = ["The goal", "From the chart", "Natal chart"] as const;
export const HUB_TITLE = "Sky & Room";
export const GLOBE_TITLE = "Shared Sky";

export const TOPIC_IDS = ["tides", "songs", "maps", "shells", "markets", "stars", "baking", "lamps"] as const;
export type TopicId = (typeof TOPIC_IDS)[number];

type Topic = { label: string; posts: readonly string[]; clipping: string };

/** Seven posts per topic so a feed never repeats a post inside a week. */
export const TOPICS: Record<TopicId, Topic> = {
  tides: {
    label: "Tides",
    clipping: "the spring tides",
    posts: [
      "Low water at the north cove is the lowest of the month. Bring boots.",
      "The tide table pinned at the pier has a new column for wishes.",
      "Someone found the old high-water mark carved inside the boathouse door.",
      "Tonight the tide turns twice before the lamps go out.",
      "A chart of every rock pool, drawn by the harbour children.",
      "The tide left a perfect line of kelp along the steps.",
      "Neap tides this week. A good week for slow walks.",
    ],
  },
  songs: {
    label: "Songs",
    clipping: "the old lighthouse songs",
    posts: [
      "A verse of the lighthouse song nobody had written down, now written down.",
      "The fishers sing in rounds on the early boats. Here is the tune.",
      "Three chords and a gull. The pier band is rehearsing again.",
      "Someone hummed the ferry song backwards and it still works.",
      "A lullaby from the far cove, shared with permission.",
      "The night market wants new songs for the lantern hour.",
      "A chorus that only makes sense when the wind is from the west.",
    ],
  },
  maps: {
    label: "Maps",
    clipping: "a hand-drawn reef map",
    posts: [
      "A new map of the reef paths, with the slippery bits in red.",
      "The cartographer's shop has a map of places that are not there yet.",
      "Someone traced the cliff walk onto baking paper. It is very good.",
      "The far reef has a name now. The vote was close.",
      "A map of every bench with a good view.",
      "Old harbour charts, scanned at the library and pinned up.",
      "A map of where the stars sit above each cove.",
    ],
  },
  shells: {
    label: "Shells",
    clipping: "a shell that hums",
    posts: [
      "A spiral shell from the north beach, nearly perfect.",
      "The shell swap is on at the steps after lunch.",
      "Someone sorted a jar of shells by colour. It took all afternoon.",
      "A shell that hums when the wind is right.",
      "The museum drawer has room for three more shells.",
      "Tiny cowries washed up after the storm.",
      "A guide to the shells you should leave where they are.",
    ],
  },
  markets: {
    label: "Markets",
    clipping: "the night market stalls",
    posts: [
      "The night market has a new soup stall. The queue is friendly.",
      "Tide glass, three jars for the price of two, at the corner stall.",
      "The bread stall sold out by noon again.",
      "A swap table for books with salt on their pages.",
      "Lantern makers are taking orders for the solstice.",
      "The fishmonger's chalkboard has a poem on it today.",
      "Market day moves to the pier if the wind behaves.",
    ],
  },
  stars: {
    label: "Stars",
    clipping: "a star map of the cove",
    posts: [
      "Clear skies tonight. The Moon sets early, so the stars get the room.",
      "A sketch of the constellations as the island names them.",
      "The observatory steps are open after dark this week.",
      "Someone counted the stars over the harbour and lost count kindly.",
      "Venus is bright in the evening. People are pointing.",
      "A guide to finding the south pole star with two fingers.",
      "The lighthouse dims for an hour so everyone can see the sky.",
    ],
  },
  baking: {
    label: "Baking",
    clipping: "a seaweed bread recipe",
    posts: [
      "A recipe for seaweed bread that does not taste of seaweed.",
      "The oven at the bakehouse is free on Thursdays for anyone.",
      "Fig buns, shared out on the steps, still warm.",
      "Someone's sourdough starter is older than the pier.",
      "A pie with a pastry gull on top. It flew off the plate.",
      "Lemon cake for the ferry crew, because it was Tuesday.",
      "Ginger biscuits for the cold mornings, recipe below.",
    ],
  },
  lamps: {
    label: "Lamps",
    clipping: "a lamp-maker's sketchbook",
    posts: [
      "The lamp-maker is mending the harbour lanterns, one by one.",
      "A lamp made from a jam jar and patience.",
      "Lamp oil smells of oranges this season.",
      "The lighthouse keeper shared how the big lens is cleaned.",
      "Paper lanterns drying on the line by the bakehouse.",
      "A lamp in every window on the hill path tonight.",
      "How to trim a wick so the flame stays calm.",
    ],
  },
};

/** Island voices for feed posts that do not come from a companion on this device. */
export const FEED_AUTHORS = ["The harbour board", "Wren at the market", "The pier band", "The lamp-maker", "The tide office", "The bakehouse", "The library steps"] as const;

export const TOPIC_BY_ELEMENT: Record<ElementName, readonly [TopicId, TopicId]> = {
  fire: ["lamps", "songs"],
  earth: ["baking", "markets"],
  air: ["maps", "stars"],
  water: ["tides", "shells"],
};

export const NOTE_THOUGHTS = [
  "Half a thought about today: {line}",
  "Started writing this down: {line}",
  "Note to self, finish later: {line}",
  "Keep this one: {line}",
  "Remember how it felt: {line}",
  "For the diary, maybe: {line}",
  "Thinking about this still: {line}",
  ...PACK_PHONE.noteThoughts,
] as readonly string[];

export const NOTE_REMINDERS: Record<ElementName, readonly string[]> = {
  fire: ["Check the lamp oil before dusk.", "Find the good matches.", "Run the path before the cove wakes.", "Light the window lamp early.", "Ask the lamp-maker about the big wick.", "Bring the lantern in if it rains.", "Warm the kettle for whoever visits."],
  earth: ["Turn the bread dough at noon.", "Water the garden before the heat.", "Mend the gate latch, properly this time.", "Buy flour, and the nice salt.", "Bring the boots in from the step.", "Sweep the path after the wind.", "Save seeds from the good tomatoes."],
  air: ["Write back to the pier.", "Pin the new map by the door.", "Return the library book, the one with the gull.", "Read the night's notes out loud.", "Ask about the far reef's new name.", "Fix the kite string.", "Copy out the good sentence before it goes."],
  water: ["Check the tide before dusk.", "Rinse the shells from the north beach.", "Listen to the weather report on the steps.", "Take the long way along the water.", "Bring a jar for tide glass.", "Hum the ferry song to the kettle.", "Leave the window open for the rain."],
};

export const NOTE_TODO = "Next on the goal: {step}.";
export const NOTE_DONE = "Ticked off a milestone on the goal.";

export const PLANNED_SOLO = ["Market day", "Bakehouse oven day", "Shell swap at the steps", "Library steps reading", "Lantern hour at the pier", "Long walk to the point", "Tide pool morning", ...PACK_PHONE.plannedSolo] as readonly string[];
export const PLANNED_WITH = ["Visit {name}", "Soup with {name}", "Walk the reef with {name}", "Swap candles with {name}", "Market day with {name}", "Stargazing with {name}", "Help {name} with the garden", ...PACK_PHONE.plannedWith] as readonly string[];

export const RECEIPT_ITEMS: Record<ElementName, readonly string[]> = {
  fire: ["a box of good matches", "a brass lamp hook", "lamp oil that smells of oranges", "a red scarf for the path", "a lantern with a bent handle", ...PACK_PHONE.receiptItems.fire],
  earth: ["a sack of the nice flour", "seed packets, too many", "a clay pot with a thumbprint", "the good salt", "a wooden spoon with a story", ...PACK_PHONE.receiptItems.earth],
  air: ["a notebook with a gull on it", "a second-hand map", "kite string", "a fountain pen that mostly works", "a postcard of the far reef", ...PACK_PHONE.receiptItems.air],
  water: ["three jars of tide glass", "a shell from the swap table", "a raincoat the colour of the sea", "a bowl of soup by the water", "a ferry ticket, just to ride", ...PACK_PHONE.receiptItems.water],
};
export const RECEIPT_REASONS = ["It felt like the right day for it.", "It was on the way home.", "It matched the sky.", "It will be useful, probably.", "It made the walk home better.", "Nobody else was going to buy it.", "It was small and good.", ...PACK_PHONE.receiptReasons] as readonly string[];
export const RECEIPT_SHARED = "Split the soup money with {name}.";
export const EARN_LINE = "A day's work on the goal";
export const EARN_MILESTONE = "Milestone bonus";
export const EARN_EARLY = "Shards from the early days";
export const EARN_REASON = "Steady work on the island.";

export const WALLET_NOTE = "Star-shards are island money. They have no real value, there is no shop, and cheering never changes the balance.";

export const PHOTO_CAPTIONS = {
  horizon: "The cove under a Moon in {sign}.",
  "still-life": "The goal work, laid out on the table.",
  pair: "An afternoon with {name}.",
  "night-sky": "Stars over the roof, Moon in {sign}.",
} as const;

export const MESSAGE_INTEREST = "I've got really into {topic} lately. I saved a clipping about {clipping}.";
export const MESSAGE_BOOKMARK = "I saved a clipping about {clipping}.";
export const DIARY_INTEREST = "Found a new thing to love on StarFeed: {topic}.";
export const DIARY_BOOKMARK = "Saved a clipping about {clipping} to read again.";

/** Lock-screen wording. Locked by Kimi: always "since you last looked", never missed or waiting items. */
export const LOCK_NEW_ONE = "1 new since you last looked";
export const LOCK_NEW_MANY = "{count} new since you last looked";
export const LOCK_NOTHING_NEW = "Nothing new since you last looked";
export const LOCK_MORE = "And {count} more inside.";
export const HOME_LATEST = "Latest";
export const HOME_PHOTO = "Newest photo";
export const LOCK_SHOWN = 3;
export const LOCK_FIRST = "Their phone, open for the first time.";
export const PHONE_BUTTON_NEW = "new";

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
}

/** null means show no count at all (the first time the phone is ever opened). */
export function newCountLine(count: number, firstTime: boolean): string | null {
  if (firstTime) return null;
  if (count <= 0) return LOCK_NOTHING_NEW;
  if (count === 1) return LOCK_NEW_ONE;
  return fill(LOCK_NEW_MANY, { count });
}

/**
 * Claude's 3A follow-up 1: the lock screen shows the newest LOCK_SHOWN cards, so when more are new
 * than are shown, say how many more are inside. Never framed as missed.
 */
export function lockMoreLine(freshCount: number, shown = LOCK_SHOWN): string | null {
  const extra = freshCount - Math.min(freshCount, shown);
  return extra > 0 ? fill(LOCK_MORE, { count: extra }) : null;
}

const RETRO_SUFFIX = " Spelling slipped. Mercury is walking backwards.";

/**
 * D3: add the phone sentence to the daily text. During Mercury retrograde it is scrambled like the
 * rest of the text, and it sits before the "Spelling slipped" note so that note stays last.
 */
export function withPhoneLine(message: string, line: string | null, mercuryRetrograde: boolean): string {
  if (!line) return message;
  if (!mercuryRetrograde) return `${message} ${line}`;
  const scrambled = scramble(line);
  if (message.endsWith(RETRO_SUFFIX)) return `${message.slice(0, -RETRO_SUFFIX.length)} ${scrambled}${RETRO_SUFFIX}`;
  return `${message} ${scrambled}`;
}

export function allPhoneLines(): string[] {
  const lines: string[] = [PHONE_LABEL, ...HUB_LABELS, HUB_TITLE, GLOBE_TITLE];
  for (const topic of Object.values(TOPICS)) lines.push(topic.label, topic.clipping, ...topic.posts);
  lines.push(...FEED_AUTHORS, ...NOTE_THOUGHTS, NOTE_TODO, NOTE_DONE, ...PLANNED_SOLO, ...PLANNED_WITH);
  for (const list of Object.values(NOTE_REMINDERS)) lines.push(...list);
  for (const list of Object.values(RECEIPT_ITEMS)) lines.push(...list);
  lines.push(...RECEIPT_REASONS, RECEIPT_SHARED, EARN_LINE, EARN_MILESTONE, EARN_EARLY, EARN_REASON, WALLET_NOTE);
  lines.push(...Object.values(PHOTO_CAPTIONS), MESSAGE_INTEREST, MESSAGE_BOOKMARK, DIARY_INTEREST, DIARY_BOOKMARK);
  lines.push(LOCK_NEW_ONE, LOCK_NEW_MANY, LOCK_NOTHING_NEW, LOCK_FIRST, PHONE_BUTTON_NEW, LOCK_MORE, HOME_LATEST, HOME_PHOTO);
  return lines;
}
