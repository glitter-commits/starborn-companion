import { castChart, BODIES, type NatalChart } from "../chart";
import { setWalkGlow } from "../islands/walkGlowSetting";
import { glowFor, loadQuality, QUALITIES, QUALITY_LABEL, saveQuality, startTier } from "../islands/graphicsQuality";
import { PHASES, PHASE_LABEL, WEATHERS, WEATHER_LABEL, loadSky, saveSky, type SkyPrefs } from "../islands/skyCycleSetting";
import { loadSound, saveSound } from "../sfx";
import { APP_LOCALE, elementOf, formatDateAU, signOf } from "../format";
import type { IslandLife } from "../island";
import { dayBand, rosterStatusFor } from "../status";
import type { Companion, KeyValueStore } from "../storage";
import { zonedClock } from "../time";
import { SPEECH_PRIVACY_NOTE } from "../speechPrivacy";
import { LOCK_FIRST, LOCK_SHOWN, lockMoreLine, newCountLine, TOPICS, WALLET_NOTE } from "./phoneCopy";
import { newSince, phoneLife, type PhoneLife } from "./phoneLife";
import { forgetCompanion, loadPhone, markOpened, savePhone, type PhoneSave } from "./phoneStore";
import { loadPhoneTheme, PHONE_THEME_LABEL, PHONE_THEMES, savePhoneTheme, type PhoneTheme } from "./phoneTheme";
import { loadBazaar, walletWithBazaar } from "../islands/bazaarStore";
import "./phone.css";

export type PhoneDeps = {
  current: () => Companion | null;
  roster: () => readonly Companion[];
  lifeFor: (companion: Companion) => IslandLife;
  now: () => Date;
  store: KeyValueStore;
  announce: (text: string) => void;
  /** Sets the sky day bar to a past date through the existing changeSky path. */
  showSkyDay: (date: string) => void;
  openDiary: (date: string | null) => void;
  openGoal: () => void;
  /** Phone restyle (new): the dock's Call icon starts the existing call flow, the same way #callBtn does. */
  openCall: () => void;
  /** Phone restyle P4 (new): the Sky icon scrolls to the Sky & Room card (#homeCard). */
  openSky: () => void;
};


type Screen = "lock" | "home" | "notes" | "calendar" | "photos" | "wallet" | "feed" | "settings" | "diary" | "goal" | "sky";
type AppScreen = Exclude<Screen, "lock" | "home">;
const APPS: readonly { id: AppScreen; label: string }[] = [
  { id: "notes", label: "Notes" },
  { id: "calendar", label: "Calendar" },
  { id: "photos", label: "Photos" },
  { id: "wallet", label: "Wallet" },
  { id: "feed", label: "StarFeed" },
  { id: "settings", label: "Settings" },
  { id: "diary", label: "Diary" },
  { id: "goal", label: "Goal" },
  { id: "sky", label: "Sky" },
];

/** The page cards Diary, Goal and Sky show inside the phone: the real card is moved in while open and put back after. */
const HOSTED_CARD: Partial<Record<Screen, string>> = { diary: "diary", goal: "goalCard", sky: "homeCard" };

/** Every icon on the home screen and the dock. Screens open inside the phone; actions leave it. */
type IconId = "calendar" | "photos" | "wallet" | "diary" | "goal" | "sky" | "settings" | "call" | "notes" | "feed" | "lock";
const GRID: readonly { icon: IconId; label: string }[] = [
  { icon: "calendar", label: "Calendar" },
  { icon: "photos", label: "Photos" },
  { icon: "wallet", label: "Wallet" },
  { icon: "diary", label: "Diary" },
  { icon: "goal", label: "Goal" },
  { icon: "sky", label: "Sky" },
  { icon: "settings", label: "Settings" },
];
const DOCK: readonly { icon: IconId; label: string }[] = [
  { icon: "call", label: "Call" },
  { icon: "notes", label: "Notes" },
  { icon: "feed", label: "StarFeed" },
];

/** Glyphs drawn for this project (32 x 32, stroked in currentColor). No maker artwork and no emoji. */
const GLYPHS: Partial<Record<Exclude<IconId, "calendar">, string>> = {
  photos: '<rect x="5" y="8" width="22" height="17" rx="2"/><circle cx="21" cy="13" r="2.5"/><path d="M5 22l6-6 5 5 3-3 8 7"/>',
  diary: '<path d="M9 5h14a2 2 0 0 1 2 2v20H11a2 2 0 0 1-2-2z"/><path d="M9 23a2 2 0 0 1 2-2h14"/><path d="M13 10h8M13 14h6"/>',
  goal: '<path d="M9 27V5"/><path d="M9 6h14l-4 5 4 5H9"/>',
  sky: '<path d="M19 6a10 10 0 1 0 7 15A8 8 0 0 1 19 6z"/><path d="M24 6l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/>',
  feed: '<path d="M16 5l3.2 6.6 7.3 1-5.3 5.1 1.3 7.2L16 21.5l-6.5 3.4 1.3-7.2L5.5 12.6l7.3-1z"/>',
  lock: '<rect x="8" y="14" width="16" height="12" rx="2"/><path d="M11 14v-3a5 5 0 0 1 10 0v3"/><circle cx="16" cy="20" r="1.5"/>',
};

/**
 * Painted phone icons from the new icon set (128px WebP, about 2x the 60px tile).
 * The tile is aria-hidden and the button carries the app name as its label.
 */
const PAINTED_ICONS: Partial<Record<IconId, string>> = {
  lock: "key",
  photos: "star-swirl",
  sky: "star-moon",
  calendar: "moon-ribbons",
  feed: "s-swirl",
  goal: "star-orb",
  diary: "chick",
  wallet: "wallet",
  settings: "settings",
  call: "call",
  notes: "notes",
};

