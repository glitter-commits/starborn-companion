/**
 * Per-island biomes (20/12/2026): every Zodiac island gets the look of its element.
 *
 * - Fire (Aries, Leo, Sagittarius): ember dusk. Terracotta sun and bounce, rising embers. Aries keeps its night
 *   dome for crater stargazing.
 * - Earth (Taurus, Virgo, Capricorn): misty emerald forest light, soft green haze, drifting petals and pollen.
 * - Air (Gemini, Libra, Aquarius): crisp pastel twilight with drifting cloud bands and starlight wisps.
 * - Water (Cancer, Scorpio, Pisces): bioluminescent twilight, aurora ribbons in the sky, glowing teal sea, bubbles.
 *
 * Each walk's mood (atmosphere.ts MOODS) is its own base plus its island's biome. When a walk opens, runWalk eases the
 * sun, sky bounce, rim, fog, sky dome and sea from the last island visited to this one (`biomeShift`), then stops
 * touching them, so it costs nothing after the first couple of seconds. Twilight and night biomes also show the
 * island's constellation, twinkling, on the sky (`constellation`). Particles reuse the PR 168 motes (walkFx.ts).
 *
 * Mobile budget: no textures or models. The constellation is one line draw and one points draw; particles keep the
 * PR 168 count (45 on low-end phones, 90 otherwise). Pure helpers are tested in tests/biomes.test.ts.
 */
import * as T from "three";
import type { Mood } from "./atmosphere";

export type Element = "fire" | "earth" | "air" | "water";

/** Particle motion: drift per second (x, y, z), how far they wobble, size, and round dots, soft petals or ring bubbles. */
export interface Particles { colour: number; flow: [number, number, number]; sway: number; size: number; shape: "dot" | "petal" | "ring" }

export interface Biome {
  element: Element;
  /** Sky dome stops from the horizon up: horizon, low band, high band, zenith. */
  horizon: number; low: number; high: number; zenith: number;
  sun: number; sunPower: number; sky: number; ground: number; bounce: number; rim: number; rimPower: number;
  /** Sea tint (atmosphere.ts oceanMaterial), and how much the shoreline foam glows (bioluminescence). */
  deep: number; shallow: number; foam: number; glowFoam: number;
  /** 0 = daylight, 1 = full night: how bright the stars and constellation are. */
  night: number;
  /** Aurora ribbons (Water) or soft cloud bands (Air) in the dome. */
  aurora: number; clouds: number;
  particles: Particles;
}

export const ELEMENT_OF: readonly Element[] = ["fire", "earth", "air", "water"];

/** Sign 1 to 12 (Aries = 1) to its element. */
export function elementOf(sign: number): Element {
  return ELEMENT_OF[(((Math.round(sign) - 1) % 4) + 4) % 4];
}

export const BIOMES: Record<Element, Biome> = {
  fire: {
    element: "fire",
    horizon: 0x4d2633 /* campTerrain HORIZON: Aries keeps its night dome */, low: 0x7a3326, high: 0x2c1022, zenith: 0x0c0618,
    sun: 0xffb98a, sunPower: 2.2, sky: 0xffcfb0, ground: 0xc0603a, bounce: 1.45, rim: 0xff7f45, rimPower: 1.05,
    deep: 0x3a1a1a, shallow: 0xb8542e, foam: 0xffd2a8, glowFoam: .2,
    night: .9, aurora: 0, clouds: 0,
    particles: { colour: 0xff8a3d, flow: [.05, .55, .02], sway: .25, size: .9, shape: "dot" },
  },
  earth: {
    element: "earth",
    horizon: 0xcfe3c0, low: 0xa9d6b0, high: 0x86c2c6, zenith: 0x6aa7d8,
    sun: 0xfff0c2, sunPower: 1.9, sky: 0xd6f0d8, ground: 0x6e9a58, bounce: 1.6, rim: 0xd8f2a0, rimPower: .6,
    deep: 0x14604f, shallow: 0x55c9a2, foam: 0xf4fff2, glowFoam: 0,
    night: 0, aurora: 0, clouds: .25,
    particles: { colour: 0xffd1e4, flow: [.16, -.2, .05], sway: .7, size: 1.25, shape: "petal" },
  },
  air: {
    element: "air",
    horizon: 0xe6b6cc, low: 0xcdb8e6, high: 0x9fb2e6, zenith: 0x4c5aa8,
    sun: 0xfff1e0, sunPower: 1.6, sky: 0xdfe6ff, ground: 0xe6c8e0, bounce: 1.75, rim: 0xffd0e6, rimPower: .8,
    deep: 0x2c5594, shallow: 0x5fa9d6, foam: 0xf4f8ff, glowFoam: 0,
    night: .45, aurora: 0, clouds: .8,
    particles: { colour: 0xeaf2ff, flow: [.42, .04, .1], sway: .4, size: 1.1, shape: "dot" },
  },
  water: {
    element: "water",
    horizon: 0x3a5f92, low: 0x2f4a8a, high: 0x1e2c6a, zenith: 0x0d1238,
    sun: 0xd6f0ff, sunPower: 2.3, sky: 0xb8e2ff, ground: 0x6aa6d8, bounce: 1.85, rim: 0x7ff0e0, rimPower: 1,
    deep: 0x08224f, shallow: 0x17b6b8, foam: 0xbafff4, glowFoam: .75,
    night: .85, aurora: .9, clouds: 0,
    particles: { colour: 0xbff6ff, flow: [.02, .28, 0], sway: .12, size: 1.15, shape: "ring" },
  },
};

