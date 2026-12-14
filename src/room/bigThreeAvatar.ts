import { ELEMENTS, type ElementName } from "../format";
import type { AvatarShades, BodyMode, HeadMode } from "./avatarStore";
import { bodySignOf, headSignOf, type SignSource } from "./signSources";
export type { BodyMode, HeadMode };

/**
 * Big Three avatar (Kimi's locked "A+B Hybrid", Celestial Jewel palette). Pure data, no DOM, no three.js.
 *  - Moon sign -> head crest and scarf (Moon element colour)
 *  - Sun sign  -> body and cloak (Sun element colour)
 *  - Rising    -> aura (shoulder halo arc and glowing ground ring) and a charm hovering beside the right hand
 * 12 x 12 x 12 = 1,728 companions. Both the 3D scene (scene3d.ts) and the flat view (fallback2d.ts)
 * draw from the same part lists, so the two views cannot drift apart.
 *
 * The part lists are a port of Kojima's render_ab_hybrid.py. That script is Blender (Z up, front is -Y), so
 * every part is written in those coordinates and converted once to the app's (Y up, front is +Z).
 * Avatar units: feet at y 0, head top about 1.7. The scenes scale the whole figure by AVATAR_SCALE.
 */

export type AvatarRole = "sun" | "moon" | "rising" | "gold" | "goldLight" | "ink" | "line" | "eye" | "nose" | "water";
export type AvatarShape = "box" | "cyl" | "sphere" | "cone" | "torus" | "ico";
export type V3 = readonly [number, number, number];
export type Quat = readonly [number, number, number, number];

/**
 * size (three.js axes): box [w,h,d]; cyl [topRadius,height,bottomRadius]; cone [radius,height];
 * torus [ringRadius,tubeRadius]; sphere and ico [radius] stretched by scale.
 * Cylinders, cones and tori stand along the part's own Y axis (the 3D builder turns three's torus, which lies
 * in XY, to match).
 */
export type AvatarPart = { shape: AvatarShape; size: readonly number[]; scale: V3; pos: V3; quat: Quat; role: AvatarRole; emit: number; seg: number; /** 0..1: mix toward ink, for soft muzzles and ears. */ light: number };

export type AvatarLook = {
  sun: number;
  moon: number;
  rising: number;
  shades: AvatarShades;
  /** Which of the 36 charms they wear. Missing means their Rising sign's own charm (variant 0). */
  charm?: CharmRef;
  /** Moon head: the abstract celestial crest (default) or the literal zodiac animal head. */
  headMode?: HeadMode;
  /** Sun body: the sign's outfit (default) or a clean Element Colour cloak. */
  bodyMode?: BodyMode;
  /** Which of Sun, Moon or Rising dresses the head (default Moon) and the body (default Sun). */
  headSource?: SignSource;
  bodySource?: SignSource;
  /** False when the birth time is not known, so Rising is not on offer. Missing means known. */
  risingKnown?: boolean;
};

export type AvatarParts = {
  /** Legs, shoes, torso, scarf, head, eyes. */
  core: AvatarPart[];
  /** Sun sign cloak or tunic. */
  body: AvatarPart[];
  /** Moon sign head crest. */
  crest: AvatarPart[];
  /** Rising: floating arc behind the shoulders. */
  halo: AvatarPart[];
  /** Rising: ring on the floor around the feet. */
  ground: AvatarPart[];
  /** Rising: the signature charm beside the right hand. */
  charm: AvatarPart[];
};

export const AVATAR_SCALE = 0.8;

/* ---------- Colours ---------- */

export type Shade = { id: string; name: string; hex: string };

/** Three shades per element. Index 0 is the default. Celestial Jewel is an avatar-only palette, on purpose beyond style.css. */
export const ELEMENT_SHADES: Readonly<Record<ElementName, readonly [Shade, Shade, Shade]>> = {
  fire: [
    { id: "coral", name: "Coral", hex: "#e86a58" },
    { id: "pink", name: "Pink", hex: "#f26ca7" },
    { id: "peach", name: "Peach", hex: "#f59b8e" },
  ],
  earth: [
    { id: "jade", name: "Jade", hex: "#3db88c" },
    { id: "green", name: "Green", hex: "#3dd18a" },
    { id: "mint", name: "Mint", hex: "#7dd8b8" },
  ],
  air: [
    { id: "periwinkle", name: "Periwinkle", hex: "#9fa8ff" },
    { id: "purple", name: "Purple", hex: "#a978ff" },
    { id: "lilac", name: "Lilac", hex: "#c9b8ff" },
  ],
  water: [
    { id: "aqua", name: "Aqua", hex: "#38b6e6" },
    { id: "blue", name: "Blue", hex: "#3fa7f5" },
    { id: "sky", name: "Sky", hex: "#7fd4f5" },
  ],
};

export const AVATAR_FIXED = { gold: "#f2cb72", goldLight: "#f7df9c", ink: "#f4f6ff", line: "#2b3158", eye: "#0f1326", midnight: "#0f1326", nose: "#e86a58" } as const;

export const SIGN_ELEMENT: readonly ElementName[] = Array.from({ length: 12 }, (_, sign) => ELEMENTS[sign % 4] as ElementName);

export function elementOfSign(sign: number): ElementName {
  return SIGN_ELEMENT[((Math.floor(sign) % 12) + 12) % 12] ?? "fire";
}

export function shadeHex(element: ElementName, shades: AvatarShades): string {
  return (ELEMENT_SHADES[element][shades[element]] ?? ELEMENT_SHADES[element][0]).hex;
}

export function roleHex(role: AvatarRole, look: AvatarLook): string {
  switch (role) {
    case "sun": return shadeHex(elementOfSign(look.sun), look.shades);
    case "moon": return shadeHex(elementOfSign(look.moon), look.shades);
    case "rising": return shadeHex(elementOfSign(look.rising), look.shades);
    case "water": return shadeHex("water", look.shades);
    default: return AVATAR_FIXED[role];
  }
}

/** The colour of one part: its role colour, lightened toward ink when the part asks for it. */
export function partHex(part: Pick<AvatarPart, "role" | "light">, look: AvatarLook): string {
  const base = roleHex(part.role, look);
  if (!part.light) return base;
  const ink = AVATAR_FIXED.ink;
  const mix = (i: number) => Math.round(parseInt(base.slice(i, i + 2), 16) * (1 - part.light) + parseInt(ink.slice(i, i + 2), 16) * part.light);
  return "#" + [1, 3, 5].map((i) => mix(i).toString(16).padStart(2, "0")).join("");
}

const signOf = (n: number) => ((Math.floor(n) % 12) + 12) % 12;

/* ---------- Blender -> three.js conversion ---------- */

type M3 = readonly number[]; // row-major 3x3
const mul = (a: M3, b: M3): number[] => {
  const out: number[] = [];
  for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) out.push(a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[3 + c]! + a[r * 3 + 2]! * b[6 + c]!);
  return out;
};
const rotX = (a: number): number[] => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];
const rotY = (a: number): number[] => [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
const rotZ = (a: number): number[] => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];
/** Blender (x, y, z) -> three.js (x, z, -y). A proper rotation, so handedness is kept. */
const C: M3 = [1, 0, 0, 0, 0, 1, 0, -1, 0];
const CT: M3 = [1, 0, 0, 0, 0, -1, 0, 1, 0];
const IDENTITY: Quat = [0, 0, 0, 1];
const deg = (n: number) => (n * Math.PI) / 180;

function quatOf(m: M3): Quat {
  const [m00, m01, m02, m10, m11, m12, m20, m21, m22] = m as [number, number, number, number, number, number, number, number, number];
  const trace = m00 + m11 + m22;
  let x: number, y: number, z: number, w: number;
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    w = 0.25 * s; x = (m21 - m12) / s; y = (m02 - m20) / s; z = (m10 - m01) / s;
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    w = (m21 - m12) / s; x = 0.25 * s; y = (m01 + m10) / s; z = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    w = (m02 - m20) / s; x = (m01 + m10) / s; y = 0.25 * s; z = (m12 + m21) / s;
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = 0.25 * s;
  }
  const n = Math.hypot(x, y, z, w) || 1;
  return [round(x / n), round(y / n), round(z / n), round(w / n)];
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;

/** Rotate a vector by a quaternion. Used by the flat view. */
export function rotateBy(q: Quat, v: V3): V3 {
  const [x, y, z, w] = q;
  const [vx, vy, vz] = v;
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)];
}

type Frame = { at: V3; k: number };
type PartOpts = { rot?: number[]; emit?: number; seg?: number; light?: number };
type Sink = { out: AvatarPart[]; P: (shape: AvatarShape | "ico", size: number[], pos: number[], role: AvatarRole, opts?: PartOpts, frame?: Frame) => void };

