/**
 * Day/night and weather for the 3D island walks (20/12/2026).
 *
 * Sits on top of each walk's biome mood (biomes.ts + atmosphere.ts) and only nudges it, so every island keeps its
 * own character:
 * - Time of day (Morning, Golden Hour, Twilight, Starry Night) blends smoothly by the clock (skyCycleSetting.ts):
 *   sun height and warmth, light strength, shadow softness, sky and fog tint, dome stars, lantern and crystal glow,
 *   and bloom.
 * - Weather (Clear Breeze, Soft Drizzle, Shooting Star Shower): fog density, a light rain or shooting stars across
 *   the dome, and the rain and wind in the ambient sound (sfx.ts).
 * - Twilight and night fade in fireflies round the Starling.
 *
 * Islands that are already dusk or night (Aries, Cancer) feel it about half as strongly, so nights stay readable.
 * Mobile budget: no textures or models. Fireflies and rain are one points draw each (the PR 168 motes), shooting
 * stars are a few shader lines in the existing dome, and the per-frame work is a handful of colour copies.
 * Pure helpers (lookFor, soften, weatherLook) are tested in tests/sky-cycle.test.ts.
 */
import * as T from "three";
import type { Rig } from "./atmosphere";
import type { Glow } from "./walkFx";
import { motes } from "./walkFx";
import { ambientWeather } from "../sfx";
import { blendAt, hourFor, loadSky, weatherFor, type Blend, type Phase, type SkyPrefs, type Weather } from "./skyCycleSetting";

type RGB = [number, number, number];
/** Everything time of day changes. Multipliers are 1 at Morning, which is each biome's own look. */
export interface DayLook {
  /** Sun (or moon) height in degrees. */
  elev: number;
  sun: number; hemi: number; rim: number;
  sunTint: RGB; skyTint: RGB;
  shadowRadius: number;
  stars: number; glow: number; fireflies: number; bloom: number;
}

export const DAY_LOOKS: Record<Phase, DayLook> = {
  morning: { elev: 52, sun: 1, hemi: 1, rim: 1, sunTint: [1, 1, 1], skyTint: [1, 1, 1], shadowRadius: 3, stars: 0, glow: 1, fireflies: 0, bloom: 1 },
  golden: { elev: 16, sun: .95, hemi: .9, rim: 1.25, sunTint: [1.15, .88, .66], skyTint: [1.08, .9, .78], shadowRadius: 6, stars: 0, glow: 1.1, fireflies: 0, bloom: 1.05 },
  twilight: { elev: 7, sun: .5, hemi: .66, rim: .9, sunTint: [.85, .75, 1.05], skyTint: [.62, .58, .86], shadowRadius: 8, stars: .6, glow: 1.45, fireflies: .7, bloom: 1.12 },
  night: { elev: 38, sun: .3, hemi: .4, rim: .6, sunTint: [.62, .74, 1.15], skyTint: [.3, .34, .6], shadowRadius: 9, stars: 1, glow: 1.8, fireflies: 1, bloom: 1.2 },
};

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mix3 = (a: RGB, b: RGB, k: number): RGB => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];

export function mixLooks(a: DayLook, b: DayLook, k: number): DayLook {
  return {
    elev: mix(a.elev, b.elev, k), sun: mix(a.sun, b.sun, k), hemi: mix(a.hemi, b.hemi, k), rim: mix(a.rim, b.rim, k),
    sunTint: mix3(a.sunTint, b.sunTint, k), skyTint: mix3(a.skyTint, b.skyTint, k), shadowRadius: mix(a.shadowRadius, b.shadowRadius, k),
    stars: mix(a.stars, b.stars, k), glow: mix(a.glow, b.glow, k), fireflies: mix(a.fireflies, b.fireflies, k), bloom: mix(a.bloom, b.bloom, k),
  };
}

export function lookFor(b: Blend): DayLook {
  return mixLooks(DAY_LOOKS[b.from], DAY_LOOKS[b.to], b.k);
}

