import { useSyncExternalStore } from 'react';
import type * as THREE from 'three';
import type { Discovery, SceneId } from '../scenes/shared';

/** Shared state between the 3D world and the HUD, kept outside React so per-frame code can read it cheaply. */
export type TimeOfDay = 'dawn' | 'day' | 'dusk' | 'night';
export type Ride = 'howdah' | 'wheel' | 'throne';
export type Held = 'torch' | 'lantern';

type State = {
  focus: { label: string; action: boolean } | null;
  locked: boolean;
  immersive: boolean;
  ride: Ride | null;
  held: Held | null;
  flying: boolean;
  toast: string | null;
  fade: boolean;
  /** All nine lamps on Chamundi Hill are burning. */
  legend: boolean;
  lights: { arcades: boolean; domes: boolean; flood: boolean };
};

let state: State = {
  focus: null, locked: false, immersive: false, ride: null, held: null, flying: false, toast: null, fade: false, legend: false,
  lights: { arcades: true, domes: true, flood: true },
};
const listeners = new Set<() => void>();
let toastTimer: number | undefined;

export const game = {
  get: () => state,
  set(patch: Partial<State>) {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => { listeners.delete(l); };
  },
  toast(message: string, ms = 4200) {
    game.set({ toast: message });
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => game.set({ toast: null }), ms);
  },
  /** Attachment points for rides, registered by the object being ridden. */
  anchors: {} as Partial<Record<Ride, THREE.Object3D>>,
  /** Moving obstacles such as the elephant, as circles on the ground. */
  movers: new Map<string, { x: number; z: number; r: number }>(),
  /** Actions the world asks the app to perform. Set by App. */
  actions: {
    travel: (_scene: SceneId) => {},
    discover: (_item: Discovery) => {},
    toggleProcession: () => {},
    toggleParade: () => {},
    cycleAccent: () => {},
  },
};

export function useGame<T>(select: (s: State) => T): T {
  return useSyncExternalStore(game.subscribe, () => select(state));
}