function sink(): Sink {
  const out: AvatarPart[] = [];
  const P: Sink["P"] = (shape, size, pos, role, opts = {}, frame) => {
    const k = frame?.k ?? 1;
    const at = frame?.at ?? [0, 0, 0];
    const [px = 0, py = 0, pz = 0] = pos;
    const b: V3 = [at[0] + px * k, at[1] + py * k, at[2] + pz * k];
    const [rx = 0, ry = 0, rz = 0] = opts.rot ?? [];
    // Blender Euler XYZ: Rz * Ry * Rx.
    let rot: M3 = mul(rotZ(rz), mul(rotY(ry), rotX(rx)));
    rot = mul(C, mul(rot, CT));
    const s = size.map((n) => n * k);
    let dims: number[];
    let scale: V3 = [1, 1, 1];
    if (shape === "box") dims = [s[0]!, s[2]!, s[1]!];
    else if (shape === "cyl") dims = [s[0]!, s[1]!, s[2] ?? s[0]!];
    else if (shape === "sphere" || shape === "ico") {
      dims = [s[0]!];
      if (s.length > 1) scale = [size[1]!, size[3]!, size[2]!];
    } else if (shape === "cone") dims = [s[0]!, s[1]!];
    else dims = [s[0]!, s[1]!];
    const identity = rot.every((v, i) => Math.abs(v - (i % 4 === 0 ? 1 : 0)) < 1e-9);
    out.push({
      shape, size: dims.map(round), scale, pos: [round(b[0]), round(b[2]), round(-b[1])],
      quat: identity ? IDENTITY : quatOf(rot), role, emit: opts.emit ?? 0, light: opts.light ?? 0, seg: opts.seg ?? (shape === "cyl" ? 8 : shape === "cone" ? 6 : shape === "torus" ? 20 : 10),
    });
  };
  return { out, P };
}

/* ---------- Shared proportions (Blender units, from render_ab_hybrid.py) ---------- */

const S = {
  headZ: 1.44, headR: 0.26, neck: 1.15, torsoTop: 1.15, torsoBot: 0.56, sh: 0.215, hip: 0.27,
  armR: 0.06, armLen: 0.46, armX: 0.24, legR: 0.072, legX: 0.1, hand: [0.4, -0.04, 0.64] as const, headSeg: 24, bodySeg: 24,
};

/** Shoulder pivot and size of the arms, in avatar units (three.js axes). The scenes pose the arms themselves. */
export const ARM = { x: S.armX + 0.01, shoulderY: S.torsoTop - 0.06, length: S.armLen, radius: S.armR };

function corePart(): AvatarPart[] {
  const { out, P } = sink();
  const s = S;
  for (const sx of [-1, 1]) {
    P("cyl", [s.legR, s.torsoBot + 0.04], [sx * s.legX, 0, (s.torsoBot + 0.04) / 2], "sun", { seg: s.bodySeg });
    P("box", [s.legR * 2.2, s.legR * 3.0, 0.06], [sx * s.legX, -0.03, 0.03], "line");
  }
  const h = s.torsoTop - s.torsoBot;
  P("cyl", [s.sh, h, s.hip], [0, 0, s.torsoBot + h / 2], "sun", { seg: s.bodySeg });
  P("torus", [s.sh * 0.95, 0.048], [0, 0, s.neck - 0.02], "moon");
  P("sphere", [s.headR, 1, 0.98, 1.02], [0, 0, s.headZ], "sun", { seg: s.headSeg });
  for (const sx of [-1, 1]) {
    const hr = s.headR;
    const ex = sx * hr * 0.4;
    const ez = s.headZ + hr * 0.02;
    const ey = -Math.sqrt(Math.max(hr * hr - ex * ex - (ez - s.headZ) ** 2, 0.001));
    P("sphere", [0.042, 1, 0.6, 1.15], [ex, ey - 0.004, ez], "eye");
    P("sphere", [0.013], [ex - 0.013, ey - 0.026, ez + 0.016], "ink", { emit: 0.8 });
  }
  return out;
}

/* ---------- Moon -> head crest ---------- */

function moonCrest(sign: number): AvatarPart[] {
  const { out, P } = sink();
  const hz = S.headZ;
  const hr = S.headR;
  const top = hz + hr;
  const k = 1.35;
  const c: AvatarRole = "moon";
  switch (sign) {
    case 0: // Aries: ram horns curling out and back
      for (const sx of [-1, 1]) {
        P("torus", [0.11 * k, 0.035 * k], [sx * (hr + 0.05), 0.02, hz + 0.04], c, { rot: [deg(90), 0, 0], seg: 14 });
        P("cone", [0.03 * k, 0.12 * k], [sx * (hr + 0.15), 0.02, hz - 0.06], c, { rot: [0, sx * deg(160), 0] });
      }
      break;
    case 1: // Taurus: wide upward bull horns
      for (const sx of [-1, 1]) {
        P("cone", [0.045 * k, 0.26 * k], [sx * (hr + 0.06), 0, top - 0.04], c, { rot: [0, sx * deg(50), 0], seg: 8 });
        P("cone", [0.03 * k, 0.12 * k], [sx * (hr + 0.17), 0, top + 0.08], c, { rot: [0, sx * deg(15), 0], seg: 8 });
      }
      break;
    case 2: // Gemini: twin orbs on stalks
      for (const sx of [-1, 1]) {
        P("cyl", [0.015, 0.14 * k], [sx * hr * 0.55, 0, top + 0.05], c, { rot: [0, sx * deg(20), 0] });
        P("sphere", [0.075 * k], [sx * (hr * 0.55 + 0.03), 0, top + 0.15 * k], c);
      }
      break;
    case 3: // Cancer: crab claws
      for (const sx of [-1, 1]) P("torus", [0.09 * k, 0.028 * k], [sx * (hr + 0.02), 0, hz + hr * 0.55], c, { rot: [deg(90), 0, sx * deg(30)], seg: 14 });
      break;
    case 4: { // Leo: sunburst mane
      const n = 9;
      for (let i = 0; i < n; i += 1) {
        const a = deg(-80 + (i * 160) / (n - 1));
        const rr = hr + 0.09 * k;
        P("cone", [0.045 * k, 0.16 * k], [Math.sin(a) * rr, 0.06, hz + Math.cos(a) * rr], c, { rot: [0, a, 0], seg: 8 });
      }
      P("torus", [hr + 0.03, 0.035], [0, 0.06, hz], c, { rot: [deg(90), 0, 0] });
      break;
    }
    case 5: // Virgo: wheat crown
      P("torus", [hr * 0.95, 0.018], [0, 0, top - 0.05], c);
      for (const sx of [-1, 0, 1]) P("sphere", [0.035 * k, 1, 0.5, 2.2], [sx * 0.08, 0, top + 0.06 + (sx === 0 ? 0.04 : 0)], c, { rot: [0, sx * deg(30), 0], seg: 8 });
      break;
    case 6: // Libra: balance beam with two pans
      P("box", [0.46 * k, 0.025, 0.025], [0, 0, top + 0.1], c);
      P("cone", [0.03, 0.1], [0, 0, top + 0.03], c);
      for (const sx of [-1, 1]) {
        P("cyl", [0.06 * k, 0.02], [sx * 0.2 * k, 0, top + 0.02], c, { seg: 10 });
        P("cyl", [0.008, 0.08], [sx * 0.2 * k, 0, top + 0.06], "gold");
      }
      break;
    case 7: { // Scorpio: stinger tail curling over the head
      const pts: [number, number][] = [[hr + 0.05, hz - 0.05], [hr + 0.11, hz + 0.1], [hr + 0.06, hz + hr + 0.1], [-0.04, top + 0.14 * k]];
      pts.forEach(([x, z], i) => P("sphere", [(0.045 - i * 0.005) * k], [x, 0.02, z], c));
      P("cone", [0.035 * k, 0.13 * k], [-0.11, 0.02, top + 0.08], c, { rot: [0, deg(215), 0] });
      break;
    }
    case 8: { // Sagittarius: arrow crest pointing up-right
      P("cyl", [0.018, 0.36 * k], [0.02, 0, top + 0.1], c, { rot: [0, deg(35), 0] });
      P("cone", [0.055 * k, 0.13 * k], [0.02 + Math.sin(deg(35)) * 0.22 * k, 0, top + 0.1 + Math.cos(deg(35)) * 0.22 * k], c, { rot: [0, deg(35), 0], seg: 8 });
      for (const i of [-1, 1]) P("box", [0.02, 0.02, 0.1 * k], [0.02 - Math.sin(deg(35)) * 0.14 * k, 0, top + 0.1 - Math.cos(deg(35)) * 0.14 * k], c, { rot: [0, deg(35) + i * deg(45), 0] });
      break;
    }
    case 9: // Capricorn: tall ridged goat horns swept back
      for (const sx of [-1, 1]) {
        P("cone", [0.04 * k, 0.3 * k], [sx * hr * 0.6, 0.03, top + 0.1], c, { rot: [deg(-25), sx * deg(18), 0], seg: 8 });
        P("torus", [0.045 * k, 0.012], [sx * hr * 0.6, 0.02, top + 0.04], "gold", { rot: [deg(-25), 0, 0], seg: 8 });
      }
      break;
    case 10: // Aquarius: twin zigzag waves
      [0.05, 0.15].forEach((dz) => {
        for (let i = 0; i < 4; i += 1) {
          const x = -0.15 + i * 0.1;
          P("box", [0.11 * k, 0.025, 0.025], [x * k, 0, top + dz * k + (i % 2 === 0 ? 0.03 : -0.03)], c, { rot: [0, i % 2 === 0 ? deg(35) : deg(-35), 0] });
        }
      });
      break;
    default: // Pisces: two fish fins tied by a band
      for (const sx of [-1, 1]) P("cone", [0.07 * k, 0.22 * k], [sx * (hr * 0.7), 0, top + 0.05], c, { rot: [0, sx * deg(130), 0], seg: 8 });
      P("torus", [0.05 * k, 0.012], [0, 0, top - 0.02], "gold", { rot: [deg(90), 0, 0], seg: 10 });
  }
  return out;
}

