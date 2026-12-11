import { castChart, BODIES, type NatalChart } from "../chart";
import { elementOf } from "../format";
import type { IslandLife } from "../island";
import { dayBand, statusLine } from "../status";
import type { Companion, KeyValueStore } from "../storage";
import { zonedClock } from "../time";
import { HOME_LATEST, HOME_PHOTO, LOCK_FIRST, LOCK_SHOWN, lockMoreLine, newCountLine, TOPICS, WALLET_NOTE } from "./phoneCopy";
import { newSince, phoneLife, type PhoneLife } from "./phoneLife";
import { forgetCompanion, loadPhone, markOpened, savePhone, type PhoneSave } from "./phoneStore";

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
};

type Screen = "lock" | "home" | "notes" | "calendar" | "photos" | "wallet" | "feed";
const APPS: readonly { id: Exclude<Screen, "lock" | "home">; label: string }[] = [
  { id: "notes", label: "Notes" },
  { id: "calendar", label: "Calendar" },
  { id: "photos", label: "Photos" },
  { id: "wallet", label: "Wallet" },
  { id: "feed", label: "StarFeed" },
];

const ICONS: Record<Exclude<Screen, "lock" | "home">, string> = {
  notes: '<rect x="7" y="4" width="18" height="24" rx="2"/><path d="M11 10h10M11 15h10M11 20h6"/>',
  calendar: '<rect x="5" y="7" width="22" height="20" rx="2"/><path d="M5 13h22M11 4v6M21 4v6"/><circle cx="16" cy="20" r="2"/>',
  photos: '<rect x="4" y="7" width="24" height="18" rx="2"/><circle cx="21" cy="12" r="2.5"/><path d="M4 22l7-7 6 6 3-3 8 7"/>',
  wallet: '<path d="M5 10h20a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5z"/><path d="M5 10l15-5 2 5"/><path d="M16 4.5l2 3 3.5.5-2.5 2.5.5 3.5-3.5-1.5-3.5 1.5.5-3.5L11 8l3.5-.5z" transform="translate(4 9) scale(.55)"/>',
  feed: '<circle cx="16" cy="16" r="11"/><path d="M16 7l2 6.5 6.5.5-5 4 2 6.5-5.5-4-5.5 4 2-6.5-5-4 6.5-.5z" transform="translate(4.5 4.5) scale(.72)"/>',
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

function iconSvg(id: Exclude<Screen, "lock" | "home">): string {
  return `<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false" fill="none" stroke="var(--gold)" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">${ICONS[id]}</svg>`;
}

function shortDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
}

