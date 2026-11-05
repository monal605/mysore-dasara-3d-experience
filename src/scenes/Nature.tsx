import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getSceneTextures } from '../systems/TextureSystem';
import { bentStrip, seeded, taperedTube, worldBox } from './geometry';
import { useInstances } from './shared';

/**
 * Vegetation built the way real-time engines build it: tapered bark tubes for trunks and
 * branches, and alpha-tested foliage cards (leaf clusters painted on transparent canvases)
 * scattered through the crown volume instead of solid "lollipop" spheres.
 */

const barkMaterial = (() => {
  let m: THREE.MeshStandardMaterial | null = null;
  return () => {
    if (m) return m;
    const t = getSceneTextures().hide;
    const map = t.map.clone(); map.repeat.set(1, 4); map.needsUpdate = true;
    const bump = t.bump.clone(); bump.repeat.set(1, 4); bump.needsUpdate = true;
    m = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 4, color: '#8a705a', roughness: 0.95 });
    return m;
  };
})();

type Placement = { position: [number, number, number]; seed?: number; scale?: number };

/** Broadleaf shade tree (rain tree / banyan-like), trunk and branches as tubes, crown as foliage cards. */
export function Tree({ position, seed = 1, scale = 1 }: Placement) {
  const tex = getSceneTextures();
  const cards = useRef<THREE.InstancedMesh>(null);
  const { trunk, branches, items, crownY, crownR } = useMemo(() => {
    const r = seeded(seed * 9973 + 17);
    const h = 3.2 + r() * 1.4;
    const lean = new THREE.Vector3((r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.6);
    const top = new THREE.Vector3(lean.x, h, lean.z);
    const trunkCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(lean.x * 0.3, h * 0.45, lean.z * 0.3), top]);
    const trunk = taperedTube(trunkCurve, 12, 0.32, 0.16, 10, (t) => 0.34 - t * 0.18 + (t < 0.08 ? (0.08 - t) * 2.2 : 0));
    const branches: THREE.BufferGeometry[] = [];
    const n = 4 + Math.floor(r() * 3);
    const crownY = h + 1.0;
    const crownR = 2.4 + r() * 0.7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.6;
      const start = trunkCurve.getPointAt(0.7 + r() * 0.3);
      const end = new THREE.Vector3(Math.cos(a) * crownR * 0.8, crownY + (r() - 0.3) * 1.2, Math.sin(a) * crownR * 0.8);
      const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0.5, 0));
      branches.push(taperedTube(new THREE.CatmullRomCurve3([start, mid, end]), 8, 0.12, 0.03, 6));
    }
    const items: { p: THREE.Vector3; r: THREE.Euler; s: number; c: THREE.Color }[] = [];
    const count = 90;
    for (let i = 0; i < count; i++) {
      // Points biased toward the outer shell of a flattened ellipsoid crown.
      const u = r() * Math.PI * 2;
      const v = Math.acos(2 * r() - 1);
      const rad = crownR * (0.55 + 0.45 * Math.cbrt(r()));
      const p = new THREE.Vector3(Math.sin(v) * Math.cos(u) * rad, Math.cos(v) * rad * 0.6 + crownY, Math.sin(v) * Math.sin(u) * rad);
      const shade = 0.7 + 0.3 * ((p.y - crownY) / (crownR * 0.6) * 0.5 + 0.5);
      items.push({ p, r: new THREE.Euler(r() * Math.PI, r() * Math.PI, r() * Math.PI), s: 1.4 + r() * 0.9, c: new THREE.Color(shade, shade, shade * 0.95) });
    }
    return { trunk, branches, items, crownY, crownR };
  }, [seed]);
  useInstances(cards, items);
  return (
    <group position={position} scale={scale}>
      <mesh geometry={trunk} material={barkMaterial()} castShadow receiveShadow />
      {branches.map((g, i) => <mesh key={i} geometry={g} material={barkMaterial()} castShadow />)}
      <mesh position={[0, crownY, 0]} scale={[crownR * 0.75, crownR * 0.42, crownR * 0.75]} castShadow>
        <icosahedronGeometry args={[1, 2]} />
        <meshStandardMaterial color="#1d3317" roughness={1} />
      </mesh>
      <instancedMesh ref={cards} args={[undefined, undefined, items.length]} castShadow receiveShadow>
        <planeGeometry args={[1.5, 1.5]} />
        <meshStandardMaterial map={seed % 2 ? tex.leaves : tex.leavesDark} alphaTest={0.5} side={THREE.DoubleSide} roughness={0.85} />
      </instancedMesh>
    </group>
  );
}

