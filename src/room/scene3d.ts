import {
  AmbientLight, BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, Group,
  Line, LineBasicMaterial, LineSegments, Mesh, MeshLambertMaterial, PerspectiveCamera,
  PlaneGeometry, PointLight, Points, PointsMaterial, Raycaster, Scene, SphereGeometry, TorusGeometry, Vector2,
  Vector3, WebGLRenderer, type Material, type Object3D, MeshBasicMaterial, MeshStandardMaterial, PMREMGenerator, SRGBColorSpace, Texture, DoubleSide,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { CITIES } from "../places";
import { addParts, avatarMat } from "./avatarMesh";
import { freeGpu, loadPart } from "./companion3d";
import { CENTREPIECE_CUTOUT, CENTREPIECE_GLB, CRADLE, createCentrepieceGate, cutoutPlacement, type CentrepieceMode } from "./centrepiece";
import { ARM, AVATAR_SCALE, avatarParts, roleHex, type AvatarLook } from "./bigThreeAvatar";
import { arcPoints, latLonToVector, SLOT_POS, type ColorVar, type GlobeArc, type GlobePin, type Part, type RoomScene } from "./roomData";

export { createPaintedCompanion3d, type CompanionHandle } from "./companion3d";

/** Lazy 3D chunk. Only loaded by roomView when the player opens Sky & Room or Shared Sky. Built-in geometry, plus the painted-room pilot's sculpted companion, which lives in companion3d.ts and is re-exported here so it stays in this one lazy chunk. */

export type Handle = { dispose(): void };
export type RoomHandle = Handle & { setLook(room: RoomScene): void; setCloseUp(on: boolean): void };

/** Room camera, and the close-up used while the Colours picker is open. Pure numbers, so tests can check the framing. */
export const ROOM_CAMERA = { pos: [4.4, 3.9, 5.3] as const, target: [0, 0.8, 0] as const };
export const CLOSE_UP = { standing: [-0.35, 0.8, 0.75] as const, asleep: [-1.35, 0.45, 1.1] as const, distance: 3.3, narrowDistance: 4.1 };

/** Where the close-up camera sits and looks: on the avatar, from the same direction as the room camera. */
export function closeUpView(asleep: boolean, aspect: number): { pos: [number, number, number]; target: [number, number, number] } {
  const target = [...(asleep ? CLOSE_UP.asleep : CLOSE_UP.standing)] as [number, number, number];
  const dir = ROOM_CAMERA.pos.map((v, i) => v - ROOM_CAMERA.target[i]!) as [number, number, number];
  const len = Math.hypot(...dir) || 1;
  const dist = aspect < 0.95 ? CLOSE_UP.narrowDistance : CLOSE_UP.distance;
  return { pos: target.map((v, i) => v + (dir[i]! / len) * dist) as [number, number, number], target };
}
type Opts = { reducedMotion: boolean; onLost: () => void };

function cssColor(name: ColorVar): Color {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888888";
  return new Color(value);
}

const mats = new Map<string, MeshLambertMaterial>();
function mat(name: ColorVar): MeshLambertMaterial {
  const key = `${name}|${document.documentElement.dataset.theme ?? ""}`;
  let found = mats.get(key);
  if (!found) {
    found = new MeshLambertMaterial({ color: cssColor(name), flatShading: true });
    mats.set(key, found);
  }
  return found;
}

function partMesh(part: Part): Mesh {
  const [a = 0.1, b = 0.1, c = 0.1] = part.size;
  const geometry =
    part.shape === "box" ? new BoxGeometry(a, b, c)
    : part.shape === "cyl" ? new CylinderGeometry(a, a, b, 12)
    : part.shape === "sphere" ? new SphereGeometry(a, 12, 8)
    : part.shape === "cone" ? new ConeGeometry(a, b, 10)
    : new TorusGeometry(a, b, 6, 20);
  const mesh = new Mesh(geometry, mat(part.color));
  mesh.position.set(part.pos[0], part.pos[1], part.pos[2]);
  return mesh;
}

function makeRenderer(canvas: HTMLCanvasElement, opts: Opts): WebGLRenderer {
  const desktop = window.matchMedia("(min-width: 900px)").matches;
  const renderer = new WebGLRenderer({ canvas, antialias: desktop, powerPreference: "low-power", alpha: false });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    opts.onLost();
  }, { once: true });
  return renderer;
}

