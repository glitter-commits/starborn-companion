import {
  AmbientLight, Box3, Color, DirectionalLight, Group, HemisphereLight, Mesh, Object3D, OrthographicCamera, Scene,
  Texture, Vector3, WebGLRenderer, type Material,
} from "three";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { addParts } from "./avatarMesh";
import { avatarParts, CHARM_AT, type AvatarLook } from "./bigThreeAvatar";
import {
  BAKED_CHARM_PREFIX, BODY_GLB, COMPANION_ANCHOR, DRACO_PATH, HEAD_GLB, PILOT_AMBIENT, PILOT_CAMERA, PILOT_LIGHTS, PILOT_PX_PER_UNIT,
  ROOM_H, ROOM_W, SOCKETS, SPIN_PER_PX, type PilotSign,
} from "./pilot";
import type { RoomScene } from "./roomData";

/**
 * The painterly matte 3D companion, drawn on a transparent canvas laid over the painted room (Phase 3B style flip pilot).
 * Lazy: this file is part of the scene3d chunk, so three.js, GLTFLoader and DRACOLoader never reach the entry bundle.
 *  - One body .glb plus one head .glb per sign, joined at the neck socket (both are authored in one shared rig space).
 *  - The camera is locked to the painting's isometric angle and never moves; dragging turns only the companion.
 *  - Colour and texture maps only. All shading comes from a few soft lights that match the room's candle and moonlight.
 *  - The Rising halo, ground ring and charm are the same procedural parts as before, placed on the sockets.
 */

export type CompanionHandle = {
  dispose(): void;
  /** New look (shades, charm, modes) or a new head. Keeps the loaded models. */
  update(scene: RoomScene): void;
  /** Spin the companion to a yaw in degrees (the drag does this too). */
  spinTo(degrees: number): void;
  readonly spinDegrees: number;
};
type Opts = { reducedMotion: boolean; onLost: () => void; onReady: () => void; onFail: () => void };

/* ---------- Models: loaded once, reused by every redraw ---------- */

let gltfLoader: GLTFLoader | null = null;
const parts = new Map<string, Promise<Group>>();

function loaderOnce(): GLTFLoader {
  if (gltfLoader) return gltfLoader;
  // The Draco decoder is served from this site (public/draco), so nothing comes from a CDN and it works offline.
  const draco = new DRACOLoader();
  draco.setDecoderPath(DRACO_PATH);
  gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(draco);
  return gltfLoader;
}

function loadPart(url: string): Promise<Group> {
  let found = parts.get(url);
  if (!found) {
    found = loaderOnce().loadAsync(url).then((gltf) => {
      // body-base.glb carries its own baked sun charm; the live Rising charm replaces it.
      gltf.scene.traverse((node) => {
        if (node.name.startsWith(BAKED_CHARM_PREFIX)) node.visible = false;
      });
      return gltf.scene;
    });
    found.catch(() => parts.delete(url));
    parts.set(url, found);
  }
  return found;
}

/** Frees the GPU copies. The parsed models stay cached, and upload again if they are drawn again. */
function freeGpu(root: Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    const list: Material[] = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of list) {
      for (const value of Object.values(material)) if (value instanceof Texture) value.dispose();
      material.dispose();
    }
  });
}

/* ---------- Procedural Rising halo, ground ring and charm, placed on the sculpted body ---------- */

/** The old avatar is 1.15 units to the neck, the sculpted one 0.98: the procedural parts shrink to fit. */
const FIT = SOCKETS.neck[1] / 1.15;
/**
 * The sculpted tunic is wider than the old cloak (0.57 against 0.3), so the aura parts that hugged the old body would sit
 * inside it. The halo disc stands behind the head and shoulders and the ground ring circles the hem, both sized to the new body.
 */
const HALO_SCALE = 1.9;
const HALO_CENTRE = { y: 1.3, z: -0.55 };
const GROUND_SCALE = 1.55;

type Extras = { halo: Group; ground: Group; charm: Group };
function extras(look: AvatarLook): Extras {
  const set = avatarParts(look);
  const halo = new Group();
  halo.name = "aura-halo";
  const haloInner = new Group();
  haloInner.scale.setScalar(HALO_SCALE);
  // The parts are drawn about the old shoulders (1.1 up, 0.2 behind): move that point behind the sculpted head.
  haloInner.position.set(0, HALO_CENTRE.y - 1.1 * HALO_SCALE, HALO_CENTRE.z + 0.2 * HALO_SCALE);
  addParts(haloInner, set.halo, look);
  halo.add(haloInner);
  const ground = new Group();
  ground.name = "aura-ground";
  const groundInner = new Group();
  groundInner.scale.setScalar(GROUND_SCALE);
  addParts(groundInner, set.ground, look);
  ground.add(groundInner);
  // The charm hovers on the body's charm socket. Its parts are drawn around CHARM_AT, so move that point onto the socket.
  const charm = new Group();
  charm.name = "charm";
  const charmInner = new Group();
  addParts(charmInner, set.charm, look);
  charmInner.scale.setScalar(FIT);
  charmInner.position.set(-CHARM_AT[0] * FIT, -CHARM_AT[1] * FIT, -CHARM_AT[2] * FIT);
  charm.add(charmInner);
  charm.position.set(...SOCKETS.charm);
  return { halo, ground, charm };
}

