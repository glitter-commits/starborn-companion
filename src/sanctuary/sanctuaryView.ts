/**
 * Lazy 3D sanctuary viewer. Loaded only after the player steps into a room.
 * Uses the shared GLTFLoader in gltfParts.ts (stock Three.js path: WebP + mesh quantization, no Draco).
 */
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { loadPartProgress, useRenderer } from "../room/gltfParts";
import { roomById, roomUrl, sanctuaryAvailable } from "./rooms";
import type { SanctuaryRoomId } from "./sanctuaryEntry";
import "./sanctuary.css";

declare const __SANCTUARY_FILES__: readonly string[];

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function fitModel(root: T.Object3D): { center: T.Vector3; size: T.Vector3; radius: number } {
  const box = new T.Box3().setFromObject(root);
  const size = box.getSize(new T.Vector3());
  const center = box.getCenter(new T.Vector3());
  if (!Number.isFinite(size.x) || size.length() < 0.001) {
    size.set(8, 4, 8);
    center.set(0, 2, 0);
  }
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= box.min.y;
  const fitted = new T.Box3().setFromObject(root);
  const fittedSize = fitted.getSize(new T.Vector3());
  const fittedCenter = fitted.getCenter(new T.Vector3());
  return { center: fittedCenter, size: fittedSize, radius: Math.max(fittedSize.x, fittedSize.y, fittedSize.z, 2) };
}