/** Islands that are already dark (biome night 0..1) feel the light and colour change less; stars, glow and fireflies stay. */
export function soften(look: DayLook, night = 0): DayLook {
  const s = 1 - .45 * Math.min(1, Math.max(0, night));
  const towardOne = (v: number) => 1 + (v - 1) * s;
  return {
    ...look,
    sun: towardOne(look.sun), hemi: towardOne(look.hemi), rim: towardOne(look.rim),
    sunTint: look.sunTint.map(towardOne) as RGB, skyTint: look.skyTint.map(towardOne) as RGB,
  };
}

export interface WeatherLook { fog: number; sun: number; tint: RGB; rain: number; meteors: number; wind: number }
export function weatherLook(w: Weather): WeatherLook {
  if (w === "drizzle") return { fog: 1.7, sun: .7, tint: [.9, .93, 1], rain: 1, meteors: 0, wind: .8 };
  if (w === "stars") return { fog: .9, sun: 1, tint: [1, 1, 1], rain: 0, meteors: 1, wind: .3 };
  return { fog: 1, sun: 1, tint: [1, 1, 1], rain: 0, meteors: 0, wind: .5 };
}

/** What the walk should look like right now, from the saved choices. */
export function skyNow(prefs: SkyPrefs = loadSky(), now = new Date()) {
  const blend = blendAt(hourFor(prefs.time, now));
  return { blend, look: lookFor(blend), weather: weatherFor(prefs.weather, now) };
}

/** Remembers a colour's own value (whatever the biome ease last set) and writes it back tinted, without compounding. */
class Tinted {
  private base: T.Color; private last: T.Color;
  constructor(private c: T.Color) { this.base = c.clone(); this.last = c.clone(); }
  apply(r: number, g: number, b: number) {
    if (!this.c.equals(this.last)) this.base.copy(this.c);
    this.c.setRGB(this.base.r * r, this.base.g * g, this.base.b * b);
    this.last.copy(this.c);
  }
}

/** The same for a number someone else may also be animating (crystal glow, lantern strength). */
interface Scaled { base: number; last: number }

