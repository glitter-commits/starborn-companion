import type { NatalChart } from "../chart";
import { castChart } from "../chart";
import { statusNow } from "../status";
import type { ElementName } from "../format";
import type { Companion } from "../storage";
import type { FriendPin } from "../share/friendCache";
import { sigilSvg } from "../wheel";
import { CENTREPIECE_CUTOUT, dataSaverOn } from "./centrepiece";
import { charmIconSvg, globeSvg, roomSvg } from "./fallback2d";
import {
  AWAY_ROOM, BODY_MINIMAL, BODY_OUTFIT, BODY_TITLE, CHARM_ALL, CHARM_ARIA, HEAD_ANIMAL, HEAD_CREST, HEAD_TITLE, PILOT_HEAD_AUTO, PILOT_HEAD_TITLE, PILOT_HINT, PAINTED_ROOM_ARIA, PAINTED_ROOM_AWAY, PILOT_ROOM_AUTO, PILOT_ROOM_CLASSIC, PILOT_ROOM_TITLE, PILOT_TITLE, PILOT_TURN_ARIA, WALL_ARIA, WALL_CUSTOM, WALL_TITLE, CHARM_GROUP, CHARM_TITLE, SHADE_ARIA, SHADE_AWAY, SHADE_ELEMENT, SHADE_GROUP, SHADE_HINT, SHADE_ROLE, SHADE_TITLE, BIRTH_NOTE, BIRTH_PLACES, FRIEND_PIN, GLOBE_ARIA_FRIENDS, LEGEND_SHOWING_NOW, LEGEND_YOUR_COMPANIONS, LEGEND_OTHER_COMPANIONS, LEGEND_FRIENDS, CONNECTIONS, FALLBACK_CHOSEN, FALLBACK_LOST, FALLBACK_NO_3D, fillRoom, GLOBE_ARIA,
  GLOBE_TITLE, LOADING_3D, NO_CONNECTIONS, NO_CONNECTIONS_FRIENDS, ROOM_ARIA, ROOM_GOAL, ROOM_HOME,
  ROOM_LETTER, SHOWING_NOW, VISIT,
} from "./roomCopy";
import type { AvatarPrefs, BodyMode, HeadMode, ShadeIndex } from "./avatarStore";
import { charmKey, charmName, charmOf, ELEMENT_SHADES, elementOfSign, parseCharmKey, SIGN_NAMES, type AvatarLook, type CharmRef } from "./bigThreeAvatar";
import { paintedRoom, type PaintedRoom } from "./pilotRoom";
import { PILOT_SIGNS, WALL_PAINTS, hasSculptedHead, type PilotHeadPref, type PilotRoomPref } from "./pilot";
import { companionRoute, pilotControlsHere } from "./pilotGate";
import { chooseMode, friendGlobePins, globeArcs, globePins, roomScene, type FallbackReason, type RoomInput, type RoomScene } from "./roomData";

/** Lazy chunk (no three.js). Decides 3D or flat, and owns the pin list. Never writes any save. */

export type HomeView = "room" | "globe";
export type HomeContext = {
  input: RoomInput;
  current: Companion;
  roster: readonly Companion[];
  /** Friends' companions from shared circles (Phase 4B). Birth places only, never a live location. */
  friends?: readonly FriendPin[];
  now: Date;
  view: HomeView;
  flat: boolean;
  webgl: boolean;
  reducedMotion: boolean;
  onVisit: (id: string) => void;
  /** The player picked a shade or a charm. The owner (roomUi) keeps it and saves starborn.avatar.v1. */
  onPrefs?: (prefs: AvatarPrefs) => void;
};

type Disposer = { dispose(): void };
let active: Disposer | null = null;
let lostOnce = false;
/** Whether the Colours picker is unfolded. Remembered for this visit only, so a redraw (theme, flat view) keeps the close-up. */
let pickerOpen = true;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const NOTES: Record<FallbackReason, string> = { none: "", chosen: FALLBACK_CHOSEN, "no-webgl": FALLBACK_NO_3D, lost: FALLBACK_LOST };

/**
 * Compact appearance picker: three swatches for each element the companion's Sun, Moon and Rising use, then
 * their Rising sign's three charms, with an "All 36 charms" list under it. A pick calls `apply` straight away,
 * so the avatar changes in both the 3D and flat views.
 */