/** Renders only while on screen and the tab is shown, at about 30 fps. Reduced motion: one still frame per change. */
function runLoop(canvas: HTMLCanvasElement, renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, opts: Opts, tick: (t: number) => void): { dispose(): void; redraw(): void } {
  let visible = true;
  let frame = 0;
  let last = 0;
  let disposed = false;
  const size = () => {
    const width = canvas.clientWidth || 320;
    const height = canvas.clientHeight || 320;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const draw = (time: number) => {
    tick(opts.reducedMotion ? 0 : time / 1000);
    renderer.render(scene, camera);
  };
  const loop = (time: number) => {
    if (disposed) return;
    frame = 0;
    if (!visible || document.visibilityState === "hidden") return;
    if (time - last >= 33) {
      last = time;
      draw(time);
    }
    frame = requestAnimationFrame(loop);
  };
  const start = () => {
    if (opts.reducedMotion) draw(0);
    else if (!frame) frame = requestAnimationFrame(loop);
  };
  const observer = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    if (visible) start();
  });
  observer.observe(canvas);
  const onVisibility = () => {
    if (document.visibilityState === "visible") start();
  };
  document.addEventListener("visibilitychange", onVisibility);
  const resize = new ResizeObserver(() => {
    size();
    draw(performance.now());
  });
  resize.observe(canvas);
  size();
  draw(0);
  start();
  return {
    redraw: () => draw(performance.now()),
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      scene.traverse((node: Object3D) => {
        if (node instanceof Mesh || node instanceof Line || node instanceof Points) node.geometry.dispose();
      });
      renderer.dispose();
    },
  };
}

/* ---------- Big Three avatar (Kojima's A+B Hybrid). Part lists come from bigThreeAvatar.ts ---------- */

function arm(side: -1 | 1, look: AvatarLook): Group {
  const pivot = new Group();
  const limb = new Mesh(new CylinderGeometry(ARM.radius, ARM.radius, ARM.length, 12), avatarMat(roleHex("sun", look), 0));
  limb.position.y = -ARM.length / 2;
  const hand = new Mesh(new SphereGeometry(ARM.radius * 1.2, 10, 6), avatarMat(roleHex("moon", look), 0));
  hand.position.y = -ARM.length;
  pivot.add(limb, hand);
  pivot.position.set(side * ARM.x, ARM.shoulderY, 0);
  return pivot;
}

type Figure = { figure: Group; ground: Group; charm: Group };

