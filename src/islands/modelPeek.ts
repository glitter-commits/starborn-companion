/**
 * A small 3D window for one island model (a garden crop, or the camp by the volcano). This is a lazy chunk: the island
 * card imports it only when WebGL is there, so three.js never reaches the entry bundle. It turns slowly while on screen;
 * under reduced motion it draws one still frame. Swapping the model reuses the same renderer.
 */
import { AmbientLight, Box3, Color, DirectionalLight, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderer, type Material, type Object3D } from "three";
import { loadPart, useRenderer } from "../room/gltfParts";

/** tints: material name to a colour, for example the campfire flame by tonight's Moon sign. The cached model is never changed. */
export type ModelPeek = { show(url: string, tints?: Record<string, string>): Promise<void>; dispose(): void };

function applyTints(model: Object3D, tints: Record<string, string>): void {
  model.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const swap = (material: Material): Material => {
      const colour = tints[material.name];
      if (!colour || !(material instanceof MeshStandardMaterial)) return material;
      const copy = material.clone();
      copy.color = new Color(colour);
      copy.emissive = new Color(colour);
      copy.emissiveIntensity = 0.8;
      return copy;
    };
    node.material = Array.isArray(node.material) ? node.material.map(swap) : swap(node.material);
  });
}

export function createModelPeek(canvas: HTMLCanvasElement, reducedMotion: boolean): ModelPeek {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  useRenderer(renderer);
  renderer.outputColorSpace = SRGBColorSpace;
  const scene = new Scene();
  scene.add(new AmbientLight(0xfff4e0, 1.4));
  const sun = new DirectionalLight(0xffffff, 2.2);
  sun.position.set(3, 5, 4);
  scene.add(sun);
  const camera = new PerspectiveCamera(35, 1, 0.01, 100);
  const holder = new Group();
  scene.add(holder);
  let frame = 0;
  let current = "";
  let alive = true;

  const size = (): void => {
    const w = canvas.clientWidth || 240;
    const h = canvas.clientHeight || 180;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  const draw = (): void => {
    size();
    renderer.render(scene, camera);
  };

  const loop = (): void => {
    if (!alive) return;
    if (!canvas.isConnected) {
      peek.dispose();
      return;
    }
    holder.rotation.y += 0.006;
    renderer.render(scene, camera);
    frame = requestAnimationFrame(loop);
  };

  const fit = (model: Object3D): void => {
    const box = new Box3().setFromObject(model);
    const centre = box.getCenter(new Vector3());
    const extent = box.getSize(new Vector3()).length() || 1;
    model.position.sub(centre);
    camera.position.set(0, extent * 0.45, extent * 1.15);
    camera.near = extent / 100;
    camera.far = extent * 10;
    camera.lookAt(0, 0, 0);
  };

  const peek: ModelPeek = {
    async show(url: string, tints?: Record<string, string>): Promise<void> {
      current = url + JSON.stringify(tints ?? {});
      const key = current;
      const part = await loadPart(url);
      if (!alive || current !== key) return;
      const model = part.clone(true);
      if (tints) applyTints(model, tints);
      holder.clear();
      holder.rotation.y = -0.5;
      fit(model);
      holder.add(model);
      draw();
      if (!reducedMotion && !frame) frame = requestAnimationFrame(loop);
    },
    dispose(): void {
      alive = false;
      cancelAnimationFrame(frame);
      holder.clear();
      renderer.dispose();
    },
  };
  return peek;
}