/* ---------- Sun -> body ---------- */

function sunBody(sign: number): AvatarPart[] {
  const { out, P } = sink();
  const { sh, hip, torsoBot: tb, torsoTop: tt } = S;
  const c: AvatarRole = "sun";
  const trim: AvatarRole = "moon";
  const mid = (tb + tt) / 2;
  switch (sign) {
    case 0: // Aries: armoured tunic, big angled pauldrons, structured belt, gold chevron (Kojima's updated outfit)
      P("cyl", [sh + 0.01, tt - tb + 0.02, hip + 0.06], [0, 0, mid - 0.01], c, { seg: 12 });
      P("torus", [hip + 0.05, 0.02], [0, 0, tb + 0.01], "gold");
      for (const sx of [-1, 1]) {
        P("sphere", [0.16, 1.15, 1.0, 0.55], [sx * (sh + 0.12), 0, tt], trim, { rot: [0, sx * deg(38), 0] });
        P("torus", [0.13, 0.014], [sx * (sh + 0.12), 0, tt - 0.03], "gold", { rot: [0, sx * deg(38), 0] });
        P("cone", [0.06, 0.17], [sx * (sh + 0.25), 0, tt + 0.1], "gold", { rot: [0, sx * deg(60), 0] });
        P("box", [0.18, 0.05, 0.04], [sx * 0.07, -(sh + 0.03), tt - 0.17], "gold", { rot: [0, sx * deg(-35), 0] });
      }
      P("cyl", [hip + 0.035, 0.07, hip + 0.035], [0, 0, tb + 0.2], trim, { seg: 12 });
      P("box", [0.12, 0.05, 0.1], [0, -(hip + 0.045), tb + 0.2], "gold");
      P("box", [0.05, 0.055, 0.04], [0, -(hip + 0.05), tb + 0.2], trim);
      break;
    case 1: // Taurus: broad heavy coat, wide shoulders
      P("cyl", [sh + 0.07, tt - tb + 0.02, hip + 0.1], [0, 0, mid], c, { seg: 12 });
      P("box", [hip * 1.2, 0.02, 0.01], [0, -(hip + 0.08), mid], trim);
      for (const sx of [-1, 1]) P("box", [0.14, 0.2, 0.06], [sx * (sh + 0.08), 0, tt - 0.03], trim);
      break;
    case 2: // Gemini: split tunic, twin panels, short capelet
      for (const sx of [-1, 1]) P("box", [hip * 0.95, 0.04, tt - tb - 0.1], [sx * hip * 0.5, -hip * 0.85, mid], sx < 0 ? c : trim);
      P("cyl", [sh + 0.02, 0.12, sh + 0.12], [0, 0, tt - 0.08], trim, { seg: 12 });
      break;
    case 3: // Cancer: rounded shell cloak
      P("sphere", [hip + 0.1, 1, 0.85, ((tt - tb) / (hip + 0.1)) * 0.55], [0, 0.05, mid], c, { seg: 12 });
      P("torus", [hip + 0.08, 0.025], [0, 0.05, tb + 0.08], trim);
      break;
    case 4: // Leo: regal cape, high collar, clasp
      P("cyl", [sh + 0.02, tt - tb - 0.15, hip + 0.16], [0, 0.1, mid - 0.08], c, { seg: 12 });
      P("torus", [sh + 0.05, 0.05], [0, 0, tt - 0.02], trim);
      P("box", [0.12, 0.03, 0.03], [0, -hip * 0.95, tt - 0.16], "gold");
      break;
    case 5: // Virgo: neat fitted robe, belted
      P("cyl", [sh - 0.01, tt - 0.12, hip + 0.06], [0, 0, (0.12 + tt) / 2], c, { seg: 12 });
      P("torus", [hip * 0.95, 0.022], [0, 0, tb + 0.25], trim);
      break;
    case 6: // Libra: symmetrical draped robe, wide sleeves, sash
      P("cyl", [sh, tt - 0.1, hip + 0.14], [0, 0, (0.1 + tt) / 2], c, { seg: 12 });
      for (const sx of [-1, 1]) P("cone", [0.1, 0.22], [sx * (S.armX + 0.04), 0, tt - 0.2], trim, { rot: [deg(180), sx * 0.1, 0], seg: 12 });
      P("box", [0.04, 0.03, tt - tb], [0, -hip, mid], trim);
      break;
    case 7: { // Scorpio: sweeping cloak, tall flared collar fins, curled tail, gold clasp and front slit (Kojima's updated outfit)
      P("cyl", [sh - 0.005, tt - 0.04, hip + 0.24], [0, 0, (0.04 + tt) / 2], c, { seg: 14 });
      P("torus", [hip + 0.24, 0.018], [0, 0, 0.05], trim, { seg: 24 });
      for (const sx of [-1, 1]) {
        P("sphere", [0.05, 0.75, 0.9, 4.6], [sx * (sh + 0.1), 0.06, tt + 0.2], c, { rot: [deg(-6), sx * deg(32), 0] });
        P("sphere", [0.028, 0.6, 0.8, 3.8], [sx * (sh + 0.13), 0.03, tt + 0.2], trim, { rot: [deg(-6), sx * deg(32), 0] });
      }
      P("cone", [0.075, 0.24], [-0.4, 0.16, 0.3], c, { rot: [0, deg(-150), 0] });
      P("sphere", [0.065], [-0.33, 0.18, 0.14], c);
      P("sphere", [0.055], [-0.43, 0.16, 0.4], c);
      P("cone", [0.04, 0.13], [-0.36, 0.14, 0.5], "gold", { rot: [0, deg(25), 0] });
      P("sphere", [0.055, 1, 0.6, 1], [0, -(sh + 0.035), tt - 0.06], "gold", { emit: 0.35 });
      // The slit follows the slant of the cloak so it sits on its surface.
      const slant = Math.atan((hip + 0.24 - sh) / (tt - 0.04));
      const slitZ = (tt - 0.1) / 2 + 0.02;
      const surface = hip + 0.24 - (hip + 0.24 - sh) * ((slitZ - 0.04) / (tt - 0.04));
      for (const sx of [-1, 1]) P("box", [0.018, 0.02, tt - 0.2], [sx * 0.045, -(surface + 0.012), slitZ], "gold", { rot: [-slant, 0, 0] });
      P("box", [0.06, 0.02, tt - 0.2], [0, -(surface + 0.014), slitZ], "eye", { rot: [-slant, 0, 0] });
      break;
    }
    case 8: // Sagittarius: travel cloak, diagonal sash, quiver
      P("cyl", [sh + 0.01, tt - tb + 0.1, hip + 0.1], [0, 0.03, mid - 0.05], c, { seg: 12 });
      P("box", [0.05, 0.03, (tt - tb) * 1.1], [0, -hip * 0.9, mid], trim, { rot: [0, deg(30), 0] });
      P("cyl", [0.035, 0.34], [0.02, 0.2, mid + 0.05], "gold", { rot: [0, deg(35), 0] });
      break;
    case 9: // Capricorn: structured long coat, stepped shoulders, button line
      P("cyl", [sh + 0.02, tt - 0.08, hip + 0.08], [0, 0, (0.08 + tt) / 2], c, { seg: 10 });
      for (const sx of [-1, 1]) {
        P("box", [0.12, 0.24, 0.05], [sx * (sh + 0.05), 0, tt - 0.02], c);
        P("box", [0.03, 0.03, tt - 0.3], [sx * 0.06, -(hip + 0.02) * 0.8, (tt + 0.1) / 2], "gold");
      }
      break;
    case 10: // Aquarius: layered tunic, two wave hem bands
      P("cyl", [sh, tt - 0.25, hip + 0.12], [0, 0, (0.25 + tt) / 2], c, { seg: 12 });
      [0.2, 0.32].forEach((z, i) => P("torus", [hip + 0.1 - i * 0.01, 0.022], [0, 0, z], i === 0 ? trim : "gold"));
      break;
    default: // Pisces: soft draped robe, flowing hem, fins at the hips
      P("cone", [hip + 0.22, tt - 0.1], [0, 0, (0.1 + tt) / 2], c, { rot: [deg(180), 0, 0], seg: 14 });
      for (const sx of [-1, 1]) P("cone", [0.07, 0.18], [sx * (hip + 0.12), 0, tb - 0.02], trim, { rot: [0, sx * deg(120), 0], seg: 10 });
  }
  return out;
}

/* ---------- Moon -> literal zodiac animal head (Kimi's "Animal" head mode) ---------- */

