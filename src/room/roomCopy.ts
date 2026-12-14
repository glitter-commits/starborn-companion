import { GLOBE_TITLE, HUB_LABELS, HUB_TITLE } from "../phone/phoneCopy";

/** Phase 3B wording. D4: the app's own names only. D5: globe pins are birth places, never a live location. */
export { GLOBE_TITLE, HUB_LABELS, HUB_TITLE };

export const HUB_SUB = "The sky they were born under and the room they live in.";
export const ROOM_TAB = "Room";
export const SHOW_HOME = "Show their home";
export const FLAT_VIEW = "Flat view";
export const DEPTH_VIEW = "3D view";
export const LOADING_3D = "Setting up the room…";
export const BIRTH_PLACES = "Birth places";
export const BIRTH_NOTE = "Each pin is where a companion was born. It is not where anyone is now.";
export const BORN_IN = "Born in {place}";
export const PIN_ARIA = "{name}, born in {place}";
export const VISIT = "Visit {name}";
/** Phase 5A: a friend's pin on the Shared Sky. Shown only when that card is still cached. */
export const VISIT_THEIR_ROOM = "Visit {name}'s room";
export const VISIT_BACK = "Back to the Shared Sky";
/** The visit was opened from the Gallery tab. */
export const VISIT_BACK_GALLERY = "Back to the Gallery";
/** A visit was open when the next circle refresh dropped the card. No blame. */
export const VISIT_CLOSED = "That room is not on the Shared Sky right now.";
/** Names the friend's companion and the Venus room. */
export const VISIT_ARIA = "{name}'s room, {room}.";
/** Calm visiting pose. The standing sprite is the drawing; the visit screen does not print this as a status. */
export const VISIT_POSE = "{name} is here, settled and quiet.";
export const SHOWING_NOW = "You are with {name} now.";
export const CONNECTIONS = "Gold lines join companions whose charts get on.";
export const NO_CONNECTIONS = "No gold lines yet. Hatch another companion to see who gets on.";
/** Same state, but with friends' pins on the globe: the lines only join your own companions. */
export const NO_CONNECTIONS_FRIENDS = "Gold lines join your own companions. Hatch another to see who gets on.";
export const FALLBACK_NO_3D = "This browser is drawing the flat view, because 3D is not available here.";
export const FALLBACK_LOST = "The 3D view stopped, so this is the flat view.";
export const FALLBACK_CHOSEN = "Flat view, as you chose.";
export const ROOM_RIGHT_NOW = "Right now: {status}.";
export const AWAY_LINE = "{name} is {away}.";
export const AWAY_ROOM = "{name}'s room. {name} is out, so the room is empty for now.";
export const ROOM_HOME = "Home: {decor}.";
export const ROOM_GOAL = "The goal: {goal}. The {prop} shows step {step} of 4.";
export const ROOM_LETTER = "There is a letter on the table from today's gossip.";
export const ROOM_ARIA = "{name}'s room. {pose}";
export const GLOBE_ARIA = "Shared Sky globe with birth places for {count} companions on this device.";
/** Phase 4B: friends' companions from a shared circle also show their birth city (rounded), never a live location. */
export const GLOBE_ARIA_FRIENDS = "Shared Sky globe with birth places for {count} companions, including friends' companions from your circles.";
/** Shared Sky legend when friends' pins are showing. Colours match the pins: ember = showing now, gold = your other companions, friend-pin = friends. */
export const LEGEND_SHOWING_NOW = "Showing now";
export const LEGEND_YOUR_COMPANIONS = "Your companions";
export const LEGEND_OTHER_COMPANIONS = "Your other companions";
export const LEGEND_FRIENDS = "Friends";
export const FRIEND_PIN = "A friend's companion in {circle}";
export const SHADE_TITLE = "Colours";
export const SHADE_HINT = "Pick a shade for the elements of their head and body signs, and a charm. Your choices stay on this device.";
export const SHADE_GROUP = "{roles}: {element}";
export const SHADE_ARIA = "{element} shade: {shade}";
export const CHARM_TITLE = "Charm";
export const CHARM_GROUP = "Charm ({sign} Rising)";
export const CHARM_ARIA = "{charm} charm";
export const CHARM_ALL = "All 36 charms";
export const HEAD_TITLE = "Head";
export const HEAD_CREST = "Crest";
export const HEAD_ANIMAL = "Animal";
export const BODY_TITLE = "Body";
export const BODY_OUTFIT = "Sign outfit";
export const BODY_MINIMAL = "Element colour";
export const SOURCE_HEAD_TITLE = "Head sign";
export const SOURCE_BODY_TITLE = "Body sign";
export const SOURCE_HINT = "Choose which sign shapes the head and the body: Sun, Moon or Rising.";
export const SOURCE_LABEL = { sun: "Sun", moon: "Moon", rising: "Rising" } as const;
export const SOURCE_RISING_OFF = "Rising (needs birth time)";
export const SOURCE_RISING_NOTE = "Rising needs a birth time, so it is switched off for now.";
export const SOURCE_ARIA = "{part} sign from {source}";
export const SOURCE_PART = { head: "Head", body: "Body" } as const;
export const PILOT_TITLE = "Venus rooms (dev)";
export const PILOT_HINT = "Try any of the twelve Venus rooms on any companion.";
export const PILOT_ROOM_TITLE = "Room";
export const PILOT_ROOM_AUTO = "Their own";
export const PAINTED_ROOM_ARIA = "{name} at home. {pose}";
export const PAINTED_ROOM_AWAY = "{name}'s room. {name} is out, so the room is empty for now.";
export const SHADE_AWAY = "They are out right now, so a new shade shows when they are home.";
export const SHADE_ROLE = { sun: "Body", moon: "Head crest and scarf" } as const;
export const SHADE_ELEMENT = { fire: "Fire", earth: "Earth", air: "Air", water: "Water" } as const;
export const POSE_LINES = {
  asleep: "{name} is asleep.",
  late: "{name} is up late, by the lamp.",
  standing: "{name} is standing about the room.",
  busy: "{name} is busy with a notebook in their hands.",
} as const;
/** Busy pose when the status line gives the avatar nothing to hold (e.g. "Arguing with the kettle, gently"). */
export const POSE_BUSY_EMPTY = "{name} is busy around the room.";
/** Standing pose when the status line puts one of the painted items in their lowered hand. */
export const HELD_STANDING_LINES = {
  mug: "{name} is standing about the room with a warm mug.",
  lantern: "{name} is standing about the room, a lantern in hand.",
  "star-phone": "{name} is standing about the room, star-phone in hand.",
} as const;
/** Caption under the painted Sun-sign outfit in the Colours picker. */
export const OUTFIT_PREVIEW = "{sign} {source} outfit";
export const OUTFIT_PREVIEW_ALT = "Painted {sign} {source}-sign outfit";
export const POSTURE_LINES = {
  bouncy: "Light on their feet.",
  relaxed: "Easy and loose.",
  folded: "Arms folded.",
  window: "Turned to the window.",
} as const;

