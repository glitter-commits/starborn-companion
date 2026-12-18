import { Mesh, Texture, type Group, type Material, type Object3D } from "three";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

/**
 * Draco and meshopt (gltfpack) .glb loading for the lazy 3D chunks: the Shared Sky crescent (scene3d.ts) and the island peeks (islands/modelPeek.ts).
 * The decoder is served from this site (public/draco), so nothing comes from a CDN and it works offline.
 */
export const DRACO_PATH = "./draco/";

let gltfLoader: GLTFLoader | null = null;
const parts = new Map<string, Promise<Group>>();

function loaderOnce(): GLTFLoader {
  if (gltfLoader) return gltfLoader;
  const draco = new DRACOLoader();
  draco.setDecoderPath(DRACO_PATH);
  gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(draco);
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  return gltfLoader;
}

/** Loads a model once; the parsed scene is cached for the session. */
export function loadPart(url: string): Promise<Group> {
  let found = parts.get(url);
  if (!found) {
    found = loaderOnce().loadAsync(url).then((gltf) => gltf.scene);
    found.catch(() => parts.delete(url));
    parts.set(url, found);
  }
  return found;
}

/** Frees the GPU copies. The parsed models stay cached, and upload again if they are drawn again. */
export function freeGpu(root: Object3D): void {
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