/** Coconut palm: ringed, gently curved trunk and a crown of drooping pinnate fronds. */
export function Palm({ position, seed = 1, height = 7, scale = 1 }: Placement & { height?: number }) {
  const tex = getSceneTextures();
  const fronds = useRef<THREE.InstancedMesh>(null);
  const { trunk, top, items } = useMemo(() => {
    const r = seeded(seed * 7919 + 3);
    const bend = new THREE.Vector3((r() - 0.5) * 1.6, 0, (r() - 0.5) * 1.6);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.1, 0),
      new THREE.Vector3(bend.x * 0.25, height * 0.4, bend.z * 0.25),
      new THREE.Vector3(bend.x * 0.7, height * 0.8, bend.z * 0.7),
      new THREE.Vector3(bend.x, height, bend.z),
    ]);
    // Leaf-scar rings: a small radial ripple along the trunk.
    const trunk = taperedTube(curve, 60, 0.26, 0.17, 10, (t) => (0.27 - t * 0.09 + (t < 0.05 ? (0.05 - t) * 3 : 0)) * (1 + 0.06 * Math.abs(Math.sin(t * 90))));
    const top = curve.getPointAt(1);
    const items: { p: THREE.Vector3; r: THREE.Euler; s: number }[] = [];
    const n = 15;
    for (let i = 0; i < n; i++) {
      const yaw = (i / n) * Math.PI * 2 + r() * 0.3;
      const pitch = i % 3 === 0 ? -0.55 : i % 3 === 1 ? -0.15 : 0.2;
      items.push({ p: top.clone(), r: new THREE.Euler(0, yaw, pitch + (r() - 0.5) * 0.2, 'YXZ'), s: 0.85 + r() * 0.3 });
    }
    return { trunk, top, items };
  }, [seed, height]);
  useInstances(fronds, items);
  const frondGeo = useMemo(() => bentStrip(3.6, 1.7, 1.5, 12), []);
  return (
    <group position={position} scale={scale}>
      <mesh geometry={trunk} castShadow receiveShadow>
        <meshStandardMaterial color="#8d8173" roughness={0.95} bumpMap={getSceneTextures().hide.bump} bumpScale={3} />
      </mesh>
      <instancedMesh ref={fronds} args={[frondGeo, undefined, items.length]} castShadow>
        <meshStandardMaterial map={tex.frond} alphaTest={0.45} side={THREE.DoubleSide} roughness={0.8} color="#a3b07e" />
      </instancedMesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[top.x + Math.cos(i * 1.7) * 0.25, top.y - 0.25, top.z + Math.sin(i * 1.7) * 0.25]} castShadow>
          <sphereGeometry args={[0.16, 10, 8]} />
          <meshStandardMaterial color="#5e5a2a" roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

/** Clipped hedge with a leafy bump. */
export function Hedge({ position, length, height = 0.9, depth = 0.9 }: { position: [number, number, number]; length: number; height?: number; depth?: number }) {
  const tex = getSceneTextures();
  const geo = useMemo(() => worldBox(length, height, depth, 1.5), [length, height, depth]);
  return (
    <mesh geometry={geo} position={[position[0], position[1] + height / 2, position[2]]} castShadow receiveShadow>
      <meshStandardMaterial map={tex.grass.map} bumpMap={tex.grass.bump} bumpScale={6} color="#6f8c55" roughness={1} />
    </mesh>
  );
}

/** Banana plant: short stem and a fan of broad drooping leaves. */
export function Banana({ position, seed = 1 }: Placement) {
  const leaves = useMemo(() => {
    const r = seeded(seed + 101);
    return Array.from({ length: 7 }, (_, i) => ({ yaw: (i / 7) * Math.PI * 2 + r(), pitch: 0.3 + r() * 0.4, s: 0.8 + r() * 0.4 }));
  }, [seed]);
  const geo = useMemo(() => bentStrip(1.9, 0.55, 0.9, 8), []);
  return (
    <group position={position}>
      <mesh position={[0, 0.8, 0]} castShadow><cylinderGeometry args={[0.1, 0.16, 1.6, 8]} /><meshStandardMaterial color="#6d7a3f" roughness={0.9} /></mesh>
      {leaves.map((l, i) => (
        <mesh key={i} geometry={geo} position={[0, 1.55, 0]} rotation={new THREE.Euler(0, l.yaw, l.pitch, 'YXZ')} scale={l.s} castShadow>
          <meshStandardMaterial color="#5f8a34" side={THREE.DoubleSide} roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}
