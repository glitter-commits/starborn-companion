import { GOSSIP } from "../synastry";
import type { Intent } from "./callEngine";
import { REDO, SIGN_VOICES } from "./mercurySpeech";

/**
 * The words a Starling can say on a call, as templates with ids, shared by the call engine (which
 * picks them and fills them in) and the voice route on the server (which rebuilds the line from the
 * ids and the parameters alone). The server never speaks text a client sent; it speaks only what
 * these templates produce, with parameters checked slot by slot. Pure data and pure functions.
 */

export const AMBIENT: Record<string, readonly string[]> = {
  "out on the reef": ["the water is slapping the rocks right behind me", "there's a gull arguing with the wind over my shoulder", "you can probably hear the reef clicking as the tide drops"],
  "out on the path": ["the wind keeps flattening the grass beside me", "my boots are crunching on the path, you might hear it", "somewhere behind me a gate keeps swinging in the breeze"],
  "in the garden": ["the trellis is creaking a little behind me", "there's a trowel clinking against a pot, sorry about that", "a bee has decided my sleeve is interesting, you may hear it"],
  "out at the pier": ["the ropes are knocking against the wood behind me", "gulls and the slap of water, you can probably hear both", "the pier boards creak every time I shift my weight"],
  "down at the water": ["the waves are rolling in right at my feet", "there's a lapping sound under everything, that's the water", "the tide is humming along, you may hear it"],
};

export const AMBIENT_ANY = ["there's weather happening behind me, you may hear it", "it's a bit breezy out here, sorry for the noise"] as const;

export const ASLEEP_ASIDE = [
  "(I'm half asleep, so forgive any slow words)",
  "(the lamp is ticking as it cools, you might hear it)",
  "(speaking softly, the house is asleep)",
] as const;

export const PICK_UP = {
  home: [
    "Oh, hi! How did your day go?",
    "Hang on, let me get comfy. There. What's up?",
    "You’ve got my full attention. What’s on your mind?",
    "Hi! Good news or a day we need to talk through?",
    "I was just looking out the window. How’s the sky where you are?",
    "Hey, you. Should we swap stories?",
    "Hello! You’re on speaker with me and a very interested moth.",
    "Oh good, it’s you. Settle a tiny debate for me?",
  ],
  away: [
    "Hey, can you hear me? I’m {away}.",
    "One second, I’m {away}. There, that’s better.",
    "Guess where I ended up? I’m {away}.",
    "Hi! You’ve caught me {away}. What’s happening?",
    "I found a quiet spot. I’m {away}, by the way.",
    "Hey! I’m {away}. Tell me what you’re up to.",
    "Can you hear the wind? I’ll cup my hand round the phone. I’m {away}.",
    "I’ve stopped somewhere with a view. Wish you could see it. I’m {away}.",
  ],
  asleep: [
    "Mm? Oh, it’s you. I was dreaming.",
    "Hang on. One eye’s open. That’ll do.",
    "I just answered the pillow by mistake. Hi.",
    "Hey. I’m still half in a dream. What’s up?",
    "Is it morning already? Wait, don’t tell me.",
    "Oh, hello. Let me find the light.",
    "Mm? I’m here. I was just halfway through a very good dream.",
  ],
} as const;

export const OPENING_HOME = [
  "I'm at home. {Status}.",
  "I'm indoors, and the line's clear. {Status}.",
  "Home, mostly. {Status}.",
] as const;

export const OPENING_AWAY = [
  "I'm {away} right now, and I picked up anyway.",
  "Fair warning: I'm {away}, so the line may wobble.",
  "I'm {away}, but I'm all yours for a bit.",
] as const;

export const OPENING_ASLEEP = [
  "You've caught me half asleep, and that's fine.",
  "I'm up, sort of. Speak softly and I'll manage.",
  "I'm only just awake, so be patient with my sentences.",
] as const;

export type PooledIntent = Exclude<Intent, "goodbye" | "gossip">;

