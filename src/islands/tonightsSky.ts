/**
 * Phase 6.2, "Tonight's sky": one compact line in Sky & Room with the Moon's phase and the island whose zodiac season it is.
 * The wording lives here so it can be read, tested and approved in one place. The maths comes from skyCalendar.ts;
 * this file only turns a SkyCalendar into words and a small drawn Moon. No storage, no network, no emoji.
 */
import type { SkyCalendar } from "./skyCalendar";

export const TONIGHTS_SKY_LABEL = "Tonight's sky";

/** One warm sentence for each Moon event night. Descriptive only: nothing here promises a feature that is not built. */
export const MOON_EVENT_NOTES = {
  new: "A dark, quiet sky, good for starting something small.",
  full: "A bright, full sky, good for slow walks and looking up.",
} as const;

export type TonightsSky = {
  label: string;
  /** "Waxing Crescent Moon." */
  moon: string;
  /** "Sagittarius season is on Sienna's Comet." */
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
  const seasonText = `${signLabel(season.island.id)} season is on ${season.island.name}.`;
  const note = moon.event ? MOON_EVENT_NOTES[moon.event] : null;
  const summary = [TONIGHTS_SKY_LABEL + ".", moonText, seasonText, note].filter(Boolean).join(" ");
  return { label: TONIGHTS_SKY_LABEL, moon: moonText, season: seasonText, note, event: moon.event, illumination: moon.illumination, waxing: moon.waxing, summary };
}

/**
 * The lit part of the Moon as an SVG path in a square box: the outer limb on the lit side, back along the terminator.
 * A new Moon has no area; a full Moon is the whole disc. Waxing is lit on the right, waning on the left.
 */
export function moonLitPath(illumination: number, waxing: boolean, radius = 10, centre = 12): string {
  const k = Math.min(1, Math.max(0, illumination));
  const rx = Math.abs(1 - 2 * k) * radius;
  const top = `${centre} ${centre - radius}`;
  const bottom = `${centre} ${centre + radius}`;
  const limb = waxing ? 1 : 0;
  const terminator = waxing ? (k < 0.5 ? 0 : 1) : k < 0.5 ? 1 : 0;
  return `M${top} A${radius} ${radius} 0 0 ${limb} ${bottom} A${rx.toFixed(2)} ${radius} 0 0 ${terminator} ${top} Z`;
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** Draws the line into `host`, replacing what was there. Builds nodes with textContent only, so nothing is parsed as HTML. */
export function renderTonightsSky(host: HTMLElement, calendar: SkyCalendar): TonightsSky {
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
  lit.setAttribute("d", moonLitPath(sky.illumination, sky.waxing));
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
  return sky;
}
