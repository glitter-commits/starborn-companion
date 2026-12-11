import type { VoiceBrief } from "../brief";
import { pickIndex } from "../seed";
import { awayPhraseOfLine, presenceOfLine, type Presence } from "../status";
import { fillGossip, GOSSIP } from "../synastry";
import { dress, greeting, mercuryVoice, retrogradeQuirk, signOff, type MercuryVoice } from "./mercurySpeech";

/**
 * R1 scripted reply engine (decision D7). No model, no server, no key. It answers from the
 * `VoiceBrief` plus Mercury's speech pattern, and it is deterministic: the same companion, date and
 * conversation always get the same replies. Nothing here asks the player to come back, nothing counts
 * calls, and nothing is a reward.
 */

export type Intent =
  | "hello"
  | "howAreYou"
  | "whatDoing"
  | "dayStory"
  | "goal"
  | "cheer"
  | "gossip"
  | "sky"
  | "about"
  | "thanks"
  | "goodbye"
  | "smalltalk";

/** Plain-English topic names the end-of-call summary can list. */
export const INTENT_TOPIC: Record<Intent, string | null> = {
  hello: null,
  howAreYou: "how the day feels",
  whatDoing: "what they were up to",
  dayStory: "the diary",
  goal: "the goal",
  cheer: "a bit of cheering",
  gossip: "the neighbours",
  sky: "the sky",
  about: "who they are",
  thanks: null,
  goodbye: null,
  smalltalk: null,
};

export type CallContext = {
  id: string;
  /** Local civil date in the companion's zone. Part of every seed, so a new day sounds new. */
  date: string;
  brief: VoiceBrief;
  voice: MercuryVoice;
  presence: Presence;
  awayPhrase: string | null;
  asleep: boolean;
  /** Something they follow on StarFeed, if the phone found one, e.g. "the old lighthouse songs". */
  interest: string | null;
};

export type CallState = {
  /** Companion turns spoken so far, including the opening line. */
  turn: number;
  /** How many times each pool has been used this call. Walks a pool in order, so nothing repeats until it is used up. */
  used: Record<string, number>;
  /** Topics touched, in order, without repeats. */
  topics: string[];
  /** Last intent, so a repeated question gets a different angle. */
  last: Intent | null;
};

export type CallReply = { intent: Intent; text: string; spoken: string; quirk: boolean };

export const MAX_USER_CHARS = 280;

export function newCallState(): CallState {
  return { turn: 0, used: {}, topics: [], last: null };
}

export function buildCallContext(input: { id: string; date: string; brief: VoiceBrief; mercuryLongitude: number; interest?: string | null }): CallContext {
  const { brief } = input;
  const presence = presenceOfLine(brief.status);
  return {
    id: input.id,
    date: input.date,
    brief,
    voice: mercuryVoice(input.mercuryLongitude),
    presence,
    awayPhrase: presence === "away" ? awayPhraseOfLine(brief.status) : null,
    asleep: /^asleep/i.test(brief.status.trim()),
    interest: input.interest ?? null,
  };
}

// ---- Understanding what was said ----------------------------------------------------------------