/** Ram, lion cub, bull and koi follow Kojima's render_animal_heads.py; the other eight are drawn in the same style. */
function animalHead(sign: number): AvatarPart[] {
  const { out, P } = sink();
  const hz = S.headZ;
  const hr = S.headR;
  const top = hz + hr;
  const c: AvatarRole = "moon";
  const headC: AvatarRole = "sun";
  const frontY = (x: number, z: number, extra = 0) => -Math.sqrt(Math.max(hr * hr - x * x - (z - hz) ** 2, 0.001)) - extra;
  const mz = hz - hr * 0.42;
  switch (sign) {
    case 0: // Aries: fluffy ram, curled horns, floppy ears, oval muzzle
      for (const sx of [-1, 1]) {
        P("torus", [0.12, 0.045], [sx * (hr + 0.07), 0.03, hz + 0.06], c, { rot: [deg(90), 0, 0] });
        P("sphere", [0.04], [sx * (hr + 0.15), 0.03, hz - 0.05], c);
        P("sphere", [0.06, 1.7, 0.45, 0.7], [sx * (hr + 0.1), -0.02, hz - 0.05], c, { rot: [0, sx * deg(25), 0], light: 0.25 });
      }
      P("sphere", [0.11, 1.25, 0.55, 0.8], [0, frontY(0, mz, -0.03), mz], headC, { light: 0.45 });
      P("sphere", [0.028, 1.3, 0.7, 0.9], [0, frontY(0, mz, -0.03) - 0.06, mz + 0.02], "eye");
      break;
    case 1: { // Taurus: cute bull, swept horns, wide ears, snout and a gold nose ring
      for (const sx of [-1, 1]) {
        P("cone", [0.05, 0.2], [sx * (hr * 0.7 + 0.05), 0, top - 0.02], "gold", { rot: [deg(-8), sx * deg(50), 0], light: 0.35 });
        P("sphere", [0.035], [sx * (hr * 0.7 + 0.15), -0.02, top + 0.07], "gold", { light: 0.35 });
        P("sphere", [0.055, 1.8, 0.45, 0.65], [sx * (hr + 0.07), 0, hz + 0.06], c, { rot: [0, sx * deg(-8), 0] });
      }
      const fy = frontY(0, mz, -0.05);
      P("sphere", [0.13, 1.25, 0.6, 0.72], [0, fy, mz], headC, { light: 0.35 });
      for (const sx of [-1, 1]) P("sphere", [0.018, 1, 0.6, 1.2], [sx * 0.055, fy - 0.075, mz + 0.02], "eye");
      P("torus", [0.045, 0.011], [0, fy - 0.06, mz - 0.065], "gold", { rot: [deg(90), 0, 0], emit: 0.3 });
      break;
    }
    case 2: // Gemini: twins. Crisp vertical 50/50 two-tone head, two paired twin faces nestled side by side on the brow, twin hovering stars
      // Two-tone head: left half Moon colour, right half light. Each half is a sphere squashed to its own side, so the split runs straight down the middle.
      P("sphere", [hr + 0.012, 0.5, 1.0, 1.03], [-(hr + 0.012) * 0.5, 0.0, hz], c, { seg: 20 });
      P("sphere", [hr + 0.012, 0.5, 1.0, 1.03], [(hr + 0.012) * 0.5, 0.0, hz], "gold", { seg: 20, light: 0.5 });
      P("box", [0.016, 0.03, hr * 1.9], [0, frontY(0, hz) - 0.004, hz], "ink");
      P("box", [0.016, hr * 1.9, 0.03], [0, 0.0, hz + hr * 0.55], "ink");
      // Twin faces on the brow, side by side: a serene crescent-moon face on the left, a smiling sun face on the right.
      for (const sx of [-1, 1]) {
        const fx = sx * 0.105;
        const fz = hz + 0.13;
        const fy = frontY(fx, fz) - 0.02;
        P("sphere", [0.088, 1, 0.3, 1], [fx, fy, fz], sx < 0 ? "ink" : "goldLight", { seg: 16 });
        for (const ex of [-0.032, 0.032]) P("sphere", [0.014], [fx + ex, fy - 0.024, fz + 0.016], "eye");
        if (sx < 0) {
          // serene: a small straight, calm mouth and a crescent mark above
          P("box", [0.038, 0.009, 0.009], [fx, fy - 0.024, fz - 0.036], c);
          P("torus", [0.034, 0.008], [fx + 0.004, fy - 0.022, fz + 0.052], c, { rot: [deg(90), 0, 0], seg: 12 });
        } else {
          // smiling: a little upturned mouth of three dots, and sun rays around the face
          P("sphere", [0.01], [fx - 0.022, fy - 0.024, fz - 0.03], "nose");
          P("sphere", [0.01], [fx, fy - 0.024, fz - 0.04], "nose");
          P("sphere", [0.01], [fx + 0.022, fy - 0.024, fz - 0.03], "nose");
          for (let i = 0; i < 7; i += 1) {
            const ang = deg(-60 + i * 30);
            P("box", [0.013, 0.01, 0.028], [fx + Math.sin(ang) * 0.108, fy, fz + Math.cos(ang) * 0.108], "gold", { rot: [0, ang, 0] });
          }
        }
      }
      // Twin stars hovering above, one over each half.
      for (const sx of [-1, 1]) {
        P("ico", [0.06], [sx * 0.13, 0.0, top + 0.15], sx < 0 ? "ink" : "gold", { emit: 0.7 });
        for (const k of [0, 1]) P("box", [k ? 0.016 : 0.15, 0.016, k ? 0.15 : 0.016], [sx * 0.13, -0.005, top + 0.15], sx < 0 ? "ink" : "gold", { emit: 0.6 });
      }
      break;
    case 3: // Cancer: cute crab, shell cap, tiny eye stalks, cheek pincers
      P("sphere", [0.2, 1, 1, 0.55], [0, 0.0, top - 0.06], c, { seg: 14 });
      P("torus", [0.17, 0.02], [0, 0, top - 0.09], "gold", { rot: [deg(5), 0, 0] });
      for (const sx of [-1, 1]) {
        P("cyl", [0.012, 0.1], [sx * 0.07, 0, top + 0.03], c);
        P("sphere", [0.035], [sx * 0.07, 0, top + 0.1], "ink");
        P("sphere", [0.015], [sx * 0.07, -0.03, top + 0.1], "eye");
        P("torus", [0.07, 0.025], [sx * (hr + 0.03), -0.05, hz - 0.1], c, { rot: [deg(90), 0, sx * deg(25)], seg: 14 });
        P("cone", [0.03, 0.09], [sx * (hr + 0.1), -0.06, hz - 0.03], c, { rot: [0, sx * deg(-25), 0], seg: 6 });
      }
      break;
    case 4: { // Leo: lion cub, fluffy scalloped mane ring, round ears, cat muzzle
      const n = 12;
      for (let i = 0; i < n; i += 1) {
        const a = (i * 2 * Math.PI) / n;
        const rr = hr + 0.07;
        P("sphere", [0.085], [Math.sin(a) * rr, 0.08, hz + Math.cos(a) * rr], i % 2 === 0 ? "gold" : c);
      }
      for (const sx of [-1, 1]) {
        P("sphere", [0.075, 1, 0.6, 1], [sx * hr * 0.62, 0, top - 0.03], c);
        P("sphere", [0.04, 1, 0.5, 1], [sx * hr * 0.62, -0.035, top - 0.03], c, { light: 0.4 });
      }
      const lz = hz - hr * 0.36;
      for (const sx of [-1, 1]) P("sphere", [0.055, 1.1, 0.55, 0.8], [sx * 0.045, frontY(sx * 0.045, lz, -0.025), lz - 0.01], headC, { light: 0.45 });
      P("cone", [0.032, 0.04], [0, frontY(0, lz, -0.02) - 0.055, lz + 0.035], "nose", { rot: [deg(180), 0, 0] });
      break;
    }
    case 5: // Virgo: maiden hood, braided side tufts, wheat-blossom wreath
      P("sphere", [hr + 0.035, 1, 1, 0.82], [0, 0.065, hz + 0.05], c, { seg: 16 });
      P("torus", [0.215, 0.012], [0, -0.01, hz + 0.15], "gold", { rot: [deg(-12), 0, 0] });
      for (let i = -3; i <= 3; i += 1) {
        const a = i * deg(21);
        P("sphere", [0.02, 1, 0.5, 2.3], [Math.sin(a) * 0.2, -Math.cos(a) * 0.2 - 0.025, hz + 0.17 + (Math.abs(i) % 2) * 0.01], "gold", { rot: [deg(-10), 0, a] });
      }
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 3; i += 1) P("sphere", [0.04 - i * 0.004, 1, 1, 1.25], [sx * (hr + 0.015), -0.01, hz - 0.1 - i * 0.075], c);
        P("sphere", [0.022], [sx * (hr + 0.015), -0.01, hz - 0.1 - 3 * 0.075], "gold");
      }
      break;
    case 6: // Libra: serene celestial look, mini wing ears, balanced gold brow
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 3; i += 1) {
          const a = deg(15 + i * 30);
          P("sphere", [0.045, 1, 0.3, 2.6], [sx * (hr + 0.04 + Math.sin(a) * 0.07), 0.03, hz + 0.02 + Math.cos(a) * 0.07], c, { rot: [0, sx * a, 0], light: i * 0.15 });
        }
        P("sphere", [0.022], [sx * 0.13, frontY(sx * 0.13, hz + 0.12) - 0.012, hz + 0.12], "gold", { emit: 0.3 });
      }
      P("box", [0.28, 0.022, 0.022], [0, frontY(0, hz + 0.12) - 0.012, hz + 0.12], "gold");
      P("sphere", [0.03], [0, frontY(0, hz + 0.14) - 0.015, hz + 0.14], c, { emit: 0.7 });
      P("cone", [0.025, 0.07], [0, frontY(0, hz + 0.18) - 0.005, hz + 0.2], "gold", { seg: 4 });
      break;
    case 7: { // Scorpio: sleek scorpion visor-head, faceted brow, tiny mandibles, curled tail crest
      P("box", [0.34, 0.05, 0.05], [0, frontY(0, hz + 0.09) - 0.012, hz + 0.09], c);
      for (const sx of [-1, 1]) {
        P("cone", [0.04, 0.12], [sx * 0.11, frontY(sx * 0.11, hz + 0.1) - 0.01, hz + 0.115], c, { rot: [0, sx * deg(100), 0], seg: 4 });
        P("cone", [0.018, 0.075], [sx * 0.045, frontY(sx * 0.045, hz - 0.13) - 0.02, hz - 0.15], c, { rot: [deg(180), 0, sx * deg(-15)], seg: 4 });
      }
      // The tail rises behind the head and curls forward over the top, ending in a gold stinger.
      const tail: [number, number][] = [[0.2, hz + 0.02], [0.25, hz + 0.16], [0.19, top + 0.1], [0.08, top + 0.19]];
      tail.forEach(([y, z], i) => P("sphere", [0.045 - i * 0.005], [0, y, z], c));
      P("cone", [0.032, 0.12], [0, -0.01, top + 0.2], "gold", { rot: [deg(125), 0, 0], seg: 4 });
      break;
    }
    case 8: { // Sagittarius: horse / centaur. Long horse muzzle hanging forward and down, nostrils, bridle strap, tall upright horse ears, swept-back mane ridge, archer feather plume
      // Long muzzle: a tapered column from the lower face down and forward, ending in a rounded nose. Seen from the front it reads as a horse's long face, not a flat pig disc.
      P("cyl", [0.058, 0.34, 0.1], [0, -0.3, hz - 0.16], headC, { rot: [deg(52), 0, 0], seg: 12, light: 0.3 });
      P("sphere", [0.06, 1.05, 0.8, 0.85], [0, -0.432, hz - 0.263], headC, { light: 0.3 });
      // Nostrils on the front of the nose, and a slim bridle strap across the muzzle with cheek straps up to the ears.
      for (const sx of [-1, 1]) P("sphere", [0.013, 1, 0.6, 1.3], [sx * 0.028, -0.474, hz - 0.25], "eye");
      P("torus", [0.08, 0.011], [0, -0.34, hz - 0.19], "gold", { rot: [deg(52), 0, 0], seg: 14 });
      for (const sx of [-1, 1]) P("box", [0.012, 0.012, 0.17], [sx * 0.115, -0.215, hz - 0.0], "gold", { rot: [deg(42), 0, sx * deg(-8)] });
      // Tall upright pointed horse ears on top of the head.
      for (const sx of [-1, 1]) {
        P("cone", [0.045, 0.26], [sx * 0.1, 0.01, top + 0.08], c, { rot: [deg(-6), sx * deg(10), 0], seg: 8 });
        P("cone", [0.024, 0.17], [sx * 0.1, -0.024, top + 0.075], c, { rot: [deg(-6), sx * deg(10), 0], seg: 8, light: 0.45 });
      }
      // Swept-back mane ridge: a row of tufts from between the ears over the crown and down the back of the head.
      for (let i = 0; i < 6; i += 1) {
        const ang = deg(-20 + i * 24);
        P("cone", [0.04, 0.13 - i * 0.006], [0, 0.02 + Math.sin(ang) * (hr + 0.05), hz + 0.02 + Math.cos(ang) * (hr + 0.05)], c, { rot: [ang + deg(150), 0, 0], seg: 6, light: 0.12 });
      }
      // Archer feather plume, swept back from the side of the crown.
      P("cyl", [0.007, 0.16], [0.12, 0.08, top + 0.02], "gold", { rot: [deg(-40), deg(24), 0] });
      [[0.0, "gold"], [0.05, "ink"], [0.1, c]].forEach(([o, role], i) => {
        P("sphere", [0.036 - i * 0.004, 0.35, 0.18, 3.0], [0.14 + (o as number) * 0.5, 0.11 + (o as number) * 0.8, top + 0.06 + (o as number) * 0.55], role as AvatarRole, { rot: [deg(-42), deg(22), 0], seg: 8 });
      });
      break;
    }
    case 9: // Capricorn: sea-goat, tall ridged horns, goatee tuft, little fin ears
      for (const sx of [-1, 1]) {
        P("cone", [0.045, 0.3], [sx * hr * 0.55, 0.03, top + 0.09], c, { rot: [deg(-25), sx * deg(16), 0], seg: 8 });
        for (const dz of [0.0, 0.07, 0.14]) P("torus", [0.04 - dz * 0.12, 0.011], [sx * (hr * 0.55 + dz * 0.2), 0.03 + dz * 0.2, top + 0.01 + dz], "gold", { rot: [deg(-25), 0, 0], seg: 8 });
        P("cone", [0.06, 0.13], [sx * (hr + 0.06), 0.0, hz - 0.01], c, { rot: [0, sx * deg(105), 0], seg: 4, light: 0.2 });
      }
      P("cone", [0.045, 0.11], [0, -0.17, hz - hr * 0.8], c, { rot: [deg(180), 0, 0], seg: 6 });
      P("sphere", [0.07, 1.2, 0.6, 0.8], [0, frontY(0, mz, -0.025), mz], headC, { light: 0.35 });
      break;
    case 10: // Aquarius: star-bearer hood, glowing wave visor, floating droplet ears
      P("sphere", [hr + 0.03, 1, 1, 0.8], [0, 0.065, hz + 0.05], c, { seg: 16 });
      for (let i = 0; i < 5; i += 1) {
        const x = -0.1 + i * 0.05;
        P("box", [0.06, 0.02, 0.025], [x, frontY(x, hz + 0.1) - 0.012, hz + 0.105 + (i % 2 === 0 ? 0.012 : -0.012)], "ink", { rot: [0, i % 2 === 0 ? deg(35) : deg(-35), 0], emit: 0.8 });
      }
      P("ico", [0.032], [0, 0.0, top + 0.07], "gold", { emit: 0.6 });
      for (const sx of [-1, 1]) {
        P("sphere", [0.042, 0.8, 0.8, 1.45], [sx * (hr + 0.12), 0, hz - 0.02], "water", { emit: 0.5 });
        P("sphere", [0.022, 0.8, 0.8, 1.4], [sx * (hr + 0.15), 0, hz + 0.11], "water", { emit: 0.5 });
      }
      break;
    default: { // Pisces: cute koi, flared cheek fins, dorsal crest, bubble crown
      for (const sx of [-1, 1]) P("sphere", [0.06, 1.6, 0.35, 0.8], [sx * (hr + 0.05), 0, hz - 0.07], c, { rot: [0, sx * deg(30), 0] });
      P("cone", [0.07, 0.2], [0, 0.05, top + 0.05], c, { rot: [deg(-20), 0, 0] });
      P("sphere", [0.05, 1.3, 0.35, 0.9], [-0.03, 0.04, top], c, { rot: [0, deg(-35), 0] });
      ([[-0.08, 0.2, 0.035], [0.05, 0.27, 0.045], [0.13, 0.36, 0.028]] as const).forEach(([x, dz, r]) => P("sphere", [r], [x, -0.02, top + dz], "water", { emit: 0.7 }));
      P("sphere", [0.035, 1.3, 0.5, 0.8], [0, frontY(0, mz, -0.01), mz], headC, { light: 0.4 });
    }
  }
  return out;
}

