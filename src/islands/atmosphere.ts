/**
 * Shared light and air for the 3D island walks (20/12/2026 lighting upgrade).
 *
 * - Three-point stylized lighting: a warm sun that casts soft shadows, a cool sky-blue hemisphere bounce and a
 *   warm rim light from behind, in place of flat fill.
 * - Exponential fog matched to the camera's reach and tinted with the sky's horizon colour, so the far sea melts
 *   into the sky instead of ending at an edge.
 * - A shared ocean shader: animated normal ripples, foam that hugs each island's shore, and Fresnel sky reflections.
 * - Gem finish: glowing, clear-coated crystal for the collectible gems and climb crystals.
 *
 * Mobile budget: one shadow-casting light with a small map that follows the Starling, no post-processing,
 * no extra textures or models (the whole module is code). runWalk switches shadows off by itself on a slow phone.
 * Pure helpers (fogDensity, shoreBoxes, shadowSize) are tested in tests/atmosphere.test.ts.
 */
import * as T from "three";
import { biomeMood, type Biome } from "./biomes";

export interface Mood {
  /** Sky gradient: straight up, and at the horizon. The fog and the background use the horizon colour. */
  zenith: number;
  horizon: number;
  sun: number;
  sunPower: number;
  /** Direction the sun shines from (it is kept this way round the Starling as it walks). */
  sunFrom: [number, number, number];
  /** Hemisphere bounce: cool sky above, tinted ground below. */
  sky: number;
  ground: number;
  bounce: number;
  rim: number;
  rimPower: number;
  /** World distance at which the fog has swallowed nearly everything (about 97%). Keep it inside the camera's far plane (55). */
  haze: number;
  stars?: boolean;
  /** Zodiac sign 1 to 12 and its element's biome (biomes.ts): extra sky stops, sea tint, particles, constellation. */
  sign?: number;
  biome?: Biome;
}

/** One mood per walk: the walk's own sun direction and haze, dressed in its island's biome (biomes.ts).
 *  Aries = Fire (ember dusk), Taurus = Earth (misty emerald), Gemini = Air (pastel twilight), Cancer = Water (bioluminescent). */
export const MOODS = {
  camp: biomeMood({ sunFrom: [4, 7, 3], haze: 55 }, 1),
  garden: biomeMood({ sunFrom: [-3, 6, 3], haze: 40 }, 2),
  bazaar: biomeMood({ sunFrom: [-3, 6, 3], haze: 52 }, 3),
  cove: biomeMood({ sunFrom: [-4, 9, 2], haze: 75 }, 4),
} satisfies Record<string, Mood>;

/** FogExp2 density that leaves 3% of the scene showing at `haze` world units. */
export function fogDensity(haze: number): number {
  return Math.sqrt(-Math.log(0.03)) / haze;
}

/** Shadow map size: 1024, or 512 on small or low-core devices, which is still soft with the PCF blur. */
export function shadowSize(cores = typeof navigator === "undefined" ? 8 : navigator.hardwareConcurrency || 4, memory?: number): number {
  return cores <= 4 || (memory !== undefined && memory <= 3) ? 512 : 1024;
}

const SHADOW_HALF = 6;

export type Rig = ReturnType<typeof applyMood>;

