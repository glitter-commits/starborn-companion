/**
 * The 3D Starling that walks the islands. A small jointed figure built from plain shapes, so there is no model to
 * download. It turns to face the way it walks and swings its arms and legs in step with the ground it covers.
 * Its hair and robe colours are sampled from the Starling's own painted art.
 * turnToward, walkPose and bandTone are pure; buildWalker only makes meshes.
 */
import * as T from "three";

const TAU = Math.PI * 2;

/**
 * The switch. false (19/12/2026, Ruby: "put them back til we upgrade"): the walks show the painted Starling sprite.
 * Set to true to walk the 3D figure instead, once sculpted Starling models exist (docs/3D-MODEL-WISHLIST.md).
 * To preview it on one device without changing this, set localStorage "starborn.walker3d" to "1".
 */
export const WALKER_3D = false;
export function walker3dOn(): boolean {
  try { return WALKER_3D || localStorage.getItem("starborn.walker3d") === "1"; } catch { return WALKER_3D; }
}

/** Turn `from` toward `to` by at most `step` radians, the short way round. */
export function turnToward(from: number, to: number, step: number): number {
  const gap = ((to - from) % TAU + TAU + Math.PI) % TAU - Math.PI;
  return Math.abs(gap) <= step ? to : from + Math.sign(gap) * step;
}

/** Limb angles and body bob for a point in the walk cycle. `stride` 0 is standing still, 1 is a full walk. */
export function walkPose(phase: number, stride: number): { leg: number; arm: number; bob: number; lean: number } {
  const swing = Math.sin(phase) * stride;
  return { leg: swing * .75, arm: -swing * .6, bob: Math.abs(Math.sin(phase)) * .045 * stride, lean: .1 * stride };
}

/** Average colour of the opaque pixels in a horizontal band of RGBA data, or `fallback` when the band is empty. */
export function bandTone(data: ArrayLike<number>, width: number, height: number, top: number, bottom: number, fallback: number): number {
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = Math.floor(height * top); y < Math.floor(height * bottom); y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 200) continue;
      r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
    }
  }
  return n ? (Math.round(r / n) << 16) | (Math.round(g / n) << 8) | Math.round(b / n) : fallback;
}

export type WalkerTones = { hair: number; robe: number };
const DEFAULT_TONES: WalkerTones = { hair: 0x4a2f6b, robe: 0x7a4fc2 };

/** Hair and robe colours from the painted Starling. Falls back to violet if the canvas can't be read. */
export function tonesFromArt(art: HTMLCanvasElement): WalkerTones {
  try {
    const { width, height } = art;
    const data = art.getContext("2d")!.getImageData(0, 0, width, height).data;
    return {
      hair: bandTone(data, width, height, .04, .16, DEFAULT_TONES.hair),
      robe: bandTone(data, width, height, .5, .78, DEFAULT_TONES.robe),
    };
  } catch {
    return DEFAULT_TONES;
  }
}

export type Walker = { group: T.Group; pose: (phase: number, stride: number) => void; dispose: () => void };

/** The figure stands on y 0 and faces +z. It is about 1.1 units tall, the same as the old painted sprite. */
export function buildWalker(tones: WalkerTones = DEFAULT_TONES): Walker {
  const group = new T.Group(), body = new T.Group();
  group.add(body);
  const made: (T.BufferGeometry | T.Material)[] = [];
  const mat = (color: number) => { const m = new T.MeshStandardMaterial({ color, flatShading: false, roughness: .8 }); made.push(m); return m; };
  const add = (parent: T.Object3D, geo: T.BufferGeometry, material: T.Material, x: number, y: number, z: number) => {
    made.push(geo);
    const mesh = new T.Mesh(geo, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const robe = mat(tones.robe), skin = mat(0xf2ceb4), hair = mat(tones.hair), dark = mat(0x2a1a33), gold = mat(0xffd184);
  add(body, new T.CylinderGeometry(.1, .27, .5, 20), robe, 0, .4, 0);
  add(body, new T.TorusGeometry(.265, .022, 8, 24), gold, 0, .16, 0).rotation.x = Math.PI / 2;
  add(body, new T.SphereGeometry(.2, 24, 18), skin, 0, .82, 0);
  // Hair: a cap over the top and back of the head, with a little fringe.
  add(body, new T.SphereGeometry(.215, 24, 14, 0, TAU, 0, Math.PI * .52), hair, 0, .835, -.025);
  add(body, new T.SphereGeometry(.2, 20, 12, 0, TAU, 0, Math.PI * .8), hair, 0, .8, -.06).scale.set(1.02, 1.05, .9);
  for (const side of [-1, 1]) {
    add(body, new T.SphereGeometry(.024, 10, 8), dark, side * .07, .82, .185);
    add(body, new T.SphereGeometry(.03, 10, 8), mat(0xf6a6a0), side * .125, .765, .15).scale.set(1, .6, .5);
  }
  const limb = (x: number, y: number, radius: number, length: number, material: T.Material, tip: T.Material) => {
    const pivot = new T.Group();
    pivot.position.set(x, y, 0);
    add(pivot, new T.CapsuleGeometry(radius, length, 4, 10), material, 0, -length / 2 - radius * .4, 0);
    add(pivot, new T.SphereGeometry(radius * 1.15, 10, 8), tip, 0, -length - radius, radius * .3);
    body.add(pivot);
    return pivot;
  };
  const arms = [-1, 1].map((side) => { const arm = limb(side * .15, .6, .042, .2, robe, skin); arm.rotation.z = side * .22; return arm; });
  const legs = [-1, 1].map((side) => limb(side * .085, .2, .05, .08, dark, dark));
  return {
    group,
    pose(phase, stride) {
      const p = walkPose(phase, stride);
      legs[0].rotation.x = p.leg; legs[1].rotation.x = -p.leg;
      arms[0].rotation.x = p.arm; arms[1].rotation.x = -p.arm;
      body.position.y = p.bob;
      body.rotation.x = p.lean;
    },
    dispose() { made.forEach((item) => item.dispose()); },
  };
}
