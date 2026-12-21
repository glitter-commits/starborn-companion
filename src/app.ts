import { castChart, type NatalChart } from "./chart";
import { natalMoonComfort, natalMarsDrive } from "./copy";
import { now } from "./clock";
import {
  APP_LOCALE,
  cleanName,
  describeChart,
  formatBirth,
  formatCoords,
  inputDateAU,
  signOf,
  SIGNS,
  type SignName,
  SIGN_GLYPH,
  signIndex,
} from "./format";
import { cityLabel, searchCities, type City } from "./places";
import { cheerStreak, cheerToast, goalCardTitle, goalChartRow, milestoneHint, milestoneStates } from "./goals";
import { sfxCheer } from "./sfx";
import { playHatch } from "./hatchAnim";
import { islandLife, voiceBrief, type IslandLife } from "./island";
import { mountCall } from "./call/callEntry";
import { TOPICS } from "./phone/phoneCopy";
import { mountPhone } from "./phone/phoneUi";
import { mountRoom } from "./room/roomUi";
import { deviceStore, emptyPrefs, loadAvatarPrefs, sourcesForStarling } from "./room/avatarStore";
import { mountRosterStrip, placeRosterStrip } from "./room/rosterStrip";
import { composeDaily } from "./reading";
import { dayNumber } from "./seed";
import { rosterStatusFor } from "./status";
import { loadRoster, saveRoster, THEME_KEY, type Companion, type KeyValueStore } from "./storage";
import { setFriendPins } from "./share/friendCache";
import { CHART_VERSION } from "./share/chartCard";
import { loadShareSave, needsMaintenance, SHARE_KEY } from "./share/shareStore";
import { civilDateInput, noonInZone, parseCivilDate, shiftCivilDay, skyInstant, TIME_ZONES, zonedToUtc } from "./time";
import { applyThemeMeta } from "./theme";
import { sigilSvg, wheelSvg } from "./wheel";
import { addTended, isTendKind, TEND_EVENT } from "./tended";

type View = "hatch" | "companion";
type PlaceMode = "city" | "coords";
type ThemeName = "light" | "dark";

function qs<T extends Element>(selector: string): T {
  const node = document.querySelector(selector);
  if (!node) throw new Error(`Missing ${selector}`);
  return node as T;
}

function browserZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

/** Native date inputs draw in the device's own locale (a US phone shows 12/15/2026), so each one carries a DD/MM/YYYY readout. */
function showDateAU(inputSelector: string, readoutSelector: string): void {
  const input = document.querySelector<HTMLInputElement>(inputSelector);
  const readout = document.querySelector<HTMLElement>(readoutSelector);
  if (!input || !readout) return;
  readout.textContent = inputDateAU(input.value);
}

function headingDate(value: string): string {
  const parsed = parseCivilDate(value);
  if (!parsed) return value;
  return new Intl.DateTimeFormat(APP_LOCALE, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)));
}

export function startApp(): void {
  const main = qs<HTMLElement>("#main");
  try {
    mount();
  } catch {
    const status = document.querySelector("#status");
    if (status) status.textContent = "The hatchery did not open. Reload the page and try again.";
  } finally {
    main.hidden = false;
  }
}

