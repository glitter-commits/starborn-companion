import {
  AmbientLight, BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, Group,
  IcosahedronGeometry, Line, LineBasicMaterial, LineSegments, Mesh, MeshLambertMaterial, PerspectiveCamera,
  PlaneGeometry, PointLight, Points, PointsMaterial, Raycaster, Scene, SphereGeometry, TorusGeometry, Vector2,
  Vector3, WebGLRenderer, type Object3D,
} from "three";
import { CITIES } from "../places";
import { arcPoints, latLonToVector, SLOT_POS, type ColorVar, type GlobeArc, type GlobePin, type Part, type RoomScene } from "./roomData";

/** Lazy 3D chunk. Only loaded by roomView when the player opens Sky & Room or Shared Sky. Built-in geometry only. */

export type Handle = { dispose(): void };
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

function avatar(room: RoomScene): Group {
  const figure = new Group();
  const body = new Mesh(new CylinderGeometry(0.18, 0.3, 0.8, 8), mat(room.body));
  body.position.y = 0.55;
  const head = new Mesh(new IcosahedronGeometry(0.2, 1), mat(room.body));
  head.position.y = 1.15;
  const scarf = new Mesh(new TorusGeometry(0.17, 0.05, 6, 14), mat(room.accent));
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.95;
  const eyes = new Group();
  for (const side of [-1, 1]) {
    const eye = new Mesh(new SphereGeometry(0.025, 6, 4), mat("--field"));
    eye.position.set(side * 0.07, 1.17, 0.18);
    eyes.add(eye);
  }
  const armL = new Mesh(new CylinderGeometry(0.05, 0.05, 0.55, 6), mat(room.body));
  const armR = armL.clone();
  if (room.avatar.posture === "folded") {
    armL.rotation.z = Math.PI / 2;
    armL.position.set(0, 0.7, 0.2);
    armR.rotation.z = Math.PI / 2;
    armR.position.set(0, 0.64, 0.22);
  } else {
    const lift = room.avatar.posture === "bouncy" ? 0.5 : room.avatar.pose === "busy" ? 0.9 : 0.15;
    armL.position.set(-0.3, 0.62, 0);
    armR.position.set(0.3, 0.62, room.avatar.pose === "busy" ? 0.12 : 0);
    armL.rotation.z = -lift;
    armR.rotation.z = lift;
    if (room.avatar.pose === "busy") armR.rotation.x = -0.9;
  }
  figure.add(body, head, scarf, eyes, armL, armR);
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
    held.position.set(0.02, 0.7, 0.34);
    held.rotation.x = -0.55;
    figure.add(held);
  }
  return figure;
}

export function createRoom3d(canvas: HTMLCanvasElement, room: RoomScene, opts: Opts): Handle {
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

  const figure = avatar(room);
  const asleep = room.avatar.pose === "asleep";
  if (asleep) {
    const bed = new Mesh(new BoxGeometry(0.8, 0.3, 1.6), mat("--panel"));
    bed.name = "bed";
    bed.position.set(-1.35, 0.15, 1.1);
    const cover = new Mesh(new BoxGeometry(0.82, 0.08, 1.0), mat(room.accent));
    cover.position.set(-1.35, 0.33, 1.35);
    if (room.avatarVisible) scene.add(bed, cover);
    figure.rotation.x = -Math.PI / 2;
    figure.position.set(-1.35, 0.45, 0.4);
  } else {
    figure.position.set(-0.35, 0, 0.75);
    figure.rotation.y = room.avatar.posture === "window" ? Math.PI : room.avatar.pose === "late" ? -2.5 : 0.5;
  }
  // Away status: the companion is out, so the avatar (and the bed) stay out of the room.
  figure.visible = room.avatarVisible;
  if (room.avatarVisible) scene.add(figure);
  const baseY = figure.position.y;

  const loop = runLoop(canvas, renderer, scene, camera, opts, (t) => {
    const s = room.avatar.idleSpeed;
    if (asleep) figure.scale.setScalar(1 + Math.sin(t * s * 2) * 0.015);
    else figure.position.y = baseY + Math.abs(Math.sin(t * s * 2)) * (room.avatar.posture === "bouncy" ? 0.08 : 0.025);
  });
  return { dispose: loop.dispose };
}

