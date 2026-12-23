import { headsForSign } from "./stellaCatalogue";
import type { NatalChart } from "../chart";
import { castChart } from "../chart";
import { rosterStatusFor } from "../status";
import type { Companion } from "../storage";
import { friendCardById, type FriendPin } from "../share/friendCache";
import type { FriendCard } from "../share/api";
import { civilDateInput } from "../time";
import { sigilSvg } from "../wheel";
import { CENTREPIECE_CUTOUT, dataSaverOn } from "./centrepiece";
import { globeSvg } from "./fallback2d";
import { paintCharmIcon } from "./paintedIcons";
import { OUTFIT_CANVAS, outfitUrl } from "./paintedItems";
import { wearableSprite } from "./spriteArt";
import {
  BODY_MINIMAL, BODY_OUTFIT, BODY_TITLE, OUTFIT_PREVIEW, OUTFIT_PREVIEW_ALT, CHARM_ALL, CHARM_ARIA, HEAD_ANIMAL, HEAD_CREST, HEAD_TITLE, SOURCE_ARIA, SOURCE_BODY_TITLE, SOURCE_HEAD_TITLE, SOURCE_HINT, SOURCE_LABEL, SOURCE_PART, SOURCE_RISING_NOTE, SOURCE_RISING_OFF, PILOT_HINT, PAINTED_ROOM_ARIA, PAINTED_ROOM_AWAY, PILOT_ROOM_AUTO, PILOT_ROOM_TITLE, PILOT_TITLE, CHARM_GROUP, CHARM_TITLE, SHADE_ARIA, SHADE_AWAY, SHADE_ELEMENT, SHADE_GROUP, SHADE_HINT, SHADE_TITLE, BIRTH_NOTE, BIRTH_PLACES, FRIEND_PIN, GLOBE_ARIA_FRIENDS, LEGEND_SHOWING_NOW, LEGEND_YOUR_COMPANIONS, LEGEND_OTHER_COMPANIONS, LEGEND_FRIENDS, CONNECTIONS, FALLBACK_CHOSEN, FALLBACK_LOST, FALLBACK_NO_3D, fillRoom, GLOBE_ARIA,
  GLOBE_TITLE, LOADING_3D, NO_CONNECTIONS, NO_CONNECTIONS_FRIENDS, ROOM_GOAL, ROOM_HOME,
  ROOM_LETTER, SHOWING_NOW, VISIT, VISIT_ARIA, VISIT_BACK, VISIT_BACK_GALLERY, VISIT_CLOSED, VISIT_THEIR_ROOM,
} from "./roomCopy";
import type { AvatarPrefs, BodyMode, HeadMode, ShadeIndex } from "./avatarStore";
import { bodySignOf, effectiveSource, headSignOf, risingAvailable, SIGN_SOURCES, type SignSource } from "./signSources";
import { shadeGroupsFor } from "./shadeGroups";
import { charmKey, charmName, charmOf, ELEMENT_SHADES, parseCharmKey, SIGN_NAMES, type AvatarLook, type CharmRef } from "./bigThreeAvatar";
import { paintedRoom, type PaintedRoom } from "./pilotRoom";
import { PILOT_SIGNS, roomAnchors, type PilotRoomPref } from "./pilot";
import { companionRoute, pilotControlsHere } from "./pilotGate";
import { chooseMode, friendGlobePins, globeArcs, globePins, roomScene, type FallbackReason, type RoomInput, type RoomScene } from "./roomData";
import { friendNatal, visitLine, visitRoomScene } from "./visit";
import { paintGallery } from "./gallery";
import { renderIslandMap, type IslandMapModel } from "../islands/islandMap";
import type { ActivityDeps } from "../islands/islandActivityUi";
import "../islands/islandMap.css";

/** Lazy chunk (no three.js). Decides 3D or flat, and owns the pin list. Never writes any save. */

export type HomeView = "room" | "gallery" | "globe" | "islands";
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
  /** Gallery tab: switch the Sky & Room tab (a friend's visit opens on the Shared Sky, Back returns here). */
  onShowView?: (view: HomeView) => void;
  /** Gallery tab: Enter room, Open phone and Hatch new Starling. */
  onEnter?: (id: string) => void;
  onPhone?: (id: string) => void;
  onHatch?: () => void;
  /** Phase 6.4: the island map, drawn when view is "islands". */
  islands?: { model: IslandMapModel; activityDeps?: ActivityDeps };
  /** The Elemental Room Aura being worn (fire, earth, air, water), earned with island coins. */
  aura?: string | null;
  /** This Starling wears the Luminous Rising Pin: its Rising charm glows pearl. */
  risingPin?: boolean;
  /** The Zodiac Starling Robe being worn: its island sign and colour. */
  robe?: { sign: string; colour: string } | null;
};

