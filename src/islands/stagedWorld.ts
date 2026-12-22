/**
 * Five staged 3D pieces (22/12/2026), placed in the live walks and kept off the paths.
 *
 * crystals.glb is the full Crystal Pack on the Mount Basquiat ledge and in the classic crystal peek.
 * crystal_banded_agate.glb is the keepsake centrepiece beside that pack.
 * deep_space_skybox.glb is the cosmic night sky and planets behind every walk.
 * stylized_foliage.glb dresses the Prosperity Gardens rim.
 * medieval_house.glb is the cottage landmark on Jojo's Bazaar.
 *
 * Credits: public/models/CREDITS.md.
 */
import * as T from "three";
import { shadeForShadows } from "./atmosphere";
import { shoreOpen } from "./shorePath";

export const CRYSTAL_PACK_MODEL = "models/camp/crystals.glb";
export const AGATE_MODEL = "models/camp/crystal_banded_agate.glb";
export const SKYBOX_MODEL = "models/deep_space_skybox.glb";
export const FOLIAGE_MODEL = "models/garden/stylized_foliage.glb";
export const COTTAGE_LANDMARK_MODEL = "models/bazaar/medieval_house.glb";

/** Crystal pack on the camp ledge, beside the ember-crystal stop and off the walking line. */
export const CRYSTAL_PACK_SPOT = { x: 2.5, z: 1.43, height: 0.92, footprint: 1.35 };
/** Banded agate keepsake, just beside the crystal pack. */
export const AGATE_SPOT = { x: 2.95, z: 1.32, height: 0.38 };
/** Cottage on the right lip of Jojo's Bazaar, past the walkable quay. */
export const COTTAGE_SPOT = { x: -5.15, z: -6.15, width: 2.8 };
/** Garden rim clumps, outside the walkable meadow. */
export const FOLIAGE_SPOTS: { x: number; z: number; yaw: number; width: number }[] = [
  { x: -4.55, z: 3.15, yaw: 0.4, width: 1.55 },
  { x: 4.55, z: 3.05, yaw: -0.7, width: 1.45 },
  { x: -4.7, z: 1.35, yaw: 1.1, width: 1.5 },
  { x: 4.7, z: 0.85, yaw: -1.4, width: 1.4 },
  { x: -4.65, z: -2.55, yaw: 2.2, width: 1.5 },
  { x: 4.65, z: -2.45, yaw: -2.4, width: 1.45 },
  { x: -2.15, z: -4.35, yaw: 0.3, width: 1.35 },
  { x: 2.25, z: -4.4, yaw: -0.5, width: 1.3 },
];

/** Skybox radius stays inside the walk camera's far plane (55) and behind the island. */
export const SKYBOX_RADIUS = 24;

const TEXTURE_KEYS = ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap", "alphaMap", "lightMap", "bumpMap", "displacementMap"] as const;

/** A private copy, so closing the walk (freeScene) does not dispose the cached model. */
export function isolate(source: T.Object3D): T.Object3D {
  const copy = source.clone(true);
  copy.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    node.geometry = node.geometry.clone();
    const list = Array.isArray(node.material) ? node.material : [node.material];
    const cloned = list.map((mat) => {
      const next = mat.clone();
      const painted = next as T.MeshStandardMaterial;
      for (const key of TEXTURE_KEYS) {
        const tex = painted[key];
        if (tex) painted[key] = tex.clone();
      }
      return next;
    });
    node.material = Array.isArray(node.material) ? cloned : cloned[0];
    node.userData.wind = false;
    node.castShadow = false;
    node.receiveShadow = false;
  });
  return copy;
}

