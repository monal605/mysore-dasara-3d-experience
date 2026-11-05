import type { SceneId } from '../scenes/shared';

type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
const box = (x: number, z: number, w: number, d: number): Box => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });

/** Footprints (plus a small margin) of the solid structures in each scene, in world units. */
const blockers: Record<SceneId, Box[]> = {
  // Palace plinth incl. corner towers and the front steps (palace group is offset 2 units back).
  palace: [box(0, -1.6, 45, 14.4), box(0, 8.2, 9.6, 2.4)],
  savari: [box(0, -42, 45, 14)],
  village: [box(-7.5, -1, 6.6, 6), box(0, -2.7, 6.6, 6), box(7.5, -1, 6.6, 6), box(10, 6, 3, 3), box(-9, 6, 2.2, 2.2)],
  exhibition: [...Array.from({ length: 7 }, (_, i) => box((i - 3) * 3.6, 0, 3.4, 2.8)), box(0, -12, 7, 2.4)],
  parade: [],
};

/** Lightweight scene bounds for the keyboard walker; camera orbit remains unconstrained. */
export function isMovementBlocked(scene: SceneId, x: number, z: number): boolean {
  if (scene === 'parade' && x * x + z * z < 2.9 * 2.9) return true;
  return blockers[scene].some((b) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ);
}
