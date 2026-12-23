import { mountGameHud } from "../hud/gameHud";
import { mountDesktopSide } from "./desktopSide";
import { pilotControlsHere } from "./pilotGate";
import { tropicalLongitude, castChart } from "../chart";
import { friendPins, onFriendPins } from "../share/friendCache";
import { packMarsStep } from "../brief";
import { elementOf, signOf } from "../format";
import type { IslandLife } from "../island";
import { composeDaily } from "../reading";
import { dayBand, rosterStatusFor } from "../status";
import type { Companion } from "../storage";
import { civilDateInput, zonedClock } from "../time";
import { AVATAR_PREFS_EVENT, deviceStore, emptyPrefs, loadAvatarPrefs, saveAvatarPrefs, sourcesForStarling, type AvatarPrefs } from "./avatarStore";
import type { HomeView } from "./roomView";
import { skyCalendarAt } from "../islands/skyCalendar";
import { renderTonightsSky } from "../islands/tonightsSky";
import "../islands/tonightsSky.css";
import { islandMapModel } from "../islands/islandMap";
import { phoneLife } from "../phone/phoneLife";
import { RISING_PIN, loadBazaar, walletWithBazaar } from "../islands/bazaarStore";
import { wornRobe } from "../islands/robes";
import { wornAura } from "../islands/auras";
import { requestInventory } from "../islands/pickupPing";

/** Same sentence as LOADING_3D. Kept here so the visit lines stay out of this bundle. */
const ROOM_LOADING = "Setting up the room…";

/**
 * Sky & Room hub (main bundle, kept tiny). The room and globe code load through
 * dynamic import() when the Starling's page is showing, and again when a tab is chosen.
 * The room itself shows with no extra tap. Reads companions; never writes starborn.companions.v2.
 */
export type RoomDeps = {
  current: () => Companion | null;
  roster: () => readonly Companion[];
  lifeFor: (companion: Companion) => IslandLife;
  now: () => Date;
  visit: (id: string) => void;
  /** Gallery tab: Open phone switches to that Starling and opens their phone. Hatch new Starling opens the hatchery. */
  openPhone?: () => void;
  hatch?: () => void;
};

export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

