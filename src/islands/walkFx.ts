/**
 * Post-processing and environmental life for the 3D walks (20/12/2026).
 *
 * - Glow: an EffectComposer with a thresholded bloom (only bright things like gems, lanterns, the sun's glints and
 *   stars bloom) and ACES Filmic tone mapping. Off on low-end phones, switchable in Phone > Settings
 *   (walkGlowSetting.ts), and dropped by runWalk if the frame rate sags.
 * - Wind: a vertex-shader sway on leafy meshes (green or named like a plant), stronger towards their tops.
 * - Motes: floating dust or starlight specks around the Starling, moved entirely on the GPU.
 * - Ground: a soft contact-shadow blob texture and little dust puffs as the Starling steps.
 *
 * Mobile budget: the bloom renders at half size, motes are one draw call, puffs a pool of 8 sprites, and the wind
 * adds a few shader lines and no textures. Reduced motion stops the sway, motes and puffs.
 * Pure helpers (swayWeights, isLeafy, moteCount) are tested in tests/walk-fx.test.ts.
 */
import * as T from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { lowEndDevice } from "./walkGlowSetting";

/* ---------- Glow ---------- */

export interface Glow {
  render(): void;
  setSize(w: number, h: number): void;
  /** Scales the bloom strength (skyCycle.ts brightens it at twilight and night). */
  boost(k: number): void;
  dispose(): void;
}

/** Bloom + ACES. Tone mapping happens in the OutputPass, so the renderer itself stays NoToneMapping. */
export function glowPipeline(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, { strength = .38, radius = .32, threshold = .86, samples = lowEndDevice() ? 0 : 4 } = {}): Glow {
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new T.Vector2(1, 1), strength, radius, threshold);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  return {
    render: () => composer.render(),
    boost(k) { bloom.strength = strength * k; },
    setSize(w, h) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w, h);
    },
    dispose() {
      composer.dispose();
      bloom.dispose();
      renderer.toneMapping = T.NoToneMapping;
    },
  };
}

/* ---------- Wind ---------- */

const LEAFY_NAME = /leaf|leaves|tree|grass|flower|bush|foliage|plant|fern|blossom|petal|palm|reed|shrub|hedge|vine|ivy|sakura|cherry/i;

/** Plant-like: a plant word in the mesh, material or parent name, or a leafy green colour. */
export function isLeafy(names: string[], colour?: T.Color): boolean {
  if (names.some((n) => LEAFY_NAME.test(n))) return true;
  if (!colour) return false;
  const hsl = colour.getHSL({ h: 0, s: 0, l: 0 });
  return hsl.h > .17 && hsl.h < .47 && hsl.s > .25 && hsl.l > .12 && hsl.l < .7;
}

/** Per-vertex sway weight: 0 at the bottom of the shape, 1 at the top, eased so trunks and stems stay put. */
export function swayWeights(ys: ArrayLike<number>): Float32Array {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < ys.length; i++) { lo = Math.min(lo, ys[i]); hi = Math.max(hi, ys[i]); }
  const span = hi - lo || 1, out = new Float32Array(ys.length);
  for (let i = 0; i < ys.length; i++) out[i] = Math.pow((ys[i] - lo) / span, 1.6);
  return out;
}

const MAX_SWAY_RADIUS = 2.6;

