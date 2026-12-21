/**
 * Curated night-tinted forest props and one shore rowboat (21/12/2026).
 *
 * Pieces live in public/models/trails/: eight KayKit meshes in nature.glb (three trees, three bushes,
 * two grass tufts) and the rowboat on its own. Trees and bushes are one mesh each so the wind can
 * catch them. Grass is instanced, so a scatter of tufts is two draw calls. Trunks sit off the
 * walkable footing (shoreOpen / coveOpen / onTrail); grass tufts may sit on the lawn, clear of the
 * paths, beds and stops. Nothing here changes where you can walk.
 */
export const NATURE_MODEL = "models/trails/nature.glb";
export const ROWBOAT_MODEL = "models/trails/rowboat.glb";

export type TrailKind = "garden" | "bazaar" | "cove" | "camp";
export type PropPiece =
  | "tree-round" | "tree-pine" | "tree-slim"
  | "bush-round" | "bush-wide" | "bush-tuft"
  | "grass-clump" | "grass-blade";

export interface PropSpot {
  piece: PropPiece;
  x: number;
  z: number;
  /** Uniform scale. */
  s: number;
  /** Yaw, radians. */
  yaw: number;
}

/** Mild multiply on the already recolored texture, so each walk's light still reads. */
export const TRAIL_TINT: Record<TrailKind, number> = {
  garden: 0xf3efe4,
  bazaar: 0xf0e6f6,
  cove: 0xe5f6f2,
  camp: 0xf0d0c2,
};

/** Trees and bushes per walk. Grass is not in this count: it is instanced. */
export const TRAIL_MESH_CAP = 14;

export function isGrass(piece: PropPiece): boolean {
  switch (piece) {
    case "grass-clump":
    case "grass-blade":
      return true;
    case "tree-round":
    case "tree-pine":
    case "tree-slim":
    case "bush-round":
    case "bush-wide":
    case "bush-tuft":
      return false;
    default: {
      const unexpected: never = piece;
      return unexpected;
    }
  }
}

const g = (piece: PropPiece, x: number, z: number, s: number, yaw: number): PropSpot => ({ piece, x, z, s, yaw });

export const TRAIL_SPOTS: Record<TrailKind, readonly PropSpot[]> = {
  // Meadow rim and the sea lip, in the gaps beside the existing hedge. Grass stays off the paths and the beds.
  garden: [
    g("tree-pine", -4.85, 2.82, .46, .4),
    g("tree-slim", 4.85, 1.44, .4, .9),
    g("tree-round", -4.85, .08, .38, 2),
    g("tree-pine", 4.85, -1.3, .46, 1.5),
    g("tree-round", -3.15, 4.18, .4, .2),
    g("tree-slim", 2.4, 4.18, .36, 2.6),
    g("bush-wide", -4.7, 3.4, .7, .5),
    g("bush-round", 4.7, 2.55, 1.15, 1.2),
    g("bush-tuft", -4.65, -.85, 1, 2.4),
    g("bush-wide", 4.65, -.2, .65, .8),
    g("bush-round", -4.55, -3.35, 1.1, 1.7),
    g("bush-tuft", 4.5, 3.95, 1.05, .3),
    g("bush-wide", -1.15, 4.05, .6, 2.1),
    g("bush-round", 3.55, 4.02, 1, .6),
    g("grass-clump", -3.2, 3.2, .55, .4),
    g("grass-blade", 3.15, 3.25, .7, 1.1),
    g("grass-clump", -3.4, 1.15, .5, 2.2),
    g("grass-blade", 3.3, 1.2, .65, .7),
    g("grass-blade", -1.5, 3.2, .75, 1.8),
    g("grass-clump", 1.55, 3.15, .48, .2),
    g("grass-clump", -3.5, -2.55, .52, 1.4),
    g("grass-blade", 3.45, -2.6, .7, 2.5),
    g("grass-blade", -1.55, -3.55, .8, .9),
    g("grass-clump", 1.6, -3.6, .5, 1.6),
    g("grass-clump", -3.15, -.15, .45, 2.8),
    g("grass-blade", 3.2, .05, .68, .5),
  ],
  // Outer half of each quay, past the walk. The bridges and stalls stay clear.
  bazaar: [
    g("tree-pine", 5.55, 2.4, .55, .6),
    g("tree-round", 5.85, -.8, .42, 1.4),
    g("tree-slim", -5.6, 1.8, .48, 2.2),
    g("tree-pine", -5.75, -2.2, .52, .3),
    g("tree-slim", 5.4, -3.3, .4, 1.8),
    g("bush-wide", 5.2, .6, .75, .4),
    g("bush-round", -5.3, 3.2, 1.2, 1.1),
    g("bush-tuft", 5.9, 3.4, 1.1, 2.5),
    g("bush-wide", -6, -.4, .7, .9),
    g("bush-round", 6.1, -2.2, 1.15, 1.7),
    g("bush-tuft", -5.4, -3.4, 1, .2),
    g("grass-clump", -5.3, 3.5, .6, .5),
    g("grass-blade", 5.4, 3.6, .75, 1.3),
    g("grass-clump", -6, 1.1, .5, 2.1),
    g("grass-blade", 6.05, .4, .7, .8),
    g("grass-blade", -5.5, -1.5, .8, 1.6),
    g("grass-clump", 5.6, -1.7, .55, .3),
    g("grass-clump", -6.1, -3.2, .48, 2.4),
    g("grass-blade", 5.2, -3.5, .72, 1),
    g("grass-clump", 5.9, 2, .5, 1.9),
    g("grass-blade", -5.8, .2, .68, .6),
  ],
  // Back of the beach and the side lip, plus tufts clear of the shells and the jetty.
  cove: [
    g("tree-round", -3.7, -4.25, .42, .7),
    g("tree-pine", 4.2, -4.55, .48, 1.6),
    g("tree-slim", -4.45, .6, .34, 2.3),
    g("bush-wide", -4.42, .35, .7, .4),
    g("bush-round", 4.4, -.55, 1.1, 1.2),
    g("bush-tuft", -4.38, 1.45, 1.05, 2),
    g("bush-wide", 4.42, 1.55, .65, .8),
    g("bush-round", -2.4, -4.15, 1.15, 1.5),
    g("grass-clump", -3.7, .2, .55, .6),
    g("grass-blade", 4.05, -.2, .7, 1.4),
    g("grass-clump", -4.2, -.8, .5, 2.2),
    g("grass-blade", 3.75, -1.55, .68, .3),
    g("grass-blade", -1.6, -3.75, .75, 1.7),
    g("grass-clump", 1.45, -3.9, .48, .9),
    g("grass-clump", 4.05, -2.5, .52, 2.6),
    g("grass-blade", -4.15, -2.4, .7, 1.1),
  ],
  // A small grove on the ash plain, off the ledge and clear of the lava creeks.
  camp: [
    g("tree-pine", -6.2, 5.8, .7, .5),
    g("tree-round", -10.5, 4.5, .62, 1.3),
    g("tree-slim", -12.8, 1.2, .58, 2.1),
    g("tree-pine", -7.5, -8.2, .72, .8),
    g("bush-wide", -5.2, 7.4, .9, .4),
    g("bush-round", -11.6, 6.6, 1.3, 1.6),
    g("bush-tuft", -13.4, -1.4, 1.2, 2.4),
    g("bush-wide", -5.8, -9.4, .85, .2),
  ],
};

/** Moored in the shallows beside the jetty, off the planks. Keel sits just under the water. */
export const ROWBOAT_SPOT = { x: 2.05, z: 4.15, yaw: -0.38, scale: 0.28, keel: -0.5 };
