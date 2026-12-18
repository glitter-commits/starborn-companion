import { elementOf, signIndex, SIGNS, type ElementName, type SignName } from "../format";
import { scramble } from "../reading";
import { pickIndex } from "../seed";
import livePack from "../data/starborn-live-content-pack.json";

/**
 * Mercury runs the voice (Kimi's locked rule, 12 Dec 2026): natal Mercury's sign and element decide
 * how a companion talks on a call. That is cadence and phrasing, greetings and sign-offs, and how the
 * browser voice is tuned. Mars still decides goals, Jupiter learning style, and so on; nothing here
 * touches them. Pure functions only, so every line is testable and the same companion always sounds the same.
 */

export type Cadence = "quick" | "measured" | "bright" | "soft";

export type SignVoice = {
  /** Short label shown on the call screen under the name. */
  vibe: string;
  /** Offsets added to the element's base speech tuning. */
  rate: number;
  pitch: number;
  hellos: readonly [string, string, string];
  signoffs: readonly string[];
  /** Small openers dropped in front of some replies. */
  leads: readonly [string, string, string];
  /** Small closers added to some replies. */
  tails: readonly string[];
};

const BASE: Record<ElementName, { rate: number; pitch: number; cadence: Cadence }> = {
  fire: { rate: 1.08, pitch: 1.04, cadence: "quick" },
  earth: { rate: 0.92, pitch: 0.94, cadence: "measured" },
  air: { rate: 1.1, pitch: 1.06, cadence: "bright" },
  water: { rate: 0.94, pitch: 1.0, cadence: "soft" },
};

/** Natural-sounding bounds for the browser voice. Anything outside these gets pulled back in. */
export const RATE_MIN = 0.85;
export const RATE_MAX = 1.15;
export const PITCH_MIN = 0.9;
export const PITCH_MAX = 1.1;