/* ---------- The scene ---------- */

const DEG = Math.PI / 180;
/** The companion rests turned a little toward the room's camera, so it reads as three-quarter view. */
const REST_YAW = PILOT_CAMERA.yawDeg * DEG * 0.4;

export function createPaintedCompanion3d(canvas: HTMLCanvasElement, first: RoomScene, opts: Opts): CompanionHandle {
  const desktop = window.matchMedia("(min-width: 900px)").matches;
  const renderer = new WebGLRenderer({ canvas, antialias: desktop, alpha: true, powerPreference: "low-power" });
  renderer.setClearColor(0x000000, 0);
  // The painted room is zoomed with CSS while the Colours picker is open (up to 1.28x), so draw a little denser to stay crisp.
  renderer.setPixelRatio(Math.min(2.5, (window.devicePixelRatio || 1) * 1.3));
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    opts.onLost();
  }, { once: true });

  const scene = new Scene();
  // Locked isometric camera. The room is shown as one 1024x768 picture, so world units map to room pixels one way for good.
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  const yaw = PILOT_CAMERA.yawDeg * DEG;
  const pitch = PILOT_CAMERA.pitchDeg * DEG;
  const lookDir = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  camera.position.copy(lookDir).multiplyScalar(25);
  camera.lookAt(0, 0, 0);
  // Slide the view so the feet (world origin) land on the painted floor spot, 16 px right of and 204 px below the picture's centre.
  camera.translateX(-(COMPANION_ANCHOR.x - ROOM_W / 2) / PILOT_PX_PER_UNIT);
  camera.translateY((COMPANION_ANCHOR.y - ROOM_H / 2) / PILOT_PX_PER_UNIT);
  const fit = () => {
    const width = canvas.clientWidth || 320;
    const height = canvas.clientHeight || 240;
    renderer.setSize(width, height, false);
    // Keep the room's pixel scale whatever shape the box takes, around the picture's centre.
    const halfH = ROOM_H / PILOT_PX_PER_UNIT / 2;
    const halfW = halfH * (width / height);
    camera.left = -halfW;
    camera.right = halfW;
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.updateProjectionMatrix();
  };

  // Soft candlelight and moonlight. They never move: only the companion turns.
  const lightByName = new Map<string, DirectionalLight>();
  for (const spec of PILOT_LIGHTS) {
    const light = new DirectionalLight(new Color(spec.color), spec.intensity);
    light.position.set(...spec.position);
    scene.add(light);
    lightByName.set(spec.name, light);
  }
  const ambient = new HemisphereLight(new Color(PILOT_AMBIENT.sky), new Color(PILOT_AMBIENT.ground), PILOT_AMBIENT.intensity);
  const flatFill = new AmbientLight(0xffe6c8, 0.22);
  scene.add(ambient, flatFill);

  const root = new Group();
  const spin = new Group();
  const model = new Group();
  spin.add(model);
  root.add(spin);
  scene.add(root);
  let spinRad = REST_YAW;
  spin.rotation.y = spinRad;

  let current = first;
  let ex = extras(first.look);
  let headNode: Object3D | null = null;
  let headSign: PilotSign | null = null;
  let headToken = 0;
  let disposed = false;
  let readySent = false;
  let bodyReady = false;

  const mountExtras = (next: Extras) => {
    spin.add(next.halo, next.charm);
    root.add(next.ground);
  };
  const unmountExtras = (old: Extras) => {
    for (const group of [old.halo, old.charm, old.ground]) {
      group.removeFromParent();
      group.traverse((node) => {
        if (node instanceof Mesh) node.geometry.dispose();
      });
    }
  };
  mountExtras(ex);
  root.visible = first.avatarVisible;

  const draw = (t: number) => {
    if (!opts.reducedMotion) {
      // A slow idle bob, the ring turning, the charm drifting, and a faint candle flicker.
      const bob = Math.abs(Math.sin(t * current.avatar.idleSpeed * 2));
      spin.position.y = bob * 0.025;
      ex.ground.rotation.y = t * 0.25;
      ex.charm.position.y = SOCKETS.charm[1] + Math.sin(t * 1.4) * 0.025;
      const key = lightByName.get("candle_key");
      const base = PILOT_LIGHTS.find((spec) => spec.name === "candle_key")?.intensity ?? 1;
      if (key) key.intensity = base * (1 + 0.035 * Math.sin(t * 7.1) + 0.02 * Math.sin(t * 11.3));
    }
    spin.rotation.y = spinRad;
    renderer.render(scene, camera);
    if (!readySent && bodyReady && headNode) {
      readySent = true;
      canvas.dataset.ready = "true";
      opts.onReady();
    }
  };

  // Render at about 30 fps while on screen and the tab is shown. Reduced motion: only when something changes.
  let visible = true;
  let frame = 0;
  let last = 0;
  const loop = (time: number) => {
    frame = 0;
    if (disposed || !visible || document.visibilityState === "hidden") return;
    if (time - last >= 33) {
      last = time;
      draw(time / 1000);
    }
    frame = requestAnimationFrame(loop);
  };
  const start = () => {
    if (opts.reducedMotion) draw(0);
    else if (!frame && !disposed) frame = requestAnimationFrame(loop);
  };
  const redraw = () => {
    if (!disposed) draw(opts.reducedMotion ? 0 : performance.now() / 1000);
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
    fit();
    redraw();
  });
  resize.observe(canvas);
  fit();

  /* Drag to turn on the spot. Only the companion's group turns; the camera and the lights stay put. */
  const box = new Box3();
  const corner = new Vector3();
  const onCompanion = (clientX: number, clientY: number): boolean => {
    const rect = canvas.getBoundingClientRect();
    if (!root.visible || rect.width === 0) return false;
    box.setFromObject(spin);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < 8; i += 1) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
      const sx = rect.left + ((corner.x + 1) / 2) * rect.width;
      const sy = rect.top + ((1 - corner.y) / 2) * rect.height;
      minX = Math.min(minX, sx); maxX = Math.max(maxX, sx); minY = Math.min(minY, sy); maxY = Math.max(maxY, sy);
    }
    const padX = (maxX - minX) * 0.15;
    const padY = (maxY - minY) * 0.1;
    return clientX >= minX - padX && clientX <= maxX + padX && clientY >= minY - padY && clientY <= maxY + padY;
  };
  let dragging = false;
  let lastX = 0;
  const setSpin = (rad: number) => {
    spinRad = rad;
    canvas.dataset.spin = String(Math.round(((((rad - REST_YAW) / DEG) % 360) + 360) % 360));
    redraw();
  };
  canvas.dataset.spin = "0";
  canvas.addEventListener("pointerdown", (event) => {
    if (!onCompanion(event.clientX, event.clientY)) return;
    dragging = true;
    lastX = event.clientX;
    canvas.setPointerCapture?.(event.pointerId);
    canvas.dataset.dragging = "true";
    event.preventDefault();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (dragging) {
      setSpin(spinRad + (event.clientX - lastX) * SPIN_PER_PX);
      lastX = event.clientX;
    } else if (event.pointerType === "mouse") {
      canvas.dataset.over = onCompanion(event.clientX, event.clientY) ? "true" : "false";
    }
  });
  const endDrag = () => {
    dragging = false;
    delete canvas.dataset.dragging;
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("keydown", (event) => {
    const turn = event.key === "ArrowLeft" ? -15 : event.key === "ArrowRight" ? 15 : 0;
    if (!turn) return;
    event.preventDefault();
    setSpin(spinRad + turn * DEG);
  });

  /* Load the body, then whichever head is wanted. A newer head request cancels an older one still loading. */
  const swapHead = async (sign: PilotSign): Promise<void> => {
    if (headSign === sign && headNode) return;
    const mine = ++headToken;
    const part = await loadPart(HEAD_GLB[sign]);
    if (disposed || mine !== headToken) return;
    if (headNode) model.remove(headNode);
    headNode = part;
    headSign = sign;
    model.add(part);
    canvas.dataset.head = sign;
    redraw();
  };
  void loadPart(BODY_GLB).then((body) => {
    if (disposed) return;
    model.add(body);
    bodyReady = true;
    redraw();
  }).catch(() => {
    if (!disposed) opts.onFail();
  });
  swapHead(first.pilot.head).catch(() => {
    if (!disposed) opts.onFail();
  });
  start();

  return {
    get spinDegrees() {
      return Number(canvas.dataset.spin ?? 0);
    },
    spinTo: (degrees: number) => setSpin(REST_YAW + degrees * DEG),
    update: (next: RoomScene) => {
      const lookChanged = next.look !== current.look;
      current = next;
      root.visible = next.avatarVisible;
      if (lookChanged) {
        unmountExtras(ex);
        ex = extras(next.look);
        mountExtras(ex);
      }
      swapHead(next.pilot.head).catch(() => {
        if (!disposed) opts.onFail();
      });
      redraw();
    },
    dispose: () => {
      disposed = true;
      headToken += 1;
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      unmountExtras(ex);
      freeGpu(model);
      model.clear();
      renderer.dispose();
    },
  };
}