export async function openSanctuaryRoom(id: SanctuaryRoomId): Promise<void> {
  const room = roomById(id);
  if (!room) return;
  const dialog = el("dialog", "sanctuary-dialog");
  dialog.dataset.room = room.id;
  dialog.setAttribute("aria-label", room.title);

  const hud = el("div", "sanctuary-hud");
  const heading = el("h2", undefined, room.title);
  const modeBtn = el("button", undefined, "Walk");
  modeBtn.type = "button";
  const closeBtn = el("button", undefined, "Close");
  closeBtn.type = "button";
  hud.append(heading, modeBtn, closeBtn);

  const load = el("div", "sanctuary-load");
  const loadCard = el("div", "sanctuary-load-card");
  const loadText = el("p", undefined, "Opening " + room.title + "…");
  const bar = el("div", "sanctuary-bar");
  const fill = el("i");
  bar.append(fill);
  loadCard.append(loadText, bar);
  load.append(loadCard);

  const fallback = el("div", "sanctuary-fallback");
  fallback.hidden = true;
  const fallbackCard = el("div", "sanctuary-fallback-card");
  fallbackCard.append(
    el("div", "sanctuary-fallback-art"),
    el("h2", undefined, room.title),
    el("p", undefined, "This room is shown as a still picture on this device."),
  );
  fallback.append(fallbackCard);

  const walk = el("div", "sanctuary-walk");
  const stick = el("div", "sanctuary-stick");
  stick.setAttribute("aria-hidden", "true");
  const knob = el("i");
  stick.append(knob);
  walk.append(stick);
  walk.hidden = true;

  const hint = el("p", "sanctuary-hint", "Drag to look · pinch to zoom");
  dialog.append(hud, load, fallback, walk, hint);
  document.body.append(dialog);
  dialog.showModal();

  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    dialog.close();
  };
  closeBtn.addEventListener("click", close);
  dialog.addEventListener("close", () => dialog.remove());
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });

  const showFallback = (): void => {
    load.hidden = true;
    fallback.hidden = false;
    walk.hidden = true;
    hint.hidden = true;
    modeBtn.hidden = true;
  };

  if (!sanctuaryAvailable(room, __SANCTUARY_FILES__) || !hasWebGL()) {
    showFallback();
    return;
  }

  const canvas = el("canvas");
  dialog.prepend(canvas);

  let renderer: T.WebGLRenderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: window.innerWidth >= 700, alpha: false, powerPreference: "low-power" });
  } catch {
    canvas.remove();
    showFallback();
    return;
  }
  useRenderer(renderer);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.25 : 1.75));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setClearColor(0x0b0712, 1);

  const scene = new T.Scene();
  scene.background = new T.Color(0x0b0712);
  scene.fog = new T.FogExp2(0x0b0712, 0.035);
  scene.add(new T.HemisphereLight(0xb6a5dc, 0x504039, 1.1));
  const moon = new T.DirectionalLight(0xd8c8ff, 1.35);
  moon.position.set(4, 10, 3);
  scene.add(moon);
  const lamp = new T.PointLight(0xffc98a, 1.1, 18);
  lamp.position.set(0, 2.4, 0);
  scene.add(lamp);

  const camera = new T.PerspectiveCamera(60, 1, 0.05, 200);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 0.6;
  controls.touches.ONE = T.TOUCH.ROTATE;
  controls.touches.TWO = T.TOUCH.DOLLY_PAN;

  let walkOn = false;
  const keys = new Set<string>();
  const stickVec = { x: 0, y: 0 };
  let radius = 8;
  let eye = 1.6;
  let needsRender = true;

  const resize = (): void => {
    const w = dialog.clientWidth || window.innerWidth;
    const h = dialog.clientHeight || window.innerHeight;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    needsRender = true;
  };
  resize();
  window.addEventListener("resize", resize);

  const onKey = (event: KeyboardEvent, down: boolean): void => {
    const key = event.key.toLowerCase();
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
      if (down) keys.add(key);
      else keys.delete(key);
    }
  };
  const keyDown = (event: KeyboardEvent) => onKey(event, true);
  const keyUp = (event: KeyboardEvent) => onKey(event, false);
  window.addEventListener("keydown", keyDown);
  window.addEventListener("keyup", keyUp);

  const stickAt = (event: PointerEvent): void => {
    const rect = stick.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * 2 - 1;
    const y = (event.clientY - rect.top) / rect.height * 2 - 1;
    const len = Math.hypot(x, y) || 1;
    const scale = Math.min(1, len) / len;
    stickVec.x = x * scale;
    stickVec.y = y * scale;
    knob.style.transform = "translate(" + stickVec.x * 22 + "px," + stickVec.y * 22 + "px)";
  };
  stick.addEventListener("pointerdown", (event) => {
    stick.setPointerCapture(event.pointerId);
    stickAt(event);
  });
  stick.addEventListener("pointermove", (event) => {
    if (stick.hasPointerCapture(event.pointerId)) stickAt(event);
  });
  const stickEnd = (): void => {
    stickVec.x = 0;
    stickVec.y = 0;
    knob.style.transform = "";
  };
  stick.addEventListener("pointerup", stickEnd);
  stick.addEventListener("pointercancel", stickEnd);

  modeBtn.addEventListener("click", () => {
    walkOn = !walkOn;
    needsRender = true;
    modeBtn.textContent = walkOn ? "Orbit" : "Walk";
    walk.hidden = !walkOn;
    controls.enabled = !walkOn;
    hint.textContent = walkOn ? "Stick or WASD to walk · drag to look" : "Drag to look · pinch to zoom";
    if (walkOn) {
      camera.position.set(0, eye, Math.min(radius * 0.18, 3.2));
      controls.target.set(0, eye, 0);
    }
  });

  let frame = 0;
  const tick = (): void => {
    if (closed) return;
    frame = requestAnimationFrame(tick);
    if (walkOn) {
      const speed = Math.max(1.4, radius * 0.12) * 0.016;
      let dx = stickVec.x;
      let dz = stickVec.y;
      if (keys.has("a") || keys.has("arrowleft")) dx -= 1;
      if (keys.has("d") || keys.has("arrowright")) dx += 1;
      if (keys.has("w") || keys.has("arrowup")) dz -= 1;
      if (keys.has("s") || keys.has("arrowdown")) dz += 1;
      const len = Math.hypot(dx, dz);
      if (len > 0) {
        needsRender = true;
        dx /= len;
        dz /= len;
        const yaw = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
        const mx = dx * Math.cos(yaw) + dz * Math.sin(yaw);
        const mz = dz * Math.cos(yaw) - dx * Math.sin(yaw);
        camera.position.x += mx * speed * 8;
        camera.position.z += mz * speed * 8;
        const limit = radius * 0.42;
        camera.position.x = Math.max(-limit, Math.min(limit, camera.position.x));
        camera.position.z = Math.max(-limit, Math.min(limit, camera.position.z));
        camera.position.y = eye;
        controls.target.set(camera.position.x, eye, camera.position.z - 1.4);
        camera.lookAt(controls.target);
      }
    } else if (controls.update()) {
      needsRender = true;
    }
    // Render on movement, mode/size changes or orbit damping, not continuously
    // while a visitor is reading or admiring a dense library scene.
    if (needsRender) {
      needsRender = false;
      renderer.render(scene, camera);
    }
  };

  // Register before awaiting the heavy GLB: closing while streaming must release
  // the renderer and listeners even if the model finishes after the modal closes.
  let disposed = false;
  const cleanup = (): void => {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", resize);
    window.removeEventListener("keydown", keyDown);
    window.removeEventListener("keyup", keyUp);
    controls.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
  dialog.addEventListener("close", () => { closed = true; cleanup(); });
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    if (disposed || closed) return;
    cleanup();
    canvas.remove();
    showFallback();
  });

  try {
    const source = await loadPartProgress("./" + roomUrl(room), (loaded, total) => {
      const ratio = total > 0 ? loaded / total : 0.15;
      fill.style.width = Math.max(8, Math.min(100, Math.round(ratio * 100))) + "%";
      loadText.textContent = "Opening " + room.title + "… " + Math.round(ratio * 100) + "%";
    });
    if (closed || disposed) return;
    const model = source.clone(true);
    model.traverse((node) => {
      if (node instanceof T.Mesh) {
        node.castShadow = false;
        node.receiveShadow = false;
        node.frustumCulled = true;
      }
    });
    scene.add(model);
    const fitted = fitModel(model);
    radius = fitted.radius;
    eye = Math.max(1.35, Math.min(fitted.size.y * 0.38, fitted.size.y - 0.2));
    camera.near = Math.max(0.02, radius / 400);
    camera.far = Math.max(80, radius * 8);
    camera.updateProjectionMatrix();
    scene.fog = new T.FogExp2(0x0b0712, 0.45 / Math.max(radius, 4));
    lamp.distance = radius * 1.4;
    lamp.position.set(0, eye + 0.6, 0);
    const dist = Math.max(radius * (camera.aspect < 0.8 ? 1.05 : 0.72), 3.2);
    camera.position.set(dist * 0.35, eye + radius * 0.08, dist);
    controls.target.copy(fitted.center);
    controls.minDistance = Math.max(0.4, radius * 0.08);
    controls.maxDistance = radius * 1.6;
    controls.update();
    needsRender = true;
    tick();
    load.hidden = true;
    dialog.dataset.ready = "true";
  } catch {
    cleanup();
    canvas.remove();
    if (!closed) showFallback();
  }


}