/** One companion: the figure (core, Sun body, Moon crest, Rising halo and charm, arms), plus the ground ring as its own group. */
function avatar(room: RoomScene): Figure {
  const look = room.look;
  const parts = avatarParts(look);
  const figure = new Group();
  const inner = new Group();
  inner.scale.setScalar(AVATAR_SCALE);
  addParts(inner, parts.core, look);
  addParts(inner, parts.body, look);
  addParts(inner, parts.crest, look);
  const halo = new Group();
  halo.name = "aura-halo";
  addParts(halo, parts.halo, look);
  const charm = new Group();
  charm.name = "charm";
  addParts(charm, parts.charm, look);
  inner.add(halo, charm);

  // Arms tucked close; posture and pose only change how far they swing.
  const armL = arm(-1, look);
  const armR = arm(1, look);
  if (room.avatar.posture === "folded") {
    armL.position.set(-0.2, 0.98, 0.3);
    armL.rotation.z = Math.PI / 2.1;
    armR.position.set(0.2, 0.9, 0.32);
    armR.rotation.z = -Math.PI / 2.1;
  } else {
    const lift = room.avatar.posture === "bouncy" ? 0.5 : room.avatar.pose === "busy" ? 0.9 : 0.1;
    armL.rotation.z = -lift;
    armR.rotation.z = lift;
    if (room.avatar.pose === "busy") armR.rotation.x = -0.9;
  }
  inner.add(armL, armR);
  figure.add(inner);

  // Busy pose: a small open notebook held in front, so "a notebook in their hands" is really there.
  if (room.avatar.held === "notebook") {
    const held = new Group();
    held.name = "held-notebook";
    const cover = new Mesh(new BoxGeometry(0.3, 0.22, 0.025), mat("--ink"));
    const pageL = new Mesh(new BoxGeometry(0.13, 0.19, 0.012), mat("--gold"));
    pageL.position.set(-0.07, 0.005, 0.018);
    const pageR = pageL.clone();
    pageR.position.x = 0.07;
    held.add(cover, pageL, pageR);
    held.position.set(0.02, 0.74, 0.4);
    held.rotation.x = -0.55;
    figure.add(held);
  }

  const ground = new Group();
  ground.name = "aura-ground";
  const groundInner = new Group();
  groundInner.scale.setScalar(AVATAR_SCALE);
  addParts(groundInner, parts.ground, look);
  ground.add(groundInner);
  return { figure, ground, charm };
}

