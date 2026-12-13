import { BODIES, wrap360, type BodyName, type NatalChart } from "./chart";
import { PLANET_GLYPH, SIGN_GLYPH, elementOf, signIndex } from "./format";

const ELEMENT_COLOR: Record<ReturnType<typeof elementOf>, string> = {
  fire: "var(--fire)",
  earth: "var(--earth)",
  air: "var(--air)",
  water: "var(--water)",
};

const GLYPH_FONT = '"Noto Sans Symbols", "Segoe UI Symbol", "DejaVu Sans", sans-serif';

/** Ascendant sits on the left. Sign order runs counterclockwise, so midheaven lands at the top. */
function polar(longitude: number, ascendant: number, cx: number, cy: number, radius: number): [number, number] {
  const theta = ((180 + wrap360(longitude - ascendant)) * Math.PI) / 180;
  return [cx + radius * Math.cos(theta), cy - radius * Math.sin(theta)];
}

function ringGap(a: number, b: number): number {
  const delta = Math.abs(wrap360(a) - wrap360(b));
  return Math.min(delta, 360 - delta);
}

export function wheelSvg(chart: NatalChart, size = 640): string {
  const cx = size / 2;
  const cy = size / 2;
  const outer = size / 2 - 8;
  const signInner = outer * 0.78;
  const planetBase = outer * 0.56;
  const hub = outer * 0.22;
  const parts: string[] = [
    `<circle cx="${cx}" cy="${cy}" r="${outer}" fill="none" stroke="var(--gold)"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${signInner}" fill="none" stroke="var(--gold)" stroke-opacity="0.7"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${hub}" fill="none" stroke="var(--line)"/>`,
  ];

  for (let degree = 0; degree < 360; degree += 5) {
    if (degree % 30 === 0) continue;
    const tick = degree % 10 === 0 ? 10 : 5;
    const [x1, y1] = polar(degree, chart.ascendant, cx, cy, outer - tick);
    const [x2, y2] = polar(degree, chart.ascendant, cx, cy, outer);
    parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--gold)" stroke-opacity="0.45"/>`);
  }

  for (let index = 0; index < 12; index += 1) {
    const [x1, y1] = polar(index * 30, chart.ascendant, cx, cy, signInner);
    const [x2, y2] = polar(index * 30, chart.ascendant, cx, cy, outer);
    parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--gold)" stroke-opacity="0.8"/>`);
    const [gx, gy] = polar(index * 30 + 15, chart.ascendant, cx, cy, (outer + signInner) / 2);
    const color = ELEMENT_COLOR[elementOf(index * 30)];
    parts.push(
      `<text x="${gx}" y="${gy}" text-anchor="middle" dominant-baseline="central" font-size="${Math.max(16, outer * 0.075)}" fill="${color}" font-family="${GLYPH_FONT}">${SIGN_GLYPH[index]}</text>`,
    );
  }

  const axes: [number, string, string][] = [
    [chart.ascendant, "AC", "1"],
    [chart.midheaven, "MC", "0.7"],
  ];
  for (const [longitude, label, opacity] of axes) {
    const [x1, y1] = polar(longitude, chart.ascendant, cx, cy, hub);
    const [x2, y2] = polar(longitude, chart.ascendant, cx, cy, signInner);
    const [ox1, oy1] = polar(longitude + 180, chart.ascendant, cx, cy, hub);
    const [ox2, oy2] = polar(longitude + 180, chart.ascendant, cx, cy, signInner);
    parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--ember)" stroke-width="2" stroke-opacity="${opacity}"/>`);
    parts.push(`<line x1="${ox1}" y1="${oy1}" x2="${ox2}" y2="${oy2}" stroke="var(--ember)" stroke-opacity="0.35"/>`);
    const [lx, ly] = polar(longitude - 6, chart.ascendant, cx, cy, signInner - 16);
    parts.push(
      `<text x="${lx}" y="${ly}" text-anchor="middle" dominant-baseline="central" font-size="14" fill="var(--ember)" font-family="Cinzel, Georgia, serif" font-weight="700">${label}</text>`,
    );
  }

  const placed = BODIES.map((body) => ({ body, lon: chart.planets[body].lon, lane: 0 }));
  placed.sort((a, b) => a.lon - b.lon);
  for (let index = 1; index < placed.length; index += 1) {
    const previous = placed[index - 1];
    const current = placed[index];
    if (previous && current && ringGap(current.lon, previous.lon) < 8) {
      current.lane = (previous.lane + 1) % 3;
    }
  }
  const first = placed[0];
  const last = placed[placed.length - 1];
  if (first && last && first !== last && ringGap(first.lon, last.lon) < 8) {
    first.lane = (last.lane + 1) % 3;
  }
  for (const planet of placed) {
    const radius = planetBase - planet.lane * outer * 0.1;
    const [tickX, tickY] = polar(planet.lon, chart.ascendant, cx, cy, signInner);
    const [tickX2, tickY2] = polar(planet.lon, chart.ascendant, cx, cy, signInner - 8);
    const [x, y] = polar(planet.lon, chart.ascendant, cx, cy, radius);
    parts.push(`<line x1="${tickX}" y1="${tickY}" x2="${tickX2}" y2="${tickY2}" stroke="var(--ink)"/>`);
    parts.push(
      `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="${Math.max(18, outer * 0.09)}" fill="var(--ink)" font-family="${GLYPH_FONT}">${PLANET_GLYPH[planet.body]}</text>`,
    );
    if (chart.planets[planet.body].retrograde) {
      parts.push(
        `<text x="${x + outer * 0.055}" y="${y + outer * 0.045}" font-size="12" fill="var(--ember)" font-family="Inter, sans-serif" font-weight="700">R</text>`,
      );
    }
  }

  return `<svg viewBox="0 0 ${size} ${size}" role="presentation" focusable="false">${parts.join("")}</svg>`;
}

export function sigilSvg(chart: NatalChart): string {
  const sunSign = signIndex(chart.planets.Sun.lon);
  const moonSign = signIndex(chart.planets.Moon.lon);
  const risingSign = signIndex(chart.ascendant);
  const glow = ELEMENT_COLOR[elementOf(chart.planets.Sun.lon)];
  const dots = BODIES.map((body: BodyName) => {
    const [x, y] = polar(chart.planets[body].lon, chart.ascendant, 60, 60, 46);
    return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="1.7" fill="var(--gold)"/>`;
  }).join("");
  return `<svg viewBox="0 0 120 120" role="presentation" focusable="false">
    <defs>
      <radialGradient id="sigilGlow" cx="40%" cy="35%">
        <stop offset="0" stop-color="${glow}"/>
        <stop offset="1" stop-color="var(--sigil-edge)"/>
      </radialGradient>
    </defs>
    <circle cx="60" cy="60" r="56" fill="url(#sigilGlow)" stroke="var(--gold)" stroke-width="1.5"/>
    <circle cx="60" cy="60" r="46" fill="none" stroke="var(--gold)" stroke-opacity="0.55" stroke-dasharray="2 4"/>
    ${dots}
    <text x="60" y="68" text-anchor="middle" font-size="34" fill="#f3e7c4" font-family="${GLYPH_FONT}">${SIGN_GLYPH[sunSign]}</text>
    <text x="24" y="28" text-anchor="middle" font-size="15" fill="var(--gold)" font-family="${GLYPH_FONT}">${SIGN_GLYPH[moonSign]}</text>
    <text x="96" y="28" text-anchor="middle" font-size="15" fill="var(--gold)" font-family="${GLYPH_FONT}">${SIGN_GLYPH[risingSign]}</text>
  </svg>`;
}