export const POOLS: Record<PooledIntent, readonly string[]> = {
  hello: [
    "Hello again. It's good to have you on the line.",
    "Hi. I'm here, and I've got time.",
    "Hey. Ask me anything, or just keep me company.",
    "Hello. I'm listening.",
    "Hi there. Nothing urgent on my end, so take your time.",
    "Hello. This is a nice way to spend a few minutes.",
    "Oh, hello. Come and see what I’m up to.",
    "You’ve caught me mid-thought. It was a good one, too.",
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
  language: [
    "Ooh, language! Let's keep it kind on the island. What's really on your mind?",
    "Whoa, salty words. I'll pretend I didn't hear those. Tell me something nicer?",
    "My ears just went pink. Try that again, gentler?",
    "Hmm, not those words, please. I'm still listening, though.",
    "Let's leave those words at the shore. How's your day really going?",
    "Okay, deep breath. Whatever it is, you can tell me without the swearing.",
    "Let’s try that again, kindly.",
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

export const NUDGES = [
  "Ask me how I'm doing, or what I'm up to.",
  "You could ask about my goal, if you like.",
  "I'm always happy to talk about the sky.",
  "Or ask who I've seen about the island.",
] as const;

export const NO_FRIEND = [
  "It's mostly just me, the pier and the kettle for now. Quiet suits me.",
  "I haven't got much gossip. The island's been peaceful, and I'm not complaining.",
  "Nobody else on this device yet, so there's no gossip. I'm making my own.",
  "Just me and the weather lately. It's restful.",
  "No news from the neighbours. That's news in itself.",
  "Quiet on the gossip front. I'll tell you if it changes.",
] as const;

export const NO_DIARY = [
  "My diary's quiet right now. The pages fill in as the days go.",
  "Nothing written down yet worth reading out. The notebook's patient.",
  "I haven't written anything lately. That's fine. Days don't need to be written to count.",
  "The notebook's blank for now, and I'm easy about it.",
  "No page to read out, but I can tell you the day's mood: {mood}.",
  "Nothing in the diary I'd call finished. Ask me again another day.",
] as const;


export const GOSSIP_INTROS = [
  "Since you asked:",
  "Island news, such as it is:",
  "Funny you should ask.",
  "Here's the latest.",
  "Between us:",
  "Well, this happened.",
] as const;

export const SLEEPY_WHAT = [
  "Asleep, technically. You've woken me, and I'm glad you did.",
  "Mostly sleeping. I'm doing a very good job of it, until now.",
  "Sleeping, with the lamp still warm. It's a gentle sort of interruption.",
] as const;

export const AWAY_WHAT = [
  "I'm {away}, and I picked up anyway.",
  "Right now I'm {away}. Can you hear it?",
  "I'm {away}. It's a good place to be talking from.",
  "{Away}, mostly standing still and looking around.",
  "I'm {away}, doing very little and enjoying it.",
  "{Away}. Don't mind the background.",
] as const;

export const SKY_EVENT_TAIL = "That's today's sky, in the plainest terms.";


export const SKY_RETRO = "Mercury is retrograde, so my words are a little wobbly. It passes.";
export const SKY_FORWARD = "Mercury is moving forwards, so my words should behave.";
export const COMPLETED_GOAL = 'I just wrapped one up: {done}. Now I\'m onto the next, which is to {goal}. Step {step} of {steps}: "{stepLabel}."';
export const INTEREST_LINE = "I've been reading about {interest} lately. Ask me, I have opinions.";
export const EVENT_LINE = "{event}";

/** A sentence-shaped aside, e.g. "Sorry, the water is slapping the rocks behind me." */
export function ambientSentence(raw: string): string {
  if (raw.startsWith("(")) return raw;
  return `${raw.charAt(0).toUpperCase()}${raw.slice(1)}.`;
}

// ---- The template registry -----------------------------------------------------------------------

export const TEMPLATES = new Map<string, string>();
const IDS = new Map<string, string>();

function register(id: string, template: string): void {
  TEMPLATES.set(id, template);
  if (!IDS.has(template)) IDS.set(template, id);
}

/** Lines that say where the Starling was born stay on the device (the browser voice says them), so the place name never goes to the server. */
export function isLocalOnly(template: string): boolean {
  return template.includes("{place}");
}

function registerPool(name: string, pool: readonly string[]): void {
  pool.forEach((template, index) => {
    if (!isLocalOnly(template)) register(`${name}.${index}`, template);
  });
}

/** Second swear in one call: still kind, but firm. */
export const LANGUAGE_FIRM: readonly string[] = [
  "That's twice now. I'd really like us to keep it kind, okay?",
  "Hey, I mean it. No more of those words, please, or I'll have to go.",
  "I'm a bit hurt by that, honestly. One more and I'm hanging up.",
  "I’m happy to listen. I’d like you to speak kindly to me.",
];
/** Third swear: the Starling says goodbye and the call ends. */
export const LANGUAGE_BYE: readonly string[] = [
  "Okay, I'm going to hang up now. Call me back when you're feeling kinder.",
  "That's three. I'm off for now. We can try again later.",
  "I need a little quiet after that. Bye for now, call me when you're ready.",
  "I’m going to hang up now. We can talk another time.",
];
/**
 * The listening lines: what a Starling says when you tell it how you feel. They are fixed lines, so the
 * server voice can say them (19/12/2026). Only the line's id is sent, never what the player said.
 */
export const LISTENING = {
  rough: "That sounds hard. Want to talk it through, or shall I distract you with a story?",
  tired: "We can take it slow. Want to hear about the sky, or say goodnight?",
  good: "Oh, I like the sound of that! What was the best bit?",
  listen: "I\u2019m listening. What part of today was the hardest?",
  thanks: "Thanks for telling me. We can keep talking or switch to a story.",
  celebrate: "That sounds worth celebrating. Want to hear my highlight too?",
  yours: "All yours. What else is on your mind?",
} as const;
registerPool("p.listening", Object.values(LISTENING));
registerPool("p.languageFirm", LANGUAGE_FIRM);
registerPool("p.languageBye", LANGUAGE_BYE);

// The diary lines carry the Starling's own diary text, which the server cannot rebuild, so the browser voice says them.
for (const [name, pool] of Object.entries(POOLS)) if (name !== "dayStory") registerPool(`p.${name}`, pool);
Object.values(AMBIENT).forEach((pool, index) => registerPool(`a.${index}`, pool));
registerPool("p.ambientAny", AMBIENT_ANY);
registerPool("p.asleepAside", ASLEEP_ASIDE);
registerPool("p.openHome", OPENING_HOME);
registerPool("p.pickHome", PICK_UP.home);
registerPool("p.pickAway", PICK_UP.away);
registerPool("p.pickAsleep", PICK_UP.asleep);
registerPool("p.openAway", OPENING_AWAY);
registerPool("p.openAsleep", OPENING_ASLEEP);
registerPool("p.nudges", NUDGES);
registerPool("p.noFriend", NO_FRIEND);
registerPool("p.noDiary", NO_DIARY);
registerPool("p.gossipIntros", GOSSIP_INTROS);
registerPool("p.sleepyWhat", SLEEPY_WHAT);
registerPool("p.awayWhat", AWAY_WHAT);
registerPool("p.skyTail", [SKY_EVENT_TAIL]);
registerPool("p.skyMercury", [SKY_RETRO, SKY_FORWARD]);
register("x.completed", COMPLETED_GOAL);
register("x.interest", INTEREST_LINE);
register("x.event", EVENT_LINE);
for (const [sign, voice] of Object.entries(SIGN_VOICES)) {
  registerPool(`m.hello.${sign}`, voice.hellos);
  registerPool(`m.bye.${sign}`, voice.signoffs);
  registerPool(`m.lead.${sign}`, voice.leads);
  registerPool(`m.tail.${sign}`, voice.tails);
}
registerPool("m.redo", REDO);
for (const [tag, lines] of Object.entries(GOSSIP)) registerPool(`g.${tag}`, lines);

/** The id of a template the engine has just picked. Throws if the engine says something that is not registered. */
export function templateId(template: string): string {
  const id = IDS.get(template);
  if (!id) throw new Error("Call line is not a registered template");
  return id;
}

// ---- Line specs: what the client sends and the server rebuilds -----------------------------------

export type Params = Record<string, string | number>;
export type Seg = { id: string; p?: Params; lower?: true; ambient?: true };
export type LineSpec = { segs: Seg[]; soft?: true; redo?: number };

export const MAX_SEGS = 8;

export const INT_SLOTS: Record<string, readonly [number, number]> = { step: [1, 99], steps: [1, 99] };

export function placeholdersOf(template: string): string[] {
  return [...new Set([...template.matchAll(/\{(\w+)\}/g)].map((match) => match[1] as string))];
}

/** Turns one chosen template and its values into a segment, as the engine does while it speaks. */
export function segFor(template: string, values: Record<string, string>, flags: { lower?: true; ambient?: true } = {}): Seg {
  const seg: Seg = { id: templateId(template), ...flags };
  const keys = placeholdersOf(template);
  if (keys.length > 0) {
    const p: Params = {};
    for (const key of keys) {
      const raw = values[key] ?? "";
      if (key === "nudge") p[key] = NUDGES.indexOf(raw as (typeof NUDGES)[number]);
      else if (INT_SLOTS[key]) p[key] = Number(raw);
      else p[key] = raw;
    }
    seg.p = p;
  }
  return seg;
}
