/**
 * Phase 6.2, "Tonight's sky": one compact line in Sky & Room with the Moon's phase and the island whose zodiac season it is.
 * The wording lives here so it can be read, tested and approved in one place. The maths comes from skyCalendar.ts;
 * this file only turns a SkyCalendar into words and a small drawn Moon. No storage, no network, no emoji.
 */
import { keepsakeArtFor } from "./keepsakeArt";
import type { SkyCalendar } from "./skyCalendar";

export const TONIGHTS_SKY_LABEL = "Tonight's sky";

/** One warm sentence for each Moon event night. Descriptive only: nothing here promises a feature that is not built. */
export const MOON_EVENT_NOTES = {
  new: "I drew a circle round the dark part of the sky. That’s where we begin.",
  full: "The moonlight’s drawn a second window on the floor.",
} as const;

export type TonightsSky = {
  label: string;
  /** "Waxing Crescent Moon." */
  moon: string;
  /** "It's Sagittarius season." The island's name is left out while the islands are undiscovered. */
  season: string;
  /** Only on a New or Full Moon night. */
  note: string | null;
  event: "new" | "full" | null;
  illumination: number;
  waxing: boolean;
  /** The whole line as one sentence group, for screen readers and tests. */
  summary: string;
};

/** "Waxing Crescent" becomes "Waxing Crescent Moon"; "New Moon" and "Full Moon" already say it. */
export function moonLabel(phaseName: string): string {
  return /Moon$/.test(phaseName) ? phaseName : `${phaseName} Moon`;
}

/** "sagittarius" becomes "Sagittarius". */
export function signLabel(id: string): string {
  return id.charAt(0).toUpperCase() + id.slice(1);
}

export function tonightsSky(calendar: SkyCalendar): TonightsSky {
  const { season, moon } = calendar;
  const moonText = `${moonLabel(moon.name)}.`;
  const seasonText = `It's ${signLabel(season.island.id)} season.`;
  const note = moon.event ? MOON_EVENT_NOTES[moon.event] : null;
  const summary = [TONIGHTS_SKY_LABEL + ".", moonText, seasonText, note].filter(Boolean).join(" ");
  return { label: TONIGHTS_SKY_LABEL, moon: moonText, season: seasonText, note, event: moon.event, illumination: moon.illumination, waxing: moon.waxing, summary };
}

/**
 * The lit part of the Moon as an SVG path in a square box: the outer limb on the lit side, back along the terminator.
 * A new Moon has no area; a full Moon is the whole disc. In the northern hemisphere waxing is lit on the right and
 * waning on the left; in the southern hemisphere the Moon is seen the other way up, so the sides swap.
 */
export function moonLitPath(illumination: number, waxing: boolean, radius = 10, centre = 12, southern = false): string {
  const k = Math.min(1, Math.max(0, illumination));
  if (southern) waxing = !waxing;
  const rx = Math.abs(1 - 2 * k) * radius;
  const top = `${centre} ${centre - radius}`;
  const bottom = `${centre} ${centre + radius}`;
  const limb = waxing ? 1 : 0;
  const terminator = waxing ? (k < 0.5 ? 0 : 1) : k < 0.5 ? 1 : 0;
  return `M${top} A${radius} ${radius} 0 0 ${limb} ${bottom} A${rx.toFixed(2)} ${radius} 0 0 ${terminator} ${top} Z`;
}

/**
 * Southern-hemisphere time zones, by prefix or exact name. Anything not listed counts as northern, the default.
 * Only the device time zone is read, never a location.
 */