type Disposer = { dispose(): void };
let active: Disposer | null = null;
let lostOnce = false;
/** Whether the Colours picker is unfolded. Remembered for this visit only, so a redraw (theme, flat view) keeps the close-up. */
/** Folded shut on load so the room and islands come first (Families of fun review, 19/12/2026). Remembered while the page is open. */
let pickerOpen = false;
/** The open Phase 5A visit. Nothing is saved. A redraw (theme, flat view) keeps the same room. */
const visitSession: { cardId: string | null; focusBack: boolean; restoreId: string | null; closedLine: string | null; fromGallery: boolean } = {
  fromGallery: false,
  cardId: null,
  focusBack: false,
  restoreId: null,
  closedLine: null,
};
let lastHome: { stage: HTMLElement; side: HTMLElement; ctx: HomeContext } | null = null;

function leaveVisit(focusTrigger: boolean): void {
  const home = lastHome;
  const id = visitSession.cardId;
  visitSession.cardId = null;
  visitSession.focusBack = false;
  if (visitSession.fromGallery && home?.ctx.onShowView) {
    visitSession.fromGallery = false;
    home.ctx.onShowView("gallery");
    if (focusTrigger) document.querySelector<HTMLButtonElement>("#galleryTab")?.focus({ preventScroll: true });
    return;
  }
  if (focusTrigger && id) visitSession.restoreId = id;
  if (!home) return;
  renderHome(home.stage, home.side, home.ctx);
}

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
function appearancePicker(devControls: boolean, scene: RoomScene, saved: Pick<AvatarPrefs, "pilotRoom">, apply: (prefs: AvatarPrefs) => void, onOpen?: (open: boolean) => void): HTMLDetailsElement {
  const prefs: AvatarPrefs = { shades: { ...scene.look.shades }, charms: {}, headMode: scene.look.headMode ?? "crest", bodyMode: scene.look.bodyMode ?? "outfit", headSource: scene.look.headSource ?? "moon", bodySource: scene.look.bodySource ?? "sun", sourcesByStarling: {}, pilotRoom: saved.pilotRoom };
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
  // Which sign dresses the head (Moon by default) and the body (Sun by default): switch either through Sun, Moon or Rising.
  // Rising is only offered when there is a real birth time behind it. The off option stays in the tab order (aria-disabled) so it can be read out.
  const risingOn = risingAvailable(scene.look);
  const bodySignSource = (): SignSource => (prefs.bodySource === "rising" && !risingOn ? "sun" : prefs.bodySource);
  const liveLook = (): AvatarLook => ({ ...scene.look, headSource: prefs.headSource, bodySource: prefs.bodySource });
  let refreshPreview = (): void => undefined;
  // The shade rows follow the chosen head and body signs, so they are rebuilt whenever either one switches.
  let repaintShades = (): void => undefined;
  const sourceGroup = (part: "head" | "body", title: string, get: () => SignSource, set: (value: SignSource) => void) => {
    // Pressed follows the source the Starling actually wears: a saved Rising pick with no known Rising shows the fallback, not Rising.
    const shown = (): SignSource => effectiveSource(scene.look, get(), part);
    const group = el("div", "shade-group source-group");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", title);
    group.dataset.sourcePart = part;
    const row = el("div", "mode-row");
    const buttons: HTMLButtonElement[] = [];
    for (const value of SIGN_SOURCES) {
      const off = value === "rising" && !risingOn;
      const button = el("button", "mode-choice source-choice", off ? SOURCE_RISING_OFF : SOURCE_LABEL[value]);
      button.type = "button";
      button.dataset.source = part;
      button.dataset.value = value;
      button.setAttribute("aria-label", fillRoom(SOURCE_ARIA, { part: SOURCE_PART[part], source: SOURCE_LABEL[value] }) + (off ? ". " + SOURCE_RISING_NOTE : ""));
      button.setAttribute("aria-pressed", !off && shown() === value ? "true" : "false");
      if (off) button.setAttribute("aria-disabled", "true");
      button.addEventListener("click", () => {
        if (off) return;
        set(value);
        buttons.forEach((other) => other.setAttribute("aria-pressed", other === button ? "true" : "false"));
        refreshPreview();
        repaintShades();
        apply(snapshot());
      });
      buttons.push(button);
      row.append(button);
    }
    group.append(el("span", "shade-caption", title), row);
    box.append(group);
  };
  box.append(el("p", "hint source-hint", SOURCE_HINT));
  sourceGroup("head", SOURCE_HEAD_TITLE, () => prefs.headSource, (value) => { prefs.headSource = value; });
  sourceGroup("body", SOURCE_BODY_TITLE, () => prefs.bodySource, (value) => { prefs.bodySource = value; });
  if (!risingOn) box.append(el("p", "hint source-note", SOURCE_RISING_NOTE));
  // Kojima's painted Sun-sign outfit for this companion, as a wardrobe preview. Lazy: fetched only while the picker is open.
  const bodyIndex = (): number => bodySignOf(liveLook());
  const outfit = el("figure", "outfit-preview");
  const outfitImg = el("img", "outfit-preview-img");
  // No src yet: the worn preview below replaces it. The plain outfit only loads if the worn preview fails.
  const plainOutfit = () => { if (!outfitImg.getAttribute("src")) outfitImg.src = outfitUrl(PILOT_SIGNS[bodyIndex()]!); };
  const previewWords = () => ({ sign: SIGN_NAMES[bodyIndex()] ?? "", source: SOURCE_LABEL[bodySignSource()] });
  outfitImg.alt = fillRoom(OUTFIT_PREVIEW_ALT, previewWords());
  outfitImg.width = OUTFIT_CANVAS[0];
  outfitImg.height = OUTFIT_CANVAS[1];
  outfitImg.loading = "lazy";
  outfitImg.decoding = "async";
  outfitImg.addEventListener("error", () => outfit.remove(), { once: true });
  outfit.dataset.outfit = PILOT_SIGNS[bodyIndex()]!;
  const outfitCaption = el("figcaption", "hint", fillRoom(OUTFIT_PREVIEW, previewWords()));
  outfit.append(outfitImg, outfitCaption);
  box.append(outfit);
  // The preview shows this Starling wearing it: the Moon head on the Sun outfit, built only once the picker opens.
  // It uses the room's current pose (standing while asleep), so it reuses the files the room already fetched.
  // If any layer fails to load, the plain painted outfit shows instead.
  let wornPreview = false;
  let previewShown: Element = outfitImg;
  const showWorn = () => {
    if (wornPreview || !box.open) return;
    wornPreview = true;
    const previewPose = scene.avatar.pose === "asleep" ? "standing" : scene.avatar.pose;
    const wanted = headSignOf(liveLook()) + "_" + bodyIndex();
    previewWanted = wanted;
    wearableSprite(headSignOf(liveLook()), previewPose, bodyIndex())
      .then((built) => {
        if (previewWanted !== wanted) return;
        const worn = el("canvas", "outfit-preview-img outfit-preview-worn");
        worn.width = built.width;
        worn.height = built.height;
        worn.getContext("2d")?.drawImage(built, 0, 0);
        worn.setAttribute("role", "img");
        worn.setAttribute("aria-label", outfitImg.alt);
        outfit.dataset.worn = "true";
        delete outfit.dataset.rebuilding;
        previewShown.replaceWith(worn);
        previewShown = worn;
      })
      .catch(() => {
        if (previewWanted !== wanted) return;
        outfit.dataset.worn = "false";
        delete outfit.dataset.rebuilding;
        if (previewShown !== outfitImg) {
          previewShown.replaceWith(outfitImg);
          previewShown = outfitImg;
        }
        outfitImg.removeAttribute("src");
        plainOutfit();
      });
  };
  const headCatalogue = el("div", "shade-group");
  headCatalogue.dataset.tabPanel = "head";
  const catalogueTitle = el("span", "shade-caption", "Stella head collection");
  const catalogueStatus = el("p", "hint");
  const catalogueList = el("ul", "stella-head-catalogue");
  headCatalogue.append(catalogueTitle, catalogueStatus, catalogueList);
  box.append(headCatalogue);
  const refreshCatalogue = () => {
    const rows = headsForSign(headSignOf(liveLook()));
    catalogueStatus.textContent = "4 of 48 planned heads for this sign. Painted zodiac head stays active until the rigged meshes are supplied.";
    catalogueList.replaceChildren(...rows.map(row => {
      const item = el("li", "hint", row.DisplayName + " — mesh pending");
      item.dataset.variantId = row.VariantID;
      return item;
    }));
  };
  refreshCatalogue();
  let previewWanted = "";
  // A head or body sign switch: refresh the wardrobe caption and the worn preview.
  refreshPreview = () => {
    refreshCatalogue();
    outfit.dataset.outfit = PILOT_SIGNS[bodyIndex()]!;
    outfitImg.alt = fillRoom(OUTFIT_PREVIEW_ALT, previewWords());
    outfitCaption.textContent = fillRoom(OUTFIT_PREVIEW, previewWords());
    if (previewShown.getAttribute("role") === "img") previewShown.setAttribute("aria-label", outfitImg.alt);
    if (outfitImg.getAttribute("src")) outfitImg.src = outfitUrl(PILOT_SIGNS[bodyIndex()]!);
    // The previous worn preview is for the old signs: hide it until the new one is built, so no stale head or outfit lingers.
    outfit.dataset.rebuilding = "true";
    wornPreview = false;
    showWorn();
  };
  box.addEventListener("toggle", showWorn);
  showWorn();
  // Dev controls only: force any of the twelve Venus rooms on this companion.
  if (devControls) {
    const pilotBox = el("div", "pilot-group");
    pilotBox.append(el("span", "shade-caption", PILOT_TITLE), el("p", "hint", PILOT_HINT));
    const pilotBefore = box.childElementCount;
    const signLabel = (sign: string): string => sign.charAt(0).toUpperCase() + sign.slice(1);
    modeGroup<PilotRoomPref>(PILOT_ROOM_TITLE, [["auto", PILOT_ROOM_AUTO], ...PILOT_SIGNS.map((sign): [PilotRoomPref, string] => [sign, signLabel(sign)])], () => prefs.pilotRoom, (value) => { prefs.pilotRoom = value; }, "pilot-room");
    pilotBox.append(...([...box.children].slice(pilotBefore) as HTMLElement[]));
    box.append(pilotBox);
  }
  // Shade rows for the signs the Starling is dressed in: the Body sign's element and the Head sign's element (Sun, Moon or Rising),
  // not always the Sun and Moon. The rows are rebuilt by repaintShades when either sign switches. A saved shade for an element
  // nobody is wearing right now is still loaded and kept in starborn.avatar.v1, it just has no swatches until a sign brings it back.
  const shadeHost = el("div", "shade-groups");
  box.append(shadeHost);
  repaintShades = () => {
    shadeHost.replaceChildren();
    for (const { element, roles } of shadeGroupsFor(liveLook())) {
      const group = el("div", "shade-group");
      group.setAttribute("role", "group");
      const label = fillRoom(SHADE_GROUP, { roles: roles.join(" + "), element: SHADE_ELEMENT[element] });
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
      shadeHost.append(group);
    }
  };
  repaintShades();

  // Charms: their Rising sign's three up front, every other sign's three under "All 36 charms".
  const snapshot = (): AvatarPrefs => ({ shades: { ...prefs.shades }, charms: { ...prefs.charms }, headMode: prefs.headMode, bodyMode: prefs.bodyMode, headSource: prefs.headSource, bodySource: prefs.bodySource, sourcesByStarling: {}, pilotRoom: prefs.pilotRoom });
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
      if (ref && slot) paintCharmIcon(slot, ref, look);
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
  lastHome = { stage, side, ctx };
  disposeHome();
  stage.replaceChildren();
  side.replaceChildren();
  stage.removeAttribute("aria-label");
  stage.removeAttribute("role");
  delete stage.dataset.visit;
  delete stage.dataset.island;
  const picked = chooseMode({ webgl: ctx.webgl, flat: ctx.flat, lost: lostOnce, loadFailed });
  stage.dataset.mode = picked.mode;
  delete stage.dataset.pilot;
  stage.dataset.view = ctx.view;
  const note = el("p", "hint home-note", NOTES[picked.reason]);
  note.id = "homeNote";
  note.hidden = picked.reason === "none";

  if (ctx.view !== "globe") {
    visitSession.cardId = null;
    visitSession.focusBack = false;
    visitSession.restoreId = null;
    visitSession.closedLine = null;
    visitSession.fromGallery = false;
  }

  if (ctx.view === "globe" && visitSession.cardId) {
    const card = friendCardById(visitSession.cardId);
    let natal: NatalChart | null = null;
    if (card) {
      try {
        natal = friendNatal(card);
      } catch {
        natal = null;
      }
    }
    if (card && natal) {
      paintVisit(stage, side, ctx, card, natal, note);
      return;
    }
    visitSession.cardId = null;
    visitSession.focusBack = false;
    visitSession.closedLine = VISIT_CLOSED;
  }

  if (ctx.view === "gallery") {
    paintGallery(stage, {
      input: ctx.input,
      current: ctx.current,
      roster: ctx.roster,
      now: ctx.now,
      onEnter: (id) => ctx.onEnter?.(id),
      onPhone: (id) => ctx.onPhone?.(id),
      onHatch: () => ctx.onHatch?.(),
      onVisitFriend: (cardId) => {
        visitSession.cardId = cardId;
        visitSession.focusBack = true;
        visitSession.fromGallery = true;
        if (ctx.onShowView) ctx.onShowView("globe");
        else renderHome(stage, side, { ...ctx, view: "globe" });
      },
    });
    return;
  }
  if (ctx.view === "islands") {
    if (ctx.islands) renderIslandMap(stage, side, ctx.islands.model, ctx.islands.activityDeps);
    return;
  }
  if (ctx.view === "room") paintRoom(stage, side, ctx, picked.mode, note);
  else paintGlobe(stage, side, ctx, picked.mode, note);
}