const BASE_VOICES: Record<SignName, SignVoice> = {
  Aries: {
    vibe: "Quick and bold, short sentences",
    rate: 0.03,
    pitch: 0.01,
    hellos: ["Hey! You rang. Good. Go.", "It's you. Perfect timing, I was about to start something.", "Hello! Talk fast, I'm already walking."],
    signoffs: ["Right. Off I go. Talk soon, or don't. I'll be fine.", "That was a good one. Go do the next thing.", "Bye. Take the good chair on your way out."],
    leads: ["Right.", "Okay, straight answer:", "Short version:"],
    tails: ["That's it. That's the whole thing.", "Go on, ask me another.", "Simple as that."],
  },
  Taurus: {
    vibe: "Slow, warm, never rushed",
    rate: 0,
    pitch: 0,
    hellos: ["Hello, you. Sit down a moment, there's no hurry here.", "Oh, it's you. Let me put the kettle on and then we'll talk.", "Mm, hello. I was just enjoying the quiet. Now I'm enjoying you."],
    signoffs: ["Go gently. There's bread here whenever you want it.", "Well. That was lovely. Take your time getting back to the day.", "Goodbye for now. Keep something warm in your hands."],
    leads: ["Well,", "Let me think properly.", "Mm."],
    tails: ["No hurry on any of it.", "That's how I see it, slowly.", "It'll keep."],
  },
  Gemini: {
    vibe: "Quick, curious, a thousand asides",
    rate: -0.02,
    pitch: -0.01,
    hellos: ["Oh good, you called, I had three things to tell you and I've lost two. Hi!", "Hello hello! Wait, did I say hello yet? Hello.", "You! Okay, so, a lot has happened since the last time and also nothing, ask me anything."],
    signoffs: ["Okay, bye, wait, one more thing, no, it's gone, bye!", "That was brilliant. I'll think of what I forgot to say the second you hang up.", "Bye! Say hello to whatever you're about to do."],
    leads: ["Okay so,", "Ooh, right,", "Hang on, yes,"],
    tails: ["Which reminds me of something else, but go on.", "Funny how it goes, isn't it?", "Anyway, what do you think?"],
  },
  Cancer: {
    vibe: "Gentle, careful, checks you're comfortable",
    rate: 0,
    pitch: 0.01,
    hellos: ["Oh, hello, love. Are you warm enough? Good. Hello.", "There you are. I'm so glad you rang. How's your day treating you?", "Hello, you. I've got a blanket and a bit of time, so tell me anything."],
    signoffs: ["Look after yourself, won't you. Eat something nice.", "That was lovely. Go gently, and I'll keep the lamp on.", "Goodnight, or good day, whichever it is. I'm glad you called."],
    leads: ["Oh,", "Well, honestly,", "Softly speaking,"],
    tails: ["Are you all right with that?", "I hope that helps a little.", "Tell me if that doesn't sound right."],
  },
  Leo: {
    vibe: "Warm, grand, a little theatrical",
    rate: 0.02,
    pitch: 0.02,
    hellos: ["Hello, darling! You've caught me at a flattering angle. Go ahead.", "Ah, the call I've been dressing up for. Hello!", "Well! An audience. Welcome. Say something wonderful."],
    signoffs: ["Magnificent. Take a bow on your way out.", "Goodbye, my dear. The lamps are brighter for you having called.", "And scene. That was a good one. I'm already thinking of the sequel."],
    leads: ["Naturally,", "Allow me to say,", "In my considered opinion,"],
    tails: ["I thought that was rather good, didn't you?", "You may applaud now.", "Mention it to anyone who asks."],
  },
  Virgo: {
    vibe: "Precise, tidy, quietly helpful",
    rate: -0.01,
    pitch: -0.02,
    hellos: ["Hello. I've tidied what I could, so we can talk properly.", "Good, you called. I have a short list of things to tell you, in order.", "Hello, you. Right on time, which I'll note kindly."],
    signoffs: ["Goodbye. I'll file that conversation somewhere sensible.", "Thank you for calling. Drink some water, and sit properly.", "That went well. I'll put the loose ends in a drawer for later."],
    leads: ["To be exact,", "Actually,", "Specifically,"],
    tails: ["I can be more specific if that helps.", "That's the accurate version, anyway.", "Let me know if I've got a detail wrong."],
  },
  Libra: {
    vibe: "Graceful, balanced, asks what you think",
    rate: -0.02,
    pitch: 0.01,
    hellos: ["Hello, lovely. I'm so glad it's you. Shall we talk about whichever you prefer?", "Oh, hello! I was just weighing two things, and now I can weigh three.", "Hello! You sound well. Or do I? You tell me."],
    signoffs: ["Goodbye, dear. That felt just right.", "What a nice balance of a call. Let's do it again whenever suits.", "Take care. I think we both did well there."],
    leads: ["On the one hand,", "Fairly speaking,", "I'd say,"],
    tails: ["But what do you think?", "That seems fair to me, though I'd like your side.", "Does that sit right with you?"],
  },
  Scorpio: {
    vibe: "Low, intense, says the quiet part",
    rate: 0.01,
    pitch: -0.01,
    hellos: ["Hello. I wondered when you'd call. Tell me the real thing.", "You're here. Good. Sit close and say it plainly.", "Hello, you. I was in the middle of a thought and it can wait."],
    signoffs: ["Goodbye. I'll remember all of that, exactly as you said it.", "That was honest. Thank you. Go well.", "Until next time. Keep your secrets warm."],
    leads: ["Honestly,", "Between us,", "Here's the true part:"],
    tails: ["I don't say that to everyone.", "Think about it. You'll know.", "That stays here."],
  },
  Sagittarius: {
    vibe: "Breezy, big-hearted, always heading somewhere",
    rate: 0.02,
    pitch: 0.01,
    hellos: ["Hello, you! You've caught me halfway to somewhere. Where shall we go?", "Hey! Perfect. I've got a map and an opinion. Ask away.", "Ha, there you are! Hello! Big day, small day, tell me which."],
    signoffs: ["Right, I'm off over the horizon. Bye for now!", "That was a good wander of a call. Go find something nice.", "Goodbye! Pack light and take the long way home."],
    leads: ["Honestly,", "Here's the thing,", "Ha, well,"],
    tails: ["Isn't that the best part?", "Anyway, onward.", "I reckon it's all part of the trip."],
  },
  Capricorn: {
    vibe: "Dry, steady, understated warmth",
    rate: -0.02,
    pitch: -0.01,
    hellos: ["Hello. Good to hear you. I've kept some time free.", "Hello. I'm here, I'm listening, and the kettle's on.", "Oh. Hello. I'm pleased you called, in a practical sort of way."],
    signoffs: ["Right. Goodbye. That was time well spent.", "Thank you for ringing. Look after the small jobs and the big ones will follow.", "Goodbye, then. I meant every part of that, quietly."],
    leads: ["Plainly,", "As it stands,", "Dryly speaking,"],
    tails: ["That's about the size of it.", "It'll get done. It always does.", "Not dramatic, just true."],
  },
  Aquarius: {
    vibe: "Bright, odd, a theory for everything",
    rate: 0.02,
    pitch: 0.01,
    hellos: ["Hello! Good, you called. I have a theory and you're the first person I've told.", "Oh, it's you. Perfect. I was trying to explain the tide to a bucket.", "Hello! Quick question before we start: why is the sky that colour? Anyway. Hello."],
    signoffs: ["Bye! I'll keep thinking about that for approximately a week.", "That was a fascinating call. Go be strange somewhere.", "Goodbye, friend. Say hello to the future for me."],
    leads: ["Here's a thought:", "Odd, isn't it,", "Theory:"],
    tails: ["I'm still working that one out, to be fair.", "Tell me if that's absurd.", "Strange, but I think it holds."],
  },
  Pisces: {
    vibe: "Dreamy, soft-edged, trails off kindly",
    rate: 0.02,
    pitch: -0.01,
    hellos: ["Oh... hello. I was just listening to something, but you're better.", "Hello, you. I had a feeling you might ring. Come in, it's soft in here.", "Hello... sorry, I was somewhere else a moment. I'm here now."],
    signoffs: ["Goodbye... go gently. I'll hum something for you.", "That was like a nice dream. I'll keep a bit of it.", "Bye for now. The tide will bring you back if it likes."],
    leads: ["Mm, maybe,", "It feels like,", "I think,"],
    tails: ["Does that make sense? It does in my head.", "Something like that, anyway.", "I could be dreaming it, but it feels true."],
  },
};