export function biomeFor(sign: number): Biome {
  return BIOMES[elementOf(sign)];
}

/** A walk's own base (sun direction, haze) dressed in its island's biome. */
export function biomeMood(base: { sunFrom: [number, number, number]; haze: number }, sign: number): Mood {
  const b = biomeFor(sign);
  return {
    ...base, sign,
    horizon: b.horizon, zenith: b.zenith, sun: b.sun, sunPower: b.sunPower, sky: b.sky, ground: b.ground, bounce: b.bounce,
    rim: b.rim, rimPower: b.rimPower, stars: b.night > .3, biome: b,
  };
}

/* ---------- Constellations ---------- */

/** Simple stick figures for the twelve signs on a unit square (x right, y up), and which stars join. */
export const CONSTELLATIONS: readonly { stars: [number, number][]; lines: [number, number][] }[] = [
  { stars: [[0, .2], [.45, .5], [.75, .58], [1, .5]], lines: [[0, 1], [1, 2], [2, 3]] },
  { stars: [[0, 1], [.3, .62], [.5, .45], [.62, .3], [.95, .9], [.7, .5], [1, .1]], lines: [[0, 1], [1, 2], [2, 3], [4, 5], [5, 2], [3, 6]] },
  { stars: [[.2, 1], [.15, .5], [.1, 0], [.75, 1], [.8, .5], [.9, 0]], lines: [[0, 1], [1, 2], [3, 4], [4, 5], [0, 3], [1, 4]] },
  { stars: [[.5, .55], [.2, .1], [.45, 1], [.95, .2]], lines: [[0, 1], [0, 2], [0, 3]] },
  { stars: [[.1, .4], [.3, .55], [.55, .5], [.75, .75], [.95, .7], [.9, .3], [.45, .2]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [2, 6], [6, 5], [5, 4]] },
  { stars: [[0, .8], [.25, .6], [.45, .7], [.6, .4], [.85, .5], [.7, .05], [1, 0]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [3, 5], [4, 6]] },
  { stars: [[.5, 1], [.1, .5], [.9, .5], [.2, 0], [.85, .05]], lines: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4]] },
  { stars: [[0, .9], [.2, .7], [.4, .55], [.55, .35], [.7, .2], [.9, .25], [1, .5]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]] },
  { stars: [[.3, .7], [.5, .8], [.7, .65], [.55, .45], [.3, .35], [.8, .3], [1, .95]], lines: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [3, 5], [2, 6]] },
  { stars: [[0, .9], [.35, .2], [.6, 0], [1, .35], [.8, .75]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]] },
  { stars: [[0, .6], [.2, .8], [.4, .6], [.6, .8], [.8, .6], [1, .8], [.5, .2]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [2, 6]] },
  { stars: [[0, .9], [.2, .6], [.45, .45], [.7, .35], [1, .6], [.85, .1]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [3, 5]] },
];

/** Directions on the dome for a sign's stars: spread over about 34° of sky, centred `azimuth` round and `lift` up. */
export function constellationDirs(sign: number, azimuth = Math.PI * .15, lift = .62, span = .6): T.Vector3[] {
  const shape = CONSTELLATIONS[(((Math.round(sign) - 1) % 12) + 12) % 12];
  return shape.stars.map(([u, v]) => {
    const az = azimuth + (u - .5) * span, el = lift + (v - .5) * span * .7;
    return new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  });
}

