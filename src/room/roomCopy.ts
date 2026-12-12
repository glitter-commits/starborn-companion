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
export const SHADE_HINT = "Pick a shade for each element in their chart, and a charm. Your choices stay on this device.";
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
export const PILOT_TITLE = "Painted room pilot";
export const PILOT_HINT = "Try the painted Taurus or Pisces room and the sculpted 3D companion on any companion. Drag the companion to turn them.";
export const PILOT_ROOM_TITLE = "Room";
export const PILOT_ROOM_AUTO = "Their own";
export const PILOT_ROOM_TAURUS = "Taurus";
export const PILOT_ROOM_PISCES = "Pisces";
export const PILOT_ROOM_CLASSIC = "Classic";
export const PILOT_HEAD_TITLE = "Sculpted head";
export const PILOT_HEAD_AUTO = "Match the room";
export const PILOT_HEAD_TAURUS = "Taurus";
export const PILOT_HEAD_PISCES = "Pisces";
export const WALL_TITLE = "Wall paint";
export const WALL_CUSTOM = "Custom colour";
export const WALL_ARIA = "Wall paint: {paint}";
export const PAINTED_ROOM_ARIA = "{name} at home. {pose}";
export const PAINTED_ROOM_AWAY = "{name}'s room. {name} is out, so the room is empty for now.";
export const PILOT_TURN_ARIA = "Turn {name}: drag sideways, or use the left and right arrow keys.";
export const SHADE_AWAY = "They are out right now, so a new shade shows when they are home.";
export const SHADE_ROLE = { sun: "Body", moon: "Head crest and scarf", rising: "Aura and charm" } as const;
export const SHADE_ELEMENT = { fire: "Fire", earth: "Earth", air: "Air", water: "Water" } as const;
export const POSE_LINES = {
  asleep: "{name} is asleep.",
  late: "{name} is up late, by the lamp.",
  standing: "{name} is standing about the room.",
  busy: "{name} is busy with a notebook in their hands.",
} as const;
/** Busy pose when the status line gives the avatar nothing to hold (e.g. "Arguing with the kettle, gently"). */
export const POSE_BUSY_EMPTY = "{name} is busy around the room.";
export const POSTURE_LINES = {
  bouncy: "Light on their feet.",
  relaxed: "Easy and loose.",
  folded: "Arms folded.",
  window: "Turned to the window.",
} as const;

export function fillRoom(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
}

export function allRoomLines(): string[] {
  return [
    ...HUB_LABELS, HUB_TITLE, GLOBE_TITLE, HUB_SUB, ROOM_TAB, SHOW_HOME, FLAT_VIEW, DEPTH_VIEW, LOADING_3D,
    BIRTH_PLACES, BIRTH_NOTE, BORN_IN, PIN_ARIA, VISIT, SHOWING_NOW, CONNECTIONS, NO_CONNECTIONS, NO_CONNECTIONS_FRIENDS, LEGEND_SHOWING_NOW, LEGEND_YOUR_COMPANIONS, LEGEND_OTHER_COMPANIONS, LEGEND_FRIENDS,
    FALLBACK_NO_3D, FALLBACK_LOST, FALLBACK_CHOSEN, ROOM_RIGHT_NOW, AWAY_LINE, AWAY_ROOM, ROOM_HOME, ROOM_GOAL, ROOM_LETTER,
    ROOM_ARIA, GLOBE_ARIA, SHADE_TITLE, SHADE_HINT, SHADE_GROUP, SHADE_ARIA, SHADE_AWAY, CHARM_TITLE, CHARM_GROUP, CHARM_ARIA, CHARM_ALL, HEAD_TITLE, HEAD_CREST, HEAD_ANIMAL, BODY_TITLE, BODY_OUTFIT, BODY_MINIMAL,
    PILOT_TITLE, PILOT_HINT, PILOT_ROOM_TITLE, PILOT_ROOM_AUTO, PILOT_ROOM_TAURUS, PILOT_ROOM_PISCES, PILOT_ROOM_CLASSIC, PILOT_HEAD_TITLE, PILOT_HEAD_AUTO, PILOT_HEAD_TAURUS, PILOT_HEAD_PISCES,
    WALL_TITLE, WALL_CUSTOM, WALL_ARIA, PAINTED_ROOM_ARIA, PAINTED_ROOM_AWAY, PILOT_TURN_ARIA,
    ROOM_ARIA, GLOBE_ARIA, GLOBE_ARIA_FRIENDS, FRIEND_PIN, SHADE_TITLE, SHADE_HINT, SHADE_GROUP, SHADE_ARIA, SHADE_AWAY, CHARM_TITLE, CHARM_GROUP, CHARM_ARIA, CHARM_ALL, HEAD_TITLE, HEAD_CREST, HEAD_ANIMAL, BODY_TITLE, BODY_OUTFIT, BODY_MINIMAL,
    ...Object.values(SHADE_ROLE), ...Object.values(SHADE_ELEMENT), ...Object.values(POSE_LINES), POSE_BUSY_EMPTY, ...Object.values(POSTURE_LINES),
  ];
}
