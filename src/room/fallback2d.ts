import { CITIES } from "../places";
import { ARM, AVATAR_SCALE, avatarParts, CHARM_AT, partHex, rotateBy, roleHex, type AvatarLook, type AvatarPart, type CharmRef, type V3 } from "./bigThreeAvatar";
import { CRADLE, cutoutPlacement } from "./centrepiece";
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

/* ---------- Big Three avatar, drawn flat ---------- */

const PITCH = 0.3;
const PC = Math.cos(PITCH);
const PS = Math.sin(PITCH);
const n3 = (n: number) => (Math.round(n * 1000) / 1000).toString();

type Pt = readonly [number, number];
/** Avatar space (y up, front +z) to flat avatar units, seen from a little above. Y grows downward. */
const flatPt = (p: V3): Pt => [p[0], -(p[1] * PC - p[2] * PS)];
const depthOf = (p: V3) => p[1] * PS + p[2] * PC;
const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

function hull(points: Pt[]): Pt[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Pt[] = [];
  for (const p of [...pts].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

const poly = (points: Pt[]) => points.map(([x, y]) => `${n3(x)},${n3(y)}`).join(" ");

/** One part as flat SVG: its silhouette (convex hull of its sampled outline) or, for rings, a stroked loop. */
function flatPart(part: AvatarPart, look: AvatarLook): { depth: number; svg: string } {
  const fill = partHex(part, look);
  const turn = (v: V3): V3 => add3(rotateBy(part.quat, v), part.pos);
  const [a = 0.1, b = 0.1, c = 0.1] = part.size;
  const samples: V3[] = [];
  const ring = (radius: number, y: number, count = 10) => {
    for (let i = 0; i < count; i += 1) {
      const t = (i / count) * Math.PI * 2;
      samples.push(turn([Math.cos(t) * radius, y, Math.sin(t) * radius]));
    }
  };
  let svg: string;
  const glow = part.emit > 0 ? ` stroke="${fill}" stroke-opacity="0.6" stroke-width="0.03"` : ' stroke="#0f1326" stroke-opacity="0.35" stroke-width="0.012"';
  if (part.shape === "torus") {
    const loop: Pt[] = [];
    for (let i = 0; i < 28; i += 1) {
      const t = (i / 28) * Math.PI * 2;
      loop.push(flatPt(turn([Math.cos(t) * a, 0, Math.sin(t) * a])));
    }
    svg = `<polygon points="${poly(loop)}" fill="none" stroke="${fill}" stroke-width="${n3(Math.max(0.02, b * 2))}" stroke-linejoin="round"/>`;
  } else {
    if (part.shape === "box") {
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) samples.push(turn([(sx * a) / 2, (sy * b) / 2, (sz * c) / 2]));
    } else if (part.shape === "cyl") {
      ring(a, b / 2);
      ring(c, -b / 2);
    } else if (part.shape === "cone") {
      ring(a, -b / 2);
      samples.push(turn([0, b / 2, 0]));
    } else {
      const [sx, sy, sz] = part.scale;
      for (let i = 0; i < 12; i += 1) {
        const t = (i / 12) * Math.PI * 2;
        samples.push(turn([Math.cos(t) * a * sx, Math.sin(t) * a * sy, 0]), turn([Math.cos(t) * a * sx, 0, Math.sin(t) * a * sz]), turn([0, Math.cos(t) * a * sy, Math.sin(t) * a * sz]));
      }
    }
    svg = `<polygon points="${poly(hull(samples.map(flatPt)))}" fill="${fill}"${glow} stroke-linejoin="round"/>`;
  }
  return { depth: depthOf(part.pos), svg };
}

/** One charm as a small flat icon (the picker buttons and the flat view share the same silhouettes). */
export function charmIconSvg(ref: CharmRef, look: AvatarLook): string {
  const charm = avatarParts({ ...look, charm: ref }).charm;
  const [cx, cy] = flatPt(CHARM_AT);
  const half = 0.36;
  const body = charm.map((part) => flatPart(part, look)).sort((p, q) => p.depth - q.depth).map((p) => p.svg).join("");
  return `<svg class="charm-icon" viewBox="${n3(cx - half)} ${n3(cy - half)} ${n3(half * 2)} ${n3(half * 2)}" focusable="false" aria-hidden="true">${body}</svg>`;
}

export type FlatAvatar = { ground: string; figure: string };

/** The whole companion as SVG fragments in avatar units (feet at 0,0, up is negative y). The caller places and scales them. */
export function avatarFlat(scene: RoomScene, sigil: string): FlatAvatar {
  const look = scene.look;
  const parts = avatarParts(look);
  const layers: { depth: number; svg: string }[] = [];
  for (const part of [...parts.core, ...parts.body, ...parts.crest, ...parts.halo, ...parts.charm]) layers.push(flatPart(part, look));
  // Arms: same swing as the 3D view.
  const posture = scene.avatar.posture;
  const busy = scene.avatar.pose === "busy";
  for (const side of [-1, 1] as const) {
    let origin: V3 = [side * ARM.x, ARM.shoulderY, 0];
    let dir: V3;
    if (posture === "folded") {
      origin = side < 0 ? [-0.2, 0.98, 0.3] : [0.2, 0.9, 0.32];
      const t = (side < 0 ? 1 : -1) * (Math.PI / 2.1);
      dir = [Math.sin(t), -Math.cos(t), 0];
    } else {
      const lift = posture === "bouncy" ? 0.5 : busy ? 0.9 : 0.1;
      const t = side * lift;
      const alpha = busy && side > 0 ? -0.9 : 0;
      dir = [Math.sin(t), -Math.cos(t) * Math.cos(alpha), -Math.cos(t) * Math.sin(alpha)];
    }
    const hand = add3(origin, [dir[0] * ARM.length, dir[1] * ARM.length, dir[2] * ARM.length]);
    const [x1, y1] = flatPt(origin);
    const [x2, y2] = flatPt(hand);
    layers.push({
      depth: depthOf(hand) + 0.01,
      svg: `<line x1="${n3(x1)}" y1="${n3(y1)}" x2="${n3(x2)}" y2="${n3(y2)}" stroke="${roleHex("sun", look)}" stroke-width="${n3(ARM.radius * 2)}" stroke-linecap="round"/><circle cx="${n3(x2)}" cy="${n3(y2)}" r="${n3(ARM.radius * 1.2)}" fill="${roleHex("moon", look)}"/>`,
    });
  }
  // Their own chart sigil as a small emblem on the chest.
  const [ex, ey] = flatPt([0, 0.88, 0.3]);
  layers.push({ depth: 0.9, svg: sigil.replace("<svg ", `<svg x="${n3(ex - 0.1)}" y="${n3(ey - 0.1)}" width="0.2" height="0.2" `) });
  // Busy pose: a notebook in their hands, matching the 3D held prop.
  if (scene.avatar.held === "notebook") {
    const [nx, ny] = flatPt([0.02, 0.74, 0.4]);
    layers.push({
      depth: 1,
      svg: `<g class="held-prop" data-held="notebook"><rect x="${n3(nx - 0.15)}" y="${n3(ny - 0.1)}" width="0.3" height="0.24" rx="0.02" fill="var(--ink)" stroke="var(--gold)" stroke-width="0.015"/><path d="M${n3(nx)} ${n3(ny - 0.09)} V${n3(ny + 0.13)}" stroke="var(--gold)" stroke-opacity="0.7" stroke-width="0.012"/></g>`,
    });
  }
  layers.sort((p, q) => p.depth - q.depth);
  const ground = parts.ground.map((part) => flatPart(part, look)).sort((p, q) => p.depth - q.depth).map((p) => p.svg).join("");
  return { ground, figure: layers.map((p) => p.svg).join("") };
}

export function roomSvg(scene: RoomScene, sigil: string, closeUp = false): string {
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
  const present = scene.avatarVisible;
  const bed = asleep ? partSvg({ shape: "box", size: [1.5, 0.3, 0.8], pos: [0, 0.15, 0], color: "--panel" }, [-0.6, 0, 1.05]) : "";
  let figure = "";
  if (present) {
    const flat = avatarFlat(scene, sigil);
    const U = S * AVATAR_SCALE;
    if (asleep) {
      // Lying on the bed, with the ground ring around the bed.
      const [bx, by] = project(-0.6, 0.15, 1.05);
      const ring = `<g class="avatar-aura" transform="translate(${f(bx)} ${f(by + 8)}) scale(${f(U * 1.6)} ${f(U * 1.6 * 0.55)})">${flat.ground}</g>`;
      figure = `${ring}${bed}<g class="avatar-figure" transform="translate(${f(bx + 62)} ${f(by - 6)}) rotate(-90) scale(${f(U * 0.85)})">${flat.figure}</g>`;
    } else {
      const [fx, fy] = project(-0.2, 0, 0.6);
      figure = `<g class="avatar-aura" transform="translate(${f(fx)} ${f(fy)}) scale(${f(U)})">${flat.ground}</g><g class="avatar-figure" transform="translate(${f(fx)} ${f(fy)}) scale(${f(U)})">${flat.figure}</g>`;
    }
  }
  // Close-up while the Colours picker is open: the same drawing, framed closer on the avatar (CSS transitions the viewBox-like transform).
  const zoom = closeUp && present;
  const [ax, ay] = asleep ? project(-0.6, 0.15, 1.05) : project(-0.2, 0, 0.6);
  const k = 1.7;
  const tx = 200 - ax * k;
  const ty = 200 - (ay - (asleep ? 10 : 50)) * k;
  const camera = zoom ? `translate(${f(tx)} ${f(ty)}) scale(${k})` : "translate(0 0) scale(1)";
  return `<svg class="room-flat" viewBox="0 0 400 400" data-closeup="${zoom ? "true" : "false"}" role="presentation" focusable="false" data-avatar="${present ? "home" : "away"}">
    <rect width="400" height="400" fill="var(--field)"/>
    <g class="flat-camera" transform="${camera}">
    <path d="M40 30 H380 V318 H40z" fill="var(--panel)" stroke="var(--line)"/>
    <path d="M40 318 H380 L400 400 H0z" fill="var(--line)" fill-opacity="0.55" stroke="var(--line)"/>
    <ellipse cx="${f(project(0, 0, 0.7)[0])}" cy="${f(project(0, 0, 0.7)[1])}" rx="110" ry="22" fill="var(${scene.rug})" fill-opacity="0.35" stroke="var(--gold)" stroke-opacity="0.4"/>
    <rect x="${f(wx - 40)}" y="${f(wy - 34)}" width="96" height="76" rx="4" ${sky} stroke="var(--gold)"/>
    ${moon}
    <path d="M${f(wx + 8)} ${f(wy - 34)} V${f(wy + 42)} M${f(wx - 40)} ${f(wy + 4)} H${f(wx + 56)}" stroke="var(--gold)" stroke-opacity="0.7"/>
    ${parts.map((p) => p.svg).join("")}
    ${figure}
    </g>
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

export function globeSvg(pins: readonly GlobePin[], arcs: readonly GlobeArc[], lat0: number, lon0: number, centrepiece?: { cutout: string }): string {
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
  // Phase 4C: with the centrepiece the view box widens to hold the crescent, which scales the whole drawing down. Pins and labels are drawn
  // bigger by the same factor, so on screen they are never smaller than before, and each pin gets an invisible hit circle of about 32 px.
  // Without it (k = 1) they are exactly as they were, plus the hit circle.
  const frame = CRADLE.frame;
  const vbW = centrepiece ? frame.halfWidth * 2 * R : 400;
  const vbH = centrepiece ? (frame.top - frame.bottom) * R : 400;
  const k = Math.max(vbW, vbH) / 400;
  const pinSvg = pins
    .map((pin) => {
      const v = faceToward(pin.position, lat0, lon0);
      if (v.z < 0) return "";
      const x = 200 + v.x * R;
      const y = 200 - v.y * R;
      return `<g class="globe-pin" data-pin="${esc(pin.id)}"><title>${esc(pin.name)} · ${esc(pin.label)}</title><circle class="globe-pin-hit" cx="${f(x)}" cy="${f(y)}" r="${f(16 * k)}" fill="var(--field)" fill-opacity="0" pointer-events="all"/><circle cx="${f(x)}" cy="${f(y)}" r="${f((pin.current ? 8 : 6) * k)}" fill="var(${pin.friend ? "--friend-pin" : pin.current ? "--ember" : "--gold"})" stroke="var(--field)" stroke-width="${f(2 * k)}"/><text x="${f(x)}" y="${f(y - 13 * k)}" text-anchor="middle" font-size="${f(13 * k)}" font-weight="600" fill="var(--ink)">${esc(pin.name)}</text></g>`;
    })
    .join("");
  // Phase 4C: the 2.5D cutout of the crescent sits behind the globe, drawn with the same placement as the 3D sculpture.
  // It is decoration only (aria-hidden). It is cropped at the bottom of the view and fades out just above, like the 3D one.
  let view = "0 0 400 400";
  let backdrop = `<rect width="400" height="400" fill="var(--field)"/>`;
  let defs = "";
  if (centrepiece) {
    const place = cutoutPlacement();
    const x0 = 200 - frame.halfWidth * R;
    const y0 = 200 - frame.top * R;
    view = `${f(x0)} ${f(y0)} ${f(vbW)} ${f(vbH)}`;
    defs = `<defs><clipPath id="globe-cutout-clip"><rect x="${f(x0)}" y="${f(y0)}" width="${f(vbW)}" height="${f(vbH)}"/></clipPath><linearGradient id="globe-cutout-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--field)" stop-opacity="0"/><stop offset="1" stop-color="var(--field)" stop-opacity="1"/></linearGradient></defs>`;
    const fadeH = frame.fade * R;
    backdrop = `<rect x="${f(x0)}" y="${f(y0)}" width="${f(vbW)}" height="${f(vbH)}" fill="var(--field)"/><g clip-path="url(#globe-cutout-clip)"><image class="globe-cutout" href="${esc(centrepiece.cutout)}" aria-hidden="true" x="${f(200 + place.left * R)}" y="${f(200 - place.top * R)}" width="${f(place.width * R)}" height="${f(place.height * R)}" preserveAspectRatio="none"/><rect class="globe-cutout-fade" aria-hidden="true" x="${f(x0)}" y="${f(y0 + vbH - fadeH)}" width="${f(vbW)}" height="${f(fadeH)}" fill="url(#globe-cutout-fade)"/></g>`;
  }
  return `<svg class="globe-flat" viewBox="${view}" role="presentation" focusable="false">
    ${defs}${backdrop}
    <circle cx="200" cy="200" r="${R}" fill="var(--globe-fill, var(--panel))" stroke="var(--gold)" stroke-width="1.5"/>
    <path d="${lines.join("")}" fill="none" stroke="var(--gold)" stroke-opacity="0.35"/>
    ${cities}${arcSvg}${pinSvg}
  </svg>`;
}