/** Wallpaper: the sigil idea, a glow tinted by the Sun's element with the planets placed by longitude. */
export function wallpaperSvg(natal: NatalChart): string {
  const glow = ELEMENT_VAR[elementOf(natal.planets.Sun.lon)];
  const dots = BODIES.map((body) => {
    const angle = ((natal.planets[body].lon - natal.ascendant + 180) * Math.PI) / 180;
    const x = 195 + Math.cos(angle) * 150;
    const y = 300 - Math.sin(angle) * 150;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="var(--gold)"/>`;
  }).join("");
  return `<svg class="phone-wallpaper" viewBox="0 0 390 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <defs><radialGradient id="phoneGlow" cx="50%" cy="43%" r="60%"><stop offset="0" stop-color="${glow}" stop-opacity="0.35"/><stop offset="1" stop-color="var(--field)" stop-opacity="0"/></radialGradient></defs>
    <rect width="390" height="700" fill="url(#phoneGlow)"/>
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

export function mountPhone(deps: PhoneDeps): PhoneHandle {
  const button = document.querySelector<HTMLButtonElement>("#phoneBtn");
  const badge = document.querySelector<HTMLElement>("#phoneNew");
  const dialog = document.querySelector<HTMLDialogElement>("#phoneDialog");
  const screenHost = document.querySelector<HTMLElement>("#phoneScreen");
  const title = document.querySelector<HTMLElement>("#phoneTitle");
  const homeButton = document.querySelector<HTMLButtonElement>("#phoneHome");
  const backButton = document.querySelector<HTMLButtonElement>("#phoneBack");
  const closeButton = document.querySelector<HTMLButtonElement>("#phoneClose");
  const cache = new Map<string, PhoneLife>();
  let save: PhoneSave = loadPhone(deps.store);
  let screen: Screen = "lock";
  let lockSummary: { line: string | null; count: number } = { line: null, count: 0 };
  let clockTimer = 0;

  function persist(): void {
    if (!savePhone(deps.store, save)) deps.announce("This browser did not keep that. It will stay until you close the tab.");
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

  function close(): void {
    window.clearInterval(clockTimer);
    if (!dialog) return;
    if (typeof dialog.close === "function" && dialog.open) dialog.close();
    else {
      dialog.removeAttribute("open");
      button?.focus();
    }
  }

  function goTo(next: Screen): void {
    screen = next;
    paint();
    const focusTarget = screenHost?.querySelector<HTMLElement>("[data-autofocus]") ?? screenHost?.querySelector<HTMLElement>("button");
    focusTarget?.focus();
  }

  function clockText(): { time: string; date: string } {
    const zone = browserZone();
    const clock = zonedClock(deps.now(), zone);
    const date = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: zone }).format(deps.now());
    return { time: `${String(clock.hour).padStart(2, "0")}:${String(clock.minute).padStart(2, "0")}`, date };
  }

  function paintLock(host: HTMLElement, companion: Companion, life: PhoneLife, natal: NatalChart): void {
    host.insertAdjacentHTML("beforeend", wallpaperSvg(natal));
    const inner = el("div", "phone-lock");
    const { time, date } = clockText();
    const clock = el("p", "phone-clock", time);
    clock.id = "phoneClock";
    clock.setAttribute("aria-label", `Time ${time}`);
    const day = el("p", "phone-date", date);
    day.id = "phoneDate";
    const island = el("p", "hint phone-island", `On the island it is ${dayBand(zonedClock(deps.now(), companion.place.tz).hour)}.`);
    inner.append(clock, day, island);
    const count = el("p", "phone-count");
    count.id = "phoneCount";
    count.textContent = lockSummary.line ?? LOCK_FIRST;
    inner.append(count);
    const list = el("ul", "phone-notes-list");
    list.setAttribute("aria-label", "Notifications");
    for (const item of life.notifications.slice(0, LOCK_SHOWN)) {
      const row = el("li", "phone-notice");
      const head = el("p", "phone-notice-head", `${companion.name} · ${item.source === "gossip" ? "gossip" : item.source === "goal" ? "the goal" : item.source === "feed" ? "StarFeed" : "diary"}`);
      const body = el("p", "phone-notice-body", item.text);
      row.append(head, body);
      list.append(row);
    }
    if (life.notifications.length > 0) inner.append(list);
    const more = lockMoreLine(lockSummary.count);
    if (more) {
      const line = el("p", "hint phone-more", more);
      line.id = "phoneMore";
      inner.append(line);
    }
    const unlock = el("button", "button primary phone-unlock", "Unlock");
    unlock.type = "button";
    unlock.dataset.autofocus = "true";
    unlock.addEventListener("click", () => goTo("home"));
    inner.append(unlock);
    host.append(inner);
  }

  function paintHome(host: HTMLElement, companion: Companion, life: PhoneLife): void {
    const top = el("div", "phone-home-top");
    top.append(el("p", "phone-small-clock", clockText().time), el("p", "phone-owner", companion.name));
    const grid = el("ul", "phone-apps");
    grid.setAttribute("aria-label", "Apps");
    for (const app of APPS) {
      const item = el("li");
      const open = el("button", "phone-app");
      open.type = "button";
      open.dataset.app = app.id;
      open.innerHTML = iconSvg(app.id);
      open.append(el("span", "", app.label));
      open.addEventListener("click", () => goTo(app.id));
      item.append(open);
      grid.append(item);
    }
    const status = el("p", "hint phone-status", `Status: ${statusLine(deps.now(), companion.place.tz)}`);
    host.append(top, grid, status);
    // Claude's 3A follow-up 2: fill the space under the app grid with today's newest item and photo.
    const newest = life.notifications[0];
    const photo = life.photos[life.photos.length - 1];
    if (!newest && !photo) return;
    const latest = el("section", "phone-latest");
    latest.id = "phoneLatest";
    latest.setAttribute("aria-label", HOME_LATEST);
    latest.append(el("h4", "phone-app-sub", HOME_LATEST));
    if (newest) latest.append(el("p", "hint", `${shortDate(newest.date)} · ${newest.source === "feed" ? "StarFeed" : newest.source === "goal" ? "the goal" : newest.source}`), el("p", "", newest.text));
    if (photo) {
      const thumb = el("button", "phone-latest-thumb");
      thumb.type = "button";
      thumb.innerHTML = photoSvg(photo.scene, photo.element, 3 * 37 + photo.date.charCodeAt(9));
      const words = el("span");
      words.append(el("span", "hint", HOME_PHOTO), document.createElement("br"), el("span", "", photo.caption));
      thumb.append(words);
      thumb.setAttribute("aria-label", `${HOME_PHOTO}: ${photo.caption}. Open Photos.`);
      thumb.addEventListener("click", () => goTo("photos"));
      latest.append(thumb);
    }
    host.append(latest);
  }

  function linkButton(label: string, action: () => void): HTMLButtonElement {
    const link = el("button", "button phone-link", label);
    link.type = "button";
    link.addEventListener("click", () => {
      close();
      action();
    });
    return link;
  }

  function paintNotes(host: HTMLElement, life: PhoneLife): void {
    const list = el("ul", "phone-list");
    for (const note of life.notes) {
      const row = el("li", "phone-row");
      row.dataset.state = note.state;
      const meta = el("p", "hint", `${shortDate(note.date)} · ${note.state === "done" ? "Done" : note.state === "half" ? "Half-finished" : "Open"}`);
      row.append(meta, el("p", "", note.text));
      if (note.link === "diary") row.append(linkButton("Open the diary", () => deps.openDiary(note.date)));
      if (note.link === "goal") row.append(linkButton("Open the goal", () => deps.openGoal()));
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
    const caption = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
    const table = el("table", "phone-month");
    table.append(el("caption", "phone-app-sub", caption));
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
    host.append(table);
    const coming = life.calendar.filter((item) => item.date >= life.today);
    const past = life.calendar.filter((item) => item.date < life.today).slice(-6).reverse();
    for (const [label, items] of [["Coming up", coming], ["Lately", past]] as const) {
      if (items.length === 0) continue;
      host.append(el("h4", "phone-app-sub", label));
      const list = el("ul", "phone-list");
      for (const item of items) {
        const entry = el("li", "phone-row");
        entry.dataset.kind = item.kind;
        entry.append(el("p", "hint", `${item.approx ? "About " : ""}${shortDate(item.date)}`), el("p", "", item.title));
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
      figure.innerHTML = photoSvg(photo.scene, photo.element, (index + 3) * 37 + photo.date.charCodeAt(9));
      const caption = el("figcaption");
      caption.append(el("span", "hint", `${shortDate(photo.date)} · Moon in ${photo.moonSign}`), el("span", "phone-caption", photo.caption));
      figure.append(caption);
      if (photo.diaryDate) {
        const date = photo.diaryDate;
        figure.append(linkButton("That day in the diary", () => deps.openDiary(date)));
      }
      item.append(figure);
      grid.append(item);
    });
    host.append(grid);
  }

  function paintWallet(host: HTMLElement, life: PhoneLife): void {
    const balance = el("p", "phone-balance", `${life.wallet.balance} star-shards`);
    host.append(balance, el("p", "hint", WALLET_NOTE), el("h4", "phone-app-sub", "Recent receipts"));
    const list = el("ul", "phone-list");
    for (const receipt of life.wallet.receipts.slice(-10).reverse()) {
      const row = el("li", "phone-row phone-receipt");
      const amount = el("b", "", receipt.shards > 0 ? `+${receipt.shards}` : String(receipt.shards));
      row.append(el("p", "hint", shortDate(receipt.date)), el("p", "", receipt.item), amount, el("p", "hint", receipt.reason));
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
    const list = el("ul", "phone-list");
    for (const item of life.feed.items) {
      const row = el("li", "phone-row");
      row.append(el("p", "hint", `${item.author} · ${TOPICS[item.topic].label} · ${shortDate(item.date)}${item.bookmarked ? " · Saved" : ""}`), el("p", "", item.text));
      list.append(row);
    }
    host.append(list);
  }

  function paint(): void {
    const companion = deps.current();
    if (!screenHost || !companion || !title) return;
    const life = lifeOf(companion);
    screenHost.replaceChildren();
    screenHost.dataset.screen = screen;
    if (!life) {
      screenHost.append(el("p", "", "The phone did not open this time."));
      return;
    }
    const natal = castChart(new Date(companion.born), companion.place.lat, companion.place.lon);
    const app = APPS.find((entry) => entry.id === screen);
    title.textContent = `${companion.name}'s phone`;
    if (homeButton) homeButton.hidden = screen === "lock";
    if (backButton) backButton.hidden = !app;
    if (screen === "lock") paintLock(screenHost, companion, life, natal);
    else if (screen === "home") paintHome(screenHost, companion, life);
    else {
      const heading = el("h3", "section-title phone-app-title", app?.label ?? "");
      heading.tabIndex = -1;
      heading.dataset.autofocus = "true";
      screenHost.append(heading);
      if (screen === "notes") paintNotes(screenHost, life);
      if (screen === "calendar") paintCalendar(screenHost, life);
      if (screen === "photos") paintPhotos(screenHost, life);
      if (screen === "wallet") paintWallet(screenHost, life);
      if (screen === "feed") paintFeed(screenHost, life);
    }
  }

  function armClock(): void {
    window.clearInterval(clockTimer);
    if (document.visibilityState === "hidden" || !dialog?.hasAttribute("open")) return;
    clockTimer = window.setInterval(() => {
      if (screen !== "lock") return;
      const node = document.querySelector<HTMLElement>("#phoneClock");
      if (node) {
        const { time } = clockText();
        node.textContent = time;
        node.setAttribute("aria-label", `Time ${time}`);
      }
    }, 60 * 1000);
  }

  function open(): void {
    const companion = deps.current();
    if (!companion || !dialog) return;
    const life = lifeOf(companion);
    const previous = save.openedAt[companion.id] ?? null;
    const { firstTime, fresh } = newSince(life?.notifications ?? [], previous, companion.place.tz);
    lockSummary = { line: newCountLine(fresh.length, firstTime), count: fresh.length };
    save = markOpened(save, companion.id, deps.now());
    persist();
    screen = "lock";
    if (typeof dialog.showModal === "function") dialog.showModal();
    else {
      dialog.setAttribute("open", "");
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "true");
    }
    goTo("lock");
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
    if (badge) badge.hidden = previous === null || fresh.length === 0;
    if (dialog?.hasAttribute("open")) paint();
  }

  button?.addEventListener("click", open);
  closeButton?.addEventListener("click", close);
  homeButton?.addEventListener("click", () => goTo("home"));
  backButton?.addEventListener("click", () => goTo("home"));
  dialog?.addEventListener("close", () => {
    window.clearInterval(clockTimer);
    button?.focus();
  });
  dialog?.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && typeof dialog.showModal !== "function") close();
  });
  document.addEventListener("visibilitychange", armClock);

  return {
    refresh,
    lifeFor: lifeOf,
    forget(companionId: string) {
      save = forgetCompanion(save, companionId);
      persist();
    },
  };
}
