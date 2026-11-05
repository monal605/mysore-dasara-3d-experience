import { useLayoutEffect, useMemo, type PropsWithChildren } from 'react';
import * as THREE from 'three';

export type SceneId = 'palace' | 'savari' | 'village' | 'exhibition' | 'parade';
export type Discovery = { title: string; text: string };

type ClickableProps = PropsWithChildren<{
  title: string; text: string; onDiscover: (d: Discovery) => void;
  position?: [number, number, number]; rotation?: [number, number, number]; scale?: number | [number, number, number];
}>;

/** Wraps a group so clicking it opens a field note; shows a pointer cursor on hover. */
export function Clickable({ children, title, text, onDiscover, ...props }: ClickableProps) {
  return (
    <group
      {...props}
      onClick={(e) => { e.stopPropagation(); onDiscover({ title, text }); }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = 'auto'; }}
    >
      {children}
    </group>
  );
}

/** Spot light with its own target object, so it can aim at an arbitrary point. */
export function AimedSpot({ position, target, ...props }: { position: [number, number, number]; target: [number, number, number]; angle?: number; penumbra?: number; intensity?: number; distance?: number; color?: string; castShadow?: boolean }) {
  const obj = useMemo(() => new THREE.Object3D(), []);
  useLayoutEffect(() => { obj.position.set(...target); obj.updateMatrixWorld(); }, [obj, target]);
  return (
    <>
      <primitive object={obj} />
      <spotLight position={position} target={obj} decay={2} {...props} />
    </>
  );
}

/** Instanced mesh helper: fills matrices (and optional colours) once from a list of transforms. */
export function useInstances(ref: React.RefObject<THREE.InstancedMesh | null>, items: { p: THREE.Vector3; r?: THREE.Euler; s?: THREE.Vector3 | number; c?: THREE.Color }[]) {
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new THREE.Object3D();
    items.forEach((it, i) => {
      o.position.copy(it.p);
      o.rotation.copy(it.r ?? new THREE.Euler());
      if (typeof it.s === 'number') o.scale.setScalar(it.s); else if (it.s) o.scale.copy(it.s); else o.scale.setScalar(1);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      if (it.c) mesh.setColorAt(i, it.c);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [ref, items]);
}