function fallBack(stage: HTMLElement, side: HTMLElement, ctx: HomeContext, lost: boolean): void {
  if (lost) lostOnce = true;
  renderHome(stage, side, ctx, !lost);
}

/** The room's goal line. While the Mars goal shows, the Mars-sign prop's own copy (and its stage art, once drawn) is used. */
export function goalFact(input: RoomInput, step: number): HTMLElement {
  const prop = input.goalProp;
  if (!prop) return el("li", "", fillRoom(ROOM_GOAL, { goal: input.goal.toLowerCase(), prop: "planter", step }));
  const item = el("li", "home-goal-prop", prop.roomCopy);
  item.dataset.prop = prop.propId;
  if (prop.stageAsset) {
    const art = document.createElement("img");
    art.className = "home-goal-art";
    art.src = `./${prop.stageAsset}`;
    art.alt = "";
    art.width = 48;
    art.height = 48;
    art.loading = "lazy";
    art.decoding = "async";
    item.prepend(art);
  }
  return item;
}

function paintRoom(stage: HTMLElement, side: HTMLElement, ctx: HomeContext, mode: "3d" | "2d", note: HTMLElement): void {
  const scene = roomScene(ctx.input);
  const name = ctx.input.name;
  // Wording comes from roomScene, so the 3D and flat views say the same thing about home or away.
  const facts = el("ul", "home-facts");
  facts.append(el("li", "", scene.listLine));
  if (scene.avatarVisible) facts.append(el("li", "", scene.poseLine));
  facts.append(
    el("li", "", fillRoom(ROOM_HOME, { decor: scene.decor })),
    goalFact(ctx.input, scene.goalPlants),
  );
  if (scene.letter) facts.append(el("li", "", ROOM_LETTER));
  let pilotView: PaintedRoom | null = null;
  const picker = appearancePicker(pilotControlsHere(), scene, { pilotRoom: ctx.input.pilotRoom ?? "auto" }, (prefs) => {
    ctx.input.shades = prefs.shades;
    ctx.input.charms = prefs.charms;
    ctx.input.headMode = prefs.headMode;
    ctx.input.bodyMode = prefs.bodyMode;
    ctx.input.headSource = prefs.headSource;
    ctx.input.bodySource = prefs.bodySource;
    ctx.input.pilotRoom = prefs.pilotRoom;
    ctx.onPrefs?.(prefs);
    const next = roomScene({ ...ctx.input, shades: prefs.shades, charms: prefs.charms, headMode: prefs.headMode, bodyMode: prefs.bodyMode, headSource: prefs.headSource, bodySource: prefs.bodySource });
    // A different Venus room redraws the stage (its two layers are the only room files fetched).
    if (next.pilot.room !== scene.pilot.room) {
      renderHome(stage, side, ctx);
      return;
    }
    pilotView?.setSprites(next);
  }, (on) => {
    stage.dataset.closeup = on && scene.avatarVisible ? "true" : "false";
  });
  side.append(facts, picker, note);
  stage.dataset.closeup = picker.open && scene.avatarVisible ? "true" : "false";
  pilotView = paintPilot(stage, scene, name);
  if (ctx.aura) pilotView.frame.dataset.aura = ctx.aura;
  if (ctx.risingPin) pilotView.frame.dataset.risingPin = "true";
  if (ctx.robe) {
    pilotView.frame.dataset.robe = ctx.robe.sign;
    pilotView.frame.dataset.robeColour = ctx.robe.colour;
  }
  void mode;
}