function mount(): void {
  const store = safeStore();
  let roster = loadRoster(store, now());
  const lifeById = new Map<string, { life: IslandLife; seenAt: string }>();
  let view: View = roster.currentId ? "companion" : "hatch";
  let placeMode: PlaceMode = "city";
  let selectedCity: City | null = null;
  let visibleCities: City[] = [];
  let activeOption = 0;
  const opening = roster.list.find((companion) => companion.id === roster.currentId);
  let skyDay = skyInstant(now(), opening?.place.tz ?? browserZone());
  let activeChart: NatalChart | null = null;
  /** Which milestone rows on the goal card are unfolded, kept across repaints of the same goal. */
  const openSteps = new Set<number>();
  let openGoal = "";

  let cheerToastTimer = 0;

  const themeButton = qs<HTMLButtonElement>("#themeToggle");
  const rosterNav = qs<HTMLElement>("#roster");
  const hatch = qs<HTMLElement>("#hatch");
  const companionSection = qs<HTMLElement>("#companion");
  const form = qs<HTMLFormElement>("#hatchForm");
  const nameInput = qs<HTMLInputElement>("#fName");
  const cityInput = qs<HTMLInputElement>("#city");
  const cityList = qs<HTMLElement>("#cityList");
  const cityChosen = qs<HTMLElement>("#cityChosen");
  const cityBlock = qs<HTMLElement>("#cityBlock");
  const coordBlock = qs<HTMLElement>("#coordBlock");
  const latInput = qs<HTMLInputElement>("#lat");
  const lonInput = qs<HTMLInputElement>("#lon");
  const tzSelect = qs<HTMLSelectElement>("#tz");
  const customFields = qs<HTMLElement>("#customFields");
  const dateInput = qs<HTMLInputElement>("#fDate");
  const timeInput = qs<HTMLInputElement>("#fTime");
  const whenHint = qs<HTMLElement>("#whenHint");
  const formError = qs<HTMLElement>("#formError");
  const cancelHatch = qs<HTMLButtonElement>("#cancelHatch");
  const status = qs<HTMLElement>("#status");

  function announce(text: string): void {
    status.textContent = "";
    status.textContent = text;
  }

  const phone = mountPhone({
    current: () => current(),
    roster: () => roster.list,
    lifeFor: (companion) => lifeFor(companion),
    now,
    store,
    announce,
    showSkyDay: (date) => {
      const companion = current();
      const picked = parseCivilDate(date);
      if (companion && picked) changeSky(noonInZone(picked.year, picked.month, picked.day, companion.place.tz));
      qs<HTMLInputElement>("#skyDate").focus();
    },
    openDiary: (date) => {
      const diary = qs<HTMLElement>("#diary");
      const target = date ? diary.querySelector<HTMLElement>(`[data-date="${date}"]`) : null;
      const heading = qs<HTMLElement>("#diarySummary");
      (target ?? heading).scrollIntoView({ block: "start" });
      heading.focus();
    },
    openGoal: () => {
      const title = qs<HTMLElement>("#goalTitle");
      title.scrollIntoView({ block: "start" });
      qs<HTMLButtonElement>("#cheer").focus();
    },
    // Phone restyle: the dock's Call icon starts the same call flow as #callBtn.
    openCall: () => call.open(qs<HTMLButtonElement>("#callBtn")),
    // Phone restyle P4: the Sky icon scrolls to the Sky & Room card.
    openSky: () => {
      const card = qs<HTMLElement>("#homeCard");
      card.scrollIntoView({ block: "start" });
      const heading = qs<HTMLElement>("#homeTitle");
      if (!heading.hasAttribute("tabindex")) heading.tabIndex = -1;
      heading.focus();
    },
  });

  const call = mountCall({
    current: () => current(),
    now,
    store,
    announce,
    recorded: () => {
      const companion = current();
      if (companion) paintLife(companion, castChart(new Date(companion.born), companion.place.lat, companion.place.lon));
    },
    snapshot: (companion) => {
      const natal = castChart(new Date(companion.born), companion.place.lat, companion.place.lon);
      const life = lifeFor(companion);
      const daily = composeDaily(companion, natal, now(), life.goal.goal);
      const brief = voiceBrief(daily.brief, life, rosterStatus(companion));
      const favourite = [...(phone.lifeFor(companion)?.feed.interests ?? [])].filter((item) => item.discoveredOn !== null).sort((a, b) => b.score - a.score)[0];
      return { brief, natal, interest: favourite ? TOPICS[favourite.topic].clipping : null };
    },
  });

  const room = mountRoom({
    current: () => current(),
    roster: () => roster.list,
    lifeFor: (companion) => lifeFor(companion),
    now,
    visit: (id) => {
      const target = roster.list.find((companion) => companion.id === id);
      if (!target) return;
      roster.currentId = id;
      view = "companion";
      skyDay = skyInstant(now(), target.place.tz);
      persist();
      render();
      qs<HTMLElement>("#homeTitle").scrollIntoView({ block: "start" });
      qs<HTMLElement>("#cName").focus({ preventScroll: true });
    },
    openPhone: () => qs<HTMLButtonElement>("#phoneBtn").click(),
    hatch: () => openHatch(),
  });

  // Variant A: the "Your Starlings" portrait strip. One tap switches Starling, the same as the old name buttons.
  const strip = mountRosterStrip({
    nav: rosterNav,
    store,
    list: () => roster.list,
    currentId: () => roster.currentId,
    showingCompanion: () => view === "companion",
    now,
    pick: (id) => {
      const companion = roster.list.find((item) => item.id === id);
      if (!companion) return;
      roster.currentId = companion.id;
      view = "companion";
      skyDay = skyInstant(now(), companion.place.tz);
      persist();
      render();
      qs<HTMLElement>("#cName").focus({ preventScroll: true });
    },
    hatch: () => openHatch(),
    signSources: (companion) => {
      const saved = deviceStore();
      const prefs = saved ? loadAvatarPrefs(saved) : emptyPrefs();
      return sourcesForStarling(prefs, companion.id);
    },
  });

  function persist(): void {
    if (!saveRoster(store, roster)) {
      announce("This browser did not keep that. It will stay until you close the tab.");
    }
  }

  /** The Starling's status line as shown across the roster, with no repeats while a free line is left. */
  function rosterStatus(companion: Companion): string {
    return rosterStatusFor(roster.list, companion.id, now(), companion.place.tz).line;
  }

  function current(): Companion | null {
    return roster.list.find((companion) => companion.id === roster.currentId) ?? null;
  }

  function birthMode(): "now" | "custom" {
    const checked = form.querySelector<HTMLInputElement>('input[name="when"]:checked');
    return checked?.value === "custom" ? "custom" : "now";
  }

  function themeName(): ThemeName {
    return document.documentElement.dataset.theme === "light" ? "light" : "dark";
  }

  function applyTheme(theme: ThemeName, persistTheme: boolean): void {
    document.documentElement.dataset.theme = theme;
    themeButton.textContent = theme === "dark" ? "Light mode" : "Dark mode";
    themeButton.setAttribute("aria-label", theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
    applyThemeMeta(theme);
    if (!persistTheme) return;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      announce("The theme changed for this visit, and this browser did not store it.");
    }
  }

  function updateWhenHint(): void {
    const custom = birthMode() === "custom";
    customFields.hidden = !custom;
    const placeName = placeMode === "city"
      ? (selectedCity ? cityLabel(selectedCity) : "the city you choose")
      : "the timezone you pick";
    whenHint.textContent = custom
      ? `This date and time are local time in ${placeName}.`
      : "Let this very minute be theirs when you press Hatch. The place sets the rising sign.";
  }

  function setPlaceMode(mode: PlaceMode): void {
    placeMode = mode;
    cityBlock.hidden = mode !== "city";
    coordBlock.hidden = mode !== "coords";
    updateWhenHint();
  }

  function hideCityList(): void {
    cityList.hidden = true;
    cityInput.setAttribute("aria-expanded", "false");
    cityInput.removeAttribute("aria-activedescendant");
  }

  function showCities(query: string): void {
    visibleCities = searchCities(query);
    activeOption = 0;
    cityList.replaceChildren();
    if (visibleCities.length === 0) {
      const empty = document.createElement("li");
      empty.className = "city-empty";
      empty.textContent = "No cities match. Try another name, or use coordinates.";
      cityList.append(empty);
    } else {
      visibleCities.forEach((city, index) => {
        const option = document.createElement("li");
        option.id = `city-opt-${index}`;
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", index === activeOption ? "true" : "false");
        option.textContent = cityLabel(city);
        option.addEventListener("mousedown", (event) => {
          event.preventDefault();
          selectCity(city);
        });
        cityList.append(option);
      });
      cityInput.setAttribute("aria-activedescendant", "city-opt-0");
    }
    cityList.hidden = false;
    cityInput.setAttribute("aria-expanded", "true");
  }

  function moveActive(delta: number): void {
    if (cityList.hidden) showCities(cityInput.value);
    if (visibleCities.length === 0) return;
    activeOption = (activeOption + delta + visibleCities.length) % visibleCities.length;
    cityList.querySelectorAll<HTMLElement>('[role="option"]').forEach((option, index) => {
      option.setAttribute("aria-selected", index === activeOption ? "true" : "false");
      if (index === activeOption) option.scrollIntoView({ block: "nearest" });
    });
    cityInput.setAttribute("aria-activedescendant", `city-opt-${activeOption}`);
  }

  function selectCity(city: City): void {
    selectedCity = city;
    cityInput.value = cityLabel(city);
    cityChosen.hidden = false;
    cityChosen.textContent = `${cityLabel(city)} · ${formatCoords(city.lat, city.lon)}`;
    cityInput.removeAttribute("aria-invalid");
    hideCityList();
    updateWhenHint();
  }

  function clearInvalid(): void {
    form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
    formError.textContent = "";
  }

  function fail(message: string, field?: HTMLElement): void {
    formError.textContent = message;
    if (field) {
      field.setAttribute("aria-invalid", "true");
      field.focus();
    }
  }

  function renderRoster(): void {
    strip.render();
  }

  function paintChart(companion: Companion, natal: NatalChart): void {
    const life = lifeFor(companion);
    const daily = composeDaily(companion, natal, skyDay, life.goal.goal);
    qs<HTMLElement>("#cName").textContent = companion.name;
    let born = companion.born;
    try {
      born = formatBirth(companion.born, companion.place.tz);
    } catch {
      born = "a saved moment";
    }
    qs<HTMLElement>("#cBorn").textContent = `Born ${born} · ${companion.place.label}`;
    qs<HTMLElement>("#portrait").textContent = daily.portrait;
    qs<HTMLElement>("#sigil").innerHTML = sigilSvg(natal);
    const big3 = qs<HTMLElement>("#big3");
    big3.replaceChildren();
    const cards: [string, number][] = [
      ["Sun", natal.planets.Sun.lon],
      ["Moon", natal.planets.Moon.lon],
      ["Rising", natal.ascendant],
    ];
    for (const [label, longitude] of cards) {
      const cell = document.createElement("div");
      const caption = document.createElement("span");
      caption.className = "hint";
      caption.textContent = label;
      const glyph = document.createElement("span");
      glyph.className = "glyph";
      glyph.setAttribute("aria-hidden", "true");
      glyph.textContent = SIGN_GLYPH[signIndex(longitude)] ?? "";
      const value = document.createElement("b");
      value.textContent = signOf(longitude);
      cell.dataset.element = ["fire", "earth", "air", "water"][signIndex(longitude) % 4];
      cell.append(caption, glyph, value);
      big3.append(cell);
    }

    const traits = qs<HTMLElement>("#traits");
    traits.replaceChildren();
    const rows: [string, string, string][] = [
      ["Core", daily.brief.core, `Sun in ${daily.brief.sunSign}`],
      ["Moods", daily.brief.moods + " “" + natalMoonComfort(natal.planets.Moon.lon) + "”", `Moon in ${daily.brief.moonSign}`],
      ["Vibe", daily.brief.vibe, `Rising ${daily.brief.risingSign}`],
      ["Texts", daily.brief.texting, `Mercury in ${signOf(natal.planets.Mercury.lon)}`],
      ["Home", daily.brief.decor, `Venus in ${signOf(natal.planets.Venus.lon)}`],
      ["Drive", "“" + natalMarsDrive(natal.planets.Mars.lon) + "”", `Mars in ${signOf(natal.planets.Mars.lon)}`],
      goalChartRow(life.goal, natal),
    ];
    for (const [label, text, source] of rows) {
      const item = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = label;
      name.className = "trait-label";
      // The label takes the element colour of the sign in its source, e.g. "Sun in Libra" is air.
      const signAt = SIGNS.indexOf(source.split(" ").pop() as SignName);
      if (signAt >= 0) item.dataset.element = ["fire", "earth", "air", "water"][signAt % 4];
      const body = document.createElement("div");
      body.append(document.createTextNode(text));
      const note = document.createElement("span");
      note.className = "source";
      note.textContent = ` (${source})`;
      body.append(note);
      item.append(name, body);
      traits.append(item);
    }

    qs<HTMLElement>("#wheel").innerHTML = wheelSvg(natal);
    qs<HTMLElement>("#positions").textContent = describeChart(natal);
    paintSky(companion, natal);
    paintLife(companion, natal);
    document.title = `${companion.name} · Starborn Companion`;
  }

  function lifeFor(companion: Companion, refresh = false): IslandLife {
    const cached = lifeById.get(companion.id);
    if (cached && !refresh) return cached.life;
    const seenAt = cached?.seenAt ?? companion.lastSeen;
    const life = islandLife({ ...companion, lastSeen: seenAt }, roster.list, now());
    lifeById.set(companion.id, { life, seenAt });
    if (!cached) {
      companion.lastSeen = now().toISOString();
      persist();
    }
    return life;
  }

  function paintLife(companion: Companion, natal: NatalChart): void {
    const life = lifeFor(companion);
    const daily = composeDaily(companion, natal, skyDay, life.goal.goal);
    const status = rosterStatus(companion);
    voiceBrief(daily.brief, life, status);
    qs<HTMLElement>("#statusLine").textContent = status;
    qs<HTMLElement>("#diarySummary").textContent = `${companion.name}'s week`;
    const fold = qs<HTMLElement>("#diaryFold");
    fold.hidden = !life.folded;
    fold.textContent = life.folded ?? "";
    const phoneDay = phone.lifeFor(companion);
    const entries = qs<HTMLElement>("#diaryEntries");
    const blocks: { date: string; node: HTMLElement }[] = [];
    for (const entry of life.entries) {
      const block = document.createElement("article");
      block.className = "diary-entry";
      block.dataset.date = entry.date;
      const title = document.createElement("h3");
      title.textContent = headingDate(entry.date);
      const body = document.createElement("p");
      body.textContent = entry.text;
      block.append(title, body);
      if (entry.goalNote) {
        const note = document.createElement("p");
        note.className = "hint";
        note.textContent = entry.goalNote;
        block.append(note);
      }
      if (entry.careNote) {
        const care = document.createElement("p");
        care.className = "hint care-note";
        care.textContent = entry.careNote;
        block.append(care);
      }
      if (entry.gossip) {
        const gossip = document.createElement("p");
        gossip.className = "gossip";
        gossip.textContent = entry.gossip;
        block.append(gossip);
      }
      for (const feedNote of [...(phoneDay?.diaryNotes ?? []), ...call.diaryNotes(companion)]) {
        if (feedNote.date !== entry.date) continue;
        const note = document.createElement("p");
        note.className = "hint feed-note";
        note.textContent = feedNote.text;
        block.append(note);
      }
      blocks.push({ date: entry.date, node: block });
    }
    // A call on a day with no written entry still gets its line, for the last seven days only.
    const written = new Set(life.entries.map((entry) => entry.date));
    const todayKey = civilDateInput(now(), companion.place.tz);
    for (const note of call.diaryNotes(companion)) {
      if (written.has(note.date) || dayNumber(todayKey) - dayNumber(note.date) > 6 || note.date > todayKey) continue;
      const block = document.createElement("article");
      block.className = "diary-entry";
      block.dataset.date = note.date;
      const title = document.createElement("h3");
      title.textContent = headingDate(note.date);
      const line = document.createElement("p");
      line.textContent = note.text;
      block.append(title, line);
      blocks.push({ date: note.date, node: block });
    }
    blocks.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    entries.replaceChildren(...blocks.map((item) => item.node));
    qs<HTMLElement>("#goalTitle").textContent = goalCardTitle(life.goal);
    const list = qs<HTMLElement>("#milestones");
    list.replaceChildren();
    const states = milestoneStates(life.goal);
    const star = `<img class="milestone-mark" src="./icons/phone/star.svg" alt="" width="24" height="24">`;
    // A new goal folds every row back up; the same goal keeps whatever the player opened.
    if (openGoal !== life.goal.goal) { openGoal = life.goal.goal; openSteps.clear(); }
    life.goal.milestones.forEach((label, index) => {
      const item = document.createElement("li");
      const state = states[index] ?? "ahead";
      item.dataset.state = state;
      if (state === "now") item.setAttribute("aria-current", "step");
      const row = document.createElement("button");
      row.type = "button";
      row.className = "milestone-row";
      const hintId = `milestoneHint${index}`;
      row.setAttribute("aria-controls", hintId);
      row.setAttribute("aria-expanded", openSteps.has(index) ? "true" : "false");
      const labelNode = document.createElement("span");
      labelNode.className = "milestone-label";
      labelNode.textContent = label;
      const chevron = document.createElement("span");
      chevron.className = "milestone-chevron";
      chevron.setAttribute("aria-hidden", "true");
      row.innerHTML = star;
      row.append(labelNode, chevron);
      const hint = document.createElement("div");
      hint.className = "milestone-hint";
      hint.id = hintId;
      hint.dataset.open = openSteps.has(index) ? "true" : "false";
      const hintText = document.createElement("p");
      hintText.textContent = milestoneHint(state, index, companion.name);
      hint.append(hintText);
      row.addEventListener("click", () => {
        const open = !openSteps.has(index);
        if (open) openSteps.add(index); else openSteps.delete(index);
        row.setAttribute("aria-expanded", open ? "true" : "false");
        hint.dataset.open = open ? "true" : "false";
      });
      item.append(row, hint);
      list.append(item);
    });
    const shownStep = Math.min(4, Math.max(1, life.goal.step + 1));
    qs<HTMLElement>("#goalProgress").textContent = `Step ${shownStep} of 4`;
    qs<HTMLElement>("#goalPips").querySelectorAll("i").forEach((pip, index) => {
      pip.dataset.state = states[index] ?? "ahead";
    });
    const celebration = qs<HTMLElement>("#celebration");
    if (life.goal.completedGoal) {
      celebration.hidden = false;
      celebration.textContent = `That's done: ${life.goal.completedGoal}. Next, they are onto a new goal.`;
    } else {
      celebration.hidden = true;
      celebration.textContent = "";
    }
    const cheer = qs<HTMLButtonElement>("#cheer");
    const today = civilDateInput(now(), companion.place.tz);
    const cheered = companion.cheeredDates.includes(today);
    cheer.disabled = false;
    cheer.setAttribute("aria-pressed", cheered ? "true" : "false");
    qs<HTMLElement>("#cheerLabel").textContent = cheered ? "Cheered today" : "Cheer them on";
    phone.refresh();
    room.refresh();
  }

  function paintSky(companion: Companion, natal: NatalChart) {
    const daily = composeDaily(companion, natal, skyDay, lifeFor(companion).goal.goal);
    qs<HTMLInputElement>("#skyDate").value = civilDateInput(skyDay, companion.place.tz);
    showDateAU("#skyDate", "#skyDateAU");
    qs<HTMLElement>("#mood").textContent = daily.mood;
    const moodNote = qs<HTMLElement>("#moodNote");
    moodNote.hidden = daily.moodNote.length === 0;
    moodNote.textContent = daily.moodNote;
    qs<HTMLElement>("#skyCivil").textContent = `${formatBirth(daily.brief.skyIso, companion.place.tz).replace(/,.*/, "")}, noon where they were born`;
    qs<HTMLElement>("#moodWhy").textContent = daily.moodReason;
    qs<HTMLElement>("#event").textContent = daily.eventSentence ?? "No sharp transit to the chart today.";
    return daily;
  }

  const mainEl = qs<HTMLElement>("#main");
  const placeRoster = (inRoom: boolean): void => placeRosterStrip(rosterNav, qs<HTMLElement>("#homeCard"), mainEl, inRoom);

  function render(): void {
    renderRoster();
    const companion = current();
    placeRoster(view !== "hatch" && !!companion);
    if (view === "hatch" || !companion) {
      hatch.hidden = false;
      companionSection.hidden = true;
      cancelHatch.hidden = roster.list.length === 0;
      document.title = "Starborn Companion";
      activeChart = null;
      return;
    }
    let natal: NatalChart;
    try {
      natal = castChart(new Date(companion.born), companion.place.lat, companion.place.lon);
    } catch {
      hatch.hidden = true;
      companionSection.hidden = false;
      qs<HTMLElement>("#cName").textContent = companion.name;
      qs<HTMLElement>("#portrait").textContent = "The chart for this saved moment could not be drawn.";
      return;
    }
    activeChart = natal;
    hatch.hidden = true;
    companionSection.hidden = false;
    paintChart(companion, natal);
  }

  function openHatch(): void {
    view = "hatch";
    clearInvalid();
    render();
    nameInput.focus();
  }

  themeButton.addEventListener("click", () => {
    applyTheme(themeName() === "dark" ? "light" : "dark", true);
  });

  qs<HTMLButtonElement>("#useCoords").addEventListener("click", () => {
    setPlaceMode("coords");
    latInput.focus();
  });
  qs<HTMLButtonElement>("#useCity").addEventListener("click", () => {
    setPlaceMode("city");
    cityInput.focus();
  });
  form.querySelectorAll<HTMLInputElement>('input[name="when"]').forEach((radio) => {
    radio.addEventListener("change", updateWhenHint);
  });

  cityInput.addEventListener("focus", () => showCities(cityInput.value));
  cityInput.addEventListener("input", () => {
    selectedCity = null;
    cityChosen.hidden = true;
    showCities(cityInput.value);
  });
  cityInput.addEventListener("blur", () => {
    window.setTimeout(() => hideCityList(), 150);
  });
  cityInput.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveActive(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveActive(-1);
    } else if (event.key === "Escape") {
      hideCityList();
    } else if (event.key === "Enter" && !cityList.hidden && visibleCities.length > 0) {
      event.preventDefault();
      const city = visibleCities[activeOption];
      if (city) selectCity(city);
    }
  });

  const clock = now();
  dateInput.value = civilDateInput(clock, browserZone());
  showDateAU("#fDate", "#fDateAU");
  dateInput.addEventListener("input", () => showDateAU("#fDate", "#fDateAU"));
  dateInput.addEventListener("change", () => showDateAU("#fDate", "#fDateAU"));
  timeInput.value = `${String(clock.getHours()).padStart(2, "0")}:${String(clock.getMinutes()).padStart(2, "0")}`;
  fillTimeZones(tzSelect);
  applyTheme(themeName(), false);
  updateWhenHint();

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    clearInvalid();
    const name = cleanName(nameInput.value);
    if (!name) {
      fail("Give them a name.", nameInput);
      return;
    }
    const place = readPlace();
    if (!place) return;
    let born = now();
    if (birthMode() === "custom") {
      const picked = parseCivilDate(dateInput.value);
      const time = /^(\d{2}):(\d{2})$/.exec(timeInput.value);
      if (!picked || !time) {
        fail("Choose the date and the local time.", dateInput);
        return;
      }
      if (picked.year < 1800 || picked.year > 2200) {
        fail("Pick a year between 1800 and 2200.", dateInput);
        return;
      }
      try {
        born = zonedToUtc(picked.year, picked.month, picked.day, Number(time[1]), Number(time[2]), place.tz);
      } catch (error) {
        fail(error instanceof RangeError ? error.message : "That time did not work in this timezone.", timeInput);
        return;
      }
    }
    try {
      castChart(born, place.lat, place.lon);
    } catch (error) {
      fail(error instanceof RangeError ? error.message : "That moment and place did not make a chart.", placeMode === "city" ? cityInput : latInput);
      return;
    }
    const stamped = now().toISOString();
    const companion: Companion = {
      id: crypto.randomUUID(),
      name,
      born: born.toISOString(),
      place,
      hatchedAt: stamped,
      lastSeen: stamped,
      cheeredDates: [],
    };
    roster = { list: [...roster.list, companion], currentId: companion.id };
    persist();
    nameInput.value = "";
    skyDay = skyInstant(now(), place.tz);
    view = "companion";
    render();
    const natal = activeChart;
    const sun = natal ? signOf(natal.planets.Sun.lon) : "";
    const moon = natal ? signOf(natal.planets.Moon.lon) : "";
    const rising = natal ? signOf(natal.ascendant) : "";
    announce(`${name} is hatched. Sun in ${sun}, Moon in ${moon}, ${rising} rising.`);
    qs<HTMLElement>("#cName").focus();
    void playHatch(name, sun);
  });

  function readPlace(): Companion["place"] | null {
    if (placeMode === "city") {
      if (!selectedCity) {
        fail("Choose a city from the list, or enter coordinates.", cityInput);
        return null;
      }
      return {
        label: cityLabel(selectedCity),
        lat: selectedCity.lat,
        lon: selectedCity.lon,
        tz: selectedCity.tz,
      };
    }
    if (latInput.value.trim() === "" || lonInput.value.trim() === "") {
      fail("Enter a latitude and a longitude.", latInput);
      return null;
    }
    const lat = Number(latInput.value);
    const lon = Number(lonInput.value);
    if (!Number.isFinite(lat) || lat < -89.5 || lat > 89.5) {
      fail("Latitude needs to be a number from -89.5 to 89.5.", latInput);
      return null;
    }
    if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
      fail("Longitude needs to be a number from -180 to 180.", lonInput);
      return null;
    }
    return { label: formatCoords(lat, lon), lat, lon, tz: tzSelect.value };
  }

  cancelHatch.addEventListener("click", () => {
    if (!current()) return;
    view = "companion";
    render();
    qs<HTMLElement>("#cName").focus();
  });
  qs<HTMLButtonElement>("#newBtn").addEventListener("click", openHatch);
  const friendsDeps = {
    store,
    current,
    roster: () => roster.list,
    now,
    announce,
    onFriends: setFriendPins,
  };
  const friendsDialog = qs<HTMLDialogElement>("#friendsDialog");
  qs<HTMLButtonElement>("#friendsBtn").addEventListener("click", () => {
    import("./share/friendsUi")
      .then((mod) => mod.openFriends(friendsDeps))
      .catch(() => announce("Friends did not load. Reload the page to try again."));
  });
  const backupButton = qs<HTMLButtonElement>("#backupBtn");
  const openBackupPanel = (trigger: HTMLElement, focusRestore: boolean): void => {
    import("./backup/backupUi")
      .then((mod) => mod.openBackup({ trigger, focusRestore }))
      .catch(() => announce("Save my Starling did not load. Reload the page and try again."));
  };
  backupButton.addEventListener("click", () => openBackupPanel(backupButton, false));
  const restoreLink = document.querySelector<HTMLButtonElement>("#restoreBtn");
  restoreLink?.addEventListener("click", () => openBackupPanel(restoreLink, true));
  const bugButton = qs<HTMLButtonElement>("#bugBtn");
  bugButton.addEventListener("click", () => {
    import("./bugReport")
      .then((mod) => mod.openBugReport({ trigger: bugButton }))
      .catch(() => announce("The bug report form did not load. Reload the page and try again."));
  });
  qs<HTMLButtonElement>("#friendsClose").addEventListener("click", () => friendsDialog.close());
  friendsDialog.addEventListener("close", () => qs<HTMLButtonElement>("#friendsBtn").focus());
  // Only players who have shared before have anything queued; nobody else makes a request.
  if (store.getItem(SHARE_KEY) && needsMaintenance(loadShareSave(store), CHART_VERSION)) {
    void import("./share/friendsUi").then((mod) => mod.maintainShares(friendsDeps)).catch(() => undefined);
  }

  const letGoDialog = qs<HTMLDialogElement>("#letGoDialog");
  const letGoCancel = qs<HTMLButtonElement>("#letGoCancel");
  const letGoConfirm = qs<HTMLButtonElement>("#letGoConfirm");
  let letGoConfirmed = false;

  function letGoCopy(name: string, shared: boolean): string {
    const farewell = `${name} will be gone for good. This clears them from this browser.`;
    return shared ? `${farewell} Their shared card goes too.` : farewell;
  }

  function letGoFocusable(): HTMLElement[] {
    return [...letGoDialog.querySelectorAll<HTMLElement>("button, [href], input, select, textarea")].filter((el) => !el.hidden && !el.hasAttribute("disabled"));
  }

  function openLetGo(): void {
    const companion = current();
    if (!companion || letGoDialog.open) return;
    qs<HTMLElement>("#letGoText").textContent = letGoCopy(companion.name, Boolean(loadShareSave(store).cards[companion.id]));
    letGoConfirmed = false;
    if (typeof letGoDialog.showModal === "function") letGoDialog.showModal();
    else letGoDialog.setAttribute("open", "");
    letGoCancel.focus();
  }

  function closeLetGo(): void {
    if (!letGoDialog.open && !letGoDialog.hasAttribute("open")) return;
    if (typeof letGoDialog.close === "function") letGoDialog.close();
    else letGoDialog.removeAttribute("open");
  }

  qs<HTMLButtonElement>("#letGo").addEventListener("click", openLetGo);
  letGoCancel.addEventListener("click", () => closeLetGo());
  // A click on the dimmed page (the dialog box around the panel) cancels. The panel's own clicks do not.
  letGoDialog.addEventListener("click", (event) => {
    if (event.target === letGoDialog) closeLetGo();
  });
  letGoDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeLetGo();
  });
  letGoDialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeLetGo();
      return;
    }
    if (event.key !== "Tab") return;
    const items = letGoFocusable();
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) {
      event.preventDefault();
      return;
    }
    const active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || !letGoDialog.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !letGoDialog.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  });
  letGoDialog.addEventListener("close", () => {
    if (letGoConfirmed) return;
    if (!companionSection.hidden) qs<HTMLButtonElement>("#letGo").focus();
  });
  letGoConfirm.addEventListener("click", () => {
    const leaving = current();
    if (!leaving) {
      closeLetGo();
      return;
    }
    letGoConfirmed = true;
    closeLetGo();
    roster = {
      list: roster.list.filter((companion) => companion.id !== roster.currentId),
      currentId: null,
    };
    roster.currentId = roster.list[roster.list.length - 1]?.id ?? null;
    persist();
    if (!roster.currentId) {
      view = "hatch";
      render();
      nameInput.focus();
    } else {
      const staying = roster.list.find((companion) => companion.id === roster.currentId);
      skyDay = skyInstant(now(), staying?.place.tz ?? browserZone());
      view = "companion";
      render();
      qs<HTMLElement>("#cName").focus();
    }
    // A shared companion's card is deleted from the server too (queued if offline).
    if (loadShareSave(store).cards[leaving.id]) void import("./share/friendsUi").then((mod) => mod.letGoShared(friendsDeps, leaving.id)).catch(() => undefined);
    phone.forget(leaving.id);
    call.forget(leaving.id);
    announce(`${leaving.name} has left this browser.`);
  });

  qs<HTMLButtonElement>("#prevDay").addEventListener("click", () => {
    const companion = current();
    if (companion) changeSky(shiftCivilDay(skyDay, -1, companion.place.tz));
  });
  qs<HTMLButtonElement>("#nextDay").addEventListener("click", () => {
    const companion = current();
    if (companion) changeSky(shiftCivilDay(skyDay, 1, companion.place.tz));
  });
  qs<HTMLButtonElement>("#todayBtn").addEventListener("click", () => {
    const companion = current();
    if (companion) changeSky(skyInstant(now(), companion.place.tz));
  });
  qs<HTMLInputElement>("#skyDate").addEventListener("change", () => {
    const input = qs<HTMLInputElement>("#skyDate");
    const companion = current();
    const picked = parseCivilDate(input.value);
    if (picked && companion) changeSky(noonInZone(picked.year, picked.month, picked.day, companion.place.tz));
    else if (companion) input.value = civilDateInput(skyDay, companion.place.tz);
    showDateAU("#skyDate", "#skyDateAU");
  });

  function changeSky(next: Date): void {
    const companion = current();
    if (!companion || !activeChart) return;
    skyDay = next;
    const daily = paintSky(companion, activeChart);
    paintLife(companion, activeChart);
    const whyPrefix = "Why they reached out: ";
    const why = daily.why.startsWith(whyPrefix) ? daily.why.slice(whyPrefix.length) : daily.why;
    announce(`${qs<HTMLElement>("#mood").textContent ?? ""} ${qs<HTMLElement>("#moodNote").textContent ?? ""} ${why}`.trim());
  }

  function paintStatus(): void {
    const companion = current();
    if (!companion || view !== "companion") return;
    qs<HTMLElement>("#statusLine").textContent = rosterStatus(companion);
    strip.render();
  }

  qs<HTMLButtonElement>("#cheer").addEventListener("click", () => {
    const companion = current();
    if (!companion) return;
    const today = civilDateInput(now(), companion.place.tz);
    const cheer = qs<HTMLButtonElement>("#cheer");
    const already = companion.cheeredDates.includes(today);
    cheer.classList.remove("cheer-pop", "cheer-burst-on");
    void cheer.offsetWidth;
    cheer.classList.add("cheer-pop");
    if (!already) cheer.classList.add("cheer-burst-on");
    const toast = qs<HTMLElement>("#cheerToast");
    const dates = already ? companion.cheeredDates : [...companion.cheeredDates, today];
    toast.textContent = cheerToast(cheerStreak(dates, today), already);
    toast.classList.remove("show");
    void toast.offsetWidth;
    toast.classList.add("show");
    window.clearTimeout(cheerToastTimer);
    cheerToastTimer = window.setTimeout(() => toast.classList.remove("show"), 2000);
    if (already) return;
    sfxCheer();
    companion.cheeredDates = dates;
    persist();
    const natal = activeChart;
    if (natal) {
      lifeFor(companion, true);
      paintLife(companion, natal);
    }
  });

  // An island chore counts for the Starling showing: a small goal nudge and a diary thank-you (src/tended.ts).
  window.addEventListener(TEND_EVENT, (event) => {
    const companion = current();
    const kind = (event as CustomEvent<{ kind?: unknown }>).detail?.kind;
    if (!companion || !isTendKind(kind)) return;
    const today = civilDateInput(now(), companion.place.tz);
    const next = addTended(companion.tendedDates, today, kind);
    if (next === companion.tendedDates || companion.tendedDates?.[today]) return;
    companion.tendedDates = next;
    persist();
    const natal = activeChart;
    if (natal) {
      lifeFor(companion, true);
      paintLife(companion, natal);
    }
  });

  let statusTimer = 0;
  const armStatusTimer = () => {
    window.clearInterval(statusTimer);
    if (document.visibilityState === "hidden") return;
    statusTimer = window.setInterval(() => paintStatus(), 5 * 60 * 1000);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") window.clearInterval(statusTimer);
    else {
      paintStatus();
      armStatusTimer();
    }
  });
  armStatusTimer();

  render();
}

function fillTimeZones(select: HTMLSelectElement): void {
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zones = [...TIME_ZONES] as string[];
  if (browserZone && !zones.includes(browserZone)) zones.unshift(browserZone);
  for (const zone of zones) {
    const option = document.createElement("option");
    option.value = zone;
    option.textContent = zone.replaceAll("_", " ");
    select.append(option);
  }
  if (browserZone && zones.includes(browserZone)) select.value = browserZone;
}

function safeStore(): KeyValueStore {
  try {
    const probe = window.localStorage;
    probe.getItem(THEME_KEY);
    return probe;
  } catch {
    const memory = new Map<string, string>();
    return {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => {
        memory.set(key, value);
      },
    };
  }
}