function highlight(selector: string, focus: string): void {
  const card = document.querySelector<HTMLElement>(selector);
  if (!card) return;
  card.scrollIntoView({ block: "start" });
  card.classList.add("is-highlit");
  window.setTimeout(() => card.classList.remove("is-highlit"), 1600);
  const target = card.querySelector<HTMLElement>(focus);
  if (target) {
    if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
}

export function mountRoom(deps: RoomDeps): { refresh(): void; view(): HomeView } {
  const stage = document.querySelector<HTMLElement>("#homeStage");
  const side = document.querySelector<HTMLElement>("#homeSide");
  const tabs = [...document.querySelectorAll<HTMLButtonElement>("[data-home-view]")];
  const flatButton = document.querySelector<HTMLButtonElement>("#homeFlat");
  const teaser = document.querySelector<HTMLButtonElement>("#islandsTeaser");
  document.querySelector<HTMLButtonElement>("#sanctuaryBtn")?.addEventListener("click", () => {
    void import("./sanctuary").then(({ openSanctuaries }) => openSanctuaries()).catch(() => {});
  });
  // The Starling on screen's Star Shards, for the Inventory's chip; set each time the room paints.
  let shardsNow: (() => number | null) | undefined;
  document.querySelector<HTMLButtonElement>("#inventoryTab")?.addEventListener("click", () => requestInventory({ shards: shardsNow }));
  let view: HomeView = "room";
  let flat = new URLSearchParams(window.location.search).get("flat") === "1";
  let paintGeneration = 0;
  let webgl: boolean | null = null;
  // The player's shade and charm picks (starborn.avatar.v1). Its own key: the companion, phone and call saves are never touched.
  const store = deviceStore();
  let prefs: AvatarPrefs = store ? loadAvatarPrefs(store) : emptyPrefs();
  // Phase 6.2: the "Tonight's sky" line. It shows even before the home is opened, and reads the real sky only.
  function paintSky(): void {
    const host = document.querySelector<HTMLElement>("#tonightsSky");
    if (!host) return;
    try {
      renderTonightsSky(host, skyCalendarAt(deps.now()));
    } catch {
      host.hidden = true;
    }
  }

  function paint(): void {
    paintSky();
    const companion = deps.current();
    if (!companion || !stage || !side) return;
    setView(view);
    if (stage.childElementCount === 0) {
      const note = document.createElement("p");
      note.className = "hint";
      note.textContent = ROOM_LOADING;
      stage.append(note);
    }
    let natal;
    try {
      natal = castChart(new Date(companion.born), companion.place.lat, companion.place.lon);
    } catch {
      return;
    }
    const now = deps.now();
    shardsNow = () => {
      const bazaar = loadBazaar(store);
      if (!bazaar) return null;
      return walletWithBazaar(phoneLife(companion, deps.roster(), deps.lifeFor(companion), deps.now(), natal).wallet, bazaar, companion.id).balance;
    };
    const life = deps.lifeFor(companion);
    const daily = composeDaily(companion, natal, now, life.goal.goal);
    const latest = life.entries[life.entries.length - 1];
    const today = civilDateInput(now, companion.place.tz);
    webgl ??= hasWebGL();
    const ctx = {
      input: {
        name: companion.name,
        natal,
        band: dayBand(zonedClock(now, companion.place.tz).hour),
        statusElement: elementOf(tropicalLongitude("Moon", now)),
        status: rosterStatusFor(deps.roster(), companion.id, now, companion.place.tz).line,
        presence: rosterStatusFor(deps.roster(), companion.id, now, companion.place.tz).presence,
        moodNote: daily.moodNote,
        goal: life.goal.goal,
        goalStep: life.goal.step,
        goalProp: life.goal.planet === "Mars" ? packMarsStep(signOf(natal.planets.Mars.lon), life.goal.step) : null,
        gossipToday: Boolean(latest?.gossip && latest.date === today),
        shades: prefs.shades,
        charms: prefs.charms,
        headMode: prefs.headMode,
        bodyMode: prefs.bodyMode,
        headSource: sourcesForStarling(prefs, companion.id).headSource,
        bodySource: sourcesForStarling(prefs, companion.id).bodySource,
        starlingSources: prefs.sourcesByStarling,
        deviceSources: { headSource: prefs.headSource, bodySource: prefs.bodySource },
        pilotControls: pilotControlsHere(),
        pilotRoom: prefs.pilotRoom,
      },
      ...(view === "islands" ? {
        islands: {
          model: islandMapModel(),
          activityDeps: {
            store,
            now: deps.now,
            companionId: companion.id,
            natal: { sun: Math.floor(natal.planets.Sun.lon / 30), rising: Math.floor(natal.ascendant / 30) },
            walker: { moon: Math.floor(natal.planets.Moon.lon / 30), sun: Math.floor(natal.planets.Sun.lon / 30), robe: wornRobe(store ?? undefined, companion.id)?.colour ?? null },
            wallet: () => {
              const bazaar = loadBazaar(store);
              if (!bazaar) return null;
              const base = phoneLife(companion, deps.roster(), deps.lifeFor(companion), deps.now(), natal).wallet;
              return walletWithBazaar(base, bazaar, companion.id);
            },
          },
        },
      } : {}),
      aura: wornAura(store ?? undefined),
      robe: wornRobe(store ?? undefined, companion.id),
      risingPin: !!store && !!loadBazaar(store)?.purchases.some((purchase) => purchase.companionId === companion.id && purchase.productId === RISING_PIN),
      current: companion,
      roster: deps.roster(),
      friends: friendPins(),
      now,
      view,
      flat,
      webgl,
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      onVisit: deps.visit,
      onShowView: (next: HomeView) => open(next),
      onEnter: (id: string) => {
        setView("room");
        if (deps.current()?.id === id) {
          paint();
          document.querySelector<HTMLElement>("#homeTitle")?.scrollIntoView({ block: "start" });
        } else deps.visit(id);
        document.querySelector<HTMLButtonElement>("#roomTab")?.focus({ preventScroll: true });
      },
      onPhone: (id: string) => {
        if (deps.current()?.id !== id) deps.visit(id);
        if (deps.openPhone) deps.openPhone();
        else document.querySelector<HTMLButtonElement>("#phoneBtn")?.click();
      },
      onHatch: () => deps.hatch?.(),
      onPrefs: (next: AvatarPrefs) => {
        // The "Your Starlings" strip wears the same head and body signs, so it repaints, but only when one of those changed.
        // The switches edit only the Starling being viewed. The device-wide values stay as the starting value for the others.
        const id = companion.id;
        const before = sourcesForStarling(prefs, id);
        const sourcesChanged = before.headSource !== next.headSource || before.bodySource !== next.bodySource;
        const merged: AvatarPrefs = {
          ...next,
          headSource: prefs.headSource,
          bodySource: prefs.bodySource,
          sourcesByStarling: sourcesChanged
            ? { ...prefs.sourcesByStarling, [id]: { headSource: next.headSource, bodySource: next.bodySource } }
            : { ...prefs.sourcesByStarling },
        };
        prefs = merged;
        if (store) saveAvatarPrefs(store, merged);
        if (sourcesChanged) window.dispatchEvent(new CustomEvent(AVATAR_PREFS_EVENT));
      },
    };
    const generation = ++paintGeneration;
    import("./roomView")
      .then((mod) => {
        if (generation !== paintGeneration) return;
        mod.renderHome(stage, side, ctx);
      })
      .catch(() => {
        if (generation !== paintGeneration) return;
        side.replaceChildren();
        const note = document.createElement("p");
        note.className = "hint";
        note.textContent = "Their home did not load. Reload the page to try again.";
        stage.replaceChildren(note);
      });
  }

  function setView(next: HomeView): void {
    view = next;
    for (const tab of tabs) tab.setAttribute("aria-pressed", tab.dataset.homeView === view ? "true" : "false");
    if (teaser) {
      teaser.hidden = view !== "room";
      teaser.setAttribute("aria-pressed", view === "islands" ? "true" : "false");
    }
    if (flatButton) flatButton.hidden = view === "gallery" || view === "islands";
  }

  function open(next: HomeView): void {
    setView(next);
    paint();
  }

  teaser?.addEventListener("click", () => portalWarp(teaser));
  teaser?.addEventListener("click", () => open("islands"));
  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      const wanted = tab.dataset.homeView;
      const next: HomeView = wanted === "globe" ? "globe" : wanted === "gallery" ? "gallery" : wanted === "islands" ? "islands" : "room";
      if (next !== view || stage?.dataset.view !== next) open(next);
      // The controls are above the roster, so bring the selected view into sight.
      stage?.scrollIntoView?.({ block: "start" });
    });
  }
  flatButton?.addEventListener("click", () => {
    flat = !flat;
    flatButton.setAttribute("aria-pressed", flat ? "true" : "false");
    paint();
  });
  if (flatButton) flatButton.setAttribute("aria-pressed", flat ? "true" : "false");
  onFriendPins(() => {
    if (view === "globe" || view === "gallery") paint();
  });
  new MutationObserver(() => paint()).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  document.querySelector("#hubGoal")?.addEventListener("click", () => highlight("#goalCard", ".section-title"));
  document.querySelector("#hubChart")?.addEventListener("click", () => highlight(".traits-card", ".section-title"));
  document.querySelector("#hubWheel")?.addEventListener("click", () => highlight(".wheel-card", ".section-title"));

  paintSky();
  // A tab left open across a Moon event or a new season catches up on its own.
  window.setInterval(paintSky, 15 * 60 * 1000);

  mountDesktopSide();
  mountGameHud();
  return { refresh: paint, view: () => view };
}

/** The islands teaser is a portal: tapping it plays a swirl that grows from the portal and fades over the island map. */
function portalWarp(from: HTMLElement): void {
  if (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ring = from.querySelector(".islands-portal")?.getBoundingClientRect();
  if (!ring) return;
  const warp = document.createElement("div");
  warp.className = "portal-warp";
  warp.setAttribute("aria-hidden", "true");
  warp.style.setProperty("--x", ring.left + ring.width / 2 + "px");
  warp.style.setProperty("--y", ring.top + ring.height / 2 + "px");
  document.body.append(warp);
  warp.addEventListener("animationend", () => warp.remove(), { once: true });
  window.setTimeout(() => warp.remove(), 1600);
}
