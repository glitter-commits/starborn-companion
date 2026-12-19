import * as T from "three";
import { crater } from "./campPath";

/** The camp ledge (where the old flat slab sat) and the volcano's foot keep the walk height; past them the rock falls away to a lava plain. */
const LEDGE = { x: 0.9, z: 0.5, halfX: 3.775, halfZ: 3.7, top: -0.44 };
const CONE_FOOT = 7.55;
/** Horizon colour: the fog uses it too, so far ground melts into the sky instead of ending at an edge. */
export const HORIZON = 0x4d2633;

const wave = (x: number, z: number) =>
  Math.sin(x * 1.7 + Math.sin(z * 0.9) * 1.3) * 0.5 + Math.sin(z * 1.3 + x * 0.6) * 0.35 + Math.sin((x + z) * 3.1) * 0.15;

/** How far (x, z) is outside the ledge and the volcano's foot; 0 on them. */
export function offLedge(x: number, z: number): number {
  const dx = Math.max(Math.abs(x - LEDGE.x) - LEDGE.halfX, 0);
  const dz = Math.max(Math.abs(z - LEDGE.z) - LEDGE.halfZ, 0);
  const cone = Math.max(Math.hypot(x - crater.x, z - crater.z) - CONE_FOOT, 0);
  return Math.min(Math.hypot(dx, dz), cone);
}

/** Ground height: flat at the walk height on the ledge, a rocky drop off its lip, then a rolling ash plain far below. */
export function groundHeight(x: number, z: number): number {
  const d = offLedge(x, z);
  if (d < 0.7) return LEDGE.top;
  const lip = LEDGE.top - (d - 0.7) * 1.25 + 0.12 * wave(x * 2.3, z * 2.3);
  const plain = -1.85 + 0.3 * wave(x * 0.33, z * 0.33);
  return Math.min(LEDGE.top, Math.max(plain, lip));
}

function groundColour(x: number, z: number, y: number, out: T.Color) {
  const speck = 0.5 + 0.5 * wave(x * 4.1, z * 4.1);
  if (y >= LEDGE.top - 0.01) { // dusty camp ledge with darker grit patches
    out.setHex(0x5e444c).multiplyScalar(0.78 + 0.34 * speck);
    return wave(x * 0.9 + 3, z * 0.9) > 0.55 ? out.lerp(new T.Color(0x3f2d38), 0.45) : out;
  }
  const t = Math.min(1, (LEDGE.top - y) / 1.2);
  out.setHex(0x47333f).lerp(new T.Color(0x2a1d2a), t).multiplyScalar(0.8 + 0.35 * speck);
  if (speck > 0.93 && t > 0.6) out.lerp(new T.Color(0x8a5a52), 0.5); // warm ash flecks
  return out;
}

function ground(): T.Mesh {
  const geo = new T.PlaneGeometry(90, 90, 150, 150);
  geo.rotateX(-Math.PI / 2);
  geo.translate(1, 0, -3);
  const pos = geo.getAttribute("position");
  const colours = new Float32Array(pos.count * 3);
  const c = new T.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = groundHeight(x, z);
    pos.setY(i, y);
    groundColour(x, z, y, c).toArray(colours, i * 3);
  }
  geo.setAttribute("color", new T.BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  return new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
}

/** Boulders on the slope and plain, kept off the ledge. */
function boulders(): T.InstancedMesh {
  const spots: T.Vector3[] = [];
  for (let i = 0; spots.length < 46 && i < 400; i++) {
    const a = i * 2.399, r = 6 + (i * 7.3) % 20;
    const x = 1 + Math.cos(a) * r, z = -3 + Math.sin(a) * r;
    if (offLedge(x, z) > 1.3) spots.push(new T.Vector3(x, groundHeight(x, z), z));
  }
  const rocks = new T.InstancedMesh(new T.DodecahedronGeometry(1, 0), new T.MeshStandardMaterial({ color: 0x3b2b37, flatShading: true, roughness: 1 }), spots.length);
  const m = new T.Matrix4(), q = new T.Quaternion();
  spots.forEach((p, i) => {
    const s = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(i * 12.9));
    q.setFromEuler(new T.Euler(i, i * 1.7, i * 0.3));
    m.compose(p.clone().setY(p.y + s * 0.2), q, new T.Vector3(s * 1.3, s * 0.75, s));
    rocks.setMatrixAt(i, m);
  });
  return rocks;
}

