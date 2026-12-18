import type { VoiceBrief } from "../brief";
import { hasSwearing } from "../profanity";
import { pickIndex } from "../seed";
import { awayPhraseOfLine, presenceOfLine, type Presence } from "../status";
import { fillGossip, GOSSIP } from "../synastry";
import {
  AMBIENT, AMBIENT_ANY, AWAY_WHAT, ambientSentence, ASLEEP_ASIDE, COMPLETED_GOAL, EVENT_LINE, GOSSIP_INTROS, INTEREST_LINE, isLocalOnly, LANGUAGE_BYE, LANGUAGE_FIRM, MAX_SEGS, NO_DIARY, NO_FRIEND, NUDGES, OPENING_ASLEEP, OPENING_AWAY, OPENING_HOME,
  PICK_UP, POOLS, segFor, SKY_EVENT_TAIL, SKY_FORWARD, SKY_RETRO, SLEEPY_WHAT, type LineSpec, type PooledIntent, type Seg,
} from "./lineParts";
import { dress, dressParts, greeting, mercuryVoice, REDO, retrogradeQuirk, signOff, type MercuryVoice } from "./mercurySpeech";

/**
 * R1 scripted reply engine (decision D7). No model, no server, no key. It answers from the
 * `VoiceBrief` plus Mercury's speech pattern, and it is deterministic: the same companion, date and
 * conversation and rotation position always get the same replies.
 */

import { blockedCallLanguage } from "./callLanguage";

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
  | "smalltalk"
  /** The player swore. A kind, in-character nudge; the words are never repeated back. */
  | "language";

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
  language: null,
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
  rotation?: number;
  prompt?: "rough" | "good" | "tired" | "highlight" | "listen";
  /** Swears this call: the first gets a gentle nudge, the second a firm one, the third ends the call. */
  swears: number;
};

/** line rebuilds exactly what is spoken from template ids, for the voice route; null means the browser voice speaks it. */
export type CallReply = { intent: Intent; text: string; spoken: string; quirk: boolean; line: LineSpec | null; /** The Starling hangs up after this line. */ hangUp?: boolean };

/** Swears in one call before the Starling hangs up. */
export const SWEAR_STRIKES = 3;

export const MAX_USER_CHARS = 280;