export function createGlobe3d(
  canvas: HTMLCanvasElement,
  overlay: HTMLElement,
  pins: readonly GlobePin[],
  arcs: readonly GlobeArc[],
  opts: Opts & { onPick: (id: string) => void; facing: { lat: number; lon: number } },
): Handle {
  const renderer = makeRenderer(canvas, opts);
  const scene = new Scene();
  scene.background = cssColor("--field");
  const camera = new PerspectiveCamera(38, 1, 0.1, 50);
  let zoom = 1;
  // Fit the whole globe in narrow (portrait) and wide stages alike.
  const fit = () => {
    const half = Math.tan((camera.fov * Math.PI) / 360) * Math.min(1, camera.aspect || 1);
    camera.position.set(0, 0, (1.3 / half) * zoom);
  };
  scene.add(new AmbientLight(0xffffff, 1.5));
  const key = new DirectionalLight(0xffffff, 1.4);
  key.position.set(2, 3, 4);
  scene.add(key);

  const globe = new Group();
  scene.add(globe);
  globe.add(new Mesh(new SphereGeometry(1, 32, 16), mat("--panel")));
  const grid: Vector3[] = [];
  const v = (lat: number, lon: number, r = 1.003) => {
    const p = latLonToVector(lat, lon, r);
    return new Vector3(p.x, p.y, p.z);
  };
  for (let lat = -60; lat <= 60; lat += 30) for (let lon = -180; lon < 180; lon += 10) grid.push(v(lat, lon), v(lat, lon + 10));
  for (let lon = -180; lon < 180; lon += 30) for (let lat = -90; lat < 90; lat += 10) grid.push(v(lat, lon), v(lat + 10, lon));
  globe.add(new LineSegments(new BufferGeometry().setFromPoints(grid), new LineBasicMaterial({ color: cssColor("--gold"), transparent: true, opacity: 0.4 })));
  globe.add(new Points(new BufferGeometry().setFromPoints(CITIES.map((city) => v(city.lat, city.lon, 1.006))), new PointsMaterial({ color: cssColor("--dim"), size: 0.03 })));

  const pinMeshes: Mesh[] = [];
  for (const pin of pins) {
    const head = new Mesh(new SphereGeometry(pin.current ? 0.045 : 0.035, 10, 8), mat(pin.current ? "--ember" : "--gold"));
    const at = v(pin.lat, pin.lon, 1.06);
    head.position.copy(at);
    head.userData.pinId = pin.id;
    const stem = new Line(new BufferGeometry().setFromPoints([v(pin.lat, pin.lon, 1.0), at]), new LineBasicMaterial({ color: cssColor("--gold") }));
    globe.add(head, stem);
    pinMeshes.push(head);
  }
  const byId = new Map(pins.map((pin) => [pin.id, pin]));
  for (const arc of arcs) {
    const a = byId.get(arc.from);
    const b = byId.get(arc.to);
    if (!a || !b) continue;
    const points = arcPoints(latLonToVector(a.lat, a.lon), latLonToVector(b.lat, b.lon)).map((p) => new Vector3(p.x, p.y, p.z));
    globe.add(new Line(new BufferGeometry().setFromPoints(points), new LineBasicMaterial({ color: cssColor("--gold") })));
  }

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
    const hit = ray.intersectObjects(pinMeshes, false)[0];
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
    if (!dragging && !opts.reducedMotion && t > 0) {
      yaw += 0.0015;
      apply();
    }
    placeLabels();
  });
  return {
    dispose: () => {
      loop.dispose();
      for (const tag of labels) tag.remove();
    },
  };
}
