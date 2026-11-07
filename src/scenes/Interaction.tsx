import { useEffect, useLayoutEffect, useMemo, useRef, type PropsWithChildren, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { game, useGame } from '../systems/GameState';
import { sound } from '../systems/AudioSystem';
import type { Discovery } from './shared';

/**
 * Crosshair interaction. Interactive objects register an invisible proxy mesh; each frame a ray from
 * the centre of the view tests those proxies, and the nearest one in reach becomes the focus shown
 * by the HUD. Pressing E or clicking while the pointer is locked uses it. In the aerial view,
 * where the pointer is free, the same objects respond to ordinary mouse clicks instead.
 */
type Target = { mesh: THREE.Mesh; label: () => string; use: () => void; range: number; action: boolean };
const targets = new Set<Target>();
let current: Target | null = null;

/** Uses whatever is in focus. Returns true if something was used, so the body can reach out. */
export function activateFocus() {
  if (!current || !current.mesh.parent) return false;
  current.use();
  return true;
}

export function InteractionSystem({ enabled }: { enabled: boolean }) {
  const camera = useThree((s) => s.camera);
  const ray = useMemo(() => {
    const r = new THREE.Raycaster();
    r.near = 0.05;
    return r;
  }, []);
  const centre = useMemo(() => new THREE.Vector2(0, 0), []);
  const hits = useRef<THREE.Intersection[]>([]);
  useFrame(() => {
    let best: Target | null = null;
    let bestScore = Infinity;
    if (enabled && !game.get().ride) {
      ray.setFromCamera(centre, camera);
      for (const t of targets) {
        hits.current.length = 0;
        ray.far = t.range;
        t.mesh.raycast(ray, hits.current);
        const d = hits.current[0]?.distance;
        if (d === undefined) continue;
        // Actions win over notes, so a switch in front of a wall note is what you get.
        const score = d + (t.action ? 0 : 6);
        if (score < bestScore) { best = t; bestScore = score; }
      }
    }
    current = best;
    const label = best ? best.label() : null;
    const focus = game.get().focus;
    if ((focus?.label ?? null) !== label) game.set({ focus: label ? { label, action: !!best?.action } : null });
  });
  return null;
}

type InteractableProps = PropsWithChildren<{
  label: string;
  onUse: () => void;
  hit: [number, number, number];
  hitAt?: [number, number, number];
  range?: number;
  note?: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}>;

/** A thing you can aim at and use, with a generous invisible box so small objects are easy to target. */
export function Interactable({ label, onUse, hit, hitAt = [0, 0, 0], range = 4, note = false, children, ...group }: InteractableProps) {
  const proxy = useRef<THREE.Mesh>(null);
  const live = useRef({ label, onUse });
  live.current = { label, onUse };
  useEffect(() => {
    const mesh = proxy.current;
    if (!mesh) return;
    const target: Target = { mesh, label: () => live.current.label, use: () => live.current.onUse(), range, action: !note };
    targets.add(target);
    return () => { targets.delete(target); if (current === target) current = null; };
  }, [range, note]);
  return (
    <group {...group}>
      {children}
      <mesh
        ref={proxy}
        position={hitAt}
        visible={false}
        onClick={(e) => {
          if (game.get().immersive) return;
          e.stopPropagation();
          live.current.onUse();
        }}
        onPointerOver={(e) => {
          if (game.get().immersive) return;
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => { document.body.style.cursor = 'auto'; }}
      >
        <boxGeometry args={hit} />
        {/* Double-sided so the ray still hits when you are standing inside the generous target box. */}
        <meshBasicMaterial side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** A field note: aim, press E, read. Reading adds it to the cultural trail. */
export function Clickable({ title, text, onDiscover, hit, hitAt, range = 8, position, children }: { title: string; text: string; onDiscover: (d: Discovery) => void; hit: [number, number, number]; hitAt?: [number, number, number]; range?: number; position?: [number, number, number]; children?: ReactNode }) {
  return (
    <Interactable label={`Read about ${title}`} note hit={hit} hitAt={hitAt} range={range} position={position} onUse={() => onDiscover({ title, text })}>
      {children}
    </Interactable>
  );
}

/** A brass wall switch whose toggle physically flips. */
export function WallSwitch({ on, label, onToggle, position, rotation }: { on: boolean; label: string; onToggle: () => void; position: [number, number, number]; rotation?: [number, number, number] }) {
  const toggle = useRef<THREE.Group>(null);
  const world = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, delta) => {
    if (toggle.current) toggle.current.rotation.x += ((on ? -0.55 : 0.55) - toggle.current.rotation.x) * Math.min(1, delta * 18);
  });
  return (
    <Interactable label={label} hit={[0.5, 0.6, 0.4]} range={3} position={position} rotation={rotation} onUse={() => {
      toggle.current?.getWorldPosition(world);
      sound.click([world.x, world.y, world.z]);
      onToggle();
    }}>
      <mesh castShadow><boxGeometry args={[0.2, 0.3, 0.025]} /><meshStandardMaterial color="#b58a3c" metalness={0.9} roughness={0.35} /></mesh>
      <group ref={toggle} position={[0, 0, 0.02]}>
        <mesh position={[0, 0, 0.035]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.014, 0.02, 0.08, 8]} /><meshStandardMaterial color="#efe6d0" roughness={0.3} /></mesh>
      </group>
      {/* Indicator so the state is readable from a distance */}
      <mesh position={[0, 0.11, 0.015]}><sphereGeometry args={[0.014, 8, 6]} /><meshBasicMaterial color={on ? new THREE.Color(0.6, 3, 0.8) : new THREE.Color(0.35, 0.08, 0.05)} toneMapped={false} /></mesh>
    </Interactable>
  );
}

/** A big iron lever that throws forward when on. */
export function Lever({ on, label, onToggle, position, rotation, tint = '#a3242f' }: { on: boolean; label: string; onToggle: () => void; position: [number, number, number]; rotation?: [number, number, number]; tint?: string }) {
  const arm = useRef<THREE.Group>(null);
  const world = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, delta) => {
    if (arm.current) arm.current.rotation.x += ((on ? 0.65 : -0.65) - arm.current.rotation.x) * Math.min(1, delta * 9);
  });
  return (
    <Interactable label={label} hit={[0.6, 1.3, 0.8]} hitAt={[0, 0.6, 0]} range={3.2} position={position} rotation={rotation} onUse={() => {
      arm.current?.getWorldPosition(world);
      sound.click([world.x, world.y, world.z]);
      onToggle();
    }}>
      <mesh position={[0, 0.5, 0]} castShadow><boxGeometry args={[0.32, 1, 0.26]} /><meshStandardMaterial color="#39372f" metalness={0.5} roughness={0.55} /></mesh>
      <group ref={arm} position={[0, 0.95, 0]}>
        <mesh position={[0, 0.3, 0]} castShadow><cylinderGeometry args={[0.022, 0.03, 0.62, 8]} /><meshStandardMaterial color="#b9b1a0" metalness={0.8} roughness={0.35} /></mesh>
        <mesh position={[0, 0.63, 0]} castShadow><sphereGeometry args={[0.055, 12, 10]} /><meshStandardMaterial color={tint} roughness={0.35} /></mesh>
      </group>
      <mesh position={[0, 0.8, 0.135]}><sphereGeometry args={[0.022, 8, 6]} /><meshBasicMaterial color={on ? new THREE.Color(0.6, 3, 0.8) : new THREE.Color(0.35, 0.08, 0.05)} toneMapped={false} /></mesh>
    </Interactable>
  );
}

/** Hides small helper state changes from re-rendering the whole scene; subscribes only where needed. */
export function usePalaceLights() {
  return useGame((s) => s.lights);
}

/** Clears hover cursor left behind if a target disappears under the pointer. */
export function useCursorReset() {
  useLayoutEffect(() => () => { document.body.style.cursor = 'auto'; }, []);
}