/** World bounds that honour GPU instancing matrices (Three's Box3 can overshoot those packs). */
function accurateBounds(root: T.Object3D): T.Box3 {
  root.updateMatrixWorld(true);
  const box = new T.Box3();
  const tmp = new T.Box3();
  const inst = new T.Matrix4();
  root.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    const geo = node.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    if (!geo.boundingBox) return;
    if (node instanceof T.InstancedMesh) {
      for (let i = 0; i < node.count; i++) {
        node.getMatrixAt(i, inst);
        tmp.copy(geo.boundingBox).applyMatrix4(inst).applyMatrix4(node.matrixWorld);
        box.union(tmp);
      }
      return;
    }
    tmp.copy(geo.boundingBox).applyMatrix4(node.matrixWorld);
    box.union(tmp);
  });
  return box;
}

function fitOnGround(model: T.Object3D, height: number, footprint: number, x: number, z: number, groundY: number): void {
  const box = accurateBounds(model);
  const size = box.getSize(new T.Vector3());
  const scale = Math.min(height / Math.max(size.y, 0.001), footprint / Math.max(size.x, size.z, 0.001));
  model.scale.multiplyScalar(scale);
  const fitted = accurateBounds(model);
  const centre = fitted.getCenter(new T.Vector3());
  model.position.x += x - centre.x;
  model.position.z += z - centre.z;
  model.position.y += groundY - fitted.min.y;
  model.updateMatrixWorld(true);
}

/** Full crystal pack, grounded on the camp ledge. The file is a Sketchfab lineup, so a handful of crystals are gathered into one cluster. */
export function placeCrystalPack(source: T.Object3D, groundY = 0): T.Object3D {
  const cluster = new T.Group();
  cluster.name = "crystal-pack";
  let taken = 0;
  source.updateMatrixWorld(true);
  source.traverse((node) => {
    if (taken >= 7) return;
    if (node instanceof T.InstancedMesh) {
      const mat = Array.isArray(node.material) ? node.material[0] : node.material;
      const cloned = mat.clone();
      if (cloned instanceof T.MeshStandardMaterial && cloned.map) cloned.map = cloned.map.clone();
      const piece = new T.Mesh(node.geometry.clone(), cloned);
      const inst = new T.Matrix4();
      const pos = new T.Vector3(), quat = new T.Quaternion(), scl = new T.Vector3();
      node.getMatrixAt(0, inst);
      inst.decompose(pos, quat, scl);
      piece.quaternion.copy(quat);
      piece.scale.copy(scl);
      piece.position.set((taken % 3) * 0.42 - 0.42, 0, Math.floor(taken / 3) * 0.38 - 0.3);
      cluster.add(piece);
      taken += 1;
      return;
    }
    if (node instanceof T.Mesh && taken < 7) {
      const copy = isolate(node);
      cluster.add(copy);
      taken += 1;
    }
  });
  if (!cluster.children.length) cluster.add(isolate(source));
  fitOnGround(cluster, CRYSTAL_PACK_SPOT.height, CRYSTAL_PACK_SPOT.footprint, CRYSTAL_PACK_SPOT.x, CRYSTAL_PACK_SPOT.z, groundY);
  shadeForShadows(cluster);
  return cluster;
}

/** Banded agate keepsake centrepiece. */
export function placeBandedAgate(source: T.Object3D, groundY = 0): T.Object3D {
  const model = isolate(source);
  model.name = "banded-agate";
  fitOnGround(model, AGATE_SPOT.height, 0.42, AGATE_SPOT.x, AGATE_SPOT.z, groundY);
  shadeForShadows(model);
  return model;
}

/** Cottage landmark on the bazaar's right lip. */
export function placeMedievalCottage(source: T.Object3D): T.Object3D {
  const model = isolate(source);
  model.name = "medieval-cottage";
  model.rotation.y = -Math.PI * 0.35;
  fitOnGround(model, 3.3, COTTAGE_SPOT.width, COTTAGE_SPOT.x, COTTAGE_SPOT.z, 0);
  shadeForShadows(model);
  return model;
}

function plantRoots(source: T.Object3D): T.Object3D[] {
  const roots: T.Object3D[] = [];
  source.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    const holder = node.parent && node.parent !== source ? node.parent : node;
    if (!roots.includes(holder)) roots.push(holder);
  });
  return roots;
}

