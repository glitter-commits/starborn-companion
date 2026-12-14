import { pilotControlsHere } from "./pilotGate";
import { tropicalLongitude, castChart } from "../chart";
import { friendPins, onFriendPins } from "../share/friendCache";
import { elementOf } from "../format";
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
import { islandLife } from "../island";
import { finishedGoalCount } from "../goals";
import { ISLANDS, islandFor } from "../islands/islandConfig";
import { islandMapModel, chosenLine } from "../islands/islandMap";
import { CHOOSE_ALREADY_OPEN, CHOOSE_NOT_OPENED, CHOOSE_NO_CHOICE, fillMap } from "../islands/islandMapCopy";
import { chooseIsland, loadIslandSave, openAtHatch, recordFinishedGoals, saveIslandSave, type IslandId, type IslandSave } from "../islands/islandSave";
import { bigThreeOf, chartFor } from "./starlingInfo";

/**
 * Sky & Room hub (main bundle, kept tiny). Three.js and the room/globe code load through
 * dynamic import() only when the player taps "Show their home" or "Shared Sky".
 * Reads companions; never writes starborn.companions.v2.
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
  const show = document.querySelector<HTMLButtonElement>("#homeShow");
  const tabs = [...document.querySelectorAll<HTMLButtonElement>("[data-home-view]")];
  const flatButton = document.querySelector<HTMLButtonElement>("#homeFlat");
  let opened = false;
  let view: HomeView = "room";
  let flat = new URLSearchParams(window.location.search).get("flat") === "1";
  let webgl: boolean | null = null;
  // The player's shade and charm picks (starborn.avatar.v1). Its own key: the companion, phone and call saves are never touched.
  const store = deviceStore();
  let prefs: AvatarPrefs = store ? loadAvatarPrefs(store) : emptyPrefs();
  // Phase 6.4: the island being visited from the map (session only), and what the map shows next.
  let islandRoom: IslandId | null = null;
  let mapOptions: { selected?: IslandId | null; focus?: IslandId | null; notice?: string | null } = {};
  const goalsCache = new Map<string, number>();

  /** Finished goals for one Starling. The current Starling reuses the app's replay; others replay here without touching their save. */
  function finishedGoalsFor(companion: Companion): number {
    const natal = chartFor(companion);
    if (!natal) return 0;
    const now = deps.now();
    const key = companion.id + "|" + civilDateInput(now, companion.place.tz);
    const cached = goalsCache.get(key);
    if (cached !== undefined) return cached;
    let progress = 0;
    try {
      progress = deps.current()?.id === companion.id ? deps.lifeFor(companion).progress : islandLife(companion, deps.roster(), now).progress;
    } catch {
      progress = 0;
    }
    const count = finishedGoalCount(natal, progress);
    goalsCache.set(key, count);
    return count;
  }

  /** The islands save brought up to date with every saved Starling: hatch islands open, finished goals become choices. */
  function syncedIslands(): IslandSave {
    let save = loadIslandSave(store, deps.now());
    const finished: Record<string, number> = {};
    for (const companion of deps.roster()) {
      const natal = chartFor(companion);
      if (!natal) continue;
      const big = bigThreeOf(natal);
      save = openAtHatch(save, { id: companion.id, sun: big.sun, moon: big.moon, rising: big.rising }, companion.hatchedAt);
      finished[companion.id] = finishedGoalsFor(companion);
    }
    save = recordFinishedGoals(save, finished);
    // Write only when the sync changed something, so redrawing the Islands tab does not rewrite the save.
    if (store && JSON.stringify(save) !== JSON.stringify(loadIslandSave(store, deps.now()))) saveIslandSave(store, save, deps.now());
    return save;
  }

  function seasonIsland(): IslandId | null {
    try {
      return skyCalendarAt(deps.now()).season.island.id;
    } catch {
      return null;
    }
  }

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
    if (!opened || !companion || !stage || !side) return;
    let natal;
    try {
      natal = castChart(new Date(companion.born), companion.place.lat, companion.place.lon);
    } catch {
      return;
    }
    const now = deps.now();
    const life = deps.lifeFor(companion);
    const daily = composeDaily(companion, natal, now, life.goal.goal);
    const latest = life.entries[life.entries.length - 1];
    const today = civilDateInput(now, companion.place.tz);
    webgl ??= hasWebGL();
    const visiting = view === "room" && islandRoom ? islandFor(islandRoom) : null;
    const islandSave = view === "islands" ? syncedIslands() : null;
    const options = mapOptions;
    mapOptions = {};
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
        ...(visiting ? { islandRoom: visiting.id, presence: "home" as const } : {}),
      },
      ...(visiting ? { islandVisit: { island: visiting.name, onBack: () => backToMap(visiting.id) } } : {}),
      ...(islandSave ? {
        islands: {
          model: islandMapModel(islandSave, seasonIsland()),
          options,
          handlers: {
            onEnter: (id: IslandId) => {
              islandRoom = id;
              setView("room");
              paint();
              document.querySelector<HTMLElement>("#homeTitle")?.scrollIntoView({ block: "start" });
            },
            onChoose: (id: IslandId) => {
              const result = chooseIsland(syncedIslands(), id, deps.now().toISOString());
              if (result.ok) saveIslandSave(store, result.save, deps.now());
              const name = ISLANDS.find((island) => island.id === id)?.name ?? "";
              const failed = result.ok ? null : result.reason === "already-open" ? CHOOSE_ALREADY_OPEN : result.reason === "no-choice" ? CHOOSE_NO_CHOICE : CHOOSE_NOT_OPENED;
              mapOptions = { focus: id, notice: result.ok ? chosenLine(name) : fillMap(failed!, { island: name }), selected: result.ok ? null : id };
              paint();
            },
          },
        },
      } : {}),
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
    import("./roomView")
      .then((mod) => mod.renderHome(stage, side, ctx))
      .catch(() => {
        side.replaceChildren();
        const note = document.createElement("p");
        note.className = "hint";
        note.textContent = "Their home did not load. Reload the page to try again.";
        stage.replaceChildren(note);
      });
  }

  function setView(next: HomeView): void {
    opened = true;
    view = next;
    if (view !== "room") islandRoom = null;
    for (const tab of tabs) tab.setAttribute("aria-pressed", tab.dataset.homeView === view ? "true" : "false");
    if (flatButton) flatButton.hidden = view === "gallery" || view === "islands";
  }

  function backToMap(id: IslandId): void {
    islandRoom = null;
    mapOptions = { focus: id };
    open("islands");
  }

  function open(next: HomeView): void {
    setView(next);
    paint();
  }

  show?.addEventListener("click", () => open("room"));
  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      const wanted = tab.dataset.homeView;
      islandRoom = null;
      open(wanted === "globe" ? "globe" : wanted === "gallery" ? "gallery" : wanted === "islands" ? "islands" : "room");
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
  document.querySelector("#hubPhone")?.addEventListener("click", () => document.querySelector<HTMLButtonElement>("#phoneBtn")?.click());

  paintSky();
  // A tab left open across a Moon event or a new season catches up on its own.
  window.setInterval(paintSky, 15 * 60 * 1000);

  return { refresh: paint, view: () => view };
}