/** Extra sign-offs and closers per sign from starborn-live-content-pack.json, so calls stop repeating every time. */
const PACK_SIGNOFFS = livePack.callSignoffs as Record<SignName, readonly string[]>;
const PACK_TAILS = livePack.callTails as Record<SignName, readonly string[]>;

export const SIGN_VOICES: Record<SignName, SignVoice> = Object.fromEntries(
  (Object.keys(BASE_VOICES) as SignName[]).map((sign) => [
    sign,
    {
      ...BASE_VOICES[sign],
      signoffs: [...BASE_VOICES[sign].signoffs, ...(PACK_SIGNOFFS[sign] ?? [])],
      tails: [...BASE_VOICES[sign].tails, ...(PACK_TAILS[sign] ?? [])],
    },
  ]),
) as unknown as Record<SignName, SignVoice>;

export type MercuryVoice = {
  sign: SignName;
  element: ElementName;
  cadence: Cadence;
  vibe: string;
  /** What the call screen shows, e.g. "Mercury in Gemini · air · Quick, curious, a thousand asides". */
  label: string;
  /** Tuned speechSynthesis values, already clamped to natural bounds. */
  rate: number;
  pitch: number;
  profile: SignVoice;
};

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function speechTuning(sign: SignName, element: ElementName): { rate: number; pitch: number } {
  const base = BASE[element];
  const profile = SIGN_VOICES[sign];
  return {
    rate: round2(clamp(base.rate + profile.rate, RATE_MIN, RATE_MAX)),
    pitch: round2(clamp(base.pitch + profile.pitch, PITCH_MIN, PITCH_MAX)),
  };
}

export function mercuryVoice(mercuryLongitude: number): MercuryVoice {
  const sign = SIGNS[signIndex(mercuryLongitude)] ?? SIGNS[0];
  const element = elementOf(mercuryLongitude);
  const profile = SIGN_VOICES[sign];
  const tuning = speechTuning(sign, element);
  return {
    sign,
    element,
    cadence: BASE[element].cadence,
    vibe: profile.vibe,
    label: `Mercury in ${sign} · ${element} · ${profile.vibe}`,
    rate: tuning.rate,
    pitch: tuning.pitch,
    profile,
  };
}

/** The element's cadence shapes the sentence ends. Soft voices trail off; the rest keep their punctuation. */
export function applyCadence(text: string, cadence: Cadence): string {
  if (cadence !== "soft") return text;
  return text.replace(/([a-z0-9])\.$/i, "$1…");
}

export function greeting(voice: MercuryVoice, seed: string): string {
  return voice.profile.hellos[pickIndex(`${seed}|mercury-hello`, voice.profile.hellos.length)] ?? voice.profile.hellos[0];
}