/* ---------- Sun -> Element Colour body (Kimi's "minimal" body mode) ---------- */

/** Clean, smooth base cloak in the Sun element shade. Also the base for future earnable clothes. */
function minimalBody(): AvatarPart[] {
  const { out, P } = sink();
  const { sh, hip, torsoTop: tt } = S;
  P("cyl", [sh + 0.005, tt - 0.22, hip + 0.1], [0, 0, (0.22 + tt) / 2], "sun", { seg: 18 });
  P("torus", [hip + 0.1, 0.018], [0, 0, 0.23], "sun", { seg: 24 });
  return out;
}

/* ---------- Rising -> charm ---------- */

function defaultCharm(sign: number): AvatarPart[] {
  const { out, P } = sink();
  const [hx, hy, hz] = S.hand;
  const k = 1.5;
  const frame: Frame = { at: [hx + 0.24, hy - 0.08, hz + 0.22], k };
  const c: AvatarRole = "rising";
  const F = (shape: AvatarShape, size: number[], pos: number[], role: AvatarRole, opts?: { rot?: number[]; emit?: number; seg?: number }) => P(shape, size, pos, role, opts, frame);
  // As in the Blender script, the charm group is scaled by k and its sizes carry k as well.
  switch (sign) {
    case 0: // Aries: small torch spear
      F("cyl", [0.015, 0.3 * k], [0, 0, 0], "gold");
      F("cone", [0.05 * k, 0.12 * k], [0, 0, 0.2 * k], c, { emit: 0.6 });
      break;
    case 1: // Taurus: gold coin
      F("cyl", [0.09 * k, 0.025], [0, 0, 0], "gold", { rot: [deg(90), 0, 0], seg: 12 });
      F("torus", [0.06 * k, 0.01], [0, -0.015, 0], c, { rot: [deg(90), 0, 0] });
      break;
    case 2: // Gemini: paired orbs on a bar
      for (const sx of [-1, 1]) F("sphere", [0.055 * k], [sx * 0.07, 0, sx * 0.03], c);
      F("cyl", [0.01, 0.15], [0, 0, 0], "gold", { rot: [0, deg(65), 0] });
      break;
    case 3: // Cancer: crescent shell
      F("torus", [0.08 * k, 0.03 * k], [0, 0, 0], c, { rot: [deg(90), 0, deg(40)], seg: 14 });
      break;
    case 4: // Leo: sun disc with rays
      F("cyl", [0.07 * k, 0.025], [0, 0, 0], "gold", { rot: [deg(90), 0, 0], seg: 12 });
      for (let i = 0; i < 8; i += 1) {
        const a = i * deg(45);
        F("cone", [0.018, 0.06], [Math.sin(a) * 0.11 * k, 0, Math.cos(a) * 0.11 * k], c, { rot: [0, a, 0], seg: 4 });
      }
      break;
    case 5: // Virgo: wheat sheaf
      for (const sx of [-1, 0, 1]) {
        F("cyl", [0.008, 0.22 * k], [sx * 0.02, 0, 0], "gold", { rot: [0, sx * deg(12), 0] });
        F("sphere", [0.025 * k, 1, 0.6, 2.2], [sx * 0.045, 0, 0.12 * k], c, { rot: [0, sx * deg(12), 0], seg: 6 });
      }
      break;
    case 6: // Libra: tiny scales
      F("box", [0.2 * k, 0.015, 0.015], [0, 0, 0.06], "gold");
      F("cyl", [0.01, 0.12], [0, 0, 0], "gold");
      for (const sx of [-1, 1]) F("cone", [0.045 * k, 0.04], [sx * 0.09 * k, 0, 0], c, { rot: [deg(180), 0, 0], seg: 8 });
      break;
    case 7: // Scorpio: stinger dagger
      F("cone", [0.035 * k, 0.24 * k], [0, 0, 0.04], c, { seg: 6 });
      F("box", [0.1, 0.02, 0.02], [0, 0, -0.08], "gold");
      F("cyl", [0.015, 0.07], [0, 0, -0.12], "gold");
      break;
    case 8: // Sagittarius: arrow
      F("cyl", [0.012, 0.3 * k], [0, 0, 0], "gold", { rot: [0, deg(40), 0] });
      F("cone", [0.04 * k, 0.09 * k], [Math.sin(deg(40)) * 0.18 * k, 0, Math.cos(deg(40)) * 0.18 * k], c, { rot: [0, deg(40), 0], seg: 4 });
      break;
    case 9: { // Capricorn: mountain peak with a snow cap
      const m = 1.35;
      F("cone", [0.1 * k * m, 0.18 * k * m], [0, 0, 0], c, { seg: 6 });
      F("cone", [0.038 * k * m, 0.065 * k * m], [0, 0, 0.062 * k * m], "ink", { seg: 6 });
      F("cone", [0.06 * k * m, 0.11 * k * m], [0.11 * m, 0.02, -0.035 * m], c, { seg: 6 });
      break;
    }
    case 10: // Aquarius: water jug
      F("sphere", [0.07 * k, 1, 1, 1.2], [0, 0, 0], c);
      F("cyl", [0.03, 0.06], [0.02, 0, 0.09 * k], c, { rot: [0, deg(30), 0] });
      F("torus", [0.04, 0.01], [-0.07, 0, 0.02], "gold", { rot: [deg(90), 0, 0], seg: 10 });
      break;
    default: // Pisces: two small fish
      for (const sx of [-1, 1]) {
        F("sphere", [0.035 * k, 2.0, 0.6, 1.0], [sx * 0.03, 0, sx * 0.05], c, { seg: 8 });
        F("cone", [0.025 * k, 0.05], [sx * 0.03 - sx * 0.085, 0, sx * 0.05], c, { rot: [0, -sx * deg(90), 0], seg: 4 });
      }
  }
  return out;
}

