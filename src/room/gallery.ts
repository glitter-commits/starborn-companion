import { tropicalLongitude } from "../chart";
import { elementOf } from "../format";
import { friendCards, type CachedFriendCard } from "../share/friendCache";
import { dayBand } from "../status";
import type { Companion } from "../storage";
import { zonedClock } from "../time";
import { charmOf, SIGN_NAMES } from "./bigThreeAvatar";
import { paintCharmIcon } from "./paintedIcons";
import { pctX, pctY, PILOT_SIGNS, roomAnchors, roomLayers, type SpritePose } from "./pilot";
import { wearBox } from "./wearable";
import { fillRoom } from "./roomCopy";
import { roomScene, type RoomInput, type RoomScene } from "./roomData";
import { wearableSprite } from "./spriteArt";
import { bodySignOf, DEFAULT_BODY_SOURCE, DEFAULT_HEAD_SOURCE, headSignOf } from "./signSources";
import { bigThreeOf, chartFor, rosterLiveStatus } from "./starlingInfo";
import { friendNatal, visitRoomScene } from "./visit";

/**
 * Variant B: the Gallery tab inside Sky & Room (Room · Gallery · Shared Sky). Every saved Starling in a framed card:
 * their painted Venus room behind the Sun-dressed sprite, the painted Rising charm, Big Three, live status line, and
 * Enter room / Open phone. Friends' Starlings (from the circle cards already read this session) get Visit room.
 * Lazy chunk, no three.js. Never writes any save.
 */
export const GALLERY_TITLE = "Every Starling together";
export const GALLERY_MINE = "Mine ({count})";
export const GALLERY_FRIENDS = "Friends ({count})";
export const GALLERY_HATCH = "+ Hatch new Starling";
export const GALLERY_ENTER = "Enter room";
export const GALLERY_PHONE = "Open phone";
export const GALLERY_VISIT = "Visit room";
export const GALLERY_OPEN_NOW = "Open now";
export const GALLERY_FRIEND = "Friend";
export const GALLERY_FRIENDS_TITLE = "Friends' Starlings";
export const GALLERY_FRIENDS_HINT = "From your circles. Tap Visit room to step inside.";
export const GALLERY_FRIENDS_EMPTY = "No friends' Starlings here yet. When a friend shares a Starling with your circle, it shows up here.";
export const GALLERY_OUT = "Out for now";
export const GALLERY_FROM = "Born in {place}";
export const GALLERY_COPY = [GALLERY_TITLE, GALLERY_MINE, GALLERY_FRIENDS, GALLERY_HATCH, GALLERY_ENTER, GALLERY_PHONE, GALLERY_VISIT, GALLERY_OPEN_NOW, GALLERY_FRIEND, GALLERY_FRIENDS_TITLE, GALLERY_FRIENDS_HINT, GALLERY_FRIENDS_EMPTY, GALLERY_OUT, GALLERY_FROM];

export type GalleryFilter = "mine" | "friends";
let filter: GalleryFilter = "mine";

