/**
 * Phase 5A visits. Pure: a friend's shared card becomes the room the player already knows,
 * and one seeded line. No network, no save, nothing the card does not carry.
 */
import type { NatalChart, Placement } from "../chart";
import { elementOf, signIndex, type ElementName } from "../format";
import { pickIndex } from "../seed";
import type { FriendCard } from "../share/api";
import { isWholeDegree } from "../share/chartCard";
import { synastryTags } from "../synastry";
import { DEFAULT_SHADES } from "./avatarStore";
import { DEFAULT_BODY_SOURCE, DEFAULT_HEAD_SOURCE } from "./signSources";
import { pilotRoomFor } from "./pilot";
import { fillRoom, VISIT_LINES, VISIT_POSE, VISIT_QUIET, VISIT_WELCOME } from "./roomCopy";
import { propKit, roomScene, type RoomInput, type RoomScene } from "./roomData";

const PLANET_KEYS = [
  ["sun", "Sun"],
  ["moon", "Moon"],
  ["mercury", "Mercury"],
  ["venus", "Venus"],
  ["mars", "Mars"],
  ["jupiter", "Jupiter"],
  ["saturn", "Saturn"],
] as const;

function wholeDegree(card: FriendCard, key: string): number {
  const value = card.chartPositions[key];
  if (!isWholeDegree(value)) throw new RangeError("Shared chart positions are whole degrees.");
  return value;
}

/**
 * Whole-degree positions from a shared card, in the shape the room already uses.
 * Retrograde is not on the card, so no planet is marked retrograde. Degrees are copied, not rounded.
 */
export function friendNatal(card: FriendCard): NatalChart {
  const placement = (key: string): Placement => ({ lon: wholeDegree(card, key), retrograde: false });
  const planets = {} as NatalChart["planets"];
  for (const [key, body] of PLANET_KEYS) planets[body] = placement(key);
  return {
    planets,
    ascendant: wholeDegree(card, "ascendant"),
    midheaven: wholeDegree(card, "midheaven"),
  };
}

/**
 * The friend's Venus room and Big Three look, from sign defaults.
 * Always home, in the calm standing sprite (there is no separate visiting drawing).
 * The pose is marked "visiting" by the view. Status, diary, mood and the goal planter are blank.
 */
export function visitRoomScene(name: string, natal: NatalChart): RoomScene {
  const input: RoomInput = {
    name,
    natal,
    band: "morning",
    statusElement: "earth",
    status: "",
    presence: "home",
    moodNote: "",
    goal: "",
    goalStep: 0,
    gossipToday: false,
    pilotControls: false,
  };
  const scene = roomScene(input);
  return {
    ...scene,
    presence: "home",
    avatarVisible: true,
    listLine: "",
    poseLine: fillRoom(VISIT_POSE, { name }),
    avatar: { pose: "standing", posture: "relaxed", idleSpeed: 1, held: null },
    goalPlants: 0,
    letter: false,
    night: false,
    pilot: { room: pilotRoomFor(signIndex(natal.planets.Venus.lon), "auto") },
    props: propKit(natal.planets.Venus.lon),
    look: {
      sun: signIndex(natal.planets.Sun.lon),
      moon: signIndex(natal.planets.Moon.lon),
      rising: signIndex(natal.ascendant),
      shades: { ...DEFAULT_SHADES },
      headMode: "crest",
      bodyMode: "outfit",
      headSource: DEFAULT_HEAD_SOURCE,
      bodySource: DEFAULT_BODY_SOURCE,
    },
  };
}

export type VisitLineInput = {
  cardId: string;
  friendName: string;
  natal: NatalChart;
  companionId: string | null;
  companionName: string | null;
  companionNatal: NatalChart | null;
  /** Civil date YYYY-MM-DD in the player's local zone. */
  date: string;
};

function sharedSun(a: NatalChart, b: NatalChart): ElementName | null {
  const left = elementOf(a.planets.Sun.lon);
  const right = elementOf(b.planets.Sun.lon);
  return left === right ? left : null;
}

/** One line for this card, companion and local date. The same three pick the same line all day. */
export function visitLine(input: VisitLineInput): string {
  if (!input.companionId || !input.companionName || !input.companionNatal) {
    const template = VISIT_WELCOME[pickIndex(`${input.cardId}|${input.date}`, VISIT_WELCOME.length)] ?? VISIT_WELCOME[0]!;
    return fillRoom(template, { name: input.friendName });
  }
  const tags = synastryTags(input.companionNatal, input.natal);
  const shared = sharedSun(input.companionNatal, input.natal);
  const tagged = tags.flatMap((tag) => VISIT_LINES[tag] ?? []);
  const pool = (tagged.length > 0 ? tagged : VISIT_QUIET).filter((line) => shared || !line.includes("{element}"));
  const usable = pool.length > 0 ? pool : VISIT_QUIET;
  const template = usable[pickIndex(`${input.cardId}|${input.companionId}|${input.date}`, usable.length)] ?? usable[0]!;
  return fillRoom(template, { friend: input.friendName, name: input.companionName, element: shared ?? "" });
}