function appearancePicker(devControls: boolean, scene: RoomScene, saved: Pick<AvatarPrefs, "wallPaint" | "pilotRoom" | "pilotHead">, apply: (prefs: AvatarPrefs) => void, onOpen?: (open: boolean) => void): HTMLDetailsElement {
  const prefs: AvatarPrefs = { shades: { ...scene.look.shades }, charms: {}, headMode: scene.look.headMode ?? "crest", bodyMode: scene.look.bodyMode ?? "outfit", wallPaint: saved.wallPaint, pilotRoom: saved.pilotRoom, pilotHead: saved.pilotHead };
  const wearing = charmOf(scene.look);
  prefs.charms[scene.look.rising] = charmKey(wearing);
  // The picker folds shut from its "Colours" heading. While it is open the room shows a close-up of the avatar.
  const box = el("details", "shade-picker");
  box.open = pickerOpen;
  box.setAttribute("aria-label", SHADE_TITLE);
  const summary = el("summary", "shade-title", SHADE_TITLE);
  box.append(summary, el("p", "hint", SHADE_HINT));
  box.addEventListener("toggle", () => {
    pickerOpen = box.open;
    onOpen?.(box.open);
  });
  // Two modes: Moon head (crest or literal animal) and Sun body (sign outfit or clean element colour).
  const modeGroup = <T extends string>(title: string, choices: readonly (readonly [T, string])[], get: () => T, set: (value: T) => void, kind: string) => {
    const group = el("div", "shade-group");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", title);
    const row = el("div", "mode-row");
    const buttons: HTMLButtonElement[] = [];
    for (const [value, label] of choices) {
      const button = el("button", "mode-choice", label);
      button.type = "button";
      button.dataset.mode = kind;
      button.dataset.value = value;
      button.setAttribute("aria-pressed", get() === value ? "true" : "false");
      button.addEventListener("click", () => {
        set(value);
        buttons.forEach((other) => other.setAttribute("aria-pressed", other === button ? "true" : "false"));
        apply(snapshot());
      });
      buttons.push(button);
      row.append(button);
    }
    group.append(el("span", "shade-caption", title), row);
    box.append(group);
  };
  modeGroup<HeadMode>(HEAD_TITLE, [["crest", HEAD_CREST], ["animal", HEAD_ANIMAL]], () => prefs.headMode, (value) => { prefs.headMode = value; }, "head");
  modeGroup<BodyMode>(BODY_TITLE, [["outfit", BODY_OUTFIT], ["minimal", BODY_MINIMAL]], () => prefs.bodyMode, (value) => { prefs.bodyMode = value; }, "body");
  // Painted-room pilot: which room, which sculpted head, and the wall paint (only while the painted room is showing).
  if (devControls) {
  const pilotBox = el("div", "pilot-group");
  pilotBox.append(el("span", "shade-caption", PILOT_TITLE), el("p", "hint", PILOT_HINT));
  const pilotBefore = box.childElementCount;
  const signLabel = (sign: string): string => sign.charAt(0).toUpperCase() + sign.slice(1);
  modeGroup<PilotRoomPref>(PILOT_ROOM_TITLE, [["auto", PILOT_ROOM_AUTO], ...PILOT_SIGNS.map((sign): [PilotRoomPref, string] => [sign, signLabel(sign)]), ["classic", PILOT_ROOM_CLASSIC]], () => prefs.pilotRoom, (value) => { prefs.pilotRoom = value; }, "pilot-room");
  modeGroup<PilotHeadPref>(PILOT_HEAD_TITLE, [["auto", PILOT_HEAD_AUTO], ...PILOT_SIGNS.map((sign): [PilotHeadPref, string] => [sign, signLabel(sign) + (hasSculptedHead(sign) ? " (3D)" : "")])], () => prefs.pilotHead, (value) => { prefs.pilotHead = value; }, "pilot-head");
  const pilotGroups = [...box.children].slice(pilotBefore) as HTMLElement[];
  pilotBox.append(...pilotGroups);
  box.append(pilotBox);
  }
  if (scene.pilot.room) {
    const wall = el("div", "shade-group");
    wall.setAttribute("role", "group");
    wall.setAttribute("aria-label", WALL_TITLE);
    const row = el("div", "shade-row");
    const swatches: HTMLButtonElement[] = [];
    const custom = el("input", "wall-custom");
    custom.type = "color";
    custom.value = scene.pilot.wallPaint;
    custom.setAttribute("aria-label", WALL_CUSTOM);
    custom.title = WALL_CUSTOM;
    const wallName = el("span", "hint shade-name", "");
    const mark = (hex: string) => {
      const found = WALL_PAINTS.find((paint) => paint.hex === hex);
      for (const swatch of swatches) swatch.setAttribute("aria-pressed", swatch.dataset.hex === hex ? "true" : "false");
      wallName.textContent = found ? found.name : WALL_CUSTOM;
      custom.value = hex;
    };
    for (const paint of WALL_PAINTS) {
      const swatch = el("button", "shade-swatch");
      swatch.type = "button";
      swatch.dataset.wall = paint.id;
      swatch.dataset.hex = paint.hex;
      swatch.style.setProperty("--swatch", paint.hex);
      swatch.title = paint.name;
      swatch.setAttribute("aria-label", fillRoom(WALL_ARIA, { paint: paint.name }));
      swatch.addEventListener("click", () => {
        prefs.wallPaint = paint.hex;
        mark(paint.hex);
        apply(snapshot());
      });
      swatches.push(swatch);
      row.append(swatch);
    }
    custom.addEventListener("input", () => {
      prefs.wallPaint = custom.value.toLowerCase();
      mark(prefs.wallPaint);
      apply(snapshot());
    });
    row.append(custom, wallName);
    wall.append(el("span", "shade-caption", WALL_TITLE), row);
    mark(scene.pilot.wallPaint);
    box.append(wall);
  }
  const roles: { role: keyof typeof SHADE_ROLE; sign: number }[] = [
    { role: "sun", sign: scene.look.sun },
    { role: "moon", sign: scene.look.moon },
    { role: "rising", sign: scene.look.rising },
  ];
  const groups = new Map<ElementName, string[]>();
  for (const { role, sign } of roles) {
    const element = elementOfSign(sign);
    groups.set(element, [...(groups.get(element) ?? []), SHADE_ROLE[role]]);
  }
  for (const [element, names] of groups) {
    const group = el("div", "shade-group");
    group.setAttribute("role", "group");
    const label = fillRoom(SHADE_GROUP, { roles: names.join(" + "), element: SHADE_ELEMENT[element] });
    group.setAttribute("aria-label", label);
    const caption = el("span", "shade-caption", label);
    const row = el("div", "shade-row");
    const buttons: HTMLButtonElement[] = [];
    ELEMENT_SHADES[element].forEach((shade, index) => {
      const swatch = el("button", "shade-swatch");
      swatch.type = "button";
      swatch.dataset.element = element;
      swatch.dataset.shade = shade.id;
      swatch.style.setProperty("--swatch", shade.hex);
      swatch.title = shade.name;
      swatch.setAttribute("aria-label", fillRoom(SHADE_ARIA, { element: SHADE_ELEMENT[element], shade: shade.name }));
      swatch.setAttribute("aria-pressed", prefs.shades[element] === index ? "true" : "false");
      swatch.addEventListener("click", () => {
        prefs.shades[element] = index as ShadeIndex;
        buttons.forEach((other, i) => other.setAttribute("aria-pressed", i === index ? "true" : "false"));
        name.textContent = shade.name;
        paintIcons();
        apply(snapshot());
      });
      buttons.push(swatch);
      row.append(swatch);
    });
    const name = el("span", "hint shade-name", ELEMENT_SHADES[element][prefs.shades[element]]?.name ?? "");
    row.append(name);
    group.append(caption, row);
    box.append(group);
  }

  // Charms: their Rising sign's three up front, every other sign's three under "All 36 charms".
  const snapshot = (): AvatarPrefs => ({ shades: { ...prefs.shades }, charms: { ...prefs.charms }, headMode: prefs.headMode, bodyMode: prefs.bodyMode, wallPaint: prefs.wallPaint, pilotRoom: prefs.pilotRoom, pilotHead: prefs.pilotHead });
  const lookNow = (): AvatarLook => ({ ...scene.look, shades: { ...prefs.shades } });
  const choices: HTMLButtonElement[] = [];
  const charmButton = (ref: CharmRef): HTMLButtonElement => {
    const key = charmKey(ref);
    const button = el("button", "charm-choice");
    button.type = "button";
    button.dataset.charm = key;
    button.setAttribute("aria-label", fillRoom(CHARM_ARIA, { charm: charmName(ref) }));
    button.setAttribute("aria-pressed", prefs.charms[scene.look.rising] === key ? "true" : "false");
    const icon = el("span", "charm-icon-slot");
    icon.setAttribute("aria-hidden", "true");
    button.append(icon, el("span", "", charmName(ref)));
    button.addEventListener("click", () => {
      prefs.charms[scene.look.rising] = key;
      for (const other of choices) other.setAttribute("aria-pressed", other.dataset.charm === key ? "true" : "false");
      apply(snapshot());
    });
    choices.push(button);
    return button;
  };
  const paintIcons = () => {
    const look = lookNow();
    for (const button of choices) {
      const ref = parseCharmKey(button.dataset.charm);
      const slot = button.querySelector<HTMLElement>(".charm-icon-slot");
      if (ref && slot) slot.innerHTML = charmIconSvg(ref, look);
    }
  };
  const charmGroup = el("div", "shade-group");
  charmGroup.setAttribute("role", "group");
  charmGroup.setAttribute("aria-label", CHARM_TITLE);
  const mine = el("div", "charm-row");
  for (const variant of [0, 1, 2] as const) mine.append(charmButton({ sign: scene.look.rising, variant }));
  charmGroup.append(el("span", "shade-caption", fillRoom(CHARM_GROUP, { sign: SIGN_NAMES[scene.look.rising] ?? "" })), mine);
  const all = el("details", "charm-all");
  all.append(el("summary", "", CHARM_ALL));
  for (let sign = 0; sign < 12; sign += 1) {
    if (sign === scene.look.rising) continue;
    const section = el("div", "charm-all-sign");
    const row = el("div", "charm-all-row");
    for (const variant of [0, 1, 2] as const) row.append(charmButton({ sign, variant }));
    section.append(el("span", "hint", SIGN_NAMES[sign] ?? ""), row);
    all.append(section);
  }
  charmGroup.append(all);
  box.append(charmGroup);
  paintIcons();
  if (!scene.avatarVisible) box.append(el("p", "hint", SHADE_AWAY));
  return box;
}