const SOUTHERN_PREFIXES = ["Australia/", "Antarctica/", "America/Argentina/", "Atlantic/Stanley", "Indian/Kerguelen", "Indian/Reunion", "Indian/Mauritius"];
const SOUTHERN_ZONES = new Set([
  "Pacific/Auckland", "Pacific/Chatham", "Pacific/Fiji", "Pacific/Tongatapu", "Pacific/Noumea", "Pacific/Port_Moresby",
  "Pacific/Guadalcanal", "Pacific/Efate", "Pacific/Apia", "Pacific/Tahiti", "Pacific/Rarotonga", "Pacific/Niue", "Pacific/Norfolk",
  "America/Santiago", "America/Punta_Arenas", "America/Sao_Paulo", "America/Montevideo", "America/Asuncion", "America/La_Paz",
  "America/Lima", "America/Buenos_Aires", "America/Coyhaique",
  "Africa/Johannesburg", "Africa/Cape_Town", "Africa/Windhoek", "Africa/Gaborone", "Africa/Harare", "Africa/Maputo",
  "Africa/Lusaka", "Africa/Maseru", "Africa/Mbabane", "Africa/Blantyre",
  "Indian/Mahe", "Atlantic/South_Georgia",
]);

export function isSouthernTimeZone(zone: string | undefined | null): boolean {
  if (!zone) return false;
  return SOUTHERN_ZONES.has(zone) || SOUTHERN_PREFIXES.some((prefix) => zone.startsWith(prefix));
}

/** The device time zone, or an empty string if the browser will not say (then the northern view is used). */
export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch {
    return "";
  }
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** Draws the line into `host`, replacing what was there. Builds nodes with textContent only, so nothing is parsed as HTML. */
export function renderTonightsSky(host: HTMLElement, calendar: SkyCalendar, southern = isSouthernTimeZone(deviceTimeZone())): TonightsSky {
  const sky = tonightsSky(calendar);
  host.replaceChildren();
  host.hidden = false;
  host.dataset.moon = String(calendar.moon.index);
  if (sky.event) host.dataset.event = sky.event;
  else delete host.dataset.event;
  host.setAttribute("role", "group");
  host.setAttribute("aria-label", sky.label);

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "ts-moon-art");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const disc = document.createElementNS(SVG_NS, "circle");
  disc.setAttribute("class", "ts-disc");
  disc.setAttribute("cx", "12");
  disc.setAttribute("cy", "12");
  disc.setAttribute("r", "10");
  const lit = document.createElementNS(SVG_NS, "path");
  lit.setAttribute("class", "ts-lit");
  lit.setAttribute("d", moonLitPath(sky.illumination, sky.waxing, 10, 12, southern));
  host.dataset.hemisphere = southern ? "south" : "north";
  svg.append(disc, lit);

  const art = document.createElement("span");
  art.className = "ts-art";
  art.append(svg);

  const text = document.createElement("span");
  text.className = "ts-text";
  const label = document.createElement("span");
  label.className = "ts-label";
  label.textContent = sky.label;
  const lines = document.createElement("span");
  lines.className = "ts-lines";
  const moon = document.createElement("span");
  moon.className = "ts-moon";
  moon.textContent = sky.moon;
  const season = document.createElement("span");
  season.className = "ts-season";
  season.textContent = sky.season;
  lines.append(moon, " ", season);
  text.append(label, " ", lines);
  if (sky.note) {
    const note = document.createElement("span");
    note.className = "ts-note";
    note.textContent = sky.note;
    text.append(" ", note);
  }
  host.append(art, text);

  // The season island's keepsakes, as small pictures, for the ones that have painted art.
  const pictures = keepsakeArtFor(calendar.season.island.keepsakes);
  if (pictures.length) {
    const strip = document.createElement("span");
    strip.className = "ts-keepsakes";
    for (const picture of pictures) {
      const img = document.createElement("img");
      img.className = "ts-keepsake";
      img.src = picture.url;
      img.alt = picture.name;
      img.title = picture.name;
      img.width = 48;
      img.height = 48;
      img.loading = "lazy";
      img.decoding = "async";
      img.dataset.keepsake = picture.id;
      strip.append(img);
    }
    host.append(strip);
  }
  return sky;
}