/** The island's constellation on the sky: faint lines and twinkling stars, following the camera like the dome. */
export function constellation(sign: number, strength: number) {
  const R = 28;
  const dirs = constellationDirs(sign).map(d => d.multiplyScalar(R));
  const shape = CONSTELLATIONS[(((Math.round(sign) - 1) % 12) + 12) % 12];
  const group = new T.Group();
  const lineGeo = new T.BufferGeometry().setFromPoints(shape.lines.flatMap(([a, b]) => [dirs[a], dirs[b]]));
  const lineMat = new T.LineBasicMaterial({ color: 0xbfd2ff, transparent: true, opacity: .5 * strength, depthTest: false, depthWrite: false, fog: false });
  const starGeo = new T.BufferGeometry().setFromPoints(dirs);
  starGeo.setAttribute("aPhase", new T.BufferAttribute(Float32Array.from(dirs, (_, i) => i * 2.39), 1));
  const time = { value: 0 };
  const starMat = new T.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uTime: time, uStrength: { value: strength } },
    vertexShader: `attribute float aPhase; uniform float uTime; varying float vTw;
      void main(){ vTw=.6+.4*sin(uTime*2.1+aPhase*3.7); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=9.*vTw; }`,
    fragmentShader: `uniform float uStrength; varying float vTw;
      void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.,.96,.86),smoothstep(.5,.0,d)*uStrength*vTw); }`,
  });
  group.add(new T.LineSegments(lineGeo, lineMat), new T.Points(starGeo, starMat));
  group.traverse(o => { o.renderOrder = -1; o.frustumCulled = false; });
  // The dome follows the camera; so does this, from the first child's render hook.
  group.children[0].onBeforeRender = (_r, _s, camera) => {
    group.position.copy(camera.position);
    group.updateMatrixWorld();
    time.value = (performance.now() * .001) % 1000;
  };
  group.visible = strength > .05;
  return {
    group,
    dispose() { lineGeo.dispose(); lineMat.dispose(); starGeo.dispose(); starMat.dispose(); },
  };
}

/* ---------- Easing from the last island to this one ---------- */

/** The colours that change between biomes. */
export interface Look { sun: number; sky: number; ground: number; rim: number; horizon: number; zenith: number; low: number; high: number; deep: number; shallow: number; foam: number }

export function lookOf(b: Biome): Look {
  const { sun, sky, ground, rim, horizon, zenith, low, high, deep, shallow, foam } = b;
  return { sun, sky, ground, rim, horizon, zenith, low, high, deep, shallow, foam };
}

/** Where the very first walk of a visit eases from: a soft neutral sea dusk. */
export const ARRIVAL: Look = { sun: 0xffe8d0, sky: 0xd0d8f0, ground: 0xa8a0c0, rim: 0xffc8a0, horizon: 0x8a86a8, zenith: 0x2a2c5a, low: 0x7a7aa4, high: 0x4a4c82, deep: 0x1a3a64, shallow: 0x58a6b8, foam: 0xf2fbff };

let lastLook: Look | null = null;

/** Smoothstep 0..1 over `ms`. */
export function easeAt(elapsed: number, ms = 2400): number {
  const k = Math.min(1, Math.max(0, elapsed / ms));
  return k * k * (3 - 2 * k);
}

/** Mixes two looks, channel by channel in linear colour. */
export function mixLook(a: Look, b: Look, k: number): Record<keyof Look, T.Color> {
  const out = {} as Record<keyof Look, T.Color>;
  for (const key of Object.keys(b) as (keyof Look)[]) out[key] = new T.Color(a[key]).lerp(new T.Color(b[key]), k);
  return out;
}

type Uniforms = Record<string, T.IUniform>;
/** Finds every material on the scene with any of the given colour uniforms (the dome, the sea). */
function shaderUniforms(scene: T.Object3D, names: string[]): Uniforms[] {
  const found: Uniforms[] = [];
  scene.traverse(o => {
    for (const m of [(o as T.Mesh).material].flat()) {
      if (m instanceof T.ShaderMaterial && names.some(n => m.uniforms[n]) && !found.includes(m.uniforms)) found.push(m.uniforms);
    }
  });
  return found;
}

/**
 * Eases the scene's light, fog, dome and sea from the last island's look to `biome`, over about 2.4 s.
 * `update(now)` returns false once done, so runWalk can stop calling it.
 */
export function biomeShift(scene: T.Scene, lights: { sun: T.DirectionalLight; hemi: T.HemisphereLight; rim: T.DirectionalLight }, biome: Biome, now = performance.now()) {
  const to = lookOf(biome), from = lastLook ?? ARRIVAL;
  lastLook = to;
  const ours = new Set(["horizon", "zenith", "low", "high", "deep", "shallow", "foamColor"]);
  const uniforms = shaderUniforms(scene, [...ours]);
  const fog = scene.fog as T.FogExp2 | null;
  const bg = scene.background instanceof T.Color ? scene.background : null;
  // Only domes made by atmosphere.ts carry `low`; Aries' own night dome keeps its colours.
  function set(k: number) {
    const c = mixLook(from, to, k);
    lights.sun.color.copy(c.sun);
    lights.hemi.color.copy(c.sky);
    lights.hemi.groundColor.copy(c.ground);
    lights.rim.color.copy(c.rim);
    fog?.color.copy(c.horizon);
    bg?.copy(c.horizon);
    for (const u of uniforms) {
      if (!u.low && !u.deep) continue;
      for (const key of ["horizon", "zenith", "low", "high", "deep", "shallow"] as const) u[key]?.value.copy(c[key]);
      u.foamColor?.value.copy(c.foam);
    }
  }
  set(0);
  return {
    update(t: number) {
      const k = easeAt(t - now);
      set(k);
      return k < 1;
    },
  };
}

/** For tests: forget the last island visited. */
export function resetBiomeMemory() { lastLook = null; }