export type GalleryContext = {
  input: RoomInput;
  current: Companion;
  roster: readonly Companion[];
  now: Date;
  showingCompanion?: boolean;
  onEnter: (id: string) => void;
  onPhone: (id: string) => void;
  onHatch: () => void;
  onVisitFriend: (cardId: string) => void;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className: string, text: string, onClick: () => void): HTMLButtonElement {
  const node = el("button", className, text);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

/** The scene for another saved Starling: the same rules as their own room, with the player's shared picks. */
export function sceneFor(companion: Companion, ctx: Pick<GalleryContext, "input" | "current" | "now" | "roster">): RoomScene | null {
  if (companion.id === ctx.current.id) return roomScene(ctx.input);
  const natal = chartFor(companion);
  if (!natal) return null;
  const status = rosterLiveStatus(ctx.roster, companion, ctx.now);
  const own = ctx.input.starlingSources && Object.prototype.hasOwnProperty.call(ctx.input.starlingSources, companion.id) ? ctx.input.starlingSources[companion.id] : undefined;
  const device = ctx.input.deviceSources;
  return roomScene({
    ...ctx.input,
    headSource: own?.headSource ?? device?.headSource ?? DEFAULT_HEAD_SOURCE,
    bodySource: own?.bodySource ?? device?.bodySource ?? DEFAULT_BODY_SOURCE,
    name: companion.name,
    natal,
    band: dayBand(zonedClock(ctx.now, companion.place.tz).hour),
    statusElement: elementOf(tropicalLongitude("Moon", ctx.now)),
    status: status.line,
    presence: status.presence,
    moodNote: "",
    goal: "",
    goalStep: 0,
    gossipToday: false,
  });
}

/** A small framed painting: room-back, the wearable Starling on the room's foot point, front-props. */
function miniRoom(scene: RoomScene, className: string): HTMLElement {
  const room = scene.pilot.room;
  const layers = roomLayers(room);
  const frame = el("div", className);
  frame.dataset.room = room;
  frame.setAttribute("aria-hidden", "true");
  const inner = el("div", "gal-scene-inner");
  const anchors = roomAnchors(room);
  inner.style.transformOrigin = pctX(anchors.foot.x) + "% " + pctY(anchors.foot.y - anchors.height * 0.5) + "%";
  const back = el("img", "gal-layer");
  back.src = layers.back;
  back.alt = "";
  back.decoding = "async";
  back.draggable = false;
  inner.append(back);
  if (scene.avatarVisible) {
    const pose = scene.avatar.pose as SpritePose;
    const headSign = headSignOf(scene.look);
    const bodySign = bodySignOf(scene.look);
    const moonName = PILOT_SIGNS[headSign]!;
    const box = wearBox(moonName, pose, PILOT_SIGNS[bodySign]!, room);
    const canvas = el("canvas", "gal-sprite");
    canvas.style.left = pctX(box.x) + "%";
    canvas.style.top = pctY(box.y) + "%";
    canvas.style.width = pctX(box.w) + "%";
    canvas.style.height = pctY(box.h) + "%";
    canvas.dataset.pose = pose;
    inner.append(canvas);
    wearableSprite(headSign, pose, bodySign)
      .then((sprite) => {
        canvas.width = sprite.width;
        canvas.height = sprite.height;
        canvas.getContext("2d")?.drawImage(sprite, 0, 0);
        canvas.dataset.painted = "true";
      })
      .catch(() => canvas.remove());
  }
  const front = el("img", "gal-layer");
  front.src = layers.front;
  front.alt = "";
  front.decoding = "async";
  front.draggable = false;
  inner.append(front);
  frame.append(inner);
  return frame;
}

function signsLine(text: string, label: string): HTMLElement {
  const line = el("p", "gal-signs", text);
  line.setAttribute("aria-label", label);
  line.setAttribute("role", "img");
  return line;
}

function starlingCard(companion: Companion, ctx: GalleryContext): HTMLElement | null {
  const scene = sceneFor(companion, ctx);
  const natal = chartFor(companion);
  if (!scene || !natal) return null;
  const three = bigThreeOf(natal);
  const status = rosterLiveStatus(ctx.roster, companion, ctx.now);
  const open = companion.id === ctx.current.id && ctx.showingCompanion !== false;
  const card = el("article", "gal-card");
  card.dataset.id = companion.id;
  card.dataset.open = open ? "true" : "false";
  card.setAttribute("aria-label", companion.name);
  const art = miniRoom(scene, "gal-scene");
  art.dataset.element = three.element;
  if (!scene.avatarVisible) art.append(el("span", "gal-out", GALLERY_OUT));
  if (open) art.append(el("span", "gal-open-tag", GALLERY_OPEN_NOW));
  const charm = el("span", "gal-charm");
  charm.title = SIGN_NAMES[three.rising] + " Rising charm";
  paintCharmIcon(charm, charmOf(scene.look), scene.look);
  art.append(charm);
  const body = el("div", "gal-body");
  const name = el("h3", "gal-name", companion.name);
  const mood = el("p", "gal-mood", status.line);
  mood.dataset.kind = status.kind;
  const actions = el("div", "gal-actions");
  const enter = button("button primary gal-enter", GALLERY_ENTER, () => ctx.onEnter(companion.id));
  enter.setAttribute("aria-label", GALLERY_ENTER + ": " + companion.name);
  const phone = button("button gal-phone", GALLERY_PHONE, () => ctx.onPhone(companion.id));
  phone.setAttribute("aria-label", GALLERY_PHONE + ": " + companion.name);
  actions.append(enter, phone);
  body.append(name, signsLine(three.glyphs, three.label), mood, actions);
  card.append(art, body);
  return card;
}

function friendCard(card: CachedFriendCard, ctx: GalleryContext): HTMLElement | null {
  let natal;
  try {
    natal = friendNatal(card);
  } catch {
    return null;
  }
  const scene = visitRoomScene(card.name, natal);
  const three = bigThreeOf(natal);
  const item = el("article", "gal-friend");
  item.dataset.card = card.cardId;
  item.setAttribute("aria-label", card.name);
  const art = miniRoom(scene, "gal-scene gal-friend-scene");
  const info = el("div", "gal-friend-info");
  info.append(
    el("span", "gal-friend-badge", GALLERY_FRIEND),
    el("h4", "gal-name", card.name),
    signsLine(three.glyphs, three.label),
    el("p", "gal-mood", fillRoom(GALLERY_FROM, { place: card.birthPlace.label })),
  );
  const visit = button("button gal-visit", GALLERY_VISIT, () => ctx.onVisitFriend(card.cardId));
  visit.dataset.visitFriend = card.cardId;
  visit.setAttribute("aria-label", fillRoom("Visit {name}'s room", { name: card.name }));
  item.append(art, info, visit);
  return item;
}

export function paintGallery(stage: HTMLElement, ctx: GalleryContext): void {
  const friends = friendCards();
  const root = el("section", "gal");
  root.setAttribute("aria-label", "Gallery");
  const bar = el("div", "gal-toolbar");
  const pills = el("div", "gal-filters");
  pills.setAttribute("role", "group");
  pills.setAttribute("aria-label", "Show Starlings");
  const mine = button("gal-filter", fillRoom(GALLERY_MINE, { count: ctx.roster.length }), () => { filter = "mine"; paint(); });
  mine.dataset.filter = "mine";
  const theirs = button("gal-filter", fillRoom(GALLERY_FRIENDS, { count: friends.length }), () => { filter = "friends"; paint(); });
  theirs.dataset.filter = "friends";
  pills.append(mine, theirs);
  const hatch = button("button primary gal-hatch", GALLERY_HATCH, () => ctx.onHatch());
  bar.append(pills, hatch);
  const content = el("div", "gal-content");
  root.append(bar, content);
  stage.append(root);

  function friendsSection(): HTMLElement {
    const section = el("section", "gal-friends");
    const headId = "galFriendsTitle";
    const head = el("div", "gal-friends-head");
    const title = el("h3", "gal-friends-title", GALLERY_FRIENDS_TITLE);
    title.id = headId;
    section.setAttribute("aria-labelledby", headId);
    head.append(title);
    section.append(head);
    if (friends.length === 0) {
      section.append(el("p", "hint gal-empty", GALLERY_FRIENDS_EMPTY));
      return section;
    }
    head.append(el("p", "hint", GALLERY_FRIENDS_HINT));
    const row = el("div", "gal-friend-row");
    for (const card of friends) {
      const item = friendCard(card, ctx);
      if (item) row.append(item);
    }
    section.append(row);
    return section;
  }

  function paint(): void {
    mine.setAttribute("aria-pressed", filter === "mine" ? "true" : "false");
    theirs.setAttribute("aria-pressed", filter === "friends" ? "true" : "false");
    root.dataset.filter = filter;
    content.replaceChildren();
    if (filter === "mine") {
      const grid = el("div", "gal-grid");
      for (const companion of ctx.roster) {
        const card = starlingCard(companion, ctx);
        if (card) grid.append(card);
      }
      content.append(grid);
      if (friends.length > 0) content.append(friendsSection());
    } else {
      content.append(friendsSection());
    }
  }
  paint();
}

/** For tests: the remembered filter goes back to Mine. */
export function resetGalleryFilter(): void {
  filter = "mine";
}
