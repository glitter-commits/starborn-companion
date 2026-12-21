/**
 * Two scenic models (21/12/2026), grounded on the walks and kept off the paths.
 *
 * The Sagano bamboo grove stands behind Prosperity Gardens, its path level with the meadow,
 * the near edge just past the back hedge so the stalks clear the cottage.
 * The timber windmill stands on the back lip of Jojo's Bazaar. Its Take 001 clip turns the sails.
 * Credits: public/models/CREDITS.md.
 */
import * as T from "three";
import { shadeForShadows } from "./atmosphere";

export const BAMBOO_MODEL = "models/trails/sagano-bamboo-forest.glb";
export const WINDMILL_MODEL = "models/bazaar/windmill-timber-house.glb";
export const WINDMILL_CLIP = "Take 001";

/** Near edge of the grove, just past the garden hedge (the hedge sits at z -6.83). */
export const BAMBOO_NEAR_Z = -7.45;
export const BAMBOO_SCALE = 0.18;
export const BAMBOO_X = 0;

/** Front of the windmill sits on the back lip of the village terrace (the slab ends near z -7.2). */
export const WINDMILL_NEAR_Z = -7.05;
export const WINDMILL_SCALE = 26;
export const WINDMILL_X = 0;

const TEXTURE_KEYS = ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap", "alphaMap", "lightMap", "bumpMap", "displacementMap"] as const;

/** A private copy, so closing the walk (freeScene) does not dispose the cached model. */
function isolate(source: T.Object3D): T.Object3D {
  const copy = source.clone(true);
  copy.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    node.geometry = node.geometry.clone();
    const list = Array.isArray(node.material) ? node.material : [node.material];
    const cloned = list.map((mat) => {
      const next = mat.clone();
      if (next instanceof T.MeshStandardMaterial) {
        for (const key of TEXTURE_KEYS) {
          const tex = next[key];
          if (tex) next[key] = tex.clone();
        }
        // A few clear pixels (window glass) should not turn the whole building into a see-through sort.
        if (next.transparent) {
          next.transparent = false;
          next.alphaTest = Math.max(next.alphaTest, 0.4);
          next.depthWrite = true;
        }
      }
      return next;
    });
    node.material = Array.isArray(node.material) ? cloned : cloned[0];
    node.userData.wind = false;
  });
  return copy;
}

/**
 * Scale, yaw, then slide so the X centre is `x`, the model's own y = 0 stays on `ground`,
 * and the near edge (+Z after yaw) sits on `nearZ`.
 */
function ground(model: T.Object3D, scale: number, yaw: number, x: number, nearZ: number, groundY: number): void {
  model.scale.setScalar(scale);
  model.rotation.y = yaw;
  model.position.set(0, groundY, 0);
  model.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(model);
  const centre = box.getCenter(new T.Vector3());
  model.position.x += x - centre.x;
  model.position.z += nearZ - box.max.z;
  model.updateMatrixWorld(true);
}

/** Bamboo grove behind the meadow. The file's y = 0 is the path, so it meets the grass. */
export function placeBambooGrove(source: T.Object3D): T.Object3D {
  const model = isolate(source);
  model.name = "sagano-bamboo";
  ground(model, BAMBOO_SCALE, 0, BAMBOO_X, BAMBOO_NEAR_Z, 0);
  shadeForShadows(model);
  return model;
}

/** Timber house with its sail clip already posed, so the base is the settled height rather than the bind pose. */
export function placeWindmillHouse(source: T.Object3D, clips: readonly T.AnimationClip[]): { model: T.Object3D; mixer: T.AnimationMixer } {
  const model = isolate(source);
  model.name = "windmill-house";
  const mixer = new T.AnimationMixer(model);
  const clip = clips.find((item) => item.name === WINDMILL_CLIP);
  if (clip) {
    mixer.clipAction(clip).play();
    mixer.update(0);
  }
  // Face the quays. The sails spin around their own joints, so a root yaw only turns the building.
  ground(model, WINDMILL_SCALE, Math.PI * 0.15, WINDMILL_X, WINDMILL_NEAR_Z, 0);
  shadeForShadows(model);
  return { model, mixer };
}
