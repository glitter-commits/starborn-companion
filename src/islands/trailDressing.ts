/**
 * Places the night forest kit and the shore rowboat (trailProps.ts).
 * Geometry and the texture are cloned off the cached model, so closing a walk
 * (runWalk freeScene) does not dispose the copy the next walk still needs.
 */
import * as T from "three";
import { shadeForShadows } from "./atmosphere";
import { ROWBOAT_SPOT, TRAIL_SPOTS, TRAIL_TINT, isGrass, type TrailKind } from "./trailProps";

function meshNamed(root: T.Object3D, name: string): T.Mesh | null {
  const found = root.getObjectByName(name);
  if (found instanceof T.Mesh) return found;
  let mesh: T.Mesh | null = null;
  found?.traverse((o) => { if (!mesh && o instanceof T.Mesh) mesh = o; });
  return mesh;
}

function nightMaterial(source: T.Material, tint: number): T.Material {
  const mat = source.clone();
  if (mat instanceof T.MeshStandardMaterial) {
    mat.color.setHex(tint);
    mat.metalness = 0;
    mat.roughness = Math.max(mat.roughness, 0.84);
    if (mat.map) mat.map = mat.map.clone();
  }
  return mat;
}

/** Dress one walk. `ground` is the terrain height; the meadow, quay and beach sit at 0. */
export function placeTrailProps(parent: T.Object3D, kit: T.Object3D, kind: TrailKind, ground: (x: number, z: number) => number = () => 0): T.Group {
  const group = new T.Group();
  group.name = "trail-props";
  const spots = TRAIL_SPOTS[kind];
  const first = spots.map((s) => meshNamed(kit, s.piece)).find((m): m is T.Mesh => !!m);
  if (!first) return group;
  const mat = nightMaterial(Array.isArray(first.material) ? first.material[0] : first.material, TRAIL_TINT[kind]);
  const grass = new Map<string, { geo: T.BufferGeometry; minY: number; spots: typeof spots[number][] }>();
  const m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), sv = new T.Vector3();
  for (const spot of spots) {
    const src = meshNamed(kit, spot.piece);
    if (!src) continue;
    src.geometry.computeBoundingBox();
    const minY = src.geometry.boundingBox?.min.y ?? 0;
    const y = ground(spot.x, spot.z) - minY * spot.s;
    if (isGrass(spot.piece)) {
      let bucket = grass.get(spot.piece);
      if (!bucket) {
        bucket = { geo: src.geometry.clone(), minY, spots: [] };
        grass.set(spot.piece, bucket);
      }
      bucket.spots.push(spot);
      continue;
    }
    const mesh = new T.Mesh(src.geometry.clone(), mat);
    mesh.name = spot.piece;
    mesh.scale.setScalar(spot.s);
    mesh.rotation.y = spot.yaw;
    mesh.position.set(spot.x, y, spot.z);
    group.add(mesh);
  }
  for (const [name, bucket] of grass) {
    const inst = new T.InstancedMesh(bucket.geo, mat, bucket.spots.length);
    inst.name = name;
    bucket.spots.forEach((spot, i) => {
      q.setFromEuler(new T.Euler(0, spot.yaw, 0));
      p.set(spot.x, ground(spot.x, spot.z) - bucket.minY * spot.s, spot.z);
      sv.setScalar(spot.s);
      inst.setMatrixAt(i, m.compose(p, q, sv));
    });
    group.add(inst);
  }
  parent.add(group);
  shadeForShadows(group);
  return group;
}

/** One rowboat, keel at ROWBOAT_SPOT.keel, so it sits in the shallows rather than on the sand. */
export function placeRowboat(parent: T.Object3D, kit: T.Object3D): T.Object3D | null {
  const src = meshNamed(kit, "rowboat") ?? meshNamed(kit, "RowBoat1");
  if (!src) return null;
  src.geometry.computeBoundingBox();
  const minY = src.geometry.boundingBox?.min.y ?? 0;
  const mat = src.material;
  const mesh = new T.Mesh(src.geometry.clone(), Array.isArray(mat) ? mat.map((m) => m.clone()) : mat.clone());
  if (!Array.isArray(mesh.material) && mesh.material instanceof T.MeshStandardMaterial && mesh.material.map) {
    mesh.material.map = mesh.material.map.clone();
  }
  mesh.name = "rowboat";
  const { x, z, yaw, scale, keel } = ROWBOAT_SPOT;
  mesh.scale.setScalar(scale);
  mesh.rotation.y = yaw;
  mesh.position.set(x, keel - minY * scale, z);
  parent.add(mesh);
  shadeForShadows(mesh);
  return mesh;
}