/* ---------- Rising -> the 36 charms (3 per sign) ---------- */

export type CharmRef = { sign: number; variant: 0 | 1 | 2 };

/** Variant 0 is the sign's own charm (the default). Kimi's full list, 12 Dec 2026. */
export const CHARMS: readonly (readonly [string, string, string])[] = [
  ["Torch spear", "Flame orb", "Spark dagger"],
  ["Gold coin", "Cut gemstone", "Warm tea mug"],
  ["Paired orbs", "Twin masks", "Mini paper star"],
  ["Crescent shell", "Glowing pearl", "Moon lantern"],
  ["Sun disc", "Mini crown", "Star wand"],
  ["Wheat sheaf", "Herb jar", "Quill and tiny scroll"],
  ["Tiny scales", "Hand mirror", "Blossom charm"],
  ["Stinger dagger", "Crystal shard", "Potion vial"],
  ["Arrow", "Compass star", "Mini bow"],
  ["Mountain peak", "Hourglass", "Skeleton key"],
  ["Water jug", "Lightning bolt", "Mini ringed planet"],
  ["Two circling fish", "Glowing bubbles", "Tide glass"],
];

export const CHARM_COUNT = 36;

export function charmName(ref: CharmRef): string {
  return CHARMS[signOf(ref.sign)]?.[ref.variant] ?? "";
}

/** Saved form of a charm choice: "sign.variant", for example "7.1" (Scorpio's crystal shard). */
export function charmKey(ref: CharmRef): string {
  return ref.sign + "." + ref.variant;
}

export function parseCharmKey(key: unknown): CharmRef | null {
  if (typeof key !== "string") return null;
  const match = /^(\d|1[01])\.([012])$/.exec(key);
  if (!match) return null;
  return { sign: Number(match[1]), variant: Number(match[2]) as 0 | 1 | 2 };
}

export function allCharmRefs(): CharmRef[] {
  const out: CharmRef[] = [];
  for (let sign = 0; sign < 12; sign += 1) for (const variant of [0, 1, 2] as const) out.push({ sign, variant });
  return out;
}

/** The charm this look wears: the picked one, or its Rising sign's own charm. */
export function charmOf(look: Pick<AvatarLook, "rising" | "charm">): CharmRef {
  return look.charm ?? { sign: signOf(look.rising), variant: 0 };
}

type FrameP = (shape: AvatarShape, size: number[], pos: number[], role: AvatarRole, opts?: PartOpts) => void;

/** A flat five-point star in the charm's XZ plane (it faces the viewer). */
function star(F: FrameP, at: [number, number, number], r: number, role: AvatarRole, emit = 0): void {
  F("cyl", [r * 0.55, 0.02, r * 0.55], [at[0], at[1], at[2]], role, { rot: [deg(90), 0, 0], seg: 10, emit });
  for (let i = 0; i < 5; i += 1) {
    const a = i * deg(72);
    F("cone", [r * 0.4, r * 1.1], [at[0] + Math.sin(a) * r * 0.9, at[1], at[2] + Math.cos(a) * r * 0.9], role, { rot: [0, a, 0], seg: 4, emit });
  }
}