/** Glowing lava creeks winding across the plain below the ledge. */
function creeks(): T.Mesh[] {
  const glow = new T.MeshBasicMaterial({ color: 0xff6a1f });
  const paths = [[[-8, 7], [-9.5, 1], [-8.6, -4], [-11, -9]], [[10.5, 6], [12, 1], [13, -3], [14.5, -8]], [[-4, 9], [1, 11], [6, 9.5], [9, 13]]];
  return paths.map((pts, i) => {
    const curve = new T.CatmullRomCurve3(pts.map(([x, z]) => new T.Vector3(x, 0, z)));
    const along = curve.getPoints(40).map(p => p.setY(groundHeight(p.x, p.z) + 0.02));
    const tube = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(along), 80, 0.09 + 0.03 * i, 5), i ? glow.clone() : glow);
    tube.scale.y = 0.35;
    return tube;
  });
}

/** A ring of far peaks so the horizon is mountains, not a cut-off edge. */
function peaks(): T.InstancedMesh {
  const count = 16;
  const ring = new T.InstancedMesh(new T.ConeGeometry(1, 1, 6), new T.MeshStandardMaterial({ color: 0x2c1d2d, flatShading: true, roughness: 1 }), count);
  const m = new T.Matrix4(), q = new T.Quaternion();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.sin(i * 3) * 0.15, r = 27 + 4 * Math.sin(i * 5.1);
    const w = 4 + 2.5 * (0.5 + 0.5 * Math.sin(i * 7.7)), h = 3.5 + 3 * (0.5 + 0.5 * Math.cos(i * 4.3));
    q.setFromEuler(new T.Euler(0, i, 0));
    m.compose(new T.Vector3(1 + Math.cos(a) * r, -1.9 + h / 2, -3 + Math.sin(a) * r), q, new T.Vector3(w, h, w));
    ring.setMatrixAt(i, m);
  }
  return ring;
}

/** Everything around the camp ledge: the ground, boulders, lava creeks and distant peaks. */
export function surroundings(): T.Object3D[] {
  return [ground(), boulders(), ...creeks(), peaks()];
}

/** Night sky dome that follows the camera: violet overhead, ember glow on the horizon behind the volcano, and stars. */
export function nightSky() {
  const dome = new T.Mesh(new T.SphereGeometry(30, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, depthTest: false,
    uniforms: { horizon: { value: new T.Color(HORIZON).convertLinearToSRGB() } },
    vertexShader: `varying vec3 v;
      void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 v;
      uniform vec3 horizon;
      void main(){
        vec3 d=normalize(v);
        float h=d.y;
        vec3 col=mix(horizon,vec3(.17,.07,.22),smoothstep(0.,.25,h));
        col=mix(col,vec3(.035,.02,.09),smoothstep(.2,.75,h));
        float toward=max(0.,dot(normalize(d.xz+1e-4),vec2(0.,-1.)));
        col+=vec3(.42,.13,.04)*pow(toward,5.)*exp(-max(h,0.)*7.);
        vec3 p=d*170.;
        float r=fract(sin(dot(floor(p),vec3(12.9898,78.233,37.719)))*43758.5453);
        float star=step(.982,r)*smoothstep(.06,.3,h)*smoothstep(.36,.05,length(fract(p)-.5));
        col+=star*vec3(1.,.93,.85)*(.45+.55*fract(r*91.));
        gl_FragColor=vec4(col,1.);
      }`,
  }));
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  dome.onBeforeRender = (_r, _s, camera) => { dome.position.copy(camera.position); dome.updateMatrixWorld(); };
  return dome;
}