export function windSway(time: { value: number }) {
  const patched = new Map<T.Material, T.Material>();
  const box = new T.Sphere();
  function weigh(geometry: T.BufferGeometry) {
    if (geometry.getAttribute("aSway")) return;
    const pos = geometry.getAttribute("position");
    const ys = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) ys[i] = pos.getY(i);
    geometry.setAttribute("aSway", new T.BufferAttribute(swayWeights(ys), 1));
  }
  function patch(source: T.Material): T.Material {
    let done = patched.get(source);
    if (done) return done;
    done = source.clone();
    done.onBeforeCompile = (shader) => {
      shader.uniforms.uWind = time;
      shader.vertexShader = "attribute float aSway;\nuniform float uWind;\n" + shader.vertexShader.replace("#include <project_vertex>", `
        vec4 swayW = modelMatrix * vec4( transformed, 1.0 );
        float swayK = aSway * 0.07;
        swayW.x += sin( uWind * 1.7 + swayW.x * 0.8 + swayW.z * 0.6 ) * swayK;
        swayW.z += cos( uWind * 1.3 + swayW.x * 0.5 ) * swayK * 0.6;
        vec4 mvPosition = viewMatrix * swayW;
        gl_Position = projectionMatrix * mvPosition;`);
    };
    done.customProgramCacheKey = () => "wind-sway";
    patched.set(source, done);
    patched.set(done, done);
    return done;
  }
  /** Looks for new leafy meshes (models load in late, so runWalk calls this every so often). */
  function scan(root: T.Object3D) {
    root.traverse((o) => {
      if (!(o instanceof T.Mesh) || o instanceof T.InstancedMesh || o.userData.wind !== undefined) return;
      const m = o.material;
      o.userData.wind = false;
      if (Array.isArray(m) || !(m instanceof T.MeshStandardMaterial || m instanceof T.MeshLambertMaterial || m instanceof T.MeshPhongMaterial)) return;
      if (o.geometry.boundingSphere === null) o.geometry.computeBoundingSphere();
      box.copy(o.geometry.boundingSphere!).applyMatrix4(o.matrixWorld);
      if (box.radius > MAX_SWAY_RADIUS) return;
      const names = [o.name, m.name, o.parent?.name ?? "", o.parent?.parent?.name ?? ""];
      if (!isLeafy(names, m.color)) return;
      weigh(o.geometry);
      o.material = patch(m);
      o.userData.wind = true;
    });
  }
  return {
    scan,
    dispose() { for (const [from, to] of patched) if (from !== to) to.dispose(); patched.clear(); },
  };
}

/* ---------- Motes ---------- */

export function moteCount(low: boolean): number { return low ? 45 : 90; }

/** How the motes move and look. The default is PR 168's slow drifting dust; biomes (biomes.ts) pass embers, petals, bubbles or wisps. */
export interface MoteStyle { flow?: [number, number, number]; sway?: number; size?: number; shape?: "dot" | "petal" | "ring" | "streak" }
const SHAPES = { dot: 0, petal: 1, ring: 2, streak: 3 };

export function motes(colour: number, low = lowEndDevice(), { flow = [.12, .06, 0], sway = .6, size = 1, shape = "dot" }: MoteStyle = {}) {
  const n = moteCount(low), box = new T.Vector3(14, 4.5, 14);
  const seed = new Float32Array(n * 3), phase = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    seed.set([Math.random() * box.x, Math.random() * box.y, Math.random() * box.z], i * 3);
    phase[i] = Math.random() * 6.283;
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(seed, 3));
  geometry.setAttribute("aPhase", new T.BufferAttribute(phase, 1));
  const uniforms = { uTime: { value: 0 }, uCentre: { value: new T.Vector3() }, uBox: { value: box }, uColour: { value: new T.Color(colour) }, uScale: { value: 1 },
    uFlow: { value: new T.Vector3(...flow) }, uSway: { value: sway }, uSize: { value: size }, uShape: { value: SHAPES[shape] } };
  const material = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `
      attribute float aPhase; uniform float uTime; uniform vec3 uCentre; uniform vec3 uBox; uniform float uScale;
      uniform vec3 uFlow; uniform float uSway; uniform float uSize; varying float vFade; varying float vSpin;
      void main(){
        vec3 p = position + uFlow * uTime + vec3( sin( uTime * .23 + aPhase ) * uSway, sin( uTime * .5 + aPhase ) * uSway * .25, cos( uTime * .19 + aPhase ) * uSway );
        p = mod( p - uCentre + uBox * .5, uBox ) + uCentre - uBox * .5;
        vec4 mv = modelViewMatrix * vec4( p, 1.0 );
        gl_Position = projectionMatrix * mv;
        vFade = ( .55 + .45 * sin( uTime * 1.3 + aPhase * 3. ) ) * smoothstep( 16., 3., -mv.z );
        gl_PointSize = uScale * uSize * ( 2.2 + 1.4 * fract( aPhase ) ) * 10. / -mv.z;
        vSpin = uTime * .7 + aPhase;
      }`,
    fragmentShader: `
      uniform vec3 uColour; uniform float uShape; varying float vFade; varying float vSpin;
      void main(){
        vec2 q = gl_PointCoord - .5;
        float a;
        if( uShape > 2.5 ) a = smoothstep( .09, 0., abs( q.x ) ) * smoothstep( .5, .15, abs( q.y ) ) * .7;
        else if( uShape > 1.5 ) { float d = length( q ); a = smoothstep( .5, .38, d ) * ( .35 + .65 * smoothstep( .22, .4, d ) ); }
        else if( uShape > .5 ) { float c = cos( vSpin ), s = sin( vSpin ); vec2 r = vec2( c * q.x - s * q.y, s * q.x + c * q.y ); a = smoothstep( .5, .2, length( r * vec2( 1., 2.3 ) ) ); }
        else a = smoothstep( .5, .05, length( q ) );
        gl_FragColor = vec4( uColour, a * vFade * .8 );
      }`,
  });
  const points = new T.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 5;
  return {
    points,
    update(t: number, x: number, y: number, z: number, pixelRatio: number) {
      uniforms.uTime.value = (t * .001) % 1000;
      uniforms.uCentre.value.set(x, y + 1.6, z);
      uniforms.uScale.value = pixelRatio;
    },
    dispose() { geometry.dispose(); material.dispose(); },
  };
}

