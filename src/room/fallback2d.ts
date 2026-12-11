import { CITIES } from "../places";
import { arcPoints, faceToward, latLonToVector, SLOT_POS, type GlobeArc, type GlobePin, type Part, type RoomScene, type Vec3 } from "./roomData";

/** 2D fallback (no WebGL, the 3D chunk failed, context lost, or the player chose Flat view). Pure strings. */

const esc = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);
const S = 64;
const project = (x: number, y: number, z: number): [number, number] => [200 + x * S + z * 10, 318 - y * S + z * 18];
const f = (n: number) => n.toFixed(1);

function partSvg(part: Part, origin: readonly [number, number, number]): string {
  const [ox, oy, oz] = origin;
  const [cx, cy] = project(ox + part.pos[0], oy + part.pos[1], oz + part.pos[2]);
  const fill = `var(${part.color})`;
  const stroke = 'stroke="var(--gold)" stroke-opacity="0.55" stroke-width="1"';
  const [a = 0.1, b = 0.1] = part.size;
  if (part.shape === "box") return `<rect x="${f(cx - (a * S) / 2)}" y="${f(cy - (b * S) / 2)}" width="${f(a * S)}" height="${f(b * S)}" rx="2" fill="${fill}" ${stroke}/>`;
  if (part.shape === "cyl") return `<rect x="${f(cx - a * S)}" y="${f(cy - (b * S) / 2)}" width="${f(2 * a * S)}" height="${f(Math.max(2, b * S))}" rx="${f(Math.min(a * S, 6))}" fill="${fill}" ${stroke}/>`;
  if (part.shape === "sphere") return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(a * S)}" fill="${fill}" ${stroke}/>`;
  if (part.shape === "cone") return `<path d="M${f(cx - a * S)} ${f(cy + (b * S) / 2)} L${f(cx)} ${f(cy - (b * S) / 2)} L${f(cx + a * S)} ${f(cy + (b * S) / 2)}z" fill="${fill}" ${stroke}/>`;
  return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(a * S)}" fill="none" stroke="${fill}" stroke-width="${f(Math.max(2, b * S))}"/>`;
}

export function roomSvg(scene: RoomScene, sigil: string): string {
  const parts: { z: number; svg: string }[] = [];
  for (const prop of scene.props) {
    const origin = SLOT_POS[prop.slot];
    for (const part of prop.parts) parts.push({ z: origin[2] + part.pos[2], svg: partSvg(part, origin) });
  }
  // Goal planter grows one plant per milestone.
  const planter: [number, number, number] = [1.45, 0, 0.9];
  parts.push({ z: 0.9, svg: partSvg({ shape: "box", size: [0.9, 0.25, 0.35], pos: [0, 0.12, 0], color: "--line" }, planter) });
  for (let i = 0; i < scene.goalPlants; i += 1) {
    parts.push({ z: 0.91, svg: partSvg({ shape: "cone", size: [0.09, 0.25 + i * 0.08], pos: [-0.3 + i * 0.2, 0.35 + i * 0.04, 0], color: "--earth" }, planter) });
  }
  // Table, plus a letter on it on a gossip day.
  const table: [number, number, number] = [0.55, 0, 0.35];
  parts.push({ z: 0.35, svg: partSvg({ shape: "box", size: [0.7, 0.05, 0.5], pos: [0, 0.55, 0], color: "--line" }, table) });
  parts.push({ z: 0.35, svg: partSvg({ shape: "box", size: [0.06, 0.52, 0.06], pos: [0, 0.27, 0], color: "--line" }, table) });
  if (scene.letter) parts.push({ z: 0.36, svg: partSvg({ shape: "box", size: [0.26, 0.05, 0.18], pos: [0.05, 0.6, 0], color: "--ink" }, table) });
  parts.sort((one, two) => one.z - two.z);

  const sky = scene.night ? 'fill="var(--panel)"' : 'fill="var(--water)" fill-opacity="0.45"';
  const [wx, wy] = project(0.15, 2.0, -2);
  const moon = scene.night ? `<circle cx="${f(wx + 26)}" cy="${f(wy + 18)}" r="8" fill="var(--gold)"/>` : `<circle cx="${f(wx + 24)}" cy="${f(wy + 20)}" r="10" fill="var(--ember)" fill-opacity="0.75"/>`;
  const asleep = scene.avatar.pose === "asleep";
  const [ax, ay] = asleep ? project(-0.6, 0.5, 1.05) : project(-0.2, 1.05, 0.6);
  const size = asleep ? 64 : 70;
  const portrait = sigil.replace("<svg ", `<svg x="${f(ax - size / 2)}" y="${f(ay - size / 2)}" width="${size}" height="${size}" `);
  const floorY = project(-0.2, 0, 0.6)[1];
  const present = scene.avatarVisible;
  const bed = asleep ? partSvg({ shape: "box", size: [1.5, 0.3, 0.8], pos: [0, 0.15, 0], color: "--panel" }, [-0.6, 0, 1.05]) : "";
  const body = asleep
    ? ""
    : `<path d="M${f(ax - 30)} ${f(floorY)} L${f(ax - 16)} ${f(ay + 28)} H${f(ax + 16)} L${f(ax + 30)} ${f(floorY)}z" fill="var(${scene.body})" stroke="var(--gold)" stroke-opacity="0.6"/><rect x="${f(ax - 22)}" y="${f(ay + 28)}" width="44" height="9" rx="4" fill="var(${scene.accent})"/>`;
  // Busy pose: a notebook in their hands, matching the 3D held prop.
  const held = present && !asleep && scene.avatar.held === "notebook"
    ? `<g class="held-prop" data-held="notebook"><rect x="${f(ax + 14)}" y="${f(ay + 30)}" width="20" height="26" rx="2" fill="var(--ink)" stroke="var(--gold)" stroke-width="1"/><path d="M${f(ax + 24)} ${f(ay + 31)} V${f(ay + 55)}" stroke="var(--gold)" stroke-opacity="0.7"/></g>`
    : "";
  const figure = present ? `${bed}${body}${portrait}${held}` : "";
  return `<svg class="room-flat" viewBox="0 0 400 400" role="presentation" focusable="false" data-avatar="${present ? "home" : "away"}">
    <rect width="400" height="400" fill="var(--field)"/>
    <path d="M40 30 H380 V318 H40z" fill="var(--panel)" stroke="var(--line)"/>
    <path d="M40 318 H380 L400 400 H0z" fill="var(--line)" fill-opacity="0.55" stroke="var(--line)"/>
    <ellipse cx="${f(project(0, 0, 0.7)[0])}" cy="${f(project(0, 0, 0.7)[1])}" rx="110" ry="22" fill="var(${scene.rug})" fill-opacity="0.35" stroke="var(--gold)" stroke-opacity="0.4"/>
    <rect x="${f(wx - 40)}" y="${f(wy - 34)}" width="96" height="76" rx="4" ${sky} stroke="var(--gold)"/>
    ${moon}
    <path d="M${f(wx + 8)} ${f(wy - 34)} V${f(wy + 42)} M${f(wx - 40)} ${f(wy + 4)} H${f(wx + 56)}" stroke="var(--gold)" stroke-opacity="0.7"/>
    ${parts.map((p) => p.svg).join("")}
    ${figure}
  </svg>`;
}