/** Soft smoke puffs rising out of the crater, lit orange from below. */
export function smokePlume() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d");
  if (g) {
    const fill = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fill.addColorStop(0, "rgba(255,255,255,.9)");
    fill.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = fill;
    g.fillRect(0, 0, 64, 64);
  }
  const texture = new T.CanvasTexture(canvas);
  const ash = new T.Color(0x6e5864), ember = new T.Color(0xff8a3c);
  const puffs = Array.from({ length: 10 }, () => new T.Sprite(new T.SpriteMaterial({ map: texture, transparent: true, depthWrite: false })));
  function update(t: number) {
    puffs.forEach((puff, i) => {
      const k = (t * 0.00006 + i / puffs.length) % 1;
      puff.position.set(crater.x + Math.sin(i * 2.1 + k * 3) * 0.5 * k, 2.8 + k * 5.5, crater.z + Math.cos(i * 1.3) * 0.4 * k);
      puff.scale.setScalar(0.9 + k * 3.2);
      puff.material.color.copy(ember).lerp(ash, Math.min(1, k * 2.5));
      puff.material.opacity = 0.55 * Math.min(1, k * 6) * (1 - k);
    });
  }
  update(0);
  return {
    puffs, update,
    dispose() { texture.dispose(); puffs.forEach(p => p.material.dispose()); },
  };
}

/** Where the crystal clusters sit: beside the trail up the cone (never on it), at the rim, and by the lava creeks. */
export const CLIMB_SPOTS: { x: number; z: number; colour: string; size: number }[] = [
  { x: 5.4, z: 2.6, colour: "green", size: 0.5 },
  { x: 3.0, z: -0.6, colour: "silver", size: 0.6 },
  { x: 6.1, z: -0.7, colour: "clear", size: 0.7 },
  { x: 2.6, z: -2.2, colour: "blue", size: 0.7 },
  { x: 5.9, z: -2.7, colour: "gold", size: 0.7 },
  { x: 3.2, z: -3.0, colour: "purple", size: 0.65 },
  { x: 5.3, z: -4.9, colour: "clear", size: 0.9 },
  { x: -8.6, z: 2, colour: "purple", size: 0.85 },
  { x: 11.6, z: 0, colour: "blue", size: 0.85 },
  { x: -9.2, z: -5, colour: "green", size: 0.8 },
  { x: 12.8, z: -5, colour: "gold", size: 0.8 },
  { x: -7.4, z: 6.4, colour: "silver", size: 0.75 },
];

const GEM_COLOURS: Record<string, number> = { silver: 0xc9d3dc, gold: 0xf2b544, clear: 0xe8f4ff, blue: 0x5fb8ff, purple: 0xa56cf0, green: 0x4fd68f };

/** Splits the crystal pack into one centred, upright cluster per colour (crystal plus its stone base), lit from within. */
export function crystalClusters(pack: T.Object3D): Map<string, T.Group> {
  pack.updateMatrixWorld(true);
  const sets = new Map<string, T.Group>();
  pack.traverse(o => {
    const m = /^crystal-(\w+?)(-stone)?$/.exec(o.name);
    if (!m || !(o instanceof T.Mesh)) return;
    const set = sets.get(m[1]) ?? new T.Group();
    sets.set(m[1], set);
    const piece = new T.Mesh(o.geometry, o.material);
    piece.applyMatrix4(o.matrixWorld);
    if (!m[2]) { // the pack ships its gems uncoloured, so each cluster gets its own glowing colour
      const colour = new T.Color(GEM_COLOURS[m[1]] ?? 0xffffff);
      piece.material = new T.MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: 0.4, roughness: 0.25, metalness: 0.1, flatShading: true,
        transparent: m[1] === "clear", opacity: m[1] === "clear" ? 0.8 : 1 });
    }
    set.add(piece);
  });
  for (const set of sets.values()) {
    const box = new T.Box3().setFromObject(set), size = box.getSize(new T.Vector3()), mid = box.getCenter(new T.Vector3());
    const holder = new T.Group();
    set.children.slice().forEach(c => { c.position.sub(new T.Vector3(mid.x, box.min.y, mid.z)); holder.add(c); });
    holder.scale.setScalar(1 / Math.max(size.y, 0.001));
    set.add(holder);
  }
  return sets;
}