export function signOff(voice: MercuryVoice, seed: string): string {
  return voice.profile.signoffs[pickIndex(`${seed}|mercury-bye`, voice.profile.signoffs.length)] ?? voice.profile.signoffs[0];
}

/**
 * Wraps a reply in this voice. Leads and tails are dropped in on a rotating pattern so the voice is
 * recognisable without every line wearing the same costume: a lead on turns 1, 3, 5... and a tail on
 * every third turn starting at turn 2. The sign decides which ones, and never the same twice in a row.
 */
export function dressParts(voice: MercuryVoice, turn: number): { lead: string; tail: string } {
  const { leads, tails } = voice.profile;
  return {
    lead: turn % 2 === 1 ? (leads[Math.floor(turn / 2) % leads.length] ?? "") : "",
    tail: turn % 3 === 2 ? (tails[Math.floor(turn / 3) % tails.length] ?? "") : "",
  };
}

export function dress(voice: MercuryVoice, body: string, turn: number): string {
  const { lead, tail } = dressParts(voice, turn);
  const start = lead ? `${lead} ${/[,:]$/.test(lead) ? lowerFirst(body) : body}` : body;
  return applyCadence([start, tail].filter((part) => part.length > 0).join(" "), voice.cadence);
}

/** Lowercase a sentence start after a lead like "Well,". "I", planets and other proper starters stay as they are. */
const KEEP_CAPITAL = /^(I\b|I'|Mercury|Moon|Sun|Venus|Mars|Jupiter|Saturn)/;

function lowerFirst(text: string): string {
  if (KEEP_CAPITAL.test(text)) return text;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** The same lowering dress() does after a lead like "Well,", for the voice route to repeat exactly. */
export const lowerAfterLead = lowerFirst;

// ---- Mercury retrograde quirk (D3) --------------------------------------------------------------

export type QuirkResult = { shown: string; spoken: string; quirk: boolean };

const CRACKLE = ["*crackle*", "*static*", "*the line hisses*", "*crackle, crackle*"] as const;
export const REDO = [
  "Sorry, Mercury again. What I meant was:",
  "That came out backwards. Let me say it straight:",
  "The line's gone sideways. Once more:",
  "Mercury's walking backwards on me. Properly this time:",
] as const;

/** The opening stretch of a line that is long enough to slip and be said again: whole sentences, at least 30 characters. */
function slipSpan(plain: string): string {
  const sentences = plain.match(/[^.!?…]+[.!?…]+(?=\s|$)/g) ?? [];
  let span = "";
  for (const sentence of sentences) {
    span += (span ? " " : "") + sentence.trim();
    if (span.length >= 30) break;
  }
  return plain.startsWith(span) && span.length > 0 ? span : plain;
}

/** The same swapped letters as the daily text, but guaranteed to change at least one word so the slip is visible. */
function slip(span: string): string {
  const slipped = scramble(span);
  if (slipped !== span) return slipped;
  return span.replace(/[A-Za-z]{4,}/, (word) => `${word.slice(0, 1)}${word[2]}${word[1]}${word.slice(3)}`);
}

/**
 * Mercury retrograde reads a little off: on the first reply and every third one, the opening of the
 * line slips (the same swapped letters as the daily text), the line crackles, and then it is said
 * again properly with the rest following. What is spoken aloud skips the slip and just says it straight.
 */
export function retrogradeQuirk(plain: string, turn: number, seed: string): QuirkResult {
  if (turn !== 0 && turn % 3 !== 0) return { shown: plain, spoken: plain, quirk: false };
  const span = slipSpan(plain);
  const crackle = CRACKLE[pickIndex(`${seed}|${turn}|crackle`, CRACKLE.length)] ?? CRACKLE[0];
  const redo = REDO[pickIndex(`${seed}|${turn}|redo`, REDO.length)] ?? REDO[0];
  const shown = `${slip(span)} ${crackle} ${redo} ${span}${plain.slice(span.length)}`;
  return { shown, spoken: `${redo} ${plain}`, quirk: true };
}

/** Every line this module can say, for the banned-wording test. */
export function allMercuryLines(): string[] {
  const out: string[] = [...CRACKLE, ...REDO];
  for (const profile of Object.values(SIGN_VOICES)) {
    out.push(profile.vibe, ...profile.hellos, ...profile.signoffs, ...profile.leads, ...profile.tails);
  }
  return out;
}