/* ---------- Ground: contact shadows and dust puffs ---------- */

function radial(inner: string, outer: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  if (g) {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, inner);
    grad.addColorStop(.55, inner.replace(/[\d.]+\)$/, (a) => String(parseFloat(a) * .55) + ")"));
    grad.addColorStop(1, outer);
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  return new T.CanvasTexture(c);
}

let blobTexture: T.CanvasTexture | undefined;
/** A soft, feathered dark disc for under feet: shared, so every walker and NPC blob costs one texture. */
export function contactTexture() {
  return blobTexture ??= radial("rgba(25,13,40,1)", "rgba(25,13,40,0)");
}

/** A contact shadow for a standing sprite (an NPC): a flat soft disc at its feet. */
export function contactShadow(width: number, opacity = .42) {
  const blob = new T.Mesh(new T.PlaneGeometry(width, width * .55), new T.MeshBasicMaterial({ map: contactTexture(), transparent: true, opacity, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  blob.renderOrder = 1;
  blob.userData.shadow = false;
  return blob;
}

export function dustPuffs(colour: number) {
  const texture = radial("rgba(255,255,255,.9)", "rgba(255,255,255,0)");
  const group = new T.Group();
  const pool = Array.from({ length: 8 }, () => {
    const s = new T.Sprite(new T.SpriteMaterial({ map: texture, color: colour, transparent: true, depthWrite: false, opacity: 0 }));
    s.visible = false;
    group.add(s);
    return { s, born: -1, x: 0, y: 0, z: 0 };
  });
  let next = 0;
  return {
    group,
    puff(t: number, x: number, y: number, z: number) {
      const p = pool[next++ % pool.length];
      Object.assign(p, { born: t, x: x + (Math.random() - .5) * .14, y, z: z + (Math.random() - .5) * .14 });
      p.s.visible = true;
    },
    update(t: number) {
      for (const p of pool) {
        if (p.born < 0) continue;
        const k = (t - p.born) / 600;
        if (k >= 1) { p.born = -1; p.s.visible = false; continue; }
        const size = .12 + .3 * k;
        p.s.scale.set(size, size * .75, 1);
        p.s.position.set(p.x, p.y + .04 + .12 * k, p.z);
        p.s.material.opacity = .3 * (1 - k);
      }
    },
    dispose() { texture.dispose(); for (const p of pool) p.s.material.dispose(); },
  };
}
