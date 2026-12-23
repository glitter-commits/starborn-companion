import { Mesh, Texture, type AnimationClip, type Group, type Material, type Object3D, type WebGLRenderer } from "three";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

/**
 * Draco, meshopt (gltfpack) and KTX2/Basis .glb loading for the lazy 3D chunks: the Shared Sky crescent (scene3d.ts), the island peeks (islands/modelPeek.ts), the walks and the sanctuary rooms.
 * The decoders are served from this site, so nothing comes from a CDN and it works offline: Draco from public/draco, and the
 * KTX2/Basis transcoder from three's own copy, which Vite bundles into assets/ (always the version that matches KTX2Loader).
 * New models are made with `npm run optimize:models` (docs/3d-asset-pipeline.md). Sanctuary rooms load through the same GLTFLoader: greenhouse uses WebP + mesh quantization, and the two libraries use meshopt.
 */
export const DRACO_PATH = "./draco/";

let gltfLoader: GLTFLoader | null = null;
let ktx2: KTX2Loader | null = null;
let ktx2Ready = false;
const parts = new Map<string, Promise<Group>>();
const clips = new Map<string, AnimationClip[]>();

function loaderOnce(): GLTFLoader {
  if (gltfLoader) return gltfLoader;
  const draco = new DRACOLoader();
  draco.setDecoderPath(DRACO_PATH);
  ktx2 = new KTX2Loader(); // No transcoder path: the bundled basis_transcoder.js/.wasm next to the app code.
  gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(draco);
  gltfLoader.setKTX2Loader(ktx2);
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  return gltfLoader;
}

/**
 * Tells the KTX2 transcoder which GPU texture formats this device has (ASTC, ETC2, BC...), from the live renderer.
 * Call it right after making a WebGLRenderer. Only the first call counts: the transcoder keeps its target for the session.
 */
export function useRenderer(renderer: Pick<WebGLRenderer, "extensions">): void {
  loaderOnce();
  if (ktx2Ready || !ktx2) return;
  try {
    ktx2.detectSupport(renderer as WebGLRenderer);
    ktx2Ready = true;
  } catch { /* No GL here (tests): KTX2 models wait for a real renderer. */ }
}

/** A model can load before its walk makes a renderer: read the formats from a throwaway context, then let it go. */
function probeOnce(): void {
  if (ktx2Ready || typeof document === "undefined") return;
  const canvas = document.createElement("canvas");
  let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  try { gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl"); } catch { gl = null; }
  if (!gl) return;
  const context = gl;
  useRenderer({ extensions: { has: (name: string) => !!context.getExtension(name) } } as unknown as WebGLRenderer);
  context.getExtension("WEBGL_lose_context")?.loseContext();
}

/** Loads a model once; the parsed scene is cached for the session. */
export function loadPart(url: string): Promise<Group> {
  return loadPartProgress(url);
}

/** Same cache as loadPart, with byte progress for heavy sanctuary rooms. */
export function loadPartProgress(url: string, onProgress?: (loaded: number, total: number) => void): Promise<Group> {
  let found = parts.get(url);
  if (!found) {
    const loader = loaderOnce();
    probeOnce();
    found = new Promise<Group>((resolve, reject) => {
      loader.load(
        url,
        (gltf) => {
          clips.set(url, gltf.animations);
          resolve(gltf.scene);
        },
        (event) => {
          onProgress?.(event.loaded, event.total);
        },
        (error) => reject(error),
      );
    });
    found.catch(() => parts.delete(url));
    parts.set(url, found);
  } else {
    onProgress?.(1, 1);
  }
  return found;
}

/** Clips that arrived with the last successful load of `url` (empty until that load finishes). */
export function partClips(url: string): readonly AnimationClip[] {
  return clips.get(url) ?? [];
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