function paintedIcon(name: string): HTMLImageElement {
  const img = document.createElement("img");
  img.className = "phone-icon-art";
  img.src = `./icons/phone/${name}-128.webp`;
  img.alt = "";
  img.width = 128;
  img.height = 128;
  img.decoding = "async";
  img.draggable = false;
  return img;
}

/** Lock-screen bubble icons: four fixed colours, not themed. */
const SOURCE_ICON: Record<PhoneLife["notifications"][number]["source"], { icon: Exclude<IconId, "calendar">; label: string }> = {
  feed: { icon: "feed", label: "StarFeed" },
  gossip: { icon: "call", label: "gossip" },
  goal: { icon: "goal", label: "the goal" },
  diary: { icon: "diary", label: "diary" },
};

const ELEMENT_VAR = { fire: "var(--fire)", earth: "var(--earth)", air: "var(--air)", water: "var(--water)" } as const;

function browserZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function glyphSvg(id: Exclude<IconId, "calendar">): string | null {
  const shape = GLYPHS[id];
  if (!shape) return null;
  return `<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${shape}</svg>`;
}

/** A small fixed star field for the wallpaper (same every time, so the screen never flickers). */
const STARS = [[40, 60], [92, 140], [330, 90], [300, 210], [60, 420], [350, 470], [150, 560], [260, 620], [30, 250], [365, 330], [210, 40], [120, 300]] as const;

/** Every date in the phone reads DD/MM/YYYY (the one app-wide helper, formatDateAU). */
function shortDate(date: string): string {
  return formatDateAU(date);
}