/**
 * One visit line per synastry tag. {friend} is the friend's companion (at home).
 * {name} is the player's companion, named in the line only. {element} is filled
 * only when both Suns share an element; those lines are skipped otherwise.
 */
export const VISIT_LINES: Record<string, readonly string[]> = {
  "same-candles": [
    "{friend} shows {name} the window. They like the same light.",
    "{friend} and {name} stand in the same warm glow.",
    "{friend} sets a second cup where {name} can reach it.",
  ],
  rivals: [
    "{friend} and {name} take the two chairs and smile about it.",
    "{friend} shows {name} the chair, and neither sits first.",
    "{friend} and {name} share the room like a race that already ended in a draw.",
  ],
  "fiercely-loyal": [
    "{friend} keeps the good seat for {name}.",
    "{friend} and {name} share the quiet and let it stand.",
    "{friend} shows {name} the window seat. There is room for both.",
  ],
  "same-fight": [
    "{friend} and {name} take the same side of the room.",
    "{friend} shows {name} the room, then the good chair.",
    "{friend} and {name} settle the afternoon by staying put.",
  ],
  "soft-spot": [
    "{friend} shows {name} the window seat. The light is gentle.",
    "{friend} and {name} share one long quiet hour.",
    "{friend} shifts aside so {name} can see the window.",
  ],
  "kitchen-sparks": [
    "{friend} and {name} share the warm side of the room.",
    "{friend} shows {name} the warm light and the good chair.",
    "{friend} and {name} let the afternoon grow quiet.",
  ],
  "in-step": [
    "{friend} and {name} stand in the same patch of light.",
    "{friend} shows {name} the room at an unhurried pace.",
    "{friend} and {name} turn toward the window together.",
  ],
  "weather-twins": [
    "{friend} shows {name} the window seat. Two {element} signs, one long quiet afternoon.",
    "{friend} and {name} watch the same weather from this window.",
    "{friend} and {name} keep the same kind of afternoon.",
  ],
  "easy-company": [
    "{friend} shows {name} the window seat. The afternoon stays unhurried.",
    "{friend} and {name} share the room and leave the quiet as it is.",
    "{friend} shows {name} the room, and the quiet does the rest.",
  ],
  "spicy-company": [
    "{friend} and {name} trade the good chair with a fond look.",
    "{friend} shows {name} the room and keeps the remarks fond.",
    "{friend} and {name} share a bright, lively quiet.",
  ],
};

