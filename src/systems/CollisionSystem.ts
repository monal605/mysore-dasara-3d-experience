import { game } from './GameState';
import type { SceneId } from '../scenes/shared';

/**
 * Walkable space for the first-person player: per-scene bounds, solid rectangles and circles,
 * and raised platforms and ramps. A rise above STEP_LIMIT stops the player, so stairs and low
 * plinths can be climbed while a high ledge cannot.
 */
type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
type Circle = { x: number; z: number; r: number };
type Platform = Box & { h: number; ramp?: { z0: number; z1: number; h0: number; h1: number } };
type SceneLayout = { bounds: Box; solid: Box[]; circles: Circle[]; platforms: Platform[]; surface: 'stone' | 'earth' | 'grass' };

const box = (x: number, z: number, w: number, d: number): Box => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
const area = (x0: number, x1: number, z0: number, z1: number): Box => ({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 });
export const STEP_LIMIT = 0.65;
const RADIUS = 0.32;

const layouts: Record<SceneId, SceneLayout> = {
  palace: {
    bounds: area(-40, 40, -9, 42), surface: 'stone',
    solid: [area(-21, 21, -8.6, 2.9), area(-5.6, 5.6, -8.6, 4.5), box(-14, 10.3, 16, 0.9), box(14, 10.3, 16, 0.9), box(-14, 19.7, 16, 0.9), box(14, 19.7, 16, 0.9), box(-8, 7.5, 3.8, 1.1)],
    circles: [...[-1, 1].flatMap((s) => [-6, -2, 2, 6].map((d) => ({ x: s * 14 + d, z: 15, r: 0.35 }))), { x: 0, z: 16, r: 2.3 }, { x: 7.2, z: 7.4, r: 0.25 }, { x: 8.8, z: 7.4, r: 0.25 }],
    platforms: [{ ...area(-22, 22, -8.4, 5.2), h: 1.2 }, { ...area(-4.5, 4.5, 5.2, 7.4), h: 0, ramp: { z0: 5.2, z1: 7.4, h0: 1.2, h1: 0 } }],
  },
  savari: { bounds: area(-34, 96, -4.3, 4.3), surface: 'earth', solid: [], circles: [], platforms: [] },
  village: {
    bounds: area(-30, 30, -18, 32), surface: 'earth',
    solid: [box(-7.5, -1.8, 6, 3.6), box(0, -3.6, 5.6, 3.6), box(7.5, -1.8, 6, 3.6), box(10, 6, 2.8, 2.8)],
    circles: [{ x: -9, z: 6, r: 1.15 }],
    platforms: [{ ...box(-7.5, -0.9, 6.8, 5.8), h: 0.5 }, { ...box(0, -2.7, 6.2, 5.4), h: 0.5 }, { ...box(7.5, -0.9, 6.8, 5.8), h: 0.5 }],
  },
  exhibition: {
    bounds: area(-26, 26, -20, 24), surface: 'earth',
    solid: Array.from({ length: 7 }, (_, i) => box((i - 3) * 3.6, 0.1, 3.3, 2.5)),
    circles: [{ x: -3.6, z: -12, r: 0.7 }, { x: 3.6, z: -12, r: 0.7 }],
    platforms: [],
  },
  parade: {
    bounds: area(-28, 28, -14, 28), surface: 'earth',
    solid: [area(-18, 18, -22, -14.4)],
    circles: [{ x: 0, z: 0, r: 0.2 }],
    platforms: [{ ...box(0, 0, 5, 5), h: 0.6 }],
  },
  durbar: {
    bounds: area(-10.4, 10.4, -21, 21), surface: 'stone',
    solid: [],
    circles: [-1, 1].flatMap((s) => Array.from({ length: 8 }, (_, i) => ({ x: s * 6.4, z: -17.5 + i * 5, r: 0.6 }))),
    platforms: [{ ...box(0, -17.5, 8, 5), h: 0.5 }],
  },
  chamundi: {
    bounds: area(-34, 34, -30, 34), surface: 'stone',
    solid: [box(0, -19, 13, 11)],
    circles: [{ x: 18, z: 4, r: 2.4 }, { x: -18, z: 2, r: 1.9 }],
    platforms: [],
  },
};

const inside = (b: Box, x: number, z: number, pad = 0) => x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad;

export function surfaceOf(scene: SceneId) {
  return layouts[scene].surface;
}

/** Height of the walkable surface at a point. */
export function groundAt(scene: SceneId, x: number, z: number) {
  let h = 0;
  for (const p of layouts[scene].platforms) {
    if (!inside(p, x, z)) continue;
    if (p.ramp) {
      const t = (z - p.ramp.z0) / (p.ramp.z1 - p.ramp.z0);
      h = Math.max(h, p.ramp.h0 + (p.ramp.h1 - p.ramp.h0) * t);
    } else h = Math.max(h, p.h);
  }
  return h;
}

/** True when the player's body cannot occupy this point. */
export function isMovementBlocked(scene: SceneId, x: number, z: number, currentGround = 0): boolean {
  const l = layouts[scene];
  if (!inside(l.bounds, x, z)) return true;
  if (l.solid.some((b) => inside(b, x, z, RADIUS))) return true;
  if (l.circles.some((c) => (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + RADIUS) ** 2)) return true;
  for (const m of game.movers.values()) if ((x - m.x) ** 2 + (z - m.z) ** 2 < (m.r + RADIUS) ** 2) return true;
  return groundAt(scene, x, z) - currentGround > STEP_LIMIT;
}

/** If something moving walks into the player, the player is nudged aside instead of trapped inside it. */
export function pushFromMovers(p: { x: number; z: number }) {
  for (const m of game.movers.values()) {
    const dx = p.x - m.x;
    const dz = p.z - m.z;
    const d = Math.hypot(dx, dz);
    const min = m.r + RADIUS + 0.02;
    if (d < min) {
      const k = d > 0.001 ? min / d : 1;
      p.x = m.x + (d > 0.001 ? dx * k : min);
      p.z = m.z + dz * k;
    }
  }
}