function altCharm(sign: number, variant: 1 | 2): AvatarPart[] {
  const { out, P } = sink();
  const [hx, hy, hz] = S.hand;
  const frame: Frame = { at: [hx + 0.24, hy - 0.08, hz + 0.22], k: 1.5 };
  const c: AvatarRole = "rising";
  const F: FrameP = (shape, size, pos, role, opts) => P(shape, size, pos, role, opts, frame);
  const id = sign * 3 + variant;
  switch (id) {
    case 1: // Aries: flame orb
      F("sphere", [0.085], [0, 0, -0.02], c, { emit: 0.8 });
      F("cone", [0.045, 0.14], [0, 0, 0.1], c, { emit: 0.9, seg: 8 });
      F("cone", [0.03, 0.09], [0.05, 0, 0.08], c, { rot: [0, deg(25), 0], emit: 0.9, seg: 8 });
      F("cone", [0.03, 0.08], [-0.05, 0, 0.075], c, { rot: [0, deg(-25), 0], emit: 0.9, seg: 8 });
      F("torus", [0.105, 0.007], [0, 0, -0.02], "gold", { rot: [deg(70), 0, deg(20)] });
      break;
    case 2: // Aries: spark dagger
      F("cone", [0.03, 0.22], [0, 0, 0.06], c, { seg: 4, emit: 0.5 });
      F("box", [0.11, 0.022, 0.022], [0, 0, -0.06], "gold");
      F("cyl", [0.013, 0.08], [0, 0, -0.11], "gold");
      F("sphere", [0.018], [0, 0, -0.16], "gold");
      for (const [x, z] of [[0.08, 0.1], [-0.07, 0.16], [0.06, 0.2]] as const) F("ico", [0.016], [x, 0, z], c, { emit: 1.2 });
      break;
    case 4: // Taurus: cut gemstone
      F("cone", [0.09, 0.05], [0, 0, 0.03], c, { seg: 6, emit: 0.4 });
      F("cone", [0.09, 0.12], [0, 0, -0.055], c, { rot: [deg(180), 0, 0], seg: 6, emit: 0.4 });
      F("cyl", [0.05, 0.01, 0.09], [0, 0, 0.0], "goldLight", { seg: 6 });
      F("ico", [0.012], [0.07, -0.02, 0.09], "ink", { emit: 1 });
      F("ico", [0.009], [-0.08, -0.02, 0.0], "ink", { emit: 1 });
      break;
    case 5: // Taurus: warm tea mug
      F("cyl", [0.06, 0.1, 0.055], [0, 0, -0.01], c, { seg: 14 });
      F("torus", [0.06, 0.006], [0, 0, 0.04], "gold", { seg: 14 });
      F("torus", [0.04, 0.01], [0.075, 0, -0.01], c, { rot: [deg(90), 0, 0], seg: 12 });
      F("cyl", [0.052, 0.006, 0.052], [0, 0, 0.035], "goldLight", { seg: 14 });
      F("sphere", [0.014], [0.0, 0, 0.1], "ink", { emit: 0.5 });
      F("sphere", [0.01], [0.02, 0, 0.14], "ink", { emit: 0.5 });
      break;
    case 7: // Gemini: twin masks
      F("sphere", [0.07, 1, 0.3, 1.25], [-0.06, 0, 0.0], c);
      F("sphere", [0.07, 1, 0.3, 1.25], [0.06, -0.01, 0.025], "gold");
      for (const x of [-0.085, -0.035, 0.035, 0.085]) F("sphere", [0.011, 1, 0.5, 1.4], [x, -0.022, 0.02], "eye");
      F("torus", [0.02, 0.005], [-0.06, -0.024, -0.025], "eye", { rot: [deg(90), 0, 0], seg: 10 });
      break;
    case 8: // Gemini: mini paper star
      star(F, [0, 0, 0], 0.075, c);
      F("cyl", [0.006, 0.08], [0, 0, 0.14], "gold");
      F("sphere", [0.012], [0, 0, 0.19], "gold");
      break;
    case 10: // Cancer: glowing pearl
      F("sphere", [0.085, 1, 0.5, 0.55], [0, 0, -0.06], c);
      F("sphere", [0.085, 1, 0.5, 0.45], [0, 0, 0.0], c, { rot: [deg(-18), 0, 0] });
      F("sphere", [0.058], [0, 0, 0.02], "ink", { emit: 0.7 });
      F("sphere", [0.014], [-0.02, -0.05, 0.05], "ink", { emit: 1.2 });
      break;
    case 11: // Cancer: moon lantern
      F("cyl", [0.05, 0.11, 0.06], [0, 0, 0], c, { seg: 10, emit: 0.5 });
      F("cone", [0.075, 0.05], [0, 0, 0.08], "gold", { seg: 10 });
      F("cyl", [0.065, 0.016, 0.065], [0, 0, -0.063], "gold", { seg: 10 });
      F("torus", [0.04, 0.006], [0, 0, 0.13], "gold", { rot: [deg(90), 0, 0], seg: 12 });
      F("torus", [0.026, 0.008], [0, -0.055, 0.0], "goldLight", { rot: [deg(90), 0, deg(40)], seg: 12 });
      break;
    case 13: // Leo: mini crown
      F("cyl", [0.075, 0.05, 0.065], [0, 0, -0.03], "gold", { seg: 12 });
      for (let i = 0; i < 5; i += 1) {
        const a = -deg(60) + i * deg(30);
        F("cone", [0.02, 0.07], [Math.sin(a) * 0.065, 0, 0.03 + (i % 2 === 0 ? 0.01 : 0)], "gold", { seg: 6 });
        F("sphere", [0.012], [Math.sin(a) * 0.065, 0, 0.075 + (i % 2 === 0 ? 0.01 : 0)], c, { emit: 0.6 });
      }
      for (const x of [-0.04, 0, 0.04]) F("sphere", [0.012], [x, -0.065 + Math.abs(x) * 0.3, -0.03], c, { emit: 0.6 });
      break;
    case 14: // Leo: star wand
      F("cyl", [0.01, 0.3], [0, 0, 0], "gold", { rot: [0, deg(18), 0] });
      star(F, [Math.sin(deg(18)) * 0.17, 0, Math.cos(deg(18)) * 0.17 + 0.03], 0.065, c, 0.6);
      F("sphere", [0.016], [-Math.sin(deg(18)) * 0.15, 0, -Math.cos(deg(18)) * 0.15], "gold");
      break;
    case 16: // Virgo: herb jar
      F("cyl", [0.06, 0.13, 0.06], [0, 0, -0.01], c, { seg: 12 });
      F("cyl", [0.065, 0.025, 0.065], [0, 0, 0.07], "gold", { seg: 12 });
      F("box", [0.06, 0.006, 0.055], [0, -0.062, -0.01], "ink");
      F("cone", [0.014, 0.1], [0, 0, 0.14], c, { rot: [0, deg(8), 0], seg: 5 });
      F("cone", [0.012, 0.09], [0.03, 0, 0.13], c, { rot: [0, deg(32), 0], seg: 5 });
      F("cone", [0.012, 0.08], [-0.03, 0, 0.125], c, { rot: [0, deg(-30), 0], seg: 5 });
      break;
    case 17: // Virgo: quill and tiny scroll
      F("cyl", [0.045, 0.16, 0.045], [0, 0, -0.04], "ink", { rot: [0, deg(90), 0], seg: 12 });
      for (const x of [-0.085, 0.085]) F("torus", [0.045, 0.01], [x, 0, -0.04], "gold", { rot: [0, deg(90), 0], seg: 12 });
      F("cone", [0.012, 0.3], [0.05, 0, 0.1], c, { rot: [0, deg(28), 0], seg: 5 });
      F("sphere", [0.03, 1, 0.25, 3.4], [0.07, 0, 0.12], c, { rot: [0, deg(28), 0], seg: 8 });
      break;
    case 19: // Libra: hand mirror
      F("torus", [0.075, 0.012], [0, 0, 0.05], "gold", { rot: [deg(90), 0, 0] });
      F("cyl", [0.068, 0.01, 0.068], [0, 0, 0.05], c, { rot: [deg(90), 0, 0], seg: 16, emit: 0.4 });
      F("cyl", [0.012, 0.13], [0, 0, -0.07], "gold");
      F("sphere", [0.02], [0, 0, -0.14], "gold");
      F("ico", [0.012], [-0.025, -0.012, 0.075], "ink", { emit: 1 });
      break;
    case 20: // Libra: blossom charm
      for (let i = 0; i < 5; i += 1) {
        const a = i * deg(72);
        F("sphere", [0.04, 0.7, 0.35, 1.5], [Math.sin(a) * 0.06, 0, Math.cos(a) * 0.06], c, { rot: [0, a, 0], seg: 8 });
      }
      F("sphere", [0.03], [0, -0.01, 0], "gold");
      F("cone", [0.02, 0.09], [0.05, 0, -0.1], "gold", { rot: [0, deg(-40), 0], seg: 5 });
      F("cone", [0.02, 0.09], [-0.05, 0, -0.1], "gold", { rot: [0, deg(40), 0], seg: 5 });
      break;
    case 22: // Scorpio: crystal shard
      F("cone", [0.045, 0.26], [0, 0, 0.05], c, { seg: 6, emit: 0.5 });
      F("cone", [0.032, 0.16], [0.06, 0, -0.02], c, { rot: [0, deg(22), 0], seg: 6, emit: 0.5 });
      F("cone", [0.03, 0.13], [-0.06, 0, -0.04], c, { rot: [0, deg(-26), 0], seg: 6, emit: 0.5 });
      F("cyl", [0.05, 0.02, 0.07], [0, 0, -0.1], "gold", { seg: 6 });
      break;
    case 23: // Scorpio: potion vial
      F("sphere", [0.07], [0, 0, -0.03], c, { seg: 12 });
      F("cyl", [0.026, 0.1, 0.03], [0, 0, 0.07], c, { seg: 10 });
      F("cyl", [0.03, 0.04, 0.026], [0, 0, 0.14], "gold", { seg: 8 });
      F("sphere", [0.05, 1, 0.5, 0.45], [0, -0.02, -0.06], "ink", { emit: 0.4 });
      F("ico", [0.014], [-0.03, -0.055, 0.0], "ink", { emit: 1.1 });
      break;
    case 25: // Sagittarius: compass star
      F("torus", [0.09, 0.012], [0, 0, 0], "gold", { rot: [deg(90), 0, 0] });
      F("cyl", [0.085, 0.012, 0.085], [0, 0.0, 0], "eye", { rot: [deg(90), 0, 0], seg: 16 });
      for (let i = 0; i < 4; i += 1) {
        const a = i * deg(90);
        F("cone", [0.022, 0.1], [Math.sin(a) * 0.052, -0.012, Math.cos(a) * 0.052], c, { rot: [0, a, 0], seg: 4, emit: 0.4 });
      }
      F("sphere", [0.016], [0, -0.014, 0], "gold");
      break;
    case 26: // Sagittarius: mini bow
      for (let i = -2; i <= 2; i += 1) {
        const a = i * deg(24);
        F("cyl", [0.011, 0.085], [0.16 * (1 - Math.cos(a)) - 0.08, 0, 0.16 * Math.sin(a)], c, { rot: [0, a, 0], seg: 6 });
      }
      F("cyl", [0.004, 0.27], [-0.08, 0, 0], "gold");
      F("cone", [0.016, 0.07], [-0.08 + 0.1, 0, 0], "gold", { rot: [0, deg(90), 0], seg: 4 });
      break;
    case 28: // Capricorn: hourglass
      F("cone", [0.07, 0.1], [0, 0, 0.055], c, { rot: [deg(180), 0, 0], seg: 10, emit: 0.3 });
      F("cone", [0.07, 0.1], [0, 0, -0.055], c, { seg: 10, emit: 0.3 });
      for (const z of [-0.115, 0.115]) F("cyl", [0.085, 0.016, 0.085], [0, 0, z], "gold", { seg: 12 });
      for (const x of [-0.075, 0.075]) F("cyl", [0.008, 0.23], [x, 0, 0], "gold");
      F("cone", [0.04, 0.05], [0, 0, -0.085], "ink", { seg: 10 });
      break;
    case 29: // Capricorn: skeleton key
      F("torus", [0.05, 0.013], [0, 0, 0.12], "gold", { rot: [deg(90), 0, 0] });
      F("sphere", [0.018], [0, 0, 0.12], c, { emit: 0.8 });
      F("cyl", [0.012, 0.22], [0, 0, -0.01], "gold");
      F("box", [0.05, 0.014, 0.028], [0.03, 0, -0.1], "gold");
      F("box", [0.04, 0.014, 0.028], [0.025, 0, -0.055], "gold");
      break;
    case 31: // Aquarius: lightning bolt
      F("box", [0.055, 0.02, 0.13], [0.03, 0, 0.09], c, { rot: [0, deg(20), 0], emit: 0.7 });
      F("box", [0.13, 0.02, 0.04], [0, 0, 0.005], c, { emit: 0.7 });
      F("box", [0.055, 0.02, 0.13], [-0.03, 0, -0.085], c, { rot: [0, deg(20), 0], emit: 0.7 });
      F("cone", [0.03, 0.07], [-0.052, 0, -0.17], c, { rot: [deg(180), 0, 0], seg: 4, emit: 0.7 });
      break;
    case 32: // Aquarius: mini ringed planet
      F("sphere", [0.075], [0, 0, 0], c, { seg: 14 });
      F("torus", [0.135, 0.012], [0, 0, 0], "gold", { rot: [deg(72), 0, deg(-20)] });
      F("sphere", [0.02], [0.14, 0, 0.07], "ink", { emit: 0.6 });
      break;
    case 34: // Pisces: glowing bubbles
      ([[0, -0.06, 0.07], [0.075, 0.04, 0.05], [-0.055, 0.1, 0.035], [0.02, 0.165, 0.025]] as const).forEach(([x, z, r]) => F("sphere", [r], [x, 0, z], c, { emit: 0.6 }));
      F("ico", [0.012], [-0.02, -0.07, -0.02], "ink", { emit: 1.1 });
      F("ico", [0.01], [0.055, -0.045, 0.06], "ink", { emit: 1.1 });
      break;
    default: // 35, Pisces: tide glass
      F("cyl", [0.05, 0.012, 0.05], [0, 0, -0.1], "gold", { seg: 12 });
      F("cyl", [0.011, 0.09], [0, 0, -0.06], "gold");
      F("sphere", [0.07, 1, 1, 1.15], [0, 0, 0.02], c, { seg: 14, emit: 0.3 });
      F("torus", [0.04, 0.008], [0, 0, 0.1], "gold", { seg: 12 });
      F("torus", [0.07, 0.008], [0, 0, 0.0], "ink", { seg: 14, emit: 0.4 });
  }
  return out;
}