/** No synastry tag: still one line about the two companions. */
export const VISIT_QUIET: readonly string[] = [
  "{friend} shows {name} the window seat.",
  "{friend} and {name} share a quiet afternoon in this room.",
  "{friend} keeps the room open, and {name} takes it in.",
];

/** No current companion: a welcome that names only the friend's companion. */
export const VISIT_WELCOME: readonly string[] = [
  "{name} has the window open, and the room is quiet.",
  "{name} is home, with the chair in the light.",
  "{name}'s room keeps a calm afternoon.",
];

export function fillRoom(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
}

export function allRoomLines(): string[] {
  return [
    ...HUB_LABELS, HUB_TITLE, GLOBE_TITLE, HUB_SUB, ROOM_TAB, SHOW_HOME, FLAT_VIEW, DEPTH_VIEW, LOADING_3D,
    BIRTH_PLACES, BIRTH_NOTE, BORN_IN, PIN_ARIA, VISIT, SHOWING_NOW, CONNECTIONS, NO_CONNECTIONS, NO_CONNECTIONS_FRIENDS, LEGEND_SHOWING_NOW, LEGEND_YOUR_COMPANIONS, LEGEND_OTHER_COMPANIONS, LEGEND_FRIENDS,
    FALLBACK_NO_3D, FALLBACK_LOST, FALLBACK_CHOSEN, ROOM_RIGHT_NOW, AWAY_LINE, AWAY_ROOM, ROOM_HOME, ROOM_GOAL, ROOM_LETTER,
    ROOM_ARIA, GLOBE_ARIA, SHADE_TITLE, SHADE_HINT, SHADE_GROUP, SHADE_ARIA, SHADE_AWAY, CHARM_TITLE, CHARM_GROUP, CHARM_ARIA, CHARM_ALL, HEAD_TITLE, HEAD_CREST, HEAD_ANIMAL, BODY_TITLE, BODY_OUTFIT, BODY_MINIMAL,
    SOURCE_HEAD_TITLE, SOURCE_BODY_TITLE, SOURCE_HINT, ...Object.values(SOURCE_LABEL), SOURCE_RISING_OFF, SOURCE_RISING_NOTE, SOURCE_ARIA, ...Object.values(SOURCE_PART),
    PILOT_TITLE, PILOT_HINT, PILOT_ROOM_TITLE, PILOT_ROOM_AUTO,
    PAINTED_ROOM_ARIA, PAINTED_ROOM_AWAY,
    ROOM_ARIA, GLOBE_ARIA, GLOBE_ARIA_FRIENDS, FRIEND_PIN, SHADE_TITLE, SHADE_HINT, SHADE_GROUP, SHADE_ARIA, SHADE_AWAY, CHARM_TITLE, CHARM_GROUP, CHARM_ARIA, CHARM_ALL, HEAD_TITLE, HEAD_CREST, HEAD_ANIMAL, BODY_TITLE, BODY_OUTFIT, BODY_MINIMAL,
    ...Object.values(SHADE_ROLE), ...Object.values(SHADE_ELEMENT), ...Object.values(POSE_LINES), POSE_BUSY_EMPTY, ...Object.values(HELD_STANDING_LINES), OUTFIT_PREVIEW, OUTFIT_PREVIEW_ALT, ...Object.values(POSTURE_LINES),
    VISIT_THEIR_ROOM, VISIT_BACK, VISIT_BACK_GALLERY, VISIT_CLOSED, VISIT_ARIA, VISIT_POSE,
    ...Object.values(VISIT_LINES).flat(), ...VISIT_QUIET, ...VISIT_WELCOME,
  ];
}