/**
 * The bespoke layered Venus room with the full-body sprite companion, in both the 3D and flat modes (the room itself
 * is painted, so it needs no WebGL). Only the Shared Sky globe and its crescent use three.js.
 */
function paintPilot(stage: HTMLElement, scene: RoomScene, name: string): PaintedRoom {
  stage.dataset.pilot = "true";
  const view = paintedRoom(scene);
  view.frame.setAttribute("role", "img");
  view.frame.setAttribute("aria-label", scene.avatarVisible ? fillRoom(PAINTED_ROOM_ARIA, { name, pose: scene.poseLine }) : fillRoom(PAINTED_ROOM_AWAY, { name }));
  view.frame.dataset.avatar = scene.avatarVisible ? "home" : "away";
  view.frame.dataset.companion = companionRoute({ present: scene.avatarVisible });
  active = { dispose: () => view.dispose() };
  stage.append(view.frame, view.controls);
  return view;
}

/** A friend's Venus room. Their sign defaults, a calm standing pose, always home. No status, diary, mood or goal planter. */
function paintVisit(stage: HTMLElement, side: HTMLElement, ctx: HomeContext, card: FriendCard, natal: NatalChart, note: HTMLElement): void {
  const scene = visitRoomScene(card.name, natal);
  const label = fillRoom(VISIT_ARIA, { name: card.name, room: roomAnchors(scene.pilot.room).name });
  stage.dataset.pilot = "true";
  stage.dataset.visit = "true";
  delete stage.dataset.closeup;
  stage.setAttribute("role", "region");
  stage.setAttribute("aria-label", label);

  const view = paintedRoom(scene);
  view.frame.dataset.pose = "visiting";
  view.frame.dataset.avatar = "home";
  const companion = view.frame.querySelector<HTMLElement>(".pr-companion");
  if (companion) companion.dataset.pose = "visiting";
  // The stage region carries the name. The painting is not a second label.
  view.frame.setAttribute("role", "presentation");
  view.frame.removeAttribute("aria-label");

  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    if (document.querySelector("dialog[open]")) return;
    event.preventDefault();
    leaveVisit(true);
  };
  document.addEventListener("keydown", onKey);
  active = {
    dispose: () => {
      document.removeEventListener("keydown", onKey);
      view.dispose();
    },
  };
  stage.append(view.frame, view.controls);

  const line = el("p", "visit-line", visitLine({
    cardId: card.cardId,
    friendName: card.name,
    natal,
    companionId: ctx.current.id,
    companionName: ctx.current.name,
    companionNatal: ctx.input.natal,
    date: civilDateInput(ctx.now, ctx.current.place.tz),
  }));
  const back = el("button", "button", visitSession.fromGallery ? VISIT_BACK_GALLERY : VISIT_BACK);
  back.type = "button";
  back.addEventListener("click", () => leaveVisit(true));
  side.append(line, back);
  if (!note.hidden) side.append(note);
  if (visitSession.focusBack) {
    visitSession.focusBack = false;
    back.focus();
  }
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
      const cardId = pin.id.startsWith("friend-") ? pin.id.slice("friend-".length) : "";
      if (cardId && friendCardById(cardId)) {
        const visit = el("button", "button", fillRoom(VISIT_THEIR_ROOM, { name: pin.name }));
        visit.type = "button";
        visit.dataset.visit = cardId;
        visit.addEventListener("click", () => {
          visitSession.cardId = cardId;
          visitSession.focusBack = true;
          renderHome(stage, side, ctx);
        });
        card.append(visit);
      }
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
    words.append(el("p", "home-pin-name", pin.name), el("p", "hint", pin.label), el("p", "status-line", rosterStatusFor(ctx.roster, companion.id, ctx.now, companion.place.tz).line));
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
  const reopen = visitSession.restoreId;
  if (reopen) {
    visitSession.restoreId = null;
    show("friend-" + reopen);
    side.querySelector<HTMLButtonElement>(`button[data-visit="${CSS.escape(reopen)}"]`)?.focus();
  } else {
    show(ctx.current.id);
  }
  if (visitSession.closedLine) {
    const text = visitSession.closedLine;
    visitSession.closedLine = null;
    const closed = el("p", "hint", text);
    closed.dataset.visitClosed = "true";
    closed.setAttribute("role", "status");
    closed.tabIndex = -1;
    side.prepend(closed);
    closed.focus();
  }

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