function risingCharm(ref: CharmRef): AvatarPart[] {
  const sign = signOf(ref.sign);
  return ref.variant === 0 ? defaultCharm(sign) : altCharm(sign, ref.variant);
}

/* ---------- Rising -> aura ---------- */

function risingHalo(element: ElementName): AvatarPart[] {
  const { out, P } = sink();
  const cz = S.torsoTop - 0.05;
  const c: AvatarRole = "rising";
  if (element === "fire") {
    P("torus", [0.42, 0.012], [0, 0.2, cz], c, { rot: [deg(90), 0, 0], emit: 0.8 });
    for (let i = 0; i < 7; i += 1) {
      const a = i * deg(51);
      P("ico", [0.03], [Math.sin(a) * 0.44, 0.2, cz + Math.cos(a) * 0.44], c, { emit: 1.2 });
    }
  } else if (element === "earth") {
    for (let i = 0; i < 8; i += 1) {
      const a = i * deg(45);
      P("box", [0.07, 0.03, 0.09], [Math.sin(a) * 0.44, 0.2, cz + Math.cos(a) * 0.44], c, { rot: [0, a, deg(20)] });
    }
    P("torus", [0.42, 0.006], [0, 0.21, cz], "gold", { rot: [deg(90), 0, 0] });
  } else if (element === "air") {
    P("torus", [0.44, 0.01], [0, 0.2, cz], c, { rot: [deg(75), deg(20), 0], emit: 0.5 });
    P("torus", [0.38, 0.01], [0, 0.22, cz], c, { rot: [deg(105), deg(-25), 0], emit: 0.5 });
  } else {
    P("torus", [0.42, 0.012], [0, 0.2, cz], c, { rot: [deg(90), 0, 0], emit: 0.6 });
    P("torus", [0.47, 0.006], [0, 0.21, cz - 0.02], c, { rot: [deg(90), 0, 0], emit: 0.4 });
    ([[-0.46, cz - 0.2], [0.47, cz - 0.1], [-0.3, cz + 0.42]] as const).forEach(([x, z]) => P("sphere", [0.025], [x, 0.18, z], c, { emit: 0.6 }));
  }
  return out;
}

function risingGround(element: ElementName): AvatarPart[] {
  const { out, P } = sink();
  const c: AvatarRole = "rising";
  if (element === "fire") {
    P("torus", [0.5, 0.018], [0, 0, 0.02], c, { emit: 0.9 });
    for (let i = 0; i < 6; i += 1) {
      const a = i * deg(60) + deg(20);
      P("ico", [0.028], [Math.sin(a) * 0.5, Math.cos(a) * 0.5, 0.12 + (i % 3) * 0.1], c, { emit: 1.2 });
    }
  } else if (element === "earth") {
    for (let i = 0; i < 9; i += 1) {
      const a = i * deg(40);
      P("box", [0.08, 0.06, 0.05], [Math.sin(a) * 0.5, Math.cos(a) * 0.5, 0.025], c, { rot: [0, 0, a + deg(15)] });
    }
  } else if (element === "air") {
    P("torus", [0.5, 0.012], [0, 0, 0.06], c, { rot: [deg(8), 0, 0], emit: 0.5 });
    P("torus", [0.42, 0.012], [0, 0, 0.1], c, { rot: [deg(-8), deg(6), 0], emit: 0.5 });
    for (let i = 0; i < 4; i += 1) {
      const a = i * deg(90) + deg(45);
      P("sphere", [0.02], [Math.sin(a) * 0.55, Math.cos(a) * 0.55, 0.3 + i * 0.05], c, { emit: 0.5 });
    }
  } else {
    [0.38, 0.48, 0.58].forEach((r) => P("torus", [r, 0.008], [0, 0, 0.015], c, { emit: 0.5 }));
    for (let i = 0; i < 4; i += 1) {
      const a = i * deg(90) + deg(30);
      P("sphere", [0.022], [Math.sin(a) * 0.52, Math.cos(a) * 0.52, 0.18 + (i % 2) * 0.12], c, { emit: 0.6 });
    }
  }
  return out;
}

/* ---------- Public API ---------- */

const coreCache = corePart();


/** The parts of one companion. Pure: the same look always gives the same parts. */
export function avatarParts(look: Pick<AvatarLook, "sun" | "moon" | "rising" | "charm" | "headMode" | "bodyMode" | "headSource" | "bodySource" | "risingKnown">): AvatarParts {
  const rising = signOf(look.rising);
  const element = elementOfSign(rising);
  return {
    core: coreCache,
    body: look.bodyMode === "minimal" ? minimalBody() : sunBody(signOf(bodySignOf(look))),
    crest: look.headMode === "animal" ? animalHead(signOf(headSignOf(look))) : moonCrest(signOf(headSignOf(look))),
    halo: risingHalo(element),
    ground: risingGround(element),
    charm: risingCharm(charmOf(look)),
  };
}

export function allParts(parts: AvatarParts): AvatarPart[] {
  return [...parts.core, ...parts.body, ...parts.crest, ...parts.halo, ...parts.ground, ...parts.charm];
}

/** The charm hovers here (three.js axes, avatar units): beside the right hand. */
export const CHARM_AT: V3 = [S.hand[0] + 0.24, S.hand[2] + 0.22, -(S.hand[1] - 0.08)];

export const SIGN_NAMES = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;

/** A short stable string for tests: the part lists and resolved colours. Two looks that differ anywhere give different strings. */
export function avatarSignature(look: AvatarLook): string {
  const parts = avatarParts(look);
  const roles = { sun: roleHex("sun", look), moon: roleHex("moon", look), rising: roleHex("rising", look), water: roleHex("water", look) };
  return JSON.stringify([roles, parts.body, parts.crest, parts.halo, parts.ground, parts.charm]);
}
