import { castChart, type NatalChart } from "./chart";
import {
  cleanName,
  describeChart,
  formatBirth,
  formatCoords,
  sentenceCase,
  signOf,
  SIGN_GLYPH,
  signIndex,
} from "./format";
import { cityLabel, searchCities, type City } from "./places";
import { composeDaily } from "./reading";
import { loadRoster, saveRoster, THEME_KEY, type Companion, type KeyValueStore } from "./storage";
import { civilDateInput, noonInZone, parseCivilDate, shiftCivilDay, skyInstant, TIME_ZONES, zonedToUtc } from "./time";
import { sigilSvg, wheelSvg } from "./wheel";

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
  let roster = loadRoster(store);
  let view: View = roster.currentId ? "companion" : "hatch";
  let placeMode: PlaceMode = "city";
  let selectedCity: City | null = null;
  let visibleCities: City[] = [];
  let activeOption = 0;
  const opening = roster.list.find((companion) => companion.id === roster.currentId);
  let skyDay = skyInstant(new Date(), opening?.place.tz ?? browserZone());
  let activeChart: NatalChart | null = null;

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

  function persist(): void {
    if (!saveRoster(store, roster)) {
      announce("This browser did not keep that. It will stay until you close the tab.");
    }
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
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "light" ? "#eef1ea" : "#07110c");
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
      : "This uses the minute you press Hatch. The place sets the rising sign.";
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
    rosterNav.replaceChildren();
    rosterNav.hidden = roster.list.length === 0;
    for (const companion of roster.list) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "roster-button";
      button.textContent = companion.name;
      button.setAttribute("aria-pressed", companion.id === roster.currentId && view === "companion" ? "true" : "false");
      button.addEventListener("click", () => {
        roster.currentId = companion.id;
        view = "companion";
        skyDay = skyInstant(new Date(), companion.place.tz);
        persist();
        render();
        qs<HTMLElement>("#cName").focus();
      });
      rosterNav.append(button);
    }
  }

  function paintChart(companion: Companion, natal: NatalChart): void {
    const daily = composeDaily(companion, natal, skyDay);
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
      const value = document.createElement("b");
      const glyph = SIGN_GLYPH[signIndex(longitude)] ?? "";
      value.textContent = `${glyph} ${signOf(longitude)}`;
      cell.append(caption, value);
      big3.append(cell);
    }

    const traits = qs<HTMLElement>("#traits");
    traits.replaceChildren();
    const rows: [string, string, string][] = [
      ["Core", daily.brief.core, `Sun in ${daily.brief.sunSign}`],
      ["Moods", daily.brief.moods, `Moon in ${daily.brief.moonSign}`],
      ["Vibe", daily.brief.vibe, `Rising ${daily.brief.risingSign}`],
      ["Texts", daily.brief.texting, `Mercury in ${signOf(natal.planets.Mercury.lon)}`],
      ["Home", daily.brief.decor, `Venus in ${signOf(natal.planets.Venus.lon)}`],
      ["Goal", sentenceCase(daily.brief.goal), `Mars in ${signOf(natal.planets.Mars.lon)}`],
    ];
    for (const [label, text, source] of rows) {
      const item = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = label;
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
    document.title = `${companion.name} · Star-Born Companion`;
  }

  function paintSky(companion: Companion, natal: NatalChart): void {
    const daily = composeDaily(companion, natal, skyDay);
    qs<HTMLInputElement>("#skyDate").value = civilDateInput(skyDay, companion.place.tz);
    qs<HTMLElement>("#mood").textContent = daily.mood;
    qs<HTMLElement>("#moodWhy").textContent = daily.moodReason;
    qs<HTMLElement>("#event").textContent = daily.eventSentence ?? "No sharp transit to the chart today.";
    qs<HTMLElement>("#letterTitle").textContent = `A text from ${companion.name}`;
    qs<HTMLElement>("#retroNote").hidden = !daily.mercuryRetrograde;
    qs<HTMLElement>("#message").textContent = daily.message;
    qs<HTMLElement>("#why").textContent = daily.why;
    qs<HTMLElement>("#character").textContent = daily.characterLine;
  }

  function render(): void {
    renderRoster();
    const companion = current();
    if (view === "hatch" || !companion) {
      hatch.hidden = false;
      companionSection.hidden = true;
      cancelHatch.hidden = roster.list.length === 0;
      document.title = "Star-Born Companion";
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
    qs<HTMLElement>("#confirm").hidden = true;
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

  const now = new Date();
  dateInput.value = civilDateInput(now, browserZone());
  timeInput.value = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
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
    let born = new Date();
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
    const companion: Companion = {
      id: crypto.randomUUID(),
      name,
      born: born.toISOString(),
      place,
    };
    roster = { list: [...roster.list, companion], currentId: companion.id };
    persist();
    nameInput.value = "";
    skyDay = skyInstant(new Date(), place.tz);
    view = "companion";
    render();
    const natal = activeChart;
    const sun = natal ? signOf(natal.planets.Sun.lon) : "";
    const moon = natal ? signOf(natal.planets.Moon.lon) : "";
    const rising = natal ? signOf(natal.ascendant) : "";
    announce(`${name} is hatched. Sun in ${sun}, Moon in ${moon}, ${rising} rising.`);
    qs<HTMLElement>("#cName").focus();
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
  qs<HTMLButtonElement>("#letGo").addEventListener("click", () => {
    const companion = current();
    if (!companion) return;
    qs<HTMLElement>("#confirmText").textContent = `Let ${companion.name} go? This only removes them from this browser.`;
    qs<HTMLElement>("#confirm").hidden = false;
    qs<HTMLButtonElement>("#confirmNo").focus();
  });
  qs<HTMLButtonElement>("#confirmNo").addEventListener("click", () => {
    qs<HTMLElement>("#confirm").hidden = true;
    qs<HTMLButtonElement>("#letGo").focus();
  });
  qs<HTMLButtonElement>("#confirmYes").addEventListener("click", () => {
    const leaving = current();
    roster = {
      list: roster.list.filter((companion) => companion.id !== roster.currentId),
      currentId: null,
    };
    roster.currentId = roster.list[roster.list.length - 1]?.id ?? null;
    persist();
    qs<HTMLElement>("#confirm").hidden = true;
    if (!roster.currentId) {
      view = "hatch";
      render();
      nameInput.focus();
    } else {
      const staying = roster.list.find((companion) => companion.id === roster.currentId);
      skyDay = skyInstant(new Date(), staying?.place.tz ?? browserZone());
      view = "companion";
      render();
    }
    if (leaving) announce(`${leaving.name} has left this browser.`);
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
    if (companion) changeSky(skyInstant(new Date(), companion.place.tz));
  });
  qs<HTMLInputElement>("#skyDate").addEventListener("change", () => {
    const input = qs<HTMLInputElement>("#skyDate");
    const companion = current();
    const picked = parseCivilDate(input.value);
    if (picked && companion) changeSky(noonInZone(picked.year, picked.month, picked.day, companion.place.tz));
    else if (companion) input.value = civilDateInput(skyDay, companion.place.tz);
  });

  function changeSky(next: Date): void {
    const companion = current();
    if (!companion || !activeChart) return;
    skyDay = next;
    paintSky(companion, activeChart);
    announce(`${qs<HTMLElement>("#mood").textContent ?? ""} ${qs<HTMLElement>("#why").textContent ?? ""}`.trim());
  }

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
