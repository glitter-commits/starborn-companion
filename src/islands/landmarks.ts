/**
 * Living shops and landmarks for the 3D walks (20/12/2026).
 * - Diegetic cues: warm lantern light pools on the ground and soft floating beacons you can spot from across the island.
 * - Shopkeeper presence: idle breathing and sway, a head turn and a wave when the Starling comes near, and a speech bubble.
 * - Discovery framing: when a shop or landmark opens, the camera eases (0.4 s) to frame the Starling and the spot together.
 * Everything here is sprites and flat decals (no extra lights), so it costs next to nothing on phones.
 */
import * as T from "three";

export type Point = { x: number; y: number; z: number };

/** How long the discovery camera takes to ease in or out, in seconds. */
export const FRAME_SECONDS = 0.4;

/** Ease-out cubic: fast start, soft landing. k runs 0..1. */
export function easeOut(k: number): number {
  const c = Math.min(1, Math.max(0, k));
  return 1 - (1 - c) ** 3;
}

/** Turn (radians) for a keeper at (kx,kz) facing +z to look at the Starling, clamped so heads never spin round. */
export function greetYaw(kx: number, kz: number, px: number, pz: number, max = 1.1): number {
  const yaw = Math.atan2(px - kx, pz - kz);
  return Math.min(max, Math.max(-max, yaw));
}

/** Beacon opacity by distance: bright from afar, fading out close up so it never clutters the shop front. */
export function beaconFade(distance: number, near = 1.6, far = 3.4): number {
  return Math.min(1, Math.max(0, (distance - near) / (far - near)));
}

/**
 * The framing pose: a three-quarter, over-the-shoulder view that keeps both the Starling and the spot in shot.
 * The camera sits a little behind the Starling (away from the spot) and off to whichever side the chase camera is
 * already on, so it never swings across the scene. It aims low, which lifts both above the sheet that opens with the shop.
 */
export function framePose(player: Point, focus: Point, camera: Point, portrait: boolean): { pos: Point; look: Point } {
  let dx = player.x - focus.x, dz = player.z - focus.z;
  const span = Math.hypot(dx, dz);
  if (span < 1e-3) { dx = camera.x - player.x; dz = camera.z - player.z; }
  const len = Math.hypot(dx, dz) || 1;
  dx /= len; dz /= len;
  // Pick the side the camera is already on.
  let sx = -dz, sz = dx;
  if ((camera.x - player.x) * sx + (camera.z - player.z) * sz < 0) { sx = -sx; sz = -sz; }
  // Mostly side-on, so the two stand side by side on screen; further back on tall phones, where the view is narrow.
  const reach = Math.max(2.4, span * 1.4 + 1.4) * (portrait ? 1.75 : 1);
  const back = portrait ? 0.38 : 0.6, side = portrait ? 0.92 : 0.75;
  const mid = { x: (player.x + focus.x) / 2, y: (player.y + 0.7 + focus.y) / 2, z: (player.z + focus.z) / 2 };
  return {
    pos: { x: mid.x + dx * reach * back + sx * reach * side, y: mid.y + reach * 0.22, z: mid.z + dz * reach * back + sz * reach * side },
    // Aim below the pair so they sit in the top band of the screen, clear of the shop sheet that slides up.
    look: { x: mid.x, y: mid.y - reach * 0.3, z: mid.z },
  };
}

function glowTexture(inner: string, outer: string): T.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const g = canvas.getContext("2d");
  if (g) {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, inner);
    r.addColorStop(0.45, outer);
    r.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

export interface Cue { x: number; z: number; y?: number; color?: number }

/**
 * Lantern pools and beacons over a list of spots. Call update(t, player, motion) each frame and dispose() on close.
 * Pools flicker softly like lantern light; beacons bob above each spot and fade as the Starling arrives.
 */