function visiblePath(points: Vec3[], lat0: number, lon0: number, R: number): string {
  let d = "";
  let pen = false;
  for (const point of points) {
    const v = faceToward(point, lat0, lon0);
    if (v.z < 0) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${f(200 + v.x * R)} ${f(200 - v.y * R)}`;
    pen = true;
  }
  return d;
}

export function globeSvg(pins: readonly GlobePin[], arcs: readonly GlobeArc[], lat0: number, lon0: number): string {
  const R = 170;
  const lines: string[] = [];
  for (let lat = -60; lat <= 60; lat += 30) {
    const ring = Array.from({ length: 73 }, (_, i) => latLonToVector(lat, -180 + i * 5));
    lines.push(visiblePath(ring, lat0, lon0, R));
  }
  for (let lon = -180; lon < 180; lon += 30) {
    const meridian = Array.from({ length: 37 }, (_, i) => latLonToVector(-90 + i * 5, lon));
    lines.push(visiblePath(meridian, lat0, lon0, R));
  }
  const cities = CITIES.map((city) => faceToward(latLonToVector(city.lat, city.lon), lat0, lon0))
    .filter((v) => v.z > 0)
    .map((v) => `<circle cx="${f(200 + v.x * R)}" cy="${f(200 - v.y * R)}" r="1.6" fill="var(--line)"/>`)
    .join("");
  const byId = new Map(pins.map((pin) => [pin.id, pin]));
  const arcSvg = arcs
    .map((arc) => {
      const a = byId.get(arc.from);
      const b = byId.get(arc.to);
      if (!a || !b) return "";
      const d = visiblePath(arcPoints(latLonToVector(a.lat, a.lon), latLonToVector(b.lat, b.lon)), lat0, lon0, R);
      return d ? `<path d="${d}" fill="none" stroke="var(--gold)" stroke-width="2"/>` : "";
    })
    .join("");
  const pinSvg = pins
    .map((pin) => {
      const v = faceToward(pin.position, lat0, lon0);
      if (v.z < 0) return "";
      const x = 200 + v.x * R;
      const y = 200 - v.y * R;
      return `<g class="globe-pin" data-pin="${esc(pin.id)}"><title>${esc(pin.name)} · ${esc(pin.label)}</title><circle cx="${f(x)}" cy="${f(y)}" r="${pin.current ? 8 : 6}" fill="var(${pin.current ? "--ember" : "--gold"})" stroke="var(--field)" stroke-width="2"/><text x="${f(x)}" y="${f(y - 13)}" text-anchor="middle" font-size="13" font-weight="600" fill="var(--ink)">${esc(pin.name)}</text></g>`;
    })
    .join("");
  return `<svg class="globe-flat" viewBox="0 0 400 400" role="presentation" focusable="false">
    <rect width="400" height="400" fill="var(--field)"/>
    <circle cx="200" cy="200" r="${R}" fill="var(--panel)" stroke="var(--gold)" stroke-width="1.5"/>
    <path d="${lines.join("")}" fill="none" stroke="var(--gold)" stroke-opacity="0.35"/>
    ${cities}${arcSvg}${pinSvg}
  </svg>`;
}