export function newCallState(): CallState {
  return { turn: 0, used: {}, topics: [], last: null, swears: 0 };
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

/** A piece of a reply: the words, and the template segments that rebuild exactly those words on the server. */
type Frag = { text: string; segs: Seg[]; /** Words the server cannot rebuild (the Starling's own diary, or where it was born): the browser voice says these. */ local?: true };

function ambientFor(ctx: CallContext, state: CallState): string | null {
  if (ctx.asleep) return takeFrom(ASLEEP_ASIDE, "asleep", ctx, state);
  if (ctx.presence !== "away") return null;
  const pool = (ctx.awayPhrase ? AMBIENT[ctx.awayPhrase] : undefined) ?? AMBIENT_ANY;
  return takeFrom(pool, `ambient|${ctx.awayPhrase ?? "any"}`, ctx, state);
}

function ambientFrag(raw: string): Frag {
  return { text: ambientSentence(raw), segs: [segFor(raw, {}, { ambient: true })] };
}

function valuesFor(ctx: CallContext, extra: Record<string, string> = {}): Record<string, string> {
  const { brief } = ctx;
  return {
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
}

function fill(template: string, ctx: CallContext, extra: Record<string, string> = {}): string {
  const values = valuesFor(ctx, extra);
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);
}

/** A chosen template, filled in, plus the segment that lets the server say the same words. */
function piece(template: string, ctx: CallContext, extra: Record<string, string> = {}): Frag {
  if (isLocalOnly(template)) return { text: fill(template, ctx, extra), segs: [], local: true };
  return { text: fill(template, ctx, extra), segs: [segFor(template, valuesFor(ctx, extra))] };
}

function joinFrags(...frags: Frag[]): Frag {
  return { text: frags.map((frag) => frag.text).join(" "), segs: frags.flatMap((frag) => frag.segs), ...(frags.some((frag) => frag.local) ? { local: true as const } : {}) };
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
  return pool[(start + count + (state.rotation ?? 0)) % pool.length] as T;
}

// ---- Building one reply ------------------------------------------------------------------------

function skyFrag(ctx: CallContext, state: CallState): Frag {
  const { brief } = ctx;
  const withEvent = brief.eventSentence ? `${brief.eventSentence} ${SKY_EVENT_TAIL}` : null;
  const candidates: string[] = [...POOLS.sky];
  if (withEvent) candidates.push(withEvent);
  candidates.push(brief.mercuryRetrograde ? SKY_RETRO : SKY_FORWARD);
  const chosen = takeFrom(candidates, "sky", ctx, state);
  if (withEvent !== null && chosen === withEvent && brief.eventSentence) {
    return joinFrags(piece(EVENT_LINE, ctx, { event: brief.eventSentence }), piece(SKY_EVENT_TAIL, ctx));
  }
  return piece(chosen, ctx);
}

function gossipFrag(ctx: CallContext, state: CallState): Frag {
  const { relationships } = ctx.brief;
  if (relationships.length === 0) return piece(takeFrom(NO_FRIEND, "gossip|none", ctx, state), ctx);
  const combos = relationships.flatMap((relation) => (relation.tags.length > 0 ? relation.tags : ["easy-company"]).map((tag) => ({ name: relation.withName, tag })));
  const count = state.used["gossip"] ?? 0;
  state.used["gossip"] = count + 1;
  const start = pickIndex(`${ctx.id}|${ctx.date}|call|gossip`, combos.length);
  const combo = combos[(start + count) % combos.length] ?? combos[0];
  const lines = GOSSIP[combo?.tag ?? "easy-company"] ?? GOSSIP["easy-company"] ?? [];
  const lineStart = pickIndex(`${ctx.id}|${ctx.date}|call|gossip-line|${combo?.name ?? ""}`, lines.length);
  const line = lines[(lineStart + Math.floor(count / combos.length)) % lines.length] ?? "";
  const who = combo?.name ?? "someone";
  const intro = piece(takeFrom(GOSSIP_INTROS, "gossip|intro", ctx, state), ctx);
  return joinFrags(intro, { text: fillGossip(line, who), segs: [segFor(line, { name: who })] });
}

function bodyFor(intent: PooledIntent | "gossip", ctx: CallContext, state: CallState): Frag {
  const { brief } = ctx;
  if (intent === "gossip") return gossipFrag(ctx, state);
  if (intent === "sky") return skyFrag(ctx, state);
  if (intent === "dayStory") {
    const count = state.used["dayStory"] ?? 0;
    state.used["dayStory"] = count + 1;
    const entry = brief.recentDiary[brief.recentDiary.length - 1 - (count % Math.max(1, brief.recentDiary.length))];
    if (!entry) return piece(takeFrom(NO_DIARY, "diary|none", ctx, state), ctx);
    return { text: fill(takeFrom(POOLS.dayStory, "dayStory|lead", ctx, state), ctx, { diary: entry.text }), segs: [], local: true };
  }
  if (intent === "about") return piece(takeFrom(POOLS.about, "about", ctx, state), ctx, { core: lowerFirst(brief.core) });
  if (intent === "whatDoing" && ctx.presence === "away") {
    const sound = ambientFor(ctx, state);
    const line = piece(takeFrom(AWAY_WHAT, "whatDoing|away", ctx, state), ctx, { Away: sentenceStart(ctx.awayPhrase ?? "out") });
    return sound ? joinFrags(line, ambientFrag(sound)) : line;
  }
  if (intent === "whatDoing" && ctx.asleep) return piece(takeFrom(SLEEPY_WHAT, "whatDoing|asleep", ctx, state), ctx);
  if (intent === "goal" && brief.milestone.completedGoal && (state.used["goal"] ?? 0) === 0) {
    state.used["goal"] = 1;
    return piece(COMPLETED_GOAL, ctx, { done: brief.milestone.completedGoal });
  }
  if (intent === "smalltalk") {
    const pool: string[] = [...POOLS.smalltalk];
    if (ctx.interest) pool.push(INTEREST_LINE);
    return piece(takeFrom(pool, "smalltalk", ctx, state), ctx, { nudge: takeFrom(NUDGES, "nudge", ctx, state) });
  }
  return piece(takeFrom(POOLS[intent], intent, ctx, state), ctx);
}

/** Alternate short pickups with Mercury greetings, keeping the rotation across midnight. */
export function openingLine(ctx: CallContext, state: CallState, position = 0): CallReply {
  state.rotation = position;
  const index = Math.floor(position / 2);
  if (position % 2) {
    const pool = ctx.asleep ? PICK_UP.asleep : ctx.presence === "away" ? PICK_UP.away : PICK_UP.home;
    const line = pool[(pickIndex(ctx.id, pool.length) + index) % pool.length]!;
    return finish("hello", piece(line, ctx), ctx, state, false);
  }
  const hellos = ctx.voice.profile.hellos;
  const first = hellos.indexOf(greeting(ctx.voice, ctx.id));
  const hello = piece(hellos[(first + index) % hellos.length]!, ctx);
  if (index % 2) return finish("hello", hello, ctx, state, false);
  let where: Frag;
  if (ctx.asleep) where = piece(takeFrom(OPENING_ASLEEP, "open|asleep", ctx, state), ctx);
  else if (ctx.presence === "away") where = joinFrags(piece(takeFrom(OPENING_AWAY, "open|away", ctx, state), ctx), ambientFrag(ambientFor(ctx, state) ?? ""));
  else where = piece(takeFrom(OPENING_HOME, "open|home", ctx, state), ctx);
  return finish("hello", joinFrags(hello, { ...where, text: where.text.trim() }), ctx, state, false);
}

function specOf(segs: Seg[], extra: { soft?: boolean; redo?: number }): LineSpec | null {
  if (segs.length === 0 || segs.length > MAX_SEGS) return null;
  return { segs, ...(extra.soft ? { soft: true as const } : {}), ...(extra.redo !== undefined && extra.redo >= 0 ? { redo: extra.redo } : {}) };
}

function finish(intent: Intent, body: Frag, ctx: CallContext, state: CallState, dressed: boolean): CallReply {
  const turn = state.turn;
  state.turn += 1;
  let text = body.text;
  let segs = body.segs;
  if (dressed) {
    text = dress(ctx.voice, body.text, turn);
    const { lead, tail } = dressParts(ctx.voice, turn);
    const first = body.segs[0];
    const lowered = lead !== "" && /[,:]$/.test(lead) && first !== undefined;
    segs = [
      ...(lead ? [segFor(lead, {})] : []),
      ...body.segs.map((seg, index) => (index === 0 && lowered ? { ...seg, lower: true as const } : seg)),
      ...(tail ? [segFor(tail, {})] : []),
    ];
  }
  const soft = dressed && ctx.voice.cadence === "soft";
  const spec = (extra: { soft?: boolean; redo?: number }): LineSpec | null => (body.local ? null : specOf(segs, extra));
  if (!ctx.brief.mercuryRetrograde) return { intent, text, spoken: text, quirk: false, line: spec({ soft }) };
  const quirky = retrogradeQuirk(text, turn, `${ctx.id}|${ctx.date}`);
  const redo = quirky.quirk ? REDO.findIndex((candidate) => quirky.spoken.startsWith(`${candidate} `)) : -1;
  return { intent, text: quirky.shown, spoken: quirky.spoken, quirk: quirky.quirk, line: quirky.quirk && redo < 0 ? null : spec({ soft, redo }) };
}

/** One reply to what the player typed or said. Mutates `state` (turn count, pools used, topics touched). */
export function respond(ctx: CallContext, state: CallState, raw: string): CallReply {
  const said = cleanUserText(raw);
  const local = (text: string): CallReply => {
    state.turn++;
    state.last = "smalltalk";
    return { intent: "smalltalk", text, spoken: text, line: null, quirk: false };
  };
  const lower = said.toLowerCase().replace(/’/g, "'")
    .replace(/\bi(?:'m|m| am) feeling\b/g, "i feel")
    .replace(/\bim\b/g, "i'm");
  const prompt = state.prompt;
  state.prompt = undefined;
  let intent: Intent = hasSwearing(said) || blockedCallLanguage(said) ? "language" : classifyIntent(lower);
  if (intent !== "goodbye") {
    if (/\b(?:i(?:'m| am| feel| felt) (?:really |so )?(?:sad|upset|anxious|stressed|lonely|angry|not ok(?:ay)?|not happy)|(?:rough|bad|hard|awful) day|not a good day)\b/.test(lower)) {
      state.prompt = "rough";
      return local("That sounds hard. Want to talk it through, or shall I distract you with a story?");
    }
    if (/\bi(?:'m| am| feel) (?:really |so )?(?:tired|exhausted|sleepy)\b/.test(lower)) {
      state.prompt = "tired";
      return local("We can take it slow. Want to hear about the sky, or say goodnight?");
    }
    if (/\b(?:i(?:'m| am| feel) (?:really |so )?(?:happy|excited)|(?:great|amazing|good) day)\b/.test(lower)) {
      state.prompt = "good";
      return local("Oh, I like the sound of that! What was the best bit?");
    }
    if (prompt === "rough" && /\b(?:story|distract|distraction)\b/.test(lower)) intent = "dayStory";
    else if (prompt === "rough" && /\b(?:talk|listen|vent)\b/.test(lower)) {
      state.prompt = "listen";
      return local("I’m listening. What part of today was the hardest?");
    } else if (prompt === "listen" && (intent === "smalltalk" || intent === "dayStory")) {
      state.prompt = "rough";
      return local("Thanks for telling me. We can keep talking or switch to a story.");
    } else if (prompt === "good" && ["smalltalk", "dayStory", "gossip"].includes(intent)) {
      state.prompt = "highlight";
      return local("That sounds worth celebrating. Want to hear my highlight too?");
    } else if (prompt === "highlight" && /^(?:yes|yeah|sure|please|yep)\b/.test(lower)) intent = "dayStory";
    else if (prompt === "highlight" && /\b(?:no|nah|nope)\b/.test(lower)) return local("All yours. What else is on your mind?");
    else if (state.last && /^(?:tell me more|more|go on|what else|and then|another one)[.!? ]*$/.test(lower) &&
      ["sky", "dayStory", "goal", "gossip", "about", "whatDoing", "howAreYou"].includes(state.last)) intent = state.last;
  }
  const topic = INTENT_TOPIC[intent];
  if (topic && !state.topics.includes(topic)) state.topics.push(topic);
  if (intent === "language") {
    state.swears += 1;
    state.last = intent;
    const pool = state.swears >= SWEAR_STRIKES ? LANGUAGE_BYE : state.swears === 2 ? LANGUAGE_FIRM : POOLS.language;
    const reply = finish("language", piece(takeFrom(pool, `language|${Math.min(state.swears, SWEAR_STRIKES)}`, ctx, state), ctx), ctx, state, false);
    return state.swears >= SWEAR_STRIKES ? { ...reply, hangUp: true } : reply;
  }
  if (intent === "goodbye") {
    state.last = intent;
    return finish("goodbye", piece(signOff(ctx.voice, `${ctx.id}|${ctx.date}|${state.turn}`), ctx), ctx, state, false);
  }
  let body = bodyFor(intent, ctx, state);
  // Away or half asleep: a background sound on every other reply, so the place stays in the call.
  if ((ctx.presence === "away" || ctx.asleep) && state.turn % 2 === 1 && intent !== "whatDoing") {
    const aside = ambientFor(ctx, state);
    if (aside) body = joinFrags(body, ambientFrag(aside));
  }
  state.last = intent;
  return finish(intent, body, ctx, state, true);
}

/** Every line the engine can say, with placeholders filled, for the banned-wording test. */
export function allCallLines(ctx: CallContext): string[] {
  const out: string[] = [];
  const dummy: Record<string, string> = { diary: "I walked the reef.", nudge: NUDGES[0], done: "mapped the reef", Away: "Out on the reef", core: lowerFirst(ctx.brief.core) };
  const pools: readonly (readonly string[])[] = [...Object.values(POOLS), ...Object.values(PICK_UP), LANGUAGE_FIRM, LANGUAGE_BYE, NO_FRIEND, NO_DIARY, OPENING_HOME, OPENING_AWAY, OPENING_ASLEEP, ASLEEP_ASIDE, AMBIENT_ANY, NUDGES, GOSSIP_INTROS, SLEEPY_WHAT, AWAY_WHAT];
  for (const pool of pools) for (const template of pool) out.push(fill(template, ctx, dummy));
  for (const pool of Object.values(AMBIENT)) out.push(...pool);
  out.push(SKY_EVENT_TAIL, INTEREST_LINE.replace("{interest}", "lighthouse songs"));
  return out;
}

// ---- Quick replies -------------------------------------------------------------------------------

/** Tap-to-say prompts, in the order a phone call tends to go. Each maps to an intent the engine understands. */
const QUICK: readonly [Intent, string][] = [
  ["howAreYou", "How are you?"],
  ["whatDoing", "What are you up to?"],
  ["dayStory", "How was your day?"],
  ["goal", "How's your goal going?"],
  ["gossip", "Any gossip?"],
  ["sky", "What's the sky doing?"],
  ["cheer", "Proud of you"],
];

/** Up to three prompts for topics not touched yet, then a goodbye once the chat has had a few turns. */
export function quickReplies(topics: readonly string[], userTurns: number): string[] {
  const fresh = QUICK.filter(([intent]) => !topics.includes(INTENT_TOPIC[intent] ?? "")).map(([, text]) => text);
  const picks = fresh.slice(0, 3);
  if (userTurns >= 3 || picks.length < 3) picks.push("Bye for now");
  return picks;
}