/** Wallpaper: the sigil idea, a glow tinted by the Sun's element with the planets placed by longitude. */
export function wallpaperSvg(natal: NatalChart, prefix = "phone"): string {
  const glow = ELEMENT_VAR[elementOf(natal.planets.Sun.lon)];
  const baseId = `${prefix}Base`;
  const glowId = `${prefix}Glow`;
  const dots = BODIES.map((body) => {
    const angle = ((natal.planets[body].lon - natal.ascendant + 180) * Math.PI) / 180;
    const x = 195 + Math.cos(angle) * 150;
    const y = 300 - Math.sin(angle) * 150;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="var(--gold)"/>`;
  }).join("");
  return `<svg class="phone-wallpaper" viewBox="0 0 390 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <defs><radialGradient id="${baseId}" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="var(--ph-glow)"/><stop offset="0.45" stop-color="var(--ph-glow-2)"/><stop offset="1" stop-color="var(--ph-bg)"/></radialGradient><radialGradient id="${glowId}" cx="50%" cy="43%" r="60%"><stop offset="0" stop-color="${glow}" stop-opacity="0.18"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient></defs>
    <rect width="390" height="700" fill="url(#${baseId})"/>
    <rect width="390" height="700" fill="url(#${glowId})"/>
    ${STARS.map(([x, y], index) => `<circle cx="${x}" cy="${y}" r="${index % 3 === 0 ? 1.4 : 0.9}" fill="#ffffff" fill-opacity="0.7"/>`).join("")}
    <circle cx="195" cy="300" r="150" fill="none" stroke="var(--gold)" stroke-opacity="0.45"/>
    <circle cx="195" cy="300" r="120" fill="none" stroke="var(--gold)" stroke-opacity="0.3" stroke-dasharray="2 5"/>
    ${dots}
  </svg>`;
}

function photoSvg(scene: string, element: keyof typeof ELEMENT_VAR, seed: number): string {
  const tint = ELEMENT_VAR[element];
  const moonX = 40 + (seed % 80);
  if (scene === "night-sky") {
    const stars = Array.from({ length: 9 }, (_, index) => `<circle cx="${(seed * (index + 3) * 17) % 160}" cy="${(seed * (index + 5) * 7) % 70}" r="1.2" fill="var(--gold)"/>`).join("");
    return `<svg viewBox="0 0 160 120" aria-hidden="true" focusable="false"><rect width="160" height="120" fill="var(--field)"/>${stars}<path d="M0 100 L40 80 L60 90 L90 70 L120 88 L160 76 V120 H0z" fill="none" stroke="var(--gold)"/><circle cx="${moonX}" cy="30" r="9" fill="none" stroke="${tint}" stroke-width="1.5"/></svg>`;
  }
  if (scene === "still-life") {
    return `<svg viewBox="0 0 160 120" aria-hidden="true" focusable="false"><rect width="160" height="120" fill="var(--field)"/><path d="M10 92h140" stroke="var(--gold)"/><rect x="34" y="56" width="26" height="36" rx="3" fill="none" stroke="var(--gold)"/><circle cx="92" cy="80" r="12" fill="none" stroke="${tint}" stroke-width="1.5"/><path d="M112 92 L122 50 L132 92" fill="none" stroke="var(--gold)"/></svg>`;
  }
  if (scene === "pair") {
    return `<svg viewBox="0 0 160 120" aria-hidden="true" focusable="false"><rect width="160" height="120" fill="var(--field)"/><path d="M0 98h160" stroke="var(--gold)" stroke-opacity="0.6"/><circle cx="62" cy="52" r="9" fill="none" stroke="var(--gold)"/><path d="M50 98 L62 62 L74 98" fill="none" stroke="var(--gold)"/><circle cx="98" cy="54" r="9" fill="none" stroke="${tint}" stroke-width="1.5"/><path d="M86 98 L98 64 L110 98" fill="none" stroke="${tint}" stroke-width="1.5"/></svg>`;
  }
  return `<svg viewBox="0 0 160 120" aria-hidden="true" focusable="false"><rect width="160" height="120" fill="var(--field)"/><path d="M0 80 H160" stroke="var(--gold)"/><path d="M0 92 Q40 86 80 92 T160 92" fill="none" stroke="var(--gold)" stroke-opacity="0.5"/><circle cx="${moonX}" cy="44" r="14" fill="none" stroke="${tint}" stroke-width="1.5"/></svg>`;
}

export type PhoneHandle = {
  refresh(): void;
  lifeFor(companion: Companion): PhoneLife | null;
  forget(companionId: string): void;
};

/** Fixed print tilts for Photos, in degrees (none under reduced motion, see phone.css). */
const TILTS = [-1.5, 1, -0.5, 1.5, -1, 0.5] as const;

function authorShade(author: string): number {
  let hash = 0;
  for (const char of author) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 4;
}

/**
 * The floating Phone pill tucks away while the page scrolls down, so it stops sitting on top of buttons,
 * and comes back on any scroll up, near the top, or at the bottom of the page.
 */
function tuckDockOnScroll(pill: HTMLElement | null): void {
  if (!pill || typeof window === "undefined") return;
  let lastY = window.scrollY;
  window.addEventListener("scroll", () => {
    const y = window.scrollY;
    const atBottom = window.innerHeight + y >= document.documentElement.scrollHeight - 24;
    const tuck = y > 120 && y > lastY && !atBottom;
    if (Math.abs(y - lastY) > 4 || !tuck) pill.classList.toggle("phone-dock-tucked", tuck);
    lastY = y;
  }, { passive: true });
  pill.addEventListener("focus", () => pill.classList.remove("phone-dock-tucked"));
}

export function mountPhone(deps: PhoneDeps): PhoneHandle {
  const button = document.querySelector<HTMLButtonElement>("#phoneBtn");
  const badge = document.querySelector<HTMLElement>("#phoneNew");
  const dockLabel = document.querySelector<HTMLElement>("#phoneDockLabel");
  const miniTime = document.querySelector<HTMLElement>("#phoneMiniTime");
  const dialog = document.querySelector<HTMLDialogElement>("#phoneDialog");
  const screenHost = document.querySelector<HTMLElement>("#phoneScreen");
  const title = document.querySelector<HTMLElement>("#phoneTitle");
  const barLabel = document.querySelector<HTMLElement>("#phoneBarLabel");
  const bar = document.querySelector<HTMLElement>("#phoneBar");
  const statusRow = document.querySelector<HTMLElement>("#phoneStatusBar");
  const statusTime = document.querySelector<HTMLElement>("#phoneStatusTime");
  const homeButton = document.querySelector<HTMLButtonElement>("#phoneHome");
  const backButton = document.querySelector<HTMLButtonElement>("#phoneBack");
  const closeButton = document.querySelector<HTMLButtonElement>("#phoneClose");
  const cache = new Map<string, PhoneLife>();
  let save: PhoneSave = loadPhone(deps.store);
  let theme: PhoneTheme = loadPhoneTheme(deps.store);
  let screen: Screen = "lock";
  let lockSummary: { line: string | null; count: number } = { line: null, count: 0 };
  /** When the phone was opened before this visit, for the StarFeed badge. */
  let openedBefore: string | null = null;
  let clockTimer = 0;
  if (dialog) dialog.dataset.phoneTheme = theme;
  tuckDockOnScroll(button);

  function persist(): void {
    if (!savePhone(deps.store, save)) deps.announce("This browser did not keep that. It will stay until you close the tab.");
  }

  function setTheme(next: PhoneTheme): void {
    theme = next;
    if (dialog) dialog.dataset.phoneTheme = next;
    deps.announce(`Phone theme: ${PHONE_THEME_LABEL[next]}`);
    if (!savePhoneTheme(deps.store, next)) deps.announce("This browser did not keep that. It will stay until you close the tab.");
  }

  function lifeOf(companion: Companion): PhoneLife | null {
    try {
      const life = deps.lifeFor(companion);
      const key = `${companion.id}|${life.progress}|${life.entries.length}|${deps.now().toISOString().slice(0, 13)}`;
      const cached = cache.get(key);
      if (cached) return cached;
      const natal = castChart(new Date(companion.born), companion.place.lat, companion.place.lon);
      const built = phoneLife(companion, deps.roster(), life, deps.now(), natal);
      cache.clear();
      cache.set(key, built);
      return built;
    } catch {
      return null;
    }
  }

  /** Screens to step back to, newest last. Lock -> home is not kept, so Back on home closes the phone. */
  let backStack: Screen[] = [];
  /** Browser history entries this phone visit pushed, so the browser and system Back step inside the phone. */
  let pushed = 0;
  let hosted: { node: HTMLElement; marker: Comment } | null = null;

  function returnHostedCard(): void {
    if (!hosted) return;
    hosted.marker.replaceWith(hosted.node);
    hosted = null;
  }

  function hostCard(host: HTMLElement, id: string): void {
    const node = document.getElementById(id);
    if (!node) return;
    const marker = document.createComment(`phone-hosted:${id}`);
    node.replaceWith(marker);
    hosted = { node, marker };
    host.append(node);
  }

  function unwindHistory(): void {
    const steps = pushed;
    pushed = 0;
    backStack = [];
    if (steps > 0) window.history.go(-steps);
  }

  function close(): void {
    returnHostedCard();
    unwindHistory();
    window.clearInterval(clockTimer);
    if (!dialog) return;
    if (typeof dialog.close === "function" && dialog.open) dialog.close();
    else {
      dialog.removeAttribute("open");
      button?.focus();
    }
  }

  function goTo(next: Screen): void {
    if (next !== screen && screen !== "lock" && next !== "lock") {
      backStack.push(screen);
      window.history.pushState({ starbornPhone: true }, "");
      pushed += 1;
    }
    if (next === "lock") backStack = [];
    show(next);
  }

  /** One step back inside the phone; from home (or lock) it closes the phone. */
  function stepBack(): void {
    const previous = backStack.pop();
    if (previous) show(previous);
    else if (screen !== "home" && screen !== "lock") show("home");
    else close();
  }

  function goBack(): void {
    if (pushed > 0) window.history.back();
    else stepBack();
  }

  function show(next: Screen): void {
    screen = next;
    paint();
    const focusTarget = screenHost?.querySelector<HTMLElement>("[data-autofocus]") ?? screenHost?.querySelector<HTMLElement>("button");
    focusTarget?.focus();
  }

  function clockText(): { time: string; date: string } {
    const zone = browserZone();
    const clock = zonedClock(deps.now(), zone);
    const weekday = new Intl.DateTimeFormat(APP_LOCALE, { weekday: "long", timeZone: zone }).format(deps.now());
    const date = `${weekday} ${formatDateAU(clock.year, clock.month, clock.day)}`;
    return { time: `${String(clock.hour).padStart(2, "0")}:${String(clock.minute).padStart(2, "0")}`, date };
  }

  /** A 32px glossy source icon for a lock-screen bubble. */
  function sourceIcon(source: PhoneLife["notifications"][number]["source"]): HTMLElement {
    const icon = el("span", "phone-bubble-icon");
    icon.dataset.source = source;
    const painted = PAINTED_ICONS[SOURCE_ICON[source].icon];
    if (painted) {
      icon.dataset.painted = "true";
      icon.append(paintedIcon(painted));
    } else {
      const shape = glyphSvg(SOURCE_ICON[source].icon);
      if (shape) icon.innerHTML = shape;
    }
    return icon;
  }

  /** The "glide to wake" bar: a real button. A tap, a click, Enter or Space wakes the phone; dragging the knob past 70% does too. */
  function glideButton(): HTMLButtonElement {
    const glide = el("button", "phone-glide");
    glide.type = "button";
    glide.id = "phoneGlide";
    glide.dataset.autofocus = "true";
    const knob = el("span", "phone-glide-knob");
    knob.setAttribute("aria-hidden", "true");
    knob.innerHTML = '<svg viewBox="0 0 24 24" focusable="false" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
    glide.append(knob, el("span", "phone-glide-text", "glide to wake"));
    const wake = (): void => {
      if (screen === "lock") goTo("home");
    };
    let startX: number | null = null;
    let travel = 0;
    glide.addEventListener("pointerdown", (event) => {
      startX = event.clientX;
      travel = Math.max(1, glide.clientWidth - knob.offsetWidth - 12);
      try {
        glide.setPointerCapture(event.pointerId);
      } catch {
        // Some browsers refuse capture for synthetic pointers; the tap still works.
      }
    });
    glide.addEventListener("pointermove", (event) => {
      if (startX === null) return;
      const moved = Math.min(travel, Math.max(0, event.clientX - startX));
      knob.style.transform = `translateX(${moved}px)`;
    });
    const release = (event: PointerEvent): void => {
      if (startX === null) return;
      const moved = event.clientX - startX;
      startX = null;
      knob.style.transform = "";
      if (moved / travel > 0.7) wake();
    };
    glide.addEventListener("pointerup", release);
    glide.addEventListener("pointercancel", () => {
      startX = null;
      knob.style.transform = "";
    });
    glide.addEventListener("click", wake);
    return glide;
  }

  function paintLock(host: HTMLElement, companion: Companion, life: PhoneLife, natal: NatalChart): void {
    host.insertAdjacentHTML("beforeend", wallpaperSvg(natal));
    const inner = el("div", "phone-lock");
    const glass = el("div", "phone-glass phone-lock-clock");
    const { time, date } = clockText();
    const clock = el("p", "phone-clock", time);
    clock.id = "phoneClock";
    clock.setAttribute("aria-label", `Time ${time}`);
    const day = el("p", "phone-date", date);
    day.id = "phoneDate";
    const island = el("p", "hint phone-island", `On the island it is ${dayBand(zonedClock(deps.now(), companion.place.tz).hour)}.`);
    glass.append(clock, day, island);
    inner.append(glass);
    const count = el("p", "phone-count");
    count.id = "phoneCount";
    count.textContent = lockSummary.line ?? LOCK_FIRST;
    inner.append(count);
    const list = el("ul", "phone-notes-list");
    list.setAttribute("aria-label", "Notifications");
    for (const item of life.notifications.slice(0, LOCK_SHOWN)) {
      const row = el("li", "phone-notice");
      const words = el("div", "phone-notice-words");
      const head = el("p", "phone-notice-head", `${companion.name} · ${SOURCE_ICON[item.source].label} · ${shortDate(item.date)}`);
      const body = el("p", "phone-notice-body", item.text);
      words.append(head, body);
      row.append(sourceIcon(item.source), words);
      list.append(row);
    }
    if (life.notifications.length > 0) inner.append(list);
    const more = lockMoreLine(lockSummary.count);
    if (more) {
      const line = el("p", "hint phone-more", more);
      line.id = "phoneMore";
      inner.append(line);
    }
    inner.append(glideButton());
    host.append(inner);
  }

  /** One glossy icon button. Home and dock apps use painted icons from the icon set. */
  function iconButton(icon: IconId, label: string, today: string, badgeCount: number, badgeWord: string): HTMLButtonElement {
    const open = el("button", "phone-app");
    open.type = "button";
    open.dataset.app = icon;
    const tile = el("span", "phone-icon");
    tile.dataset.icon = icon;
    tile.setAttribute("aria-hidden", "true");
    const painted = PAINTED_ICONS[icon];
    if (painted) {
      tile.dataset.painted = "true";
      tile.append(paintedIcon(painted));
      // Calendar: today's weekday and day sit over the painted art, as the old drawn date tile showed them.
      if (icon === "calendar") {
        const day = new Date(`${today}T12:00:00Z`);
        const plate = el("span", "phone-icon-date");
        plate.append(
          el("span", "phone-icon-weekday", new Intl.DateTimeFormat(APP_LOCALE, { weekday: "short", timeZone: "UTC" }).format(day)),
          el("span", "phone-icon-day", String(day.getUTCDate())),
        );
        tile.append(plate);
      }
    } else if (icon !== "calendar") {
      const shape = glyphSvg(icon);
      if (shape) tile.innerHTML = shape;
    }
    if (badgeCount > 0) {
      const dot = el("span", "phone-badge", String(badgeCount));
      dot.setAttribute("aria-hidden", "true");
      tile.append(dot);
    }
    open.append(tile, el("span", "phone-icon-label", label));
    open.setAttribute("aria-label", badgeCount > 0 ? `${label}, ${badgeCount} ${badgeWord}` : label);
    return open;
  }

  function iconAction(icon: IconId): () => void {
    if (icon === "call") return () => callFromPhone();
    if (icon === "lock") return () => goTo("lock");
    return () => goTo(icon);
  }

  /** Call opens over the page; closing it brings the phone back on its home screen, not the lock screen. */
  function callFromPhone(): void {
    close();
    deps.openCall();
    const callDialog = document.querySelector<HTMLDialogElement>("#callDialog");
    if (callDialog && (callDialog.open || callDialog.hasAttribute("open"))) {
      callDialog.addEventListener("close", () => open("home"), { once: true });
    }
  }


  function paintHome(host: HTMLElement, companion: Companion, life: PhoneLife, natal: NatalChart): void {
    host.insertAdjacentHTML("beforeend", wallpaperSvg(natal));
    const inner = el("div", "phone-home");
    const top = el("div", "phone-home-top");
    top.append(el("p", "phone-owner", companion.name), el("p", "phone-signs", `Sun in ${signOf(natal.planets.Sun.lon)} · Moon in ${signOf(natal.planets.Moon.lon)}`));
    const openNotes = life.notes.filter((note) => note.state === "open").length;
    const feedNew = newSince(
      life.feed.items.map((item) => ({ id: item.id, date: item.date, source: "feed" as const, text: item.text })),
      openedBefore,
      companion.place.tz,
    ).fresh.length;
    const grid = el("ul", "phone-apps");
    grid.setAttribute("aria-label", "Apps");
    for (const app of GRID) {
      const item = el("li");
      const open = iconButton(app.icon, app.label, life.today, 0, "");
      open.addEventListener("click", iconAction(app.icon));
      item.append(open);
      grid.append(item);
    }
    inner.append(top, grid);
    const newest = life.notifications[0];
    const today = el("section", "phone-today phone-glass");
    today.id = "phoneToday";
    today.setAttribute("aria-label", "Today");
    today.append(el("h4", "phone-today-title", "Today"));
    if (newest) today.append(el("p", "hint", `${shortDate(newest.date)} · ${SOURCE_ICON[newest.source].label}`), el("p", "", newest.text));
    today.append(el("p", "hint phone-status", `Status: ${rosterStatusFor(deps.roster(), companion.id, deps.now(), companion.place.tz).line}`));
    inner.append(today);
    const dock = el("ul", "phone-dock");
    dock.setAttribute("aria-label", "Dock");
    for (const app of DOCK) {
      const item = el("li");
      const count = app.icon === "notes" ? openNotes : app.icon === "feed" ? feedNew : 0;
      const open = iconButton(app.icon, app.label, life.today, count, app.icon === "notes" ? "open" : "new");
      open.addEventListener("click", iconAction(app.icon));
      item.append(open);
      dock.append(item);
    }
    inner.append(dock);
    host.append(inner);
  }


  /** A link to Diary or Goal that stays inside the phone, then lets the card find the right day. */
  function phoneLink(label: string, target: Screen, after: () => void): HTMLButtonElement {
    const link = el("button", "button phone-link", label);
    link.type = "button";
    link.addEventListener("click", () => {
      goTo(target);
      after();
    });
    return link;
  }

  function paintNotes(host: HTMLElement, life: PhoneLife): void {
    const open = life.notes.filter((note) => note.state === "open").length;
    host.append(el("p", "hint phone-count-line", `${life.notes.length} ${life.notes.length === 1 ? "note" : "notes"} · ${open} still open`));
    const list = el("ul", "phone-list");
    for (const note of life.notes) {
      const row = el("li", "phone-row");
      row.dataset.state = note.state;
      const chip = el("span", "phone-state", note.state === "done" ? "✓ Done" : note.state === "half" ? "◐ Half-finished" : "● Open");
      chip.dataset.state = note.state;
      const meta = el("p", "hint phone-row-meta");
      meta.append(chip, document.createTextNode(` · ${shortDate(note.date)}`));
      row.append(meta, el("p", "phone-note-text", note.text));
      if (note.link === "diary") row.append(phoneLink("Open the diary", "diary", () => deps.openDiary(note.date)));
      if (note.link === "goal") row.append(phoneLink("Open the goal", "goal", () => deps.openGoal()));
      list.append(row);
    }
    host.append(list);
  }

  function paintCalendar(host: HTMLElement, life: PhoneLife): void {
    const [year, month] = life.today.split("-").map(Number) as [number, number];
    const first = new Date(Date.UTC(year, month - 1, 1));
    const daysIn = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const marked = new Map<string, number>();
    for (const item of life.calendar) marked.set(item.date, (marked.get(item.date) ?? 0) + 1);
    const caption = new Intl.DateTimeFormat(APP_LOCALE, { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
    const wrap = el("div", "phone-cal");
    const table = el("table", "phone-month");
    table.append(el("caption", "phone-cal-month", caption));
    const head = el("tr");
    for (const name of ["M", "T", "W", "T", "F", "S", "S"]) {
      const cell = el("th", "", name);
      cell.scope = "col";
      head.append(cell);
    }
    const thead = el("thead");
    thead.append(head);
    const body = el("tbody");
    let row = el("tr");
    const lead = (first.getUTCDay() + 6) % 7;
    for (let index = 0; index < lead; index += 1) row.append(el("td"));
    for (let day = 1; day <= daysIn; day += 1) {
      const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const cell = el("td");
      const count = marked.get(date) ?? 0;
      if (date === life.today) cell.dataset.today = "true";
      if (count > 0 && date <= life.today) {
        const pick = el("button", "phone-day", String(day));
        pick.type = "button";
        pick.dataset.marked = "true";
        pick.setAttribute("aria-label", `${shortDate(date)}, ${count} on the calendar. Show this day's sky.`);
        pick.addEventListener("click", () => {
          close();
          deps.showSkyDay(date);
        });
        cell.append(pick);
      } else {
        const label = el("span", "phone-day", String(day));
        if (count > 0) {
          label.dataset.marked = "true";
          label.setAttribute("aria-label", `${shortDate(date)}, ${count} on the calendar`);
        }
        cell.append(label);
      }
      row.append(cell);
      if ((lead + day) % 7 === 0) {
        body.append(row);
        row = el("tr");
      }
    }
    if (row.childElementCount > 0) body.append(row);
    table.append(thead, body);
    wrap.append(table);
    host.append(wrap);
    const key = el("p", "hint phone-cal-key");
    key.innerHTML = '<span class="phone-key" data-key="past" aria-hidden="true"></span> Gold: diary day <span class="phone-key" data-key="today" aria-hidden="true"></span> Ring: today <span class="phone-key" data-key="ahead" aria-hidden="true"></span> Dashed: coming up';
    host.append(key);
    const coming = life.calendar.filter((item) => item.date >= life.today);
    const past = life.calendar.filter((item) => item.date < life.today).slice(-6).reverse();
    for (const [label, items] of [["Coming up", coming], ["Lately", past]] as const) {
      if (items.length === 0) continue;
      host.append(el("h4", "phone-app-sub", label));
      const list = el("ul", "phone-list");
      for (const item of items) {
        const entry = el("li", "phone-row phone-row-dated");
        entry.dataset.kind = item.kind;
        entry.append(el("p", "", item.title), el("p", "hint phone-row-date", `${item.approx ? "About " : ""}${shortDate(item.date)}`));
        list.append(entry);
      }
      host.append(list);
    }
  }

  function paintPhotos(host: HTMLElement, life: PhoneLife): void {
    const grid = el("ul", "phone-photos");
    life.photos.forEach((photo, index) => {
      const item = el("li");
      const figure = el("figure", "phone-photo");
      figure.style.setProperty("--tilt", `${TILTS[index % TILTS.length]}deg`);
      figure.innerHTML = photoSvg(photo.scene, photo.element, (index + 3) * 37 + photo.date.charCodeAt(9));
      const caption = el("figcaption");
      caption.append(el("span", "hint", `${shortDate(photo.date)} · Moon in ${photo.moonSign}`), el("span", "phone-caption", photo.caption));
      figure.append(caption);
      if (photo.diaryDate) {
        const date = photo.diaryDate;
        figure.append(phoneLink("That day in the diary", "diary", () => deps.openDiary(date)));
      }
      item.append(figure);
      grid.append(item);
    });
    host.append(grid);
  }

  function paintWallet(host: HTMLElement, life: PhoneLife, companionId: string): void {
    const bazaar = loadBazaar(deps.store);
    if (!bazaar) {
      host.append(el("p", "hint", "The Wallet cannot read Jojo's Bazaar purchases from this device. No balance is shown."));
      return;
    }
    const wallet = walletWithBazaar(life.wallet, bazaar, companionId);
    const card = el("div", "phone-leather");
    card.append(el("p", "phone-leather-label", "Balance"), el("p", "phone-balance", `${wallet.balance} star-shards`));
    host.append(card, el("p", "hint", WALLET_NOTE), el("h4", "phone-app-sub", "Recent receipts"));
    const list = el("ul", "phone-list");
    for (const receipt of wallet.receipts.slice(-10).reverse()) {
      const row = el("li", "phone-row phone-receipt");
      const amount = el("b", "phone-amount", receipt.shards > 0 ? `+${receipt.shards}` : String(receipt.shards));
      amount.dataset.sign = receipt.shards > 0 ? "plus" : "minus";
      row.append(el("p", "", receipt.item), amount, el("p", "hint", `${shortDate(receipt.date)} · ${receipt.reason}`));
      list.append(row);
    }
    host.append(list);
  }

  function paintFeed(host: HTMLElement, life: PhoneLife): void {
    const found = life.feed.interests.filter((interest) => interest.discoveredOn);
    host.append(el("h4", "phone-app-sub", "Into lately"));
    const chips = el("ul", "phone-chips");
    if (found.length === 0) chips.append(el("li", "hint", "Still finding out what they like."));
    for (const interest of found) chips.append(el("li", "phone-chip", interest.label));
    host.append(chips, el("h4", "phone-app-sub", "On the feed"));
    const list = el("ul", "phone-list phone-posts");
    for (const item of life.feed.items) {
      const row = el("li", "phone-row phone-post");
      const avatar = el("span", "phone-avatar", (item.author.replace(/^@/, "")[0] ?? "?").toUpperCase());
      avatar.dataset.shade = String(authorShade(item.author));
      avatar.setAttribute("aria-hidden", "true");
      const words = el("div", "phone-post-words");
      words.append(el("p", "hint", `@${item.author.replace(/^@/, "")} · ${TOPICS[item.topic].label} · ${shortDate(item.date)}`), el("p", "", item.text));
      if (item.bookmarked) words.append(el("p", "phone-saved", "★ Saved"));
      row.append(avatar, words);
      list.append(row);
    }
    host.append(list);
  }

  /** Settings (new): one grouped list today, built so later rows (wallpaper, icon style) slot in underneath. */
  function paintSettings(host: HTMLElement): void {
    const list = el("ul", "phone-list phone-settings");
    const row = el("li", "phone-row");
    const set = el("fieldset", "phone-fieldset");
    set.append(el("legend", "phone-legend", "Phone theme"));
    for (const option of PHONE_THEMES) {
      const label = el("label", "phone-radio");
      label.dataset.theme = option;
      const input = el("input");
      input.type = "radio";
      input.name = "phoneTheme";
      input.value = option;
      input.checked = option === theme;
      input.addEventListener("change", () => {
        if (input.checked) setTheme(option);
      });
      const swatch = el("span", "phone-swatch");
      swatch.setAttribute("aria-hidden", "true");
      label.append(input, swatch, el("span", "", PHONE_THEME_LABEL[option]));
      set.append(label);
    }
    row.append(set);
    list.append(row);
    // 3D walks: graphics quality, then bloom glow and richer colours (follows the quality until the player picks).
    const walkRow = el("li", "phone-row");
    const walkSet = el("fieldset", "phone-fieldset");
    walkSet.append(el("legend", "phone-legend", "3D walks"));
    // Graphics quality (graphicsQuality.ts): Auto by default, which picks for the phone and steps down if a walk stutters.
    const quality = loadQuality();
    for (const option of QUALITIES) {
      const label = el("label", "phone-radio phone-walk-quality");
      const input = el("input");
      input.type = "radio";
      input.name = "walkQuality";
      input.value = option;
      input.checked = option === quality;
      input.addEventListener("change", () => {
        if (!input.checked) return;
        saveQuality(option);
        glowInput.checked = glowFor(startTier(option));
      });
      label.append(input, el("span", "", QUALITY_LABEL[option]));
      walkSet.append(label);
    }
    const glowLabel = el("label", "phone-radio phone-walk-glow");
    const glowInput = el("input");
    glowInput.type = "checkbox";
    glowInput.checked = glowFor(startTier(quality));
    glowInput.addEventListener("change", () => setWalkGlow(glowInput.checked));
    glowLabel.append(glowInput, el("span", "", "Glow and richer colours (turn off if walks feel slow)"));
    walkSet.append(glowLabel);
    // Time of day and weather on the walks (skyCycleSetting.ts): follow the clock / surprise me, or pin one.
    const sky = loadSky();
    const skyPick = (cls: string, text: string, key: keyof SkyPrefs, options: [string, string][]) => {
      const label = el("label", "phone-radio " + cls);
      const select = el("select");
      for (const [value, name] of options) {
        const option = el("option", "", name);
        option.value = value;
        option.selected = sky[key] === value;
        select.append(option);
      }
      select.addEventListener("change", () => saveSky({ ...loadSky(), [key]: select.value } as SkyPrefs));
      label.append(el("span", "", text), select);
      return label;
    };
    walkSet.append(
      skyPick("phone-walk-time", "Time of day", "time", [["clock", "Match my clock"], ["cycle", "Cycle slowly"], ...PHASES.map(p => [p, PHASE_LABEL[p]] as [string, string])]),
      skyPick("phone-walk-weather", "Weather", "weather", [["auto", "Surprise me"], ...WEATHERS.map(w => [w, WEATHER_LABEL[w]] as [string, string])]),
    );
    walkRow.append(walkSet);
    list.append(walkRow);
    // Sound: one switch for clicks, chimes, footsteps and the walk ambience, plus a volume slider (sfx.ts).
    const soundRow = el("li", "phone-row");
    const soundSet = el("fieldset", "phone-fieldset");
    soundSet.append(el("legend", "phone-legend", "Sound"));
    const sound = loadSound();
    const soundLabel = el("label", "phone-radio phone-sound");
    const soundInput = el("input");
    soundInput.type = "checkbox";
    soundInput.checked = sound.on;
    soundLabel.append(soundInput, el("span", "", "Sound effects and island ambience"));
    const volumeLabel = el("label", "phone-radio phone-volume");
    const volumeInput = el("input");
    volumeInput.type = "range";
    volumeInput.min = "0";
    volumeInput.max = "100";
    volumeInput.step = "5";
    volumeInput.value = String(Math.round(sound.volume * 100));
    volumeInput.disabled = !sound.on;
    volumeLabel.append(el("span", "", "Volume"), volumeInput);
    const keepSound = () => {
      volumeInput.disabled = !soundInput.checked;
      saveSound({ on: soundInput.checked, volume: Number(volumeInput.value) / 100 });
    };
    soundInput.addEventListener("change", keepSound);
    volumeInput.addEventListener("input", keepSound);
    soundSet.append(soundLabel, volumeLabel);
    soundRow.append(soundSet);
    list.append(soundRow);
    const privacyRow = el("li", "phone-row");
    privacyRow.append(el("p", "phone-legend", "Privacy"), el("p", "", SPEECH_PRIVACY_NOTE));
    const link = el("a", "", "Read the privacy policy");
    link.href = "./privacy.html";
    privacyRow.append(link);
    list.append(privacyRow);
    host.append(list);
  }

  function paint(): void {
    const companion = deps.current();
    if (!screenHost || !companion || !title) return;
    const life = lifeOf(companion);
    returnHostedCard();
    screenHost.replaceChildren();
    screenHost.dataset.screen = screen;
    if (dialog) dialog.dataset.screen = screen;
    const clockNow = clockText().time;
    if (statusTime) statusTime.textContent = clockNow;
    if (!life) {
      screenHost.append(el("p", "", "The phone did not open this time."));
      return;
    }
    const natal = castChart(new Date(companion.born), companion.place.lat, companion.place.lon);
    const app = APPS.find((entry) => entry.id === screen);
    title.textContent = `${companion.name}'s phone`;
    if (barLabel) barLabel.textContent = app?.label ?? "";
    // P6: the back pill on app screens; #phoneHome stays for keyboard users as a slim bar on app screens only.
    if (homeButton) homeButton.hidden = !app;
    if (backButton) backButton.hidden = !app;
    // The close button sits in the status bar row on lock and home, and at the right of the top bar in apps.
    if (closeButton) {
      const slot = app ? bar : statusRow;
      if (slot && closeButton.parentElement !== slot) slot.append(closeButton);
    }
    if (screen === "lock") paintLock(screenHost, companion, life, natal);
    else if (screen === "home") paintHome(screenHost, companion, life, natal);
    else {
      const heading = el("h3", "section-title phone-app-title visually-hidden", app?.label ?? "");
      heading.tabIndex = -1;
      heading.dataset.autofocus = "true";
      screenHost.append(heading);
      if (screen === "notes") paintNotes(screenHost, life);
      if (screen === "calendar") paintCalendar(screenHost, life);
      if (screen === "photos") paintPhotos(screenHost, life);
      if (screen === "wallet") paintWallet(screenHost, life, companion.id);
      if (screen === "feed") paintFeed(screenHost, life);
      if (screen === "settings") paintSettings(screenHost);
      const cardId = HOSTED_CARD[screen];
      if (cardId) hostCard(screenHost, cardId);
    }
  }

  function armClock(): void {
    window.clearInterval(clockTimer);
    if (document.visibilityState === "hidden" || !dialog?.hasAttribute("open")) return;
    clockTimer = window.setInterval(() => {
      const { time } = clockText();
      if (statusTime) statusTime.textContent = time;
      if (screen !== "lock") return;
      const node = document.querySelector<HTMLElement>("#phoneClock");
      if (node) {
        node.textContent = time;
        node.setAttribute("aria-label", `Time ${time}`);
      }
    }, 60 * 1000);
  }

  function open(startAt: Screen = "lock"): void {
    const companion = deps.current();
    if (!companion || !dialog) return;
    const life = lifeOf(companion);
    const previous = save.openedAt[companion.id] ?? null;
    openedBefore = previous;
    const { firstTime, fresh } = newSince(life?.notifications ?? [], previous, companion.place.tz);
    lockSummary = { line: newCountLine(fresh.length, firstTime), count: fresh.length };
    save = markOpened(save, companion.id, deps.now());
    persist();
    screen = startAt;
    backStack = [];
    pushed = 0;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else {
      dialog.setAttribute("open", "");
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "true");
    }
    show(startAt);
    armClock();
    if (lockSummary.line) deps.announce(lockSummary.line);
    refresh();
  }

  function refresh(): void {
    const companion = deps.current();
    if (!companion || !button) return;
    const life = lifeOf(companion);
    const previous = save.openedAt[companion.id] ?? null;
    const { fresh } = newSince(life?.notifications ?? [], previous, companion.place.tz);
    // Option B dock pill: "<Name>'s Phone", with the same new-since-last-open count the old
    // "· new" marker used (hidden on the first open and at zero).
    const dockName = `${companion.name}'s Phone`;
    if (dockLabel) dockLabel.textContent = dockName;
    if (miniTime) miniTime.textContent = clockText().time;
    const newCount = previous === null ? 0 : fresh.length;
    if (badge) {
      badge.hidden = newCount === 0;
      badge.textContent = String(newCount);
    }
    button.setAttribute("aria-label", newCount > 0 ? `${dockName}, ${newCount} new` : dockName);
    if (!dialog?.hasAttribute("open")) return;
    // Repainting replaces the screen, so put focus back where goTo() left it (the "glide to wake" button on the lock screen).
    const hadFocus = Boolean(screenHost && document.activeElement && screenHost.contains(document.activeElement));
    paint();
    if (hadFocus) (screenHost?.querySelector<HTMLElement>("[data-autofocus]") ?? screenHost?.querySelector<HTMLElement>("button"))?.focus();
  }

  button?.addEventListener("click", () => open());
  closeButton?.addEventListener("click", close);
  homeButton?.addEventListener("click", () => goTo("home"));
  backButton?.addEventListener("click", goBack);
  window.addEventListener("popstate", () => {
    if (!dialog?.hasAttribute("open") || pushed === 0) return;
    pushed -= 1;
    stepBack();
  });
  dialog?.addEventListener("close", () => {
    returnHostedCard();
    unwindHistory();
    window.clearInterval(clockTimer);
    button?.focus();
  });
  dialog?.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && typeof dialog.showModal !== "function") close();
  });
  document.addEventListener("visibilitychange", armClock);
  // The little phone button shows the time on its screen, like a real lock screen.
  window.setInterval(() => {
    if (miniTime && document.visibilityState !== "hidden") miniTime.textContent = clockText().time;
  }, 30_000);

  return {
    refresh,
    lifeFor: lifeOf,
    forget(companionId: string) {
      save = forgetCompanion(save, companionId);
      persist();
    },
  };
}