export function disposeHome(): void {
  active?.dispose();
  active = null;
}

export function renderHome(stage: HTMLElement, side: HTMLElement, ctx: HomeContext, loadFailed = false): void {
  disposeHome();
  stage.replaceChildren();
  side.replaceChildren();
  const picked = chooseMode({ webgl: ctx.webgl, flat: ctx.flat, lost: lostOnce, loadFailed });
  stage.dataset.mode = picked.mode;
  delete stage.dataset.pilot;
  stage.dataset.view = ctx.view;
  const note = el("p", "hint home-note", NOTES[picked.reason]);
  note.id = "homeNote";
  note.hidden = picked.reason === "none";

  if (ctx.view === "room") paintRoom(stage, side, ctx, picked.mode, note);
  else paintGlobe(stage, side, ctx, picked.mode, note);
}

function fallBack(stage: HTMLElement, side: HTMLElement, ctx: HomeContext, lost: boolean): void {
  if (lost) lostOnce = true;
  renderHome(stage, side, ctx, !lost);
}

function paintRoom(stage: HTMLElement, side: HTMLElement, ctx: HomeContext, mode: "3d" | "2d", note: HTMLElement): void {
  const scene = roomScene(ctx.input);
  const name = ctx.input.name;
  // Wording comes from roomScene, so the 3D and flat views say the same thing about home or away.
  const label = scene.avatarVisible ? fillRoom(ROOM_ARIA, { name, pose: scene.poseLine }) : fillRoom(AWAY_ROOM, { name });
  const facts = el("ul", "home-facts");
  facts.append(el("li", "", scene.listLine));
  if (scene.avatarVisible) facts.append(el("li", "", scene.poseLine));
  facts.append(
    el("li", "", fillRoom(ROOM_HOME, { decor: scene.decor })),
    el("li", "", fillRoom(ROOM_GOAL, { goal: ctx.input.goal.toLowerCase(), prop: "planter", step: scene.goalPlants })),
  );
  if (scene.letter) facts.append(el("li", "", ROOM_LETTER));
  let live: { setLook?: (next: RoomScene) => void; setCloseUp?: (on: boolean) => void } = {};
  let flatBox: HTMLElement | null = null;
  const sigil = sigilSvg(ctx.input.natal);
  let flatScene = scene;
  const showCloseUp = (on: boolean) => {
    stage.dataset.closeup = on && scene.avatarVisible ? "true" : "false";
    if (flatBox) flatBox.innerHTML = roomSvg(flatScene, sigil, on);
    live.setCloseUp?.(on);
  };
  let pilotView: PaintedRoom | null = null;
  const picker = appearancePicker(pilotControlsHere(), scene, { wallPaint: ctx.input.wallPaint ?? null, pilotRoom: ctx.input.pilotRoom ?? "auto", pilotHead: ctx.input.pilotHead ?? "auto" }, (prefs) => {
    ctx.input.shades = prefs.shades;
    ctx.input.charms = prefs.charms;
    ctx.input.headMode = prefs.headMode;
    ctx.input.bodyMode = prefs.bodyMode;
    ctx.input.wallPaint = prefs.wallPaint;
    ctx.input.pilotRoom = prefs.pilotRoom;
    ctx.input.pilotHead = prefs.pilotHead;
    ctx.onPrefs?.(prefs);
    const next = roomScene({ ...ctx.input, shades: prefs.shades, charms: prefs.charms, headMode: prefs.headMode, bodyMode: prefs.bodyMode });
    // Switching between painted rooms and the classic room, or between a 3D-headed (Taurus, Pisces) and a sprite-only head, redraws the stage.
    if (next.pilot.room !== scene.pilot.room || hasSculptedHead(next.pilot.head) !== hasSculptedHead(scene.pilot.head)) {
      renderHome(stage, side, ctx);
      return;
    }
    flatScene = next;
    if (flatBox) flatBox.innerHTML = roomSvg(next, sigil, picker.open);
    if (pilotView) {
      pilotView.setWallPaint(next.pilot.wallPaint);
      pilotView.setSprites(next);
    }
    live.setLook?.(next);
  }, showCloseUp);
  side.append(facts, picker, note);
  stage.dataset.closeup = picker.open && scene.avatarVisible ? "true" : "false";

  if (scene.pilot.room) {
    paintPilot(stage, side, ctx, mode, scene, name, (view, handle) => {
      pilotView = view;
      live = handle;
    });
    return;
  }

  if (mode === "2d") {
    const flat = el("div", "home-flat");
    flat.setAttribute("role", "img");
    flat.setAttribute("aria-label", label);
    flat.dataset.avatar = scene.avatarVisible ? "home" : "away";
    flat.innerHTML = roomSvg(scene, sigil, picker.open);
    flatBox = flat;
    stage.append(flat);
    return;
  }
  const canvas = el("canvas", "home-canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", label);
  canvas.dataset.avatar = scene.avatarVisible ? "home" : "away";
  const loading = el("p", "hint home-loading", LOADING_3D);
  stage.append(canvas, loading);
  let alive = true;
  active = { dispose: () => { alive = false; } };
  import("./scene3d")
    .then((mod) => {
      if (!alive) return;
      loading.remove();
      const handle = mod.createRoom3d(canvas, scene, { reducedMotion: ctx.reducedMotion, onLost: () => fallBack(stage, side, ctx, true) });
      active = handle;
      live = handle;
      handle.setCloseUp(picker.open);
    })
    .catch(() => {
      if (alive) fallBack(stage, side, ctx, false);
    });
}

