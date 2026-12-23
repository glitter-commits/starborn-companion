import * as THREE from "three";
import { parseEmbeddedPart } from "./gltfParts";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

function releaseModel(root: THREE.Object3D): void {
  const textures = new Set<THREE.Texture>();
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.geometry.dispose();
    for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      for (const value of Object.values(mat)) if (value instanceof THREE.Texture) textures.add(value);
      mat.dispose();
    }
  });
  for (const texture of textures) texture.dispose();
}

/** Only embedded, stock GLB 2.0 assets: refuse external buffers/images and decoder-dependent extensions. */
export function validSanctuaryGlb(buffer: ArrayBuffer): boolean {
  try {
    const view = new DataView(buffer);
    if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== buffer.byteLength || view.getUint32(16, true) !== 0x4e4f534a) return false;
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, view.getUint32(12, true))));
    return [...(json.images ?? []), ...(json.buffers ?? [])].every(item => !item.uri)
      && !(json.extensionsRequired ?? []).some((name: string) => /DRACO|meshopt|basisu/i.test(name));
  } catch { return false; }
}

export async function mountSanctuary3d(host: HTMLElement, url: string, signal: AbortSignal, onLost: () => void): Promise<(() => void) | null> {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", { antialias: false, alpha: false });
  if (!context || signal.aborted) return null;
  let root: THREE.Object3D | undefined;
  let renderer: THREE.WebGLRenderer | undefined;
  let controls: OrbitControls | undefined;
  let observer: ResizeObserver | undefined;
  const buttons = document.createElement("div"); buttons.className = "sanctuary-controls";
  let disposed = false;
  const dispose = () => {
    if (disposed) return; disposed = true;
    observer?.disconnect(); controls?.dispose();
    if (root) releaseModel(root);
    renderer?.dispose(); canvas.remove(); buttons.remove();
  };
  try {
    const response = await fetch(url, { signal });
    if (!response.ok) { dispose(); return null; }
    const buffer = await response.arrayBuffer();
    if (!validSanctuaryGlb(buffer) || signal.aborted) { dispose(); return null; }
    root = await parseEmbeddedPart(buffer);
    if (signal.aborted) { dispose(); return null; }
    const bounds = new THREE.Box3().setFromObject(root);
    const dimensions = bounds.getSize(new THREE.Vector3());
    const size = Math.max(dimensions.x, dimensions.y, dimensions.z);
    if (!Number.isFinite(size) || size <= 0) { dispose(); return null; }
    const centre = bounds.getCenter(new THREE.Vector3());
    root.position.sub(centre);
    const scene = new THREE.Scene(); scene.background = new THREE.Color("#151024"); scene.add(root);
    scene.add(new THREE.HemisphereLight(0xe3d4ff, 0x37222d, 2.2));
    const key = new THREE.DirectionalLight(0xffdbad, 2); key.position.set(size, size, size); scene.add(key);
    const camera = new THREE.PerspectiveCamera(48, 1, Math.max(.001, size / 1000), size * 10);
    camera.position.set(size * .8, size * .55, size * .95);
    renderer = new THREE.WebGLRenderer({ canvas, context });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    controls = new OrbitControls(camera, canvas); controls.enableDamping = false;
    controls.minDistance = size * .06; controls.maxDistance = size * 2.5;
    const draw = () => { if (!disposed) renderer?.render(scene, camera); };
    controls.addEventListener("change", draw);
    const resize = () => { const w = host.clientWidth; const h = canvas.clientHeight; if (!w || !h) return; camera.aspect = w / h; camera.updateProjectionMatrix(); renderer?.setSize(w, h, false); draw(); };
    canvas.addEventListener("webglcontextlost", event => { event.preventDefault(); dispose(); onLost(); }, { once: true });
    host.append(canvas, buttons);
    const step = (x: number, z: number) => {
      const forward = camera.getWorldDirection(new THREE.Vector3()); forward.y = 0; forward.normalize();
      const right = new THREE.Vector3().crossVectors(forward, camera.up);
      const delta = forward.multiplyScalar(z * size * .045).addScaledVector(right, x * size * .045);
      const next = controls!.target.clone().add(delta);
      if (next.length() > size) return;
      camera.position.add(delta); controls!.target.copy(next); controls!.update(); draw();
    };
    for (const [label, x, z] of [["←", -1, 0], ["↑", 0, 1], ["↓", 0, -1], ["→", 1, 0]] as const) {
      const button = document.createElement("button"); button.type = "button"; button.textContent = label; button.setAttribute("aria-label", ({ "←": "Explore left", "↑": "Explore forward", "↓": "Explore backwards", "→": "Explore right" })[label]); button.addEventListener("click", () => step(x, z)); buttons.append(button);
    }
    observer = new ResizeObserver(resize); observer.observe(host); resize(); controls.update(); draw();
    return dispose;
  } catch { dispose(); return null; }
}