/** Stylized foliage plants around the garden rim. The pack is a wide scatter, so each plant is scaled on its own. */
export function placeGardenFoliage(parent: T.Object3D, source: T.Object3D): T.Group {
  const group = new T.Group();
  group.name = "stylized-foliage";
  const plants = plantRoots(source);
  FOLIAGE_SPOTS.forEach((spot, i) => {
    const plant = isolate(plants.length ? plants[i % plants.length]! : source);
    plant.rotation.y = spot.yaw;
    fitOnGround(plant, 0.72, 0.85, spot.x + (i % 2) * 0.15, spot.z, 0);
    group.add(plant);
    const extra = isolate(plants.length ? plants[(i + 7) % plants.length]! : source);
    extra.rotation.y = spot.yaw + 0.8;
    fitOnGround(extra, 0.5, 0.55, spot.x + 0.45, spot.z - 0.25, 0);
    group.add(extra);
  });
  parent.add(group);
  shadeForShadows(group);
  return group;
}

function textureOf(source: T.Material): T.Texture | null {
  if (source instanceof T.MeshStandardMaterial) return source.emissiveMap ?? source.map ?? null;
  if (source instanceof T.MeshBasicMaterial) return source.map ?? null;
  return null;
}

function skyMaterial(source: T.Material, skyShell: boolean): T.Material {
  const map = textureOf(source);
  const colour = source instanceof T.MeshStandardMaterial || source instanceof T.MeshBasicMaterial
    ? (map ? new T.Color(0xffffff) : source.color.clone())
    : new T.Color(0xffffff);
  if (!map && !skyShell && colour.getHex() === 0) colour.setHex(0xc4a06a);
  return new T.MeshBasicMaterial({
    map: map ? map.clone() : null,
    color: colour,
    side: skyShell ? T.DoubleSide : T.FrontSide,
    fog: false,
    depthWrite: !skyShell,
    toneMapped: false,
  });
}

/**
 * Cosmic sky sphere and planets, scaled to SKYBOX_RADIUS and locked to the camera.
 * The existing procedural dome stays in the scene as the fallback until this group is added.
 */
export function placeSkybox(source: T.Object3D): T.Group {
  const model = isolate(source);
  model.name = "deep-space-skybox-model";
  model.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    const skyShell = /Sphere_Material_0|^Sphere$/i.test(node.name) || node.name === "Sphere";
    const list = Array.isArray(node.material) ? node.material : [node.material];
    const next = list.map((mat) => skyMaterial(mat, skyShell || /sphere_material/i.test(mat.name)));
    node.material = Array.isArray(node.material) ? next : next[0];
    node.frustumCulled = false;
    node.renderOrder = -2;
  });
  const box = accurateBounds(model);
  const size = box.getSize(new T.Vector3());
  const radius = Math.max(size.x, size.y, size.z, 0.001) / 2;
  model.scale.multiplyScalar(SKYBOX_RADIUS / radius);
  const fitted = accurateBounds(model);
  model.position.sub(fitted.getCenter(new T.Vector3()));
  const holder = new T.Group();
  holder.name = "deep-space-skybox";
  holder.add(model);
  holder.frustumCulled = false;
  holder.renderOrder = -2;
  holder.onBeforeRender = (_r, _s, camera) => {
    holder.position.copy(camera.position);
    holder.updateMatrixWorld();
  };
  return holder;
}

/** Hide the procedural dome once the cosmic skybox is in, so the planets read as the backdrop. */
export function hideFallbackSky(scene: T.Scene): void {
  scene.traverse((node) => {
    if (node.name === "sky-dome" || node.name === "night-sky") node.visible = false;
  });
}

/** True when every garden foliage clump sits off the walkable meadow. */
export function foliageOffWalk(): boolean {
  return FOLIAGE_SPOTS.every((spot) => !shoreOpen("garden", spot.x, spot.z));
}

/** True when the bazaar cottage sits off the walkable quays. */
export function cottageOffWalk(): boolean {
  return !shoreOpen("bazaar", COTTAGE_SPOT.x, COTTAGE_SPOT.z);
}