export function skyCycle(scene: T.Scene, rig: Rig, { glow, motion, particles = 1, prefs = loadSky() }: { glow: () => (Glow | null); motion: boolean; particles?: number; prefs?: SkyPrefs }) {
  const night = rig.mood.biome?.night ?? (rig.mood.stars ? 1 : 0);
  const now = skyNow(prefs);
  const wx = weatherLook(now.weather);
  let look = soften(now.look, night);
  let target = look;
  const fog = scene.fog instanceof T.FogExp2 ? scene.fog : null;
  const fogBase = fog?.density ?? 0;
  const base = { sun: rig.sun.intensity, hemi: rig.hemi.intensity, rim: rig.rim.intensity };
  const from = new T.Vector3(...rig.mood.sunFrom);
  const azimuth = Math.atan2(from.x, from.z);

  // The colours that make the sky: fog, background, light tints, and the atmosphere dome and sea uniforms.
  const sky: Tinted[] = [], sunColours: Tinted[] = [];
  if (fog) sky.push(new Tinted(fog.color));
  if (scene.background instanceof T.Color) sky.push(new Tinted(scene.background));
  sunColours.push(new Tinted(rig.sun.color), new Tinted(rig.rim.color));
  const domes: Record<string, T.IUniform>[] = [];
  const seas: Record<string, T.IUniform>[] = [];
  scene.traverse(o => {
    for (const m of [(o as T.Mesh).material].flat()) {
      if (!(m instanceof T.ShaderMaterial) || !(m.uniforms.low || m.uniforms.deep)) continue;
      for (const key of ["horizon", "low", "high", "zenith", "deep", "shallow"]) if (m.uniforms[key]?.value instanceof T.Color) sky.push(new Tinted(m.uniforms[key].value));
      if (m.uniforms.low && !domes.includes(m.uniforms)) domes.push(m.uniforms);
      if (m.uniforms.sunDir && !seas.includes(m.uniforms)) seas.push(m.uniforms);
    }
  });
  const starBase = domes.map(u => (u.stars?.value as number) ?? 0);
  for (const u of domes) if (u.meteors) u.meteors.value = motion ? wx.meteors : 0;

  // Lanterns and crystals: point lights and glowing materials, found again every so often as models load in.
  const glowing = new Map<T.PointLight | T.MeshStandardMaterial, Scaled>();
  // Unlit bright warm pieces (the bazaar's gold lanterns) get brighter instead, so the bloom catches them more.
  const lamps = new Map<T.MeshBasicMaterial, Tinted>();
  function scan() {
    scene.traverse(o => {
      if (o instanceof T.PointLight && !glowing.has(o)) glowing.set(o, { base: o.intensity, last: o.intensity });
      if (!(o instanceof T.Mesh)) return;
      for (const m of [o.material].flat()) {
        if (m instanceof T.MeshBasicMaterial && !m.map && !m.transparent && !lamps.has(m)) {
          const { r, g, b } = m.color;
          if (r > .8 && g > .55 && b < g) lamps.set(m, new Tinted(m.color));
        }
        if (m instanceof T.MeshStandardMaterial && m.emissiveIntensity > 0 && m.emissive.getHex() !== 0 && !glowing.has(m)) glowing.set(m, { base: m.emissiveIntensity, last: m.emissiveIntensity });
      }
    });
  }
  scan();

  // Graphics quality (graphicsQuality.ts): fewer motes below High, and none on Low.
  const few = particles < 1, some = motion && particles >= .5;
  const fireflies = some ? motes(0xfff0a0, few, { flow: [0, .04, 0], sway: 1.1, size: 2.6, shape: "dot" }) : null;
  const fireflyColour = new T.Color(0xfff0a0);
  const rain = some && wx.rain ? motes(0xcfe0ff, few, { flow: [.35, -7, .15], sway: .05, size: 1.3, shape: "streak" }) : null;
  if (fireflies) scene.add(fireflies.points);
  if (rain) scene.add(rain.points);
  ambientWeather(wx.rain, wx.wind);

  const dir = new T.Vector3();
  let checked = 0, frames = 0, lastT = performance.now();
  function paint() {
    const e = T.MathUtils.degToRad(look.elev);
    dir.set(Math.sin(azimuth) * Math.cos(e), Math.sin(e), Math.cos(azimuth) * Math.cos(e));
    rig.aim(dir);
    for (const u of seas) u.sunDir.value.copy(dir);
    rig.sun.intensity = base.sun * look.sun * wx.sun;
    rig.hemi.intensity = base.hemi * look.hemi;
    rig.rim.intensity = base.rim * look.rim;
    rig.sun.shadow.radius = look.shadowRadius;
    const [sr, sg, sb] = look.sunTint, [kr, kg, kb] = look.skyTint, [wr, wg, wb] = wx.tint;
    for (const c of sunColours) c.apply(sr, sg, sb);
    for (const c of sky) c.apply(kr * wr, kg * wg, kb * wb);
    if (fog) fog.density = fogBase * wx.fog;
    domes.forEach((u, i) => { if (u.stars) u.stars.value = Math.max(starBase[i], look.stars); });
    for (const [thing, s] of glowing) {
      const now = thing instanceof T.PointLight ? thing.intensity : thing.emissiveIntensity;
      if (now !== s.last) s.base = now;
      s.last = s.base * look.glow;
      if (thing instanceof T.PointLight) thing.intensity = s.last; else thing.emissiveIntensity = s.last;
    }
    for (const c of lamps.values()) c.apply(look.glow, look.glow, look.glow);
    glow()?.boost(look.bloom);
    if (fireflies) {
      fireflies.points.visible = look.fireflies > .02;
      (fireflies.points.material as T.ShaderMaterial).uniforms.uColour.value.copy(fireflyColour).multiplyScalar(look.fireflies * 1.6);
    }
  }
  paint();

  return {
    weather: now.weather,
    blend: now.blend,
    look: () => look,
    /** Call once a frame after the biome ease: keeps the tints on top and follows the clock (or the slow cycle). */
    update(t: number, x: number, y: number, z: number, pixelRatio: number) {
      const dt = Math.min(.1, (t - lastT) / 1000);
      lastT = t;
      if (t - checked > 500) { checked = t; target = soften(skyNow(prefs).look, night); }
      look = mixLooks(look, target, Math.min(1, dt * 2));
      if (frames++ % 90 === 45) scan();
      paint();
      fireflies?.update(t, x, y - .9, z, pixelRatio);
      rain?.update(t, x, y + .4, z, pixelRatio);
    },
    dispose() {
      ambientWeather(0, .5);
      fireflies?.dispose();
      rain?.dispose();
    },
  };
}
