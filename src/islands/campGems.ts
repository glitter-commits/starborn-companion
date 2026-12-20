/**
 * Today's crystals and gems on the Mount Basquiat walk: small glowing stones that turn slowly on the trail.
 * Walk up to one and tap to pick it up. The pure rules (which spots, respawn, the save) are in gems.ts.
 */
import { sfxGem } from "../sfx";
import * as T from "three";
import { loadPart } from "../room/gltfParts";
import { gemFinish } from "./atmosphere";
import type { KeyValueStore } from "../storage";
import type { Position } from "./campPath";
import { gemsWaiting, loadGems, pickGem, saveGems, type GemDrop } from "./gems";

/** Gem pick-ups are numbered from here in the walk's `nearby`, after the camp stops. */
export const GEM_INDEX = 100;
const REACH = 0.55;
const SIZE = 0.3;

export type GemWalkOptions = { store: KeyValueStore; today: () => string; onPick?: () => void };

let configured: GemWalkOptions | null = null;
/** The camp screen sets where gems are saved before it opens the walk. Without it the walk has no gems. */
export function configureGemHunt(options: GemWalkOptions | null): void {
  configured = options;
}

export async function campGems(land: T.Group, elevation: (x: number, z: number) => number, options: GemWalkOptions | null = configured) {
  if (!options) return null;
  const motion = typeof matchMedia !== "function" || !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const today = options.today();
  let drops: GemDrop[] = gemsWaiting(loadGems(options.store), today);
  const models = new Map<string, T.Group>();
  await Promise.all([...new Set(drops.map((drop) => drop.gem.model))].map(async (url) => {
    try { models.set(url, await loadPart("./" + url)); } catch { /* A missing model shows the glow alone. */ }
  }));
  const halo = new T.CircleGeometry(.24, 20);
  const meshes = new Map<string, T.Group>();
  for (const drop of drops) {
    const holder = new T.Group();
    const model = models.get(drop.gem.model)?.clone();
    if (model) {
      const box = new T.Box3().setFromObject(model);
      model.scale.multiplyScalar(SIZE / Math.max(.001, box.getSize(new T.Vector3()).y));
      model.position.sub(new T.Box3().setFromObject(model).getCenter(new T.Vector3()));
      // Clear-coated, glowing finish in the gem's own colour; the model keeps its texture. Casts a soft shadow on the trail.
      const finishes: T.MeshPhysicalMaterial[] = [];
      model.traverse((o) => {
        if (!(o instanceof T.Mesh)) return;
        const old = o.material as T.MeshStandardMaterial;
        o.material = gemFinish(drop.gem.glow, { map: old.map ?? null, glow: .35 });
        o.castShadow = true;
        finishes.push(o.material);
      });
      holder.userData.finishes = finishes;
      holder.add(model);
    }
    const glow = new T.Mesh(halo, new T.MeshBasicMaterial({ color: drop.gem.glow, transparent: true, opacity: .45, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = -SIZE / 2 - .04;
    holder.add(glow);
    holder.position.set(drop.x, elevation(drop.x, drop.z) + SIZE / 2 + .12, drop.z);
    const baseY = holder.position.y;
    // Turn and bob gently as the stone is drawn. Still when reduced motion is on.
    glow.onBeforeRender = () => {
      if (!motion) return;
      const t = performance.now();
      holder.rotation.y = t * .0011;
      holder.position.y = baseY + .05 * Math.sin(t * .003 + drop.x);
      for (const m of holder.userData.finishes ?? []) m.emissiveIntensity = .35 + .15 * Math.sin(t * .0025 + drop.z);
    };
    land.add(holder);
    meshes.set(drop.spot, holder);
  }
  let flash = "", flashUntil = 0;
  return {
    /** The gem in reach, as GEM_INDEX + its place in today's list, or -1. */
    nearby(p: Position): number {
      const i = drops.findIndex((drop) => Math.hypot(p.x - drop.x, p.z - drop.z) < REACH);
      return i < 0 ? -1 : GEM_INDEX + i;
    },
    label(i: number): string {
      const drop = drops[i - GEM_INDEX];
      return drop ? `Pick up ${drop.gem.name.toLowerCase()}` : "";
    },
    /** Picks up the gem. Returns false if `i` is not a gem. */
    pick(i: number): boolean {
      const drop = drops[i - GEM_INDEX];
      if (!drop) return false;
      const result = pickGem(loadGems(options.store), drop.spot, options.today());
      if (result.gem) {
        saveGems(options.store, result.save);
        sfxGem();
        options.onPick?.();
      }
      const holder = meshes.get(drop.spot);
      holder?.removeFromParent();
      holder?.traverse((o) => { if (o instanceof T.Mesh) o.material.dispose(); });
      drops = drops.filter((entry) => entry !== drop);
      flash = result.gem ? `Found ${drop.gem.name.toLowerCase()}! Trade it with Pearl at the Tidepool Trade.` : "";
      flashUntil = performance.now() + 3000;
      return true;
    },
    /** A short "found it" line after a pick-up, then the trail's own hint. */
    hint(): string | null {
      if (performance.now() < flashUntil) return flash;
      return null;
    },
  };
}