/** Sets the scene's background, fog and three-point light rig, and (unless the walk draws its own) a sky dome. */
export function applyMood(scene: T.Scene, mood: Mood, { dome = true } = {}) {
  scene.background = new T.Color(mood.horizon);
  scene.fog = new T.FogExp2(mood.horizon, fogDensity(mood.haze));
  const size = shadowSize(undefined, typeof navigator === "undefined" ? undefined : (navigator as { deviceMemory?: number }).deviceMemory);
  const sun = new T.DirectionalLight(mood.sun, mood.sunPower);
  sun.castShadow = true;
  sun.shadow.mapSize.set(size, size);
  Object.assign(sun.shadow.camera, { left: -SHADOW_HALF, right: SHADOW_HALF, top: SHADOW_HALF, bottom: -SHADOW_HALF, near: 1, far: 34 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  sun.shadow.blurSamples = 8;
  const offset = new T.Vector3(...mood.sunFrom).normalize().multiplyScalar(16);
  sun.position.copy(offset);
  const hemi = new T.HemisphereLight(mood.sky, mood.ground, mood.bounce);
  // The rim sits behind and above the scene (the camera looks toward -z), catching tops and outlines.
  const rim = new T.DirectionalLight(mood.rim, mood.rimPower);
  rim.position.set(-3, 5, -10);
  const sky = dome ? skyDome(mood) : null;
  scene.add(sun, sun.target, hemi, rim);
  if (sky) scene.add(sky);
  const texel = (SHADOW_HALF * 2) / size;
  const snap = (v: number) => Math.round(v / texel) * texel;
  const rig = {
    sun, hemi, rim, sky, mood,
    /** Points the sun (or moon) from a new direction (skyCycle.ts moves it with the time of day). */
    aim(from: T.Vector3) {
      offset.copy(from).normalize().multiplyScalar(16);
      sun.position.copy(sun.target.position).add(offset);
    },
    /** Keeps the shadow box on the Starling (a little ahead, where the camera looks), snapped to whole texels so edges do not crawl. */
    follow(x: number, y: number, z: number) {
      sun.target.position.set(snap(x), snap(y), snap(z - 2));
      sun.position.copy(sun.target.position).add(offset);
      sun.target.updateMatrixWorld();
    },
    dispose() {
      sun.shadow.map?.dispose();
      if (sky) { sky.geometry.dispose(); (sky.material as T.Material).dispose(); }
    },
  };
  scene.userData.rig = rig;
  return rig;
}

export function rigOf(scene: T.Scene): Rig | undefined {
  return scene.userData.rig as Rig | undefined;
}

/** Sky stops from the horizon up. Without a biome, the two middle bands sit evenly between horizon and zenith. */
export function skyStops(mood: Mood): [number, number, number, number] {
  if (mood.biome) return [mood.horizon, mood.biome.low, mood.biome.high, mood.zenith];
  const h = new T.Color(mood.horizon), z = new T.Color(mood.zenith);
  return [mood.horizon, h.clone().lerp(z, 1 / 3).getHex(), h.clone().lerp(z, 2 / 3).getHex(), mood.zenith];
}

/** Camera-following procedural sky: a four-stop gradient (horizon colour = the fog), twinkling stars at twilight and night,
 *  and, by biome, slow aurora ribbons (Water) or drifting cloud bands (Air). One draw, no textures. */
export function skyDome(mood: Mood) {
  const [h, lo, hi, z] = skyStops(mood);
  const night = mood.biome ? mood.biome.night : mood.stars ? 1 : 0;
  const time = { value: 0 };
  const dome = new T.Mesh(new T.SphereGeometry(30, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: {
      horizon: { value: new T.Color(h) }, low: { value: new T.Color(lo) }, high: { value: new T.Color(hi) }, zenith: { value: new T.Color(z) },
      stars: { value: night }, meteors: { value: 0 }, aurora: { value: mood.biome?.aurora ?? 0 }, clouds: { value: mood.biome?.clouds ?? 0 }, time,
    },
    vertexShader: `varying vec3 v;
      void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 v;
      uniform vec3 horizon; uniform vec3 low; uniform vec3 high; uniform vec3 zenith;
      uniform float stars; uniform float meteors; uniform float aurora; uniform float clouds; uniform float time;
      void main(){
        vec3 d=normalize(v);
        float y=max(d.y,0.);
        vec3 col=mix(horizon,low,smoothstep(0.,.16,y));
        col=mix(col,high,smoothstep(.12,.42,y));
        col=mix(col,zenith,smoothstep(.36,.85,y));
        float az=atan(d.x,-d.z);
        if(clouds>0.){
          float band=sin(az*3.+time*.03+sin(az*7.-time*.05)*.6)*.5+.5;
          float c=smoothstep(.55,.95,band)*smoothstep(.04,.14,y)*smoothstep(.34,.16,y);
          col=mix(col,vec3(1.,.97,.98),c*clouds*.55);
        }
        if(aurora>0.){
          float wave=sin(az*4.+time*.12+sin(az*9.+time*.2)*.8);
          float ribbon=smoothstep(.12,0.,abs(y-.34-.07*wave))*(.55+.45*sin(az*13.-time*.4));
          col+=mix(vec3(.15,1.,.7),vec3(.55,.35,1.),smoothstep(-1.,1.,wave))*ribbon*aurora*.4;
        }
        vec3 p=d*170.;
        vec3 cell=floor(p);
        float r=fract(sin(dot(cell,vec3(12.9898,78.233,37.719)))*43758.5453);
        float tw=.55+.45*sin(time*(1.2+r*2.3)+r*40.);
        col+=stars*step(.985,r)*smoothstep(.1,.4,d.y)*smoothstep(.36,.05,length(fract(p)-.5))*vec3(.9,.88,.8)*fract(r*91.)*tw;
        // Shooting stars (skyCycle.ts weather): up to three short streaks at a time, each quiet most of its cycle.
        if(meteors>0.){
          vec2 q=vec2(az,y);
          for(int i=0;i<3;i++){
            float fi=float(i), cyc=(time+fi*1.9)/3.4, n=floor(cyc), f=fract(cyc);
            float h1=fract(sin(n*91.7+fi*13.1)*43758.5), h2=fract(sin(n*47.3+fi*7.7)*24634.6);
            vec2 a=vec2(h1*6.28-3.14,.42+h2*.4), dir2=normalize(vec2(h2>.5?-1.:1.,-.55));
            float life=f/.28;
            if(life>1.) continue;
            vec2 head=a+dir2*life*.5, tail=head-dir2*.16;
            vec2 pa=q-tail, ba=head-tail;
            float s=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);
            float line=smoothstep(.006,0.,length(pa-ba*s))*s*sin(life*3.1416);
            col+=vec3(1.,.95,.85)*line*meteors*1.6;
          }
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  }));
  dome.name = "sky-dome";
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  dome.onBeforeRender = (_r, _s, camera) => {
    dome.position.copy(camera.position);
    dome.updateMatrixWorld();
    time.value = (performance.now() * .001) % 1000;
  };
  return dome;
}

/** An island footprint for shoreline foam: centre x, z and half width, half depth. */
export type Shore = [number, number, number, number];
const NOWHERE: Shore = [1e4, 1e4, 1, 1];

/** Pads or trims to the shader's three shore boxes. */
export function shoreBoxes(shores: Shore[]): T.Vector4[] {
  return [0, 1, 2].map(i => new T.Vector4(...(shores[i] ?? NOWHERE)));
}

/** The ocean: ripples, shoreline foam around each island footprint, Fresnel sky reflections and a sun glint. Fogged like the rest. */
export function oceanMaterial(mood: Mood, { deep, shallow, shores }: { deep: number; shallow: number; shores: Shore[] }) {
  // The island's biome tints the sea (and, for Water, makes the foam glow) over the walk's own colours.
  const b = mood.biome;
  if (b) { deep = b.deep; shallow = b.shallow; }
  const sunDir = new T.Vector3(...mood.sunFrom).normalize();
  return new T.ShaderMaterial({
    fog: true,
    uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, {
      time: { value: 0 },
      deep: { value: new T.Color(deep) }, shallow: { value: new T.Color(shallow) },
      zenith: { value: new T.Color(mood.zenith) }, horizon: { value: new T.Color(mood.horizon) },
      sunColor: { value: new T.Color(mood.sun) }, sunDir: { value: sunDir },
      foamColor: { value: new T.Color(b?.foam ?? 0xf2fbff) }, glowFoam: { value: b?.glowFoam ?? 0 },
      boxes: { value: shoreBoxes(shores) },
    }]),
    vertexShader: `#include <common>
      #include <fog_pars_vertex>
      varying vec3 vWorld;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        vWorld=world.xyz;
        vec4 mvPosition=viewMatrix*world;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <fog_pars_fragment>
      uniform float time; uniform vec3 deep; uniform vec3 shallow; uniform vec3 zenith; uniform vec3 horizon;
      uniform vec3 sunColor; uniform vec3 sunDir; uniform vec3 foamColor; uniform float glowFoam; uniform vec4 boxes[3];
      varying vec3 vWorld;
      float box(vec2 p,vec4 b){ vec2 d=abs(p-b.xy)-b.zw+.4; return length(max(d,0.))+min(max(d.x,d.y),0.)-.4; }
      vec2 wave(vec2 p,vec2 dir,float f,float a,float s){ return dir*(a*f*cos(dot(dir,p)*f+time*s)); }
      void main(){
        vec2 p=vWorld.xz;
        float shore=min(min(box(p,boxes[0]),box(p,boxes[1])),box(p,boxes[2]));
        vec2 g=wave(p,vec2(.8,.6),1.7,.05,1.1)+wave(p,vec2(-.5,.87),2.9,.03,1.6)
          +wave(p,vec2(.97,-.24),5.3,.012,2.3)+wave(p,vec2(-.2,-.98),8.1,.007,3.1);
        vec3 n=normalize(vec3(-g.x,1.,-g.y));
        vec3 v=normalize(cameraPosition-vWorld);
        float fres=pow(1.-max(dot(n,v),0.),4.);
        vec3 r=reflect(-v,n);
        vec3 sky=mix(horizon,zenith,smoothstep(0.,.7,r.y));
        vec3 col=mix(mix(shallow,deep,smoothstep(0.,5.,shore)),sky,.12+.7*fres);
        col+=sunColor*pow(max(dot(r,sunDir),0.),90.)*.8;
        float wob=.07*sin(p.x*3.1+time*1.3)+.05*sin(p.y*4.3-time*1.7);
        float foam=1.-smoothstep(0.,.24,shore+wob);
        float lace=smoothstep(.7,1.,sin((shore+wob*3.-time*.3)*7.))*(1.-smoothstep(.05,.8,shore))*(.6+.4*sin(p.x*1.7+p.y*2.3));
        col=mix(col,foamColor,clamp(foam*.85+lace*.2,0.,1.));
        // Bioluminescence: the lace and a few sparkles out in the water glow (bright enough to bloom).
        float spark=step(.995,fract(sin(dot(floor(p*6.),vec2(12.99,78.23)))*43758.5))*(.5+.5*sin(time*2.+p.x*9.));
        col+=glowFoam*foamColor*(lace*.9+foam*.25+spark*.8);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** Glowing, clear-coated crystal. Keeps a model's own texture when there is one. Picks up the walk's sky reflections (runWalk). */
export function gemFinish(colour: number, { map = null as T.Texture | null, glow = .5, clear = false } = {}) {
  const material = new T.MeshPhysicalMaterial({
    color: map ? 0xffffff : colour, map, emissive: colour, emissiveIntensity: glow,
    roughness: .16, metalness: .05, clearcoat: 1, clearcoatRoughness: .06, specularIntensity: 1,
    flatShading: true, envMapIntensity: .9, transparent: clear, opacity: clear ? .82 : 1,
  });
  material.userData.skyEnv = true;
  return material;
}

/** Lets every lit mesh catch shadows, and the upright ones cast them. Flat slabs (ground, paths, water) only catch them,
 *  and anything marked `userData.shadow = false` (rooms the sun should not darken) never casts. */
export function shadeForShadows(root: T.Object3D) {
  root.updateMatrixWorld(true);
  const box = new T.Box3(), size = new T.Vector3();
  root.traverse(o => {
    if (!(o instanceof T.Mesh)) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!(m instanceof T.MeshStandardMaterial || m instanceof T.MeshLambertMaterial || m instanceof T.MeshPhongMaterial)) return;
    o.receiveShadow = true;
    let off = false;
    o.traverseAncestors(a => { if (a.userData.shadow === false) off = true; });
    if (off || o.userData.shadow === false) return;
    size.copy(box.setFromObject(o).getSize(size));
    const wide = Math.max(size.x, size.z);
    o.castShadow = !(size.y < .12 * wide && wide > 1.5) && Math.max(wide, size.y) > .1;
  });
}

/** A tiny sky reflection map, made once per walk from the mood's gradient, for the materials that ask for it. */
export function skyReflections(renderer: T.WebGLRenderer, scene: T.Scene, mood: Mood): T.Texture | null {
  const wanting: T.MeshStandardMaterial[] = [];
  scene.traverse(o => {
    if (!(o instanceof T.Mesh)) return;
    for (const m of [o.material].flat()) if (m.userData.skyEnv && m instanceof T.MeshStandardMaterial && !wanting.includes(m)) wanting.push(m);
  });
  if (!wanting.length) return null;
  const pmrem = new T.PMREMGenerator(renderer);
  const room = new T.Scene();
  const dome = skyDome({ ...mood, stars: false });
  dome.onBeforeRender = () => {};
  room.add(dome);
  const target = pmrem.fromScene(room, 0, .1, 100, { size: 64 });
  pmrem.dispose();
  dome.geometry.dispose();
  (dome.material as T.Material).dispose();
  for (const m of wanting) { m.envMap = target.texture; m.needsUpdate = true; }
  return target.texture;
}