export function createRoom3d(canvas: HTMLCanvasElement, room: RoomScene, opts: Opts): RoomHandle {
  const renderer = makeRenderer(canvas, opts);
  const scene = new Scene();
  scene.background = cssColor("--field");
  const camera = new PerspectiveCamera(36, 1, 0.1, 50);
  camera.position.set(4.4, 3.9, 5.3);
  camera.lookAt(0, 0.8, 0);

  scene.add(new AmbientLight(0xffffff, room.night ? 0.95 : 1.6));
  const sun = new DirectionalLight(room.night ? cssColor("--air") : 0xffffff, room.night ? 0.6 : 1.6);
  sun.position.set(room.night ? -2 : 3, 6, room.night ? -3 : 4);
  scene.add(sun);
  const lamp = new PointLight(cssColor("--ember"), room.night ? 6 : 1.5, 6);
  lamp.position.set(-1, 2.2, -0.6);
  scene.add(lamp);

  const floor = new Mesh(new BoxGeometry(4, 0.12, 4), mat("--line"));
  floor.position.y = -0.06;
  const back = new Mesh(new BoxGeometry(4, 2.8, 0.12), mat("--panel"));
  back.position.set(0, 1.4, -2.06);
  const left = new Mesh(new BoxGeometry(0.12, 2.8, 4), mat("--panel"));
  left.position.set(-2.06, 1.4, 0);
  const rug = new Mesh(new CylinderGeometry(1.1, 1.1, 0.02, 24), mat(room.rug));
  rug.position.set(0.1, 0.01, 0.5);
  scene.add(floor, back, left, rug);
  const trim = new LineSegments(
    new BufferGeometry().setFromPoints([new Vector3(-2, 0.01, -2), new Vector3(2, 0.01, -2), new Vector3(-2, 0.01, -2), new Vector3(-2, 0.01, 2), new Vector3(-2, 0, -2), new Vector3(-2, 2.8, -2)]),
    new LineBasicMaterial({ color: cssColor("--gold") }),
  );
  scene.add(trim);

  // Window on the back wall: the sky outside follows the time of day.
  const windowFrame = new Mesh(new BoxGeometry(1.2, 0.95, 0.06), mat("--gold"));
  windowFrame.position.set(0.15, 1.75, -1.98);
  const pane = new Mesh(new PlaneGeometry(1.06, 0.82), new MeshLambertMaterial({ color: cssColor(room.night ? "--panel" : "--water"), emissive: cssColor(room.night ? "--panel" : "--water"), emissiveIntensity: 0.25 }));
  pane.position.set(0.15, 1.75, -1.94);
  const orb = new Mesh(new SphereGeometry(0.1, 10, 8), new MeshLambertMaterial({ color: cssColor(room.night ? "--gold" : "--ember"), emissive: cssColor(room.night ? "--gold" : "--ember"), emissiveIntensity: 0.9 }));
  orb.position.set(0.45, 1.95, -1.92);
  scene.add(windowFrame, pane, orb);

  for (const prop of room.props) {
    const group = new Group();
    const [x, y, z] = SLOT_POS[prop.slot];
    group.position.set(x, y, z);
    if (prop.slot === "side") group.rotation.y = Math.PI / 2;
    for (const part of prop.parts) group.add(partMesh(part));
    scene.add(group);
  }

  // Goal planter: one plant per milestone.
  const planter = new Group();
  planter.position.set(1.45, 0, 0.9);
  planter.add(partMesh({ shape: "box", size: [0.9, 0.25, 0.35], pos: [0, 0.12, 0], color: "--line" }));
  for (let i = 0; i < room.goalPlants; i += 1) planter.add(partMesh({ shape: "cone", size: [0.09, 0.25 + i * 0.08], pos: [-0.3 + i * 0.2, 0.37 + i * 0.04, 0], color: "--earth" }));
  scene.add(planter);

  const table = new Group();
  table.position.set(0.55, 0, 0.35);
  table.add(partMesh({ shape: "cyl", size: [0.38, 0.05], pos: [0, 0.55, 0], color: "--line" }), partMesh({ shape: "cyl", size: [0.05, 0.52], pos: [0, 0.27, 0], color: "--line" }));
  if (room.letter) {
    const letter = partMesh({ shape: "box", size: [0.26, 0.02, 0.18], pos: [0.05, 0.59, 0], color: "--ink" });
    letter.rotation.y = 0.4;
    table.add(letter);
  }
  scene.add(table);

  type Mounted = { nodes: Object3D[]; figure: Group; ground: Group; charm: Group; asleep: boolean; baseY: number; charmY: number };
  /** Builds the avatar (and the bed when asleep) for one RoomScene and adds it. Called again when the player picks a shade. */
  const mount = (room: RoomScene): Mounted => {
    const made = avatar(room);
    const { figure, ground, charm } = made;
    const nodes: Object3D[] = [];
    const asleep = room.avatar.pose === "asleep";
    if (asleep) {
      const bed = new Mesh(new BoxGeometry(0.8, 0.3, 1.6), mat("--panel"));
      bed.name = "bed";
      bed.position.set(-1.35, 0.15, 1.1);
      const cover = new Mesh(new BoxGeometry(0.82, 0.08, 1.0), mat(room.accent));
      cover.position.set(-1.35, 0.33, 1.35);
      if (room.avatarVisible) scene.add(bed, cover);
      nodes.push(bed, cover);
      figure.rotation.x = -Math.PI / 2;
      figure.position.set(-1.35, 0.45, 0.4);
      ground.scale.setScalar(1.6);
      ground.position.set(-1.35, 0.02, 1.1);
    } else {
      figure.position.set(-0.35, 0, 0.75);
      figure.rotation.y = room.avatar.posture === "window" ? Math.PI : room.avatar.pose === "late" ? -2.5 : 0.5;
      ground.position.set(-0.35, 0.02, 0.75);
      ground.rotation.y = figure.rotation.y;
    }
    // Away status: the companion is out, so the avatar (and the bed) stay out of the room.
    figure.visible = room.avatarVisible;
    ground.visible = room.avatarVisible;
    if (room.avatarVisible) scene.add(figure);
    if (room.avatarVisible) scene.add(ground);
    nodes.push(figure, ground);
    return { nodes, figure, ground, charm, asleep, baseY: figure.position.y, charmY: charm.position.y };
  };
  let live = mount(room);

  // Close-up while the Colours picker is open: the camera glides toward the avatar, and back when the picker closes.
  let closeWanted = false;
  let blend = 0;
  let blendAt = 0;
  const lookNow = new Vector3();
  const applyCamera = (t: number) => {
    const want = closeWanted && room0Visible() ? 1 : 0;
    if (opts.reducedMotion) blend = want;
    else {
      const dt = blendAt ? Math.min(0.1, Math.max(0, t - blendAt)) : 0;
      blend += (want - blend) * Math.min(1, dt * 6);
      if (Math.abs(want - blend) < 0.002) blend = want;
    }
    blendAt = t;
    const close = closeUpView(live.asleep, camera.aspect || 1);
    const e = blend * blend * (3 - 2 * blend);
    camera.position.set(...(ROOM_CAMERA.pos.map((v, i) => v + (close.pos[i]! - v) * e) as [number, number, number]));
    lookNow.set(...(ROOM_CAMERA.target.map((v, i) => v + (close.target[i]! - v) * e) as [number, number, number]));
    camera.lookAt(lookNow);
  };
  const room0Visible = () => live.figure.visible;

  const loop = runLoop(canvas, renderer, scene, camera, opts, (t) => {
    applyCamera(t);
    const s = room.avatar.idleSpeed;
    const { figure, ground, charm, asleep, baseY, charmY } = live;
    if (asleep) figure.scale.setScalar(1 + Math.sin(t * s * 2) * 0.015);
    else figure.position.y = baseY + Math.abs(Math.sin(t * s * 2)) * (room.avatar.posture === "bouncy" ? 0.08 : 0.025);
    // The charm drifts a little and the ground ring turns slowly. Both sit still with reduced motion (t stays 0).
    charm.position.y = charmY + Math.sin(t * 1.4) * 0.025;
    if (!asleep) ground.rotation.y = figure.rotation.y + t * 0.25;
  });
  return {
    dispose: loop.dispose,
    /** Zoom onto the avatar while the Colours picker is open; false returns to the room view. */
    setCloseUp: (on: boolean) => {
      closeWanted = on;
      if (opts.reducedMotion) loop.redraw();
    },
    /** Swap the avatar's colours in place after the player picks a shade (no new WebGL context). */
    setLook: (next: RoomScene) => {
      for (const node of live.nodes) {
        scene.remove(node);
        node.traverse((child: Object3D) => {
          if (child instanceof Mesh) child.geometry.dispose();
        });
      }
      live = mount(next);
      loop.redraw();
    },
  };
}