export function landmarkCues(parent: T.Object3D, cues: Cue[], opts: { pool?: number; beaconHeight?: number } = {}) {
  const poolTex = glowTexture("rgba(255,214,140,.95)", "rgba(255,150,60,.35)");
  const beamTex = glowTexture("rgba(255,250,225,1)", "rgba(255,205,120,.4)");
  const poolGeo = new T.CircleGeometry(opts.pool ?? 1.1, 28).rotateX(-Math.PI / 2);
  const items = cues.map((cue, i) => {
    const tint = new T.Color(cue.color ?? 0xffb860);
    const pool = new T.Mesh(poolGeo, new T.MeshBasicMaterial({
      map: poolTex, color: tint, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false,
    }));
    pool.position.set(cue.x, (cue.y ?? 0) + 0.03, cue.z);
    pool.renderOrder = 2;
    pool.userData.shadow = false;
    const beacon = new T.Sprite(new T.SpriteMaterial({
      map: beamTex, color: tint, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false,
    }));
    beacon.scale.set(0.55, 0.55, 1);
    const shaft = new T.Sprite(new T.SpriteMaterial({
      map: beamTex, color: tint, transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false,
    }));
    shaft.scale.set(0.22, 2.2, 1);
    parent.add(pool, beacon, shaft);
    return { cue, pool, beacon, shaft, k: i * 1.7 };
  });
  const top = opts.beaconHeight ?? 3.55;
  return {
    update(t: number, player: { x: number; z: number }, motion: boolean) {
      const s = t * 0.001;
      for (const it of items) {
        const y0 = it.cue.y ?? 0;
        const bob = motion ? 0.12 * Math.sin(s * 1.6 + it.k) : 0;
        it.beacon.position.set(it.cue.x, y0 + top + bob, it.cue.z);
        it.shaft.position.set(it.cue.x, y0 + top - 1.2 + bob, it.cue.z);
        const fade = beaconFade(Math.hypot(player.x - it.cue.x, player.z - it.cue.z));
        it.beacon.material.opacity = 0.85 * fade * (motion ? 0.85 + 0.15 * Math.sin(s * 3 + it.k) : 1);
        it.shaft.material.opacity = 0.22 * fade;
        it.beacon.visible = it.shaft.visible = fade > 0.01;
        (it.pool.material as T.MeshBasicMaterial).opacity = motion
          ? 0.5 + 0.06 * Math.sin(s * 7.1 + it.k) + 0.04 * Math.sin(s * 12.7 + it.k * 2)
          : 0.52;
      }
    },
    setVisible(on: boolean) { for (const it of items) it.pool.visible = it.beacon.visible = it.shaft.visible = on; },
    dispose() {
      poolTex.dispose(); beamTex.dispose(); poolGeo.dispose();
      for (const it of items) {
        (it.pool.material as T.Material).dispose(); it.beacon.material.dispose(); it.shaft.material.dispose();
        it.pool.removeFromParent(); it.beacon.removeFromParent(); it.shaft.removeFromParent();
      }
    },
  };
}

/** A painted speech bubble sprite with a short line, for keepers greeting the Starling. Hidden until pop(). */
export function speechBubble(text: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 384; canvas.height = 150;
  const g = canvas.getContext("2d");
  if (g) {
    g.font = "600 44px Georgia, serif";
    const w = Math.min(360, Math.max(150, g.measureText(text).width + 56)), x = (384 - w) / 2;
    g.beginPath();
    const r = 44, y = 8, h = 96;
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
    g.moveTo(178, 102); g.lineTo(192, 140); g.lineTo(208, 102);
    g.fillStyle = "#fff6e2"; g.fill();
    g.lineWidth = 5; g.strokeStyle = "#c98b3e"; g.stroke();
    g.fillStyle = "#3b1a0c"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, 192, 57, w - 40);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const sprite = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, fog: false }));
  sprite.renderOrder = 9;
  sprite.center.set(0.5, 0);
  const base = new T.Vector2(1.15, 0.45);
  sprite.scale.set(0, 0, 1);
  sprite.visible = false;
  let shown = 0, goal = 0;
  return {
    sprite,
    show(on: boolean) { goal = on ? 1 : 0; },
    /** Springy pop-in and quick shrink-out. */
    update(dt: number, motion: boolean, t: number) {
      shown = motion ? shown + (goal - shown) * Math.min(1, dt * 9) : goal;
      const pop = goal ? easeOut(shown) * (1 + 0.12 * Math.sin(shown * Math.PI)) : shown;
      sprite.visible = pop > 0.02;
      sprite.scale.set(base.x * pop, base.y * pop, 1);
      sprite.material.rotation = motion && goal ? 0.03 * Math.sin(t * 0.004) : 0;
    },
    dispose() { map.dispose(); sprite.material.dispose(); sprite.removeFromParent(); },
  };
}

/**
 * Idle life and greetings for a keeper built from parts. Breathes and sways all the time; when the Starling comes
 * within `range`, turns their head (and a little of the body) toward it, waves once, and shows a speech bubble.
 */
export function keeperLife(parts: { root: T.Object3D; head: T.Object3D; arm?: T.Object3D; bubble?: ReturnType<typeof speechBubble> }, range = 2.2) {
  let near = false, waveAt = -1, yaw = 0;
  const k = Math.random() * 6;
  return {
    update(t: number, dt: number, player: { x: number; z: number }, motion: boolean) {
      const w = parts.root.getWorldPosition(new T.Vector3());
      const d = Math.hypot(player.x - w.x, player.z - w.z);
      const now = d < range;
      if (now && !near) waveAt = t;
      near = now;
      parts.bubble?.show(now);
      parts.bubble?.update(dt, motion, t);
      const goal = now ? greetYaw(w.x, w.z, player.x, player.z) : 0;
      yaw += (goal - yaw) * (motion ? Math.min(1, dt * 6) : 1);
      parts.head.rotation.y = yaw * 0.7;
      const s = t * 0.001 + k;
      parts.root.rotation.y = yaw * 0.3;
      parts.root.rotation.z = motion ? 0.025 * Math.sin(s * 1.3) : 0;
      parts.root.scale.y = motion ? 1 + 0.025 * Math.sin(s * 2.4) : 1;
      if (parts.arm) {
        const wave = waveAt >= 0 && motion ? (t - waveAt) / 1600 : 1;
        parts.arm.rotation.z = wave < 1 ? (1.9 + 0.45 * Math.sin(wave * Math.PI * 6)) * Math.sin(wave * Math.PI) ** 0.4 : 0;
      }
    },
  };
}
