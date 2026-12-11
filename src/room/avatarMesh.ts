import {
  BoxGeometry, Color, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshLambertMaterial, SphereGeometry,
  TorusGeometry, type BufferGeometry,
} from "three";
import { partHex, type AvatarLook, type AvatarPart } from "./bigThreeAvatar";

/** Turns avatar part lists into three.js meshes. three.js only, no DOM, so it also runs in tests. */

const avatarMats = new Map<string, MeshLambertMaterial>();

export function avatarMat(hex: string, emit: number): MeshLambertMaterial {
  const key = `${hex}|${emit}`;
  let found = avatarMats.get(key);
  if (!found) {
    const color = new Color(hex);
    found = new MeshLambertMaterial({ color, emissive: emit > 0 ? color : new Color(0x000000), emissiveIntensity: Math.min(1, emit * 0.6) });
    avatarMats.set(key, found);
  }
  return found;
}

export function partGeometry(part: AvatarPart): BufferGeometry {
  const [a = 0.1, b = 0.1, c = 0.1] = part.size;
  switch (part.shape) {
    case "box": return new BoxGeometry(a, b, c);
    case "cyl": return new CylinderGeometry(a, c, b, part.seg);
    case "sphere": return new SphereGeometry(a, part.seg, Math.max(6, Math.round(part.seg / 2)));
    case "ico": return new IcosahedronGeometry(a, 1);
    case "cone": return new ConeGeometry(a, b, part.seg);
    default: return new TorusGeometry(a, b, 6, part.seg).rotateX(Math.PI / 2);
  }
}

export function addParts(group: Group, parts: readonly AvatarPart[], look: AvatarLook): void {
  for (const part of parts) {
    const mesh = new Mesh(partGeometry(part), avatarMat(partHex(part, look), part.emit));
    mesh.position.set(part.pos[0], part.pos[1], part.pos[2]);
    mesh.quaternion.set(part.quat[0], part.quat[1], part.quat[2], part.quat[3]);
    mesh.scale.set(part.scale[0], part.scale[1], part.scale[2]);
    group.add(mesh);
  }
}
