import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';

export type SceneId = 'palace' | 'savari' | 'village' | 'exhibition' | 'parade' | 'durbar' | 'chamundi';
export type Discovery = { title: string; text: string };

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