const RULES: readonly [Intent, RegExp][] = [
  ["goodbye", /\b(bye|goodbye|good ?night|night night|gotta go|got to go|have to go|talk (to you )?later|speak (to you )?soon|see you|hang up|going to bed|heading off|sweet dreams)\b/],
  ["thanks", /\b(thanks|thank you|cheers|appreciate (it|you))\b/],
  ["cheer", /\b(proud of you|believe in you|you can do it|you(?:'ve| have)? got this|go you|keep going|well done|good job|great job|rooting for you|cheering|love you|you(?:'re| are) (doing )?(amazing|great|brilliant|wonderful|incredible))\b/],
  ["howAreYou", /\b(how are you|how're you|how are things|how(?:'s| is) it going|how do you feel|you (ok|okay|alright|all right)\b|are you (ok|okay|alright|all right|well)|how(?:'s| is) your (mood|heart)|how you doing|how have you been|feeling)\b/],
  ["whatDoing", /\b(what are you (doing|up to)|what(?:'s| is) up|where are you|what(?:'s| is) that (noise|sound)|what can i hear|are you busy|what(?:'s| is) going on)\b/],
  ["about", /\b(who are you|your name|about yourself|tell me about you|where (are you )?from|where were you born|birthday|born)\b/],
  ["dayStory", /\b(your day|today|yesterday|this week|diary|journal|what did you do|been up to|happened|story)\b/],
  ["goal", /\b(goals?|milestones?|dreams?|plans?|working (on|toward|towards)|ambitions?|projects?|progress|aiming)\b/],
  ["gossip", /\b(gossip|friends?|neighbou?rs?|who have you seen|seen anyone|anyone new|other companions?|everyone|the others|who(?:'s| is) around)\b/],
  ["sky", /\b(sky|stars?|moon|sun|planets?|mercury|venus|mars|jupiter|saturn|retrograde|chart|horoscope|zodiac|rising|ascendant|astrolog\w*|signs?|transit|constellations?)\b/],
  ["hello", /^\W*(hi|hello|hey|hiya|yo|morning|good (morning|afternoon|evening)|g'?day|oi)\b/],
];

export function classifyIntent(text: string): Intent {
  const lower = text.toLowerCase();
  for (const [intent, pattern] of RULES) if (pattern.test(lower)) return intent;
  return "smalltalk";
}

export function cleanUserText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, MAX_USER_CHARS);
}

// ---- Words ---------------------------------------------------------------------------------------

const AMBIENT: Record<string, readonly string[]> = {
  "out on the reef": ["the water is slapping the rocks right behind me", "there's a gull arguing with the wind over my shoulder", "you can probably hear the reef clicking as the tide drops"],
  "out on the path": ["the wind keeps flattening the grass beside me", "my boots are crunching on the path, you might hear it", "somewhere behind me a gate keeps swinging in the breeze"],
  "in the garden": ["the trellis is creaking a little behind me", "there's a trowel clinking against a pot, sorry about that", "a bee has decided my sleeve is interesting, you may hear it"],
  "out at the pier": ["the ropes are knocking against the wood behind me", "gulls and the slap of water, you can probably hear both", "the pier boards creak every time I shift my weight"],
  "down at the water": ["the waves are rolling in right at my feet", "there's a lapping sound under everything, that's the water", "the tide is humming along, you may hear it"],
};

const AMBIENT_ANY = ["there's weather happening behind me, you may hear it", "it's a bit breezy out here, sorry for the noise"] as const;

const ASLEEP_ASIDE = [
  "(I'm half asleep, so forgive any slow words)",
  "(the lamp is ticking as it cools, you might hear it)",
  "(speaking softly, the house is asleep)",
] as const;

function ambientFor(ctx: CallContext, state: CallState): string | null {
  if (ctx.asleep) return takeFrom(ASLEEP_ASIDE, "asleep", ctx, state);
  if (ctx.presence !== "away") return null;
  const pool = (ctx.awayPhrase ? AMBIENT[ctx.awayPhrase] : undefined) ?? AMBIENT_ANY;
  return takeFrom(pool, `ambient|${ctx.awayPhrase ?? "any"}`, ctx, state);
}

/** A sentence-shaped aside, e.g. "Sorry, the water is slapping the rocks behind me." */
function ambientSentence(raw: string): string {
  if (raw.startsWith("(")) return raw;
  return `${raw.charAt(0).toUpperCase()}${raw.slice(1)}.`;
}

const OPENING_HOME = [
  "I'm at home. {Status}.",
  "I'm indoors, and the line's clear. {Status}.",
  "Home, mostly. {Status}.",
] as const;

const OPENING_AWAY = [
  "I'm {away} right now, and I picked up anyway.",
  "Fair warning: I'm {away}, so the line may wobble.",
  "I'm {away}, but I'm all yours for a bit.",
] as const;

const OPENING_ASLEEP = [
  "You've caught me half asleep, and that's fine.",
  "I'm up, sort of. Speak softly and I'll manage.",
  "I'm only just awake, so be patient with my sentences.",
] as const;

function fill(template: string, ctx: CallContext, extra: Record<string, string> = {}): string {
  const { brief } = ctx;
  const values: Record<string, string> = {
    status: lowerFirst(brief.status),
    Status: brief.status,
    away: ctx.awayPhrase ?? "out",
    mood: brief.mood.toLowerCase(),
    moon: brief.moonSignToday,
    sun: brief.sunSign,
    natalMoon: brief.moonSign,
    rising: brief.risingSign,
    goal: brief.milestone.goal,
    step: String(brief.milestone.step),
    steps: String(brief.milestone.stepCount),
    stepLabel: brief.milestone.stepLabel,
    place: brief.placeLabel,
    name: brief.name,
    interest: ctx.interest ?? "",
    mercury: ctx.voice.sign,
    ...extra,
  };
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);
}

function sentenceStart(text: string): string {
  return text.length > 0 ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

function lowerFirst(text: string): string {
  return text.length > 0 ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

/**
 * Walks a pool in a seeded order. The start depends on the companion and the day, and each use
 * moves on by one, so a pool never repeats a line until every line in it has been used.
 */
function takeFrom<T extends string>(pool: readonly T[], key: string, ctx: CallContext, state: CallState): T {
  const count = state.used[key] ?? 0;
  state.used[key] = count + 1;
  const start = pickIndex(`${ctx.id}|${ctx.date}|call|${key}`, pool.length);
  return pool[(start + count) % pool.length] as T;
}

// ---- Reply pools (6 or more each, so a repeated question gets a fresh answer) --------------------

type PooledIntent = Exclude<Intent, "goodbye" | "gossip">;

const POOLS: Record<PooledIntent, readonly string[]> = {
  hello: [
    "Hello again. It's good to have you on the line.",
    "Hi. I'm here, and I've got time.",
    "Hey. Ask me anything, or just keep me company.",
    "Hello. I'm listening.",
    "Hi there. Nothing urgent on my end, so take your time.",
    "Hello. This is a nice way to spend a few minutes.",
  ],
  howAreYou: [
    "The honest answer: {mood}.",
    "I'm {mood}, if you want it plain.",
    "Mood-wise, {mood}. The Moon's in {moon}, so that tracks.",
    "Fine, and slightly {mood}. How are you?",
    "I'd say {mood}. The Moon in {moon} does that to me.",
    "Mostly {mood}. It's an easy sort of day to be this way.",
    "Good, in a {mood} way. Thank you for asking.",
  ],
  whatDoing: [
    "Right now: {status}. That's the whole report.",
    "{Status}. That's what you've interrupted, and I don't mind.",
    "Ask me later and it'll be something else, but now it's this: {status}.",
    "Mostly this: {status}. It's a small life and I like it.",
    "{Status}. It's less exciting than it sounds, and more exciting than it looks.",
    "Same as the status says: {status}.",
  ],
  dayStory: [
    "Last thing I wrote down was this: {diary}",
    "From the diary: {diary}",
    "If you want the proper version, my diary says: {diary}",
    "I put it in the notebook like this: {diary}",
    "The latest page reads: {diary}",
    "I wrote this one down: {diary}",
  ],
  goal: [
    "I'm trying to {goal}. Right now I'm on step {step} of {steps}: \"{stepLabel}.\"",
    "The goal is to {goal}. Step {step} of {steps}, and it goes at its own speed.",
    "Still working to {goal}. I'm at \"{stepLabel}.\" That's step {step}.",
    "To {goal}, that's the plan. Today's step is the one that goes: \"{stepLabel}.\"",
    "Step {step} of {steps} on the way to {goal}. No deadline. It gets done when it gets done.",
    "I keep coming back to it: {goal}. Where I'm up to is \"{stepLabel}.\"",
  ],
  cheer: [
    "That landed. Thank you. I'll carry it for the next step of the goal.",
    "Oh, that's kind. I feel taller. Back to the work with that in my pocket.",
    "Thank you. I'll put that somewhere I can find it on a heavy day.",
    "That's the nicest thing I've heard since the kettle came to a boil. Thank you.",
    "You're good for me. Back to {goal}, a little braver.",
    "Thank you. I believe you, which is rare for me.",
  ],
  sky: [
    "The Moon's in {moon} today. My own is in {natalMoon}, so I notice.",
    "Sun in {sun}, Moon in {natalMoon}, rising {rising}. That's me, as the sky had it.",
    "My Mercury is in {mercury}, which is why I talk like this.",
    "Look up when you can: the Moon's in {moon}. It's doing quiet work today.",
    "I'm {sun} at heart, {natalMoon} in my feelings, and {rising} on the doorstep. It explains a lot.",
    "The sky is a slow clock, and today it says {moon}.",
  ],
  about: [
    "I'm {name}. I was born in {place}, Sun in {sun}, Moon in {natalMoon}, rising {rising}.",
    "{name}. Sun {sun}, Moon {natalMoon}, rising {rising}. It's the short introduction.",
    "I'm {name}, from {place}. The sky chose most of the rest.",
    "I'm {name}. Mercury in {mercury} does the talking, which you've probably noticed.",
    "{name}, born under {sun} in {place}. I live on the island either way.",
    "I'm {name}. The sky's short summary of me: {core}.",
  ],
  thanks: [
    "Any time. Really.",
    "Of course. It's easy with you.",
    "You're welcome. I mean it.",
    "No need to thank me, but I'll take it.",
    "Happy to. It keeps the line warm.",
    "That's kind of you to say.",
  ],
  smalltalk: [
    "Mm, tell me more. I like how that sounds.",
    "I'm not sure I've got a clever answer, but I'm glad you said it.",
    "Interesting. I'm turning that over. {nudge}",
    "That's a good one. Ask me about the goal, the sky, or the diary if you like, or just keep talking.",
    "I can't promise a wise reply, only a listening one. {nudge}",
    "Hm. I hadn't thought about it like that. Go on.",
    "That's the kind of thing I'd write in the diary. {nudge}",
    "Say a bit more? I like hearing you think out loud.",
  ],
};

const NUDGES = [
  "Ask me how I'm doing, or what I'm up to.",
  "You could ask about my goal, if you like.",
  "I'm always happy to talk about the sky.",
  "Or ask who I've seen about the island.",
] as const;

const NO_FRIEND = [
  "It's mostly just me, the pier and the kettle for now. Quiet suits me.",
  "I haven't got much gossip. The island's been peaceful, and I'm not complaining.",
  "Nobody else on this device yet, so there's no gossip. I'm making my own.",
  "Just me and the weather lately. It's restful.",
  "No news from the neighbours. That's news in itself.",
  "Quiet on the gossip front. I'll tell you if it changes.",
] as const;

const NO_DIARY = [
  "My diary's quiet right now. The pages fill in as the days go.",
  "Nothing written down yet worth reading out. The notebook's patient.",
  "I haven't written anything lately. That's fine. Days don't need to be written to count.",
  "The notebook's blank for now, and I'm easy about it.",
  "No page to read out, but I can tell you the day's mood: {mood}.",
  "Nothing in the diary I'd call finished. Ask me again another day.",
] as const;


// ---- Building one reply ------------------------------------------------------------------------

const GOSSIP_INTROS = [
  "Since you asked:",
  "Island news, such as it is:",
  "Funny you should ask.",
  "Here's the latest.",
  "Between us:",
  "Well, this happened.",
] as const;

const SLEEPY_WHAT = [
  "Asleep, technically. You've woken me, and I'm glad you did.",
  "Mostly sleeping. I'm doing a very good job of it, until now.",
  "Sleeping, with the lamp still warm. It's a gentle sort of interruption.",
] as const;

const AWAY_WHAT = [
  "I'm {away}, and I picked up anyway.",
  "Right now I'm {away}. Can you hear it?",
  "I'm {away}. It's a good place to be talking from.",
  "{Away}, mostly standing still and looking around.",
  "I'm {away}, doing very little and enjoying it.",
  "{Away}. Don't mind the background.",
] as const;

const SKY_EVENT_TAIL = "That's today's sky, in the plainest terms.";

function skyLine(ctx: CallContext, state: CallState): string {
  const { brief } = ctx;
  const candidates: string[] = [...POOLS.sky];
  if (brief.eventSentence) candidates.push(`${brief.eventSentence} ${SKY_EVENT_TAIL}`);
  candidates.push(
    brief.mercuryRetrograde
      ? "Mercury is retrograde, so my words are a little wobbly. It passes."
      : "Mercury is moving forwards, so my words should behave.",
  );
  return fill(takeFrom(candidates, "sky", ctx, state), ctx);
}

function gossipBody(ctx: CallContext, state: CallState): string {
  const { relationships } = ctx.brief;
  if (relationships.length === 0) return takeFrom(NO_FRIEND, "gossip|none", ctx, state);
  const combos = relationships.flatMap((relation) => (relation.tags.length > 0 ? relation.tags : ["easy-company"]).map((tag) => ({ name: relation.withName, tag })));
  const count = state.used["gossip"] ?? 0;
  state.used["gossip"] = count + 1;
  const start = pickIndex(`${ctx.id}|${ctx.date}|call|gossip`, combos.length);
  const combo = combos[(start + count) % combos.length] ?? combos[0];
  const lines = GOSSIP[combo?.tag ?? "easy-company"] ?? GOSSIP["easy-company"] ?? [];
  const lineStart = pickIndex(`${ctx.id}|${ctx.date}|call|gossip-line|${combo?.name ?? ""}`, lines.length);
  const line = lines[(lineStart + Math.floor(count / combos.length)) % lines.length] ?? "";
  return `${takeFrom(GOSSIP_INTROS, "gossip|intro", ctx, state)} ${fillGossip(line, combo?.name ?? "someone")}`;
}

function bodyFor(intent: PooledIntent | "gossip", ctx: CallContext, state: CallState): string {
  const { brief } = ctx;
  if (intent === "gossip") return gossipBody(ctx, state);
  if (intent === "sky") return skyLine(ctx, state);
  if (intent === "dayStory") {
    const count = state.used["dayStory"] ?? 0;
    state.used["dayStory"] = count + 1;
    const entry = brief.recentDiary[brief.recentDiary.length - 1 - (count % Math.max(1, brief.recentDiary.length))];
    if (!entry) return fill(takeFrom(NO_DIARY, "diary|none", ctx, state), ctx);
    return fill(takeFrom(POOLS.dayStory, "dayStory|lead", ctx, state), ctx, { diary: entry.text });
  }
  if (intent === "about") return fill(takeFrom(POOLS.about, "about", ctx, state), ctx, { core: lowerFirst(brief.core) });
  if (intent === "whatDoing" && ctx.presence === "away") {
    const sound = ambientFor(ctx, state);
    const line = fill(takeFrom(AWAY_WHAT, "whatDoing|away", ctx, state), ctx, { Away: sentenceStart(ctx.awayPhrase ?? "out") });
    return sound ? `${line} ${ambientSentence(sound)}` : line;
  }
  if (intent === "whatDoing" && ctx.asleep) return takeFrom(SLEEPY_WHAT, "whatDoing|asleep", ctx, state);
  if (intent === "goal" && brief.milestone.completedGoal && (state.used["goal"] ?? 0) === 0) {
    state.used["goal"] = 1;
    return fill('I just wrapped one up: {done}. Now I\'m onto the next, which is to {goal}. Step {step} of {steps}: "{stepLabel}."', ctx, { done: brief.milestone.completedGoal });
  }
  if (intent === "smalltalk") {
    const pool: string[] = [...POOLS.smalltalk];
    if (ctx.interest) pool.push("I've been reading about {interest} lately. Ask me, I have opinions.");
    return fill(takeFrom(pool, "smalltalk", ctx, state), ctx, { nudge: takeFrom(NUDGES, "nudge", ctx, state) });
  }
  return fill(takeFrom(POOLS[intent], intent, ctx, state), ctx);
}

/** The line the companion says when the call connects. Mercury's greeting, then where they are. */
export function openingLine(ctx: CallContext, state: CallState): CallReply {
  const hello = greeting(ctx.voice, `${ctx.id}|${ctx.date}`);
  let where: string;
  if (ctx.asleep) where = fill(takeFrom(OPENING_ASLEEP, "open|asleep", ctx, state), ctx);
  else if (ctx.presence === "away") where = `${fill(takeFrom(OPENING_AWAY, "open|away", ctx, state), ctx)} ${ambientSentence(ambientFor(ctx, state) ?? "")}`;
  else where = fill(takeFrom(OPENING_HOME, "open|home", ctx, state), ctx);
  const plain = `${hello} ${where.trim()}`;
  return finish("hello", plain, ctx, state, false);
}

function finish(intent: Intent, plain: string, ctx: CallContext, state: CallState, dressed: boolean): CallReply {
  const turn = state.turn;
  state.turn += 1;
  const text = dressed ? dress(ctx.voice, plain, turn) : plain;
  if (!ctx.brief.mercuryRetrograde) return { intent, text, spoken: text, quirk: false };
  const quirky = retrogradeQuirk(text, turn, `${ctx.id}|${ctx.date}`);
  return { intent, text: quirky.shown, spoken: quirky.spoken, quirk: quirky.quirk };
}

/** One reply to what the player typed or said. Mutates `state` (turn count, pools used, topics touched). */
export function respond(ctx: CallContext, state: CallState, raw: string): CallReply {
  const said = cleanUserText(raw);
  const intent = classifyIntent(said);
  const topic = INTENT_TOPIC[intent];
  if (topic && !state.topics.includes(topic)) state.topics.push(topic);
  if (intent === "goodbye") {
    state.last = intent;
    return finish("goodbye", signOff(ctx.voice, `${ctx.id}|${ctx.date}|${state.turn}`), ctx, state, false);
  }
  let body = bodyFor(intent, ctx, state);
  // Away or half asleep: a background sound on every other reply, so the place stays in the call.
  if ((ctx.presence === "away" || ctx.asleep) && state.turn % 2 === 1 && intent !== "whatDoing") {
    const aside = ambientFor(ctx, state);
    if (aside) body = `${body} ${ambientSentence(aside)}`;
  }
  state.last = intent;
  return finish(intent, body, ctx, state, true);
}

/** Every line the engine can say, with placeholders filled, for the banned-wording test. */
export function allCallLines(ctx: CallContext): string[] {
  const out: string[] = [];
  const dummy: Record<string, string> = { diary: "I walked the reef.", nudge: NUDGES[0], done: "mapped the reef", Away: "Out on the reef", core: lowerFirst(ctx.brief.core) };
  const pools: readonly (readonly string[])[] = [...Object.values(POOLS), NO_FRIEND, NO_DIARY, OPENING_HOME, OPENING_AWAY, OPENING_ASLEEP, ASLEEP_ASIDE, AMBIENT_ANY, NUDGES, GOSSIP_INTROS, SLEEPY_WHAT, AWAY_WHAT];
  for (const pool of pools) for (const template of pool) out.push(fill(template, ctx, dummy));
  for (const pool of Object.values(AMBIENT)) out.push(...pool);
  out.push(SKY_EVENT_TAIL, "I've been reading about {interest} lately. Ask me, I have opinions.".replace("{interest}", "lighthouse songs"));
  return out;
}