type Live = { setLook?: (next: RoomScene) => void; setCloseUp?: (on: boolean) => void };

/**
 * Painted 2.5D room with the painterly matte 3D companion on a transparent canvas over it. The sprites are the
 * stand-in while the models load and the whole companion when 3D is off, unavailable or lost.
 */
function paintPilot(stage: HTMLElement, side: HTMLElement, ctx: HomeContext, mode: "3d" | "2d", scene: RoomScene, name: string, adopt: (view: PaintedRoom, live: Live) => void): void {
  stage.dataset.pilot = "true";
  const view = paintedRoom(scene, scene.pilot.wallPaint);
  const label = scene.avatarVisible
    ? fillRoom(PAINTED_ROOM_ARIA, { name, pose: scene.poseLine })
    : fillRoom(PAINTED_ROOM_AWAY, { name });
  view.frame.dataset.avatar = scene.avatarVisible ? "home" : "away";
  adopt(view, {});
  let alive = true;
  active = { dispose: () => { alive = false; view.dispose(); } };
  // Flat view, away, or a sign with no 3D head (all but Taurus and Pisces): the painted room with the 2.5D sprites, no models requested.
  if (mode === "2d" || !scene.avatarVisible || !hasSculptedHead(scene.pilot.head)) {
    view.frame.setAttribute("role", "img");
    view.frame.setAttribute("aria-label", label);
    view.frame.dataset.companion = scene.avatarVisible ? "sprite" : "hidden";
    view.setSpritesVisible(true);
    stage.append(view.frame);
    return;
  }
  view.frame.setAttribute("role", "group");
  view.frame.setAttribute("aria-label", label);
  const canvas = el("canvas", "home-canvas pr-canvas");
  canvas.setAttribute("role", "img");
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", fillRoom(PILOT_TURN_ARIA, { name }));
  canvas.dataset.avatar = "home";
  view.companion.append(canvas);
  // 3D only while standing; asleep, late and busy show the matching painted sprite. The canvas stays mounted (its WebGL
  // context is kept, just hidden) so a later standing pose comes straight back without reloading.
  let route = companionRoute(scene.avatar.pose, { present: scene.avatarVisible, webgl: true });
  let ready3d = false;
  const applyRoute = () => {
    const use3d = route === "3d";
    canvas.hidden = !use3d;
    canvas.dataset.route = route;
    view.frame.dataset.companion = route;
    view.setSpritesVisible(!use3d || !ready3d);
    if (!use3d) loading.remove();
  };
  view.setSpritesVisible(true);
  const loading = el("p", "hint home-loading", LOADING_3D);
  stage.append(view.frame, loading);
  import("./scene3d")
    .then((mod) => {
      if (!alive) return;
      const handle = mod.createPaintedCompanion3d(canvas, scene, {
        reducedMotion: ctx.reducedMotion,
        onLost: () => fallBack(stage, side, ctx, true),
        onReady: () => {
          ready3d = true;
          loading.remove();
          applyRoute();
        },
        onFail: () => {
          if (alive) fallBack(stage, side, ctx, false);
        },
      });
      active = { dispose: () => { alive = false; handle.dispose(); view.dispose(); } };
      applyRoute();
      adopt(view, {
        setLook: (next) => {
          handle.update(next);
          route = companionRoute(next.avatar.pose, { present: next.avatarVisible, webgl: true });
          applyRoute();
        },
      });
    })
    .catch(() => {
      if (alive) fallBack(stage, side, ctx, false);
    });
}