export function createGlobe3d(
  canvas: HTMLCanvasElement,
  overlay: HTMLElement,
  pins: readonly GlobePin[],
  arcs: readonly GlobeArc[],
  opts: Opts & { onPick: (id: string) => void; facing: { lat: number; lon: number }; saveData?: boolean },
): Handle {
  const renderer = makeRenderer(canvas, opts);
  const scene = new Scene();
  scene.background = cssColor("--field");
  const camera = new PerspectiveCamera(38, 1, 0.1, 50);
  let zoom = 1;
  // Frame the globe and the crescent that cradles it (Phase 4C), in narrow (portrait) and wide stages alike.
  // The camera never turns: only the globe does, so the sculpture stays fixed like a stand.
  // The frame is symmetrical, so the camera looks straight at the globe and it sits in the middle of the stage.
  const { frame } = CRADLE;
  const fit = () => {
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const dist = Math.max(frame.top / tan, frame.halfWidth / (tan * (camera.aspect || 1)));
    camera.position.set(0, 0, dist * zoom);
    camera.lookAt(0, 0, 0);
  };
  scene.add(new AmbientLight(0xffffff, 1.5));
  const key = new DirectionalLight(0xffffff, 1.4);
  key.position.set(2, 3, 4);
  scene.add(key);

  const globe = new Group();
  scene.add(globe);
  // Dark theme: the panel colour. Light theme: a warm parchment (--globe-fill), so the globe is not a flat white ball and the gold grid shows.
  const light = document.documentElement.dataset.theme === "light";
  const parchment = light ? new MeshLambertMaterial({ color: cssColor("--globe-fill" as ColorVar).multiplyScalar(0.92), flatShading: true }) : mat("--panel");
  globe.add(new Mesh(new SphereGeometry(1, 32, 16), parchment));
  const grid: Vector3[] = [];
  const v = (lat: number, lon: number, r = 1.003) => {
    const p = latLonToVector(lat, lon, r);
    return new Vector3(p.x, p.y, p.z);
  };
  for (let lat = -60; lat <= 60; lat += 30) for (let lon = -180; lon < 180; lon += 10) grid.push(v(lat, lon), v(lat, lon + 10));
  for (let lon = -180; lon < 180; lon += 30) for (let lat = -90; lat < 90; lat += 10) grid.push(v(lat, lon), v(lat + 10, lon));
  globe.add(new LineSegments(new BufferGeometry().setFromPoints(grid), new LineBasicMaterial({ color: cssColor("--gold"), transparent: true, opacity: light ? 0.85 : 0.4 })));
  globe.add(new Points(new BufferGeometry().setFromPoints(CITIES.map((city) => v(city.lat, city.lon, 1.006))), new PointsMaterial({ color: cssColor("--dim"), size: 0.03 })));

  const pinMeshes: Mesh[] = [];
  const hitMeshes: Mesh[] = [];
  for (const pin of pins) {
    const head = new Mesh(new SphereGeometry(pin.current ? 0.045 : 0.035, 10, 8), mat(pin.friend ? "--friend-pin" : pin.current ? "--ember" : "--gold"));
    const at = v(pin.lat, pin.lon, 1.06);
    head.position.copy(at);
    head.userData.pinId = pin.id;
    const stem = new Line(new BufferGeometry().setFromPoints([v(pin.lat, pin.lon, 1.0), at]), new LineBasicMaterial({ color: cssColor("--gold") }));
    // An invisible, larger sphere round each pin: a fingertip needs about 22 px, the visible dot is only a few.
    const hit = new Mesh(new SphereGeometry(0.13, 8, 6), mat("--gold"));
    hit.visible = false;
    hit.position.copy(at);
    hit.userData.pinId = pin.id;
    head.userData.hit = hit;
    globe.add(head, stem, hit);
    pinMeshes.push(head);
    hitMeshes.push(hit);
  }
  const byId = new Map(pins.map((pin) => [pin.id, pin]));
  for (const arc of arcs) {
    const a = byId.get(arc.from);
    const b = byId.get(arc.to);
    if (!a || !b) continue;
    const points = arcPoints(latLonToVector(a.lat, a.lon), latLonToVector(b.lat, b.lon)).map((p) => new Vector3(p.x, p.y, p.z));
    globe.add(new Line(new BufferGeometry().setFromPoints(points), new LineBasicMaterial({ color: cssColor("--gold") })));
  }

  // The centrepiece (Phase 4C). Decoration only: it is never in the pin list, so it cannot take a tap, and it does not turn with the globe.
  const stand = new Group();
  scene.add(stand);
  const sway = new Group();
  stand.add(sway);
  stand.position.set(-CRADLE.hollow.x * CRADLE.scale, -CRADLE.hollow.y * CRADLE.scale, CRADLE.depth);
  stand.scale.setScalar(CRADLE.scale);
  let modelRoot: Group | null = null;
  let mounted: Object3D | null = null;
  // The sculpture is cropped at frame.bottom with a soft fade, drawn as a veil over the lower part of the canvas (HTML, so it matches --field exactly).
  const wrap = canvas.parentElement;
  const veil = document.createElement("div");
  veil.className = "globe-veil";
  veil.setAttribute("aria-hidden", "true");
  veil.hidden = true;
  wrap?.append(veil);
  const cutTop = new Vector3();
  const cutFade = new Vector3();
  const placeVeil = () => {
    if (veil.hidden) return;
    camera.updateMatrixWorld();
    cutTop.set(0, frame.bottom, CRADLE.depth).project(camera);
    cutFade.set(0, frame.bottom + frame.fade, CRADLE.depth).project(camera);
    const height = canvas.clientHeight;
    const cut = ((1 - cutTop.y) / 2) * height;
    const fade = cut - ((1 - cutFade.y) / 2) * height;
    veil.style.setProperty("--cut", `${cut.toFixed(1)}px`);
    veil.style.setProperty("--fade", `${Math.max(1, fade).toFixed(1)}px`);
  };
  // Studio reflections for the sculpture only (the globe and pins use unlit-by-environment materials, so their look does not change).
  let envTarget: { texture: Texture; dispose(): void } | null = null;
  const dress = (root: Object3D) => {
    envTarget ??= new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04);
    fadeMaterials(root, (material) => {
      if (!(material instanceof MeshStandardMaterial)) return;
      material.envMap = envTarget!.texture;
      material.envMapIntensity = 0.8;
      // A little of the painted colour glows back, so gold and blue stay vivid on a light background too.
      material.emissive.set(0xffffff);
      material.emissiveMap = material.map;
      material.emissiveIntensity = 0.22;
      material.map?.anisotropy && (material.map.anisotropy = 8);
      material.needsUpdate = true;
    });
  };
  let cutout: Mesh | null = null;
  let fadeFrom = -1;
  let motion = false;
  let alive = true;
  const fadeMaterials = (root: Object3D, apply: (material: Material) => void) =>
    root.traverse((node) => {
      if (node instanceof Mesh) for (const material of Array.isArray(node.material) ? node.material : [node.material]) apply(material);
    });
  const unmount = () => {
    if (mounted) sway.remove(mounted);
    mounted = null;
    cutout?.removeFromParent();
    veil.hidden = true;
  };
  const showCentre = (mode: CentrepieceMode) => {
    if (!alive) return;
    unmount();
    motion = mode === "model";
    if (mode === "cutout") {
      if (!cutout) {
        const place = cutoutPlacement();
        const plane = new Mesh(new PlaneGeometry(place.width, place.height), new MeshBasicMaterial({ transparent: true, side: DoubleSide, depthWrite: false }));
        // The plane is sized in globe radii with the art's hollow on the globe centre, so the stand is unscaled for it.
        plane.position.set(place.left + place.width / 2, place.top - place.height / 2, 0);
        // A plain image element: the cutout is one small flat picture, so it needs no texture loader.
        const picture = new Image();
        picture.onload = () => {
          if (!alive) return;
          const texture = new Texture(picture);
          texture.colorSpace = SRGBColorSpace;
          texture.needsUpdate = true;
          (plane.material as MeshBasicMaterial).map = texture;
          (plane.material as MeshBasicMaterial).needsUpdate = true;
          loop.redraw();
        };
        picture.src = CENTREPIECE_CUTOUT;
        cutout = plane;
      }
      cutout.position.z = 0;
      stand.position.set(0, 0, CRADLE.depth);
      // The plane sits behind the globe, so it is drawn a little larger to look as big as the flat view's cutout.
      stand.scale.setScalar(1.2);
      sway.rotation.z = 0;
      sway.add(cutout);
      mounted = cutout;
    } else if ((mode === "model" || mode === "model-still") && modelRoot) {
      stand.position.set(-CRADLE.hollow.x * CRADLE.scale, -CRADLE.hollow.y * CRADLE.scale, CRADLE.depth);
      stand.scale.setScalar(CRADLE.scale);
      // Fade in (instantly under reduced motion: the still model has no fade at all).
      if (mode === "model") {
        fadeFrom = performance.now();
        fadeMaterials(modelRoot, (material) => {
          material.transparent = true;
          material.opacity = 0;
        });
      }
      dress(modelRoot);
      sway.add(modelRoot);
      mounted = modelRoot;
    }
    veil.hidden = mounted === null;
    loop.redraw();
  };
  const saveData = opts.saveData === true;
  const gate = createCentrepieceGate({ mode: "3d", saveData, reducedMotion: opts.reducedMotion, onChange: showCentre });
  if (!saveData) {
    // Fetched only here, when Shared Sky opens in 3D. The parsed model is cached for the session (companion3d's loader).
    loadPart(CENTREPIECE_GLB).then(
      (root) => {
        modelRoot = root;
        gate.loaded();
      },
      () => gate.failed(),
    );
  }
  queueMicrotask(() => showCentre(gate.mode()));

  // Face the current companion's birth place at rest.
  let yaw = (-opts.facing.lon * Math.PI) / 180;
  let pitch = (opts.facing.lat * Math.PI) / 180;
  const apply = () => {
    globe.rotation.set(pitch, yaw, 0, "XYZ");
  };
  apply();

  // HTML name labels over the canvas (textContent only), hidden on the far side.
  const labels = pins.map((pin) => {
    const tag = document.createElement("span");
    tag.className = "globe-label";
    tag.textContent = pin.name;
    tag.setAttribute("aria-hidden", "true");
    overlay.append(tag);
    return tag;
  });
  const world = new Vector3();
  const placeLabels = () => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    pinMeshes.forEach((mesh, index) => {
      const tag = labels[index];
      if (!tag) return;
      mesh.getWorldPosition(world);
      const facing = world.clone().normalize().dot(camera.position.clone().normalize()) > 0.15;
      world.project(camera);
      tag.hidden = !facing;
      tag.style.transform = `translate(${((world.x + 1) / 2) * width}px, ${((1 - world.y) / 2) * height}px) translate(-50%, -150%)`;
    });
  };

  let dragging = false;
  let moved = 0;
  let lastX = 0;
  let lastY = 0;
  const ray = new Raycaster();
  const pointer = new Vector2();
  canvas.addEventListener("pointerdown", (event) => {
    dragging = true;
    moved = 0;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    moved += Math.abs(dx) + Math.abs(dy);
    lastX = event.clientX;
    lastY = event.clientY;
    yaw += dx * 0.008;
    pitch = Math.max(-1.3, Math.min(1.3, pitch + dy * 0.008));
    apply();
    loop.redraw();
  });
  canvas.addEventListener("pointerup", (event) => {
    dragging = false;
    if (moved > 6) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(pointer, camera);
    // Visible dots and their larger invisible hit spheres; pins on the far side of the globe cannot be tapped.
    const toCamera = camera.position.clone().normalize();
    const hit = ray.intersectObjects([...pinMeshes, ...hitMeshes], false).find((entry) => entry.object.getWorldPosition(world).normalize().dot(toCamera) > 0.15);
    const id = hit?.object.userData.pinId;
    if (typeof id === "string") opts.onPick(id);
  });
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoom = Math.max(0.75, Math.min(1.4, zoom + event.deltaY * 0.0008));
    loop.redraw();
  }, { passive: false });

  const loop = runLoop(canvas, renderer, scene, camera, opts, (t) => {
    fit();
    if (motion) {
      sway.rotation.z = Math.sin(t * 0.6) * 0.006;
      if (fadeFrom >= 0 && modelRoot) {
        const k = Math.min(1, (performance.now() - fadeFrom) / 700);
        fadeMaterials(modelRoot, (material) => {
          material.opacity = k;
          if (k >= 1) material.transparent = false;
        });
        if (k >= 1) fadeFrom = -1;
      }
    }
    if (!dragging && !opts.reducedMotion && t > 0) {
      yaw += 0.0015;
      apply();
    }
    placeLabels();
    placeVeil();
  });
  return {
    dispose: () => {
      alive = false;
      gate.dispose();
      veil.remove();
      if (modelRoot) {
        fadeMaterials(modelRoot, (material) => {
          material.transparent = false;
          material.opacity = 1;
          if (material instanceof MeshStandardMaterial) material.envMap = null;
        });
        envTarget?.dispose();
        // The parsed model stays cached for the session. Only this view's GPU copies go.
        unmount();
        freeGpu(modelRoot);
      }
      if (cutout) {
        (cutout.material as MeshBasicMaterial).map?.dispose();
        cutout.geometry.dispose();
        (cutout.material as MeshBasicMaterial).dispose();
      }
      loop.dispose();
      for (const tag of labels) tag.remove();
    },
  };
}