function chartOf(companion: Companion): NatalChart | null {
  try {
    return castChart(new Date(companion.born), companion.place.lat, companion.place.lon);
  } catch {
    return null;
  }
}

function paintGlobe(stage: HTMLElement, side: HTMLElement, ctx: HomeContext, mode: "3d" | "2d", note: HTMLElement): void {
  const pins = [...globePins(ctx.roster, ctx.current.id), ...friendGlobePins(ctx.friends ?? [])];
  const arcs = globeArcs(ctx.roster);
  const facing = { lat: ctx.current.place.lat, lon: ctx.current.place.lon };
  const heading = el("h3", "home-globe-title", GLOBE_TITLE);
  const hasFriends = pins.some((pin) => pin.friend);
  let legend: HTMLElement;
  if (hasFriends) {
    // Friends' pins have their own colour, so the legend names each pin colour.
    legend = el("ul", "home-legend-list");
    const own = pins.filter((pin) => !pin.friend);
    const entries: [string, string][] = [];
    if (own.some((pin) => pin.current)) entries.push(["home-legend-dot-current", own.length > 1 ? LEGEND_SHOWING_NOW : LEGEND_YOUR_COMPANIONS]);
    if (own.some((pin) => !pin.current)) entries.push(["home-legend-dot-other", own.some((pin) => pin.current) ? LEGEND_OTHER_COMPANIONS : LEGEND_YOUR_COMPANIONS]);
    entries.push(["home-legend-dot-friend", LEGEND_FRIENDS]);
    for (const [cls, text] of entries) {
      const item = el("li");
      const d = el("span", "home-legend-dot " + cls);
      d.setAttribute("aria-hidden", "true");
      item.append(d, document.createTextNode(text));
      legend.append(item);
    }
  } else {
    legend = el("p", "home-legend");
    const dot = el("span", "home-legend-dot");
    dot.setAttribute("aria-hidden", "true");
    legend.append(dot, document.createTextNode(BIRTH_PLACES));
  }
  const birthNote = el("p", "hint", BIRTH_NOTE);
  const lines = el("p", "hint", arcs.length > 0 ? CONNECTIONS : pins.some((pin) => pin.friend) ? NO_CONNECTIONS_FRIENDS : NO_CONNECTIONS);
  const listTitle = el("h4", "home-list-title", BIRTH_PLACES);
  listTitle.id = "birthPlacesTitle";
  const list = el("ul", "home-pins");
  list.setAttribute("aria-labelledby", "birthPlacesTitle");
  const card = el("div", "home-pin-card");
  card.id = "pinCard";
  card.setAttribute("aria-live", "polite");

  const show = (id: string) => {
    const pin = pins.find((item) => item.id === id);
    const companion = ctx.roster.find((item) => item.id === id);
    if (pin && !companion && pin.friend) {
      list.querySelectorAll("button").forEach((button) => button.setAttribute("aria-pressed", button.dataset.pin === id ? "true" : "false"));
      card.replaceChildren();
      card.append(el("p", "home-pin-name", pin.name), el("p", "hint", pin.label), el("p", "hint", fillRoom(FRIEND_PIN, { circle: pin.friend })));
      return;
    }
    if (!pin || !companion) return;
    list.querySelectorAll("button").forEach((button) => button.setAttribute("aria-pressed", button.dataset.pin === id ? "true" : "false"));
    card.replaceChildren();
    const top = el("div", "home-pin-top");
    const sigil = el("div", "home-pin-sigil");
    const chart = chartOf(companion);
    if (chart) sigil.innerHTML = sigilSvg(chart);
    const words = el("div");
    words.append(el("p", "home-pin-name", pin.name), el("p", "hint", pin.label), el("p", "status-line", statusNow(ctx.now, companion.place.tz).line));
    top.append(sigil, words);
    card.append(top);
    const tags = arcs.filter((arc) => arc.from === ctx.current.id && arc.to === id || arc.to === ctx.current.id && arc.from === id).flatMap((arc) => arc.tags);
    if (tags.length > 0 && id !== ctx.current.id) card.append(el("p", "hint", tags.map((tag) => tag.replaceAll("-", " ")).join(" · ")));
    if (id === ctx.current.id) card.append(el("p", "hint", fillRoom(SHOWING_NOW, { name: pin.name })));
    else {
      const visit = el("button", "button", fillRoom(VISIT, { name: pin.name }));
      visit.type = "button";
      visit.addEventListener("click", () => ctx.onVisit(id));
      card.append(visit);
    }
  };

  for (const pin of pins) {
    const item = el("li");
    const button = el("button", "home-pin-button");
    button.type = "button";
    button.dataset.pin = pin.id;
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-label", pin.aria);
    button.append(el("span", "home-pin-name", pin.name), el("span", "hint", pin.label));
    button.addEventListener("click", () => show(pin.id));
    item.append(button);
    list.append(item);
  }
  side.append(heading, legend, birthNote, lines, note, listTitle, list, card);
  show(ctx.current.id);

  const label = ctx.friends && ctx.friends.length > 0 ? fillRoom(GLOBE_ARIA_FRIENDS, { count: pins.length }) : fillRoom(GLOBE_ARIA, { count: pins.length });
  if (mode === "2d") {
    const flat = el("div", "home-flat");
    flat.setAttribute("role", "img");
    flat.setAttribute("aria-label", label);
    flat.innerHTML = globeSvg(pins, arcs, facing.lat, facing.lon, { cutout: CENTREPIECE_CUTOUT });
    flat.querySelectorAll<SVGGElement>("[data-pin]").forEach((node) => node.addEventListener("click", () => show(node.dataset.pin ?? "")));
    stage.append(flat);
    return;
  }
  const wrap = el("div", "home-globe-wrap");
  const canvas = el("canvas", "home-canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", label);
  const overlay = el("div", "globe-labels");
  overlay.setAttribute("aria-hidden", "true");
  const loading = el("p", "hint home-loading", LOADING_3D);
  wrap.append(canvas, overlay);
  stage.append(wrap, loading);
  let alive = true;
  active = { dispose: () => { alive = false; } };
  import("./scene3d")
    .then((mod) => {
      if (!alive) return;
      loading.remove();
      active = mod.createGlobe3d(canvas, overlay, pins, arcs, {
        reducedMotion: ctx.reducedMotion,
        saveData: dataSaverOn(),
        facing,
        onLost: () => fallBack(stage, side, ctx, true),
        onPick: (id) => show(id),
      });
    })
    .catch(() => {
      if (alive) fallBack(stage, side, ctx, false);
    });
}
