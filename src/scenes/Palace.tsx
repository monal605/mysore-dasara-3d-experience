import { createContext, Suspense, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getSceneTextures } from '../systems/TextureSystem';
import { arcadeGeometry, archCentres, archOutline, finialProfile, onionProfile, worldBox } from './geometry';
import { game, useGame } from '../systems/GameState';
import { sound } from '../systems/AudioSystem';
import { Clickable, Interactable, Lever } from './Interaction';
import { AimedSpot, type Discovery } from './shared';
import { Person } from './Figures';
import { Portal } from './Backdrop';
import { Palm, Hedge, Tree } from './Nature';

/**
 * A procedural interpretation of an Indo-Saracenic palace front in the spirit of Mysore Palace:
 * a granite plinth, two storeys of cusped arcades, a projecting central durbar block, a tall
 * central tower with a gilded onion dome, corner towers with rose domes and parapet chhatris.
 * At night every cornice, arch and dome rib is outlined with warm bulbs (instanced) that the
 * bloom pass turns into the palace's famous illumination.
 */

type PalaceMats = {
  stone: THREE.Material; plaster: THREE.Material; marble: THREE.Material; trim: THREE.Material;
  dome: THREE.Material; gilt: THREE.Material; recess: THREE.Material; window: THREE.MeshStandardMaterial;
};
type PalaceCtx = { mats: PalaceMats; bulb: THREE.Color };
const Ctx = createContext<PalaceCtx | null>(null);
const usePalace = () => useContext(Ctx)!;

const TILE = 3.6;

/**
 * Instanced warm bulbs, with an HDR colour (> 1) so only they cross the bloom threshold. When a circuit
 * is thrown the instance count sweeps from 0 to all, so the current visibly runs along each outline.
 */
function Bulbs({ points, size = 0.05, circuit = 'arcades' }: { points: THREE.Vector3[]; size?: number; circuit?: 'arcades' | 'domes' }) {
  const { bulb } = usePalace();
  const ref = useRef<THREE.InstancedMesh>(null);
  const shown = useRef(0);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    points.forEach((p, i) => mesh.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [points]);
  useFrame((_, delta) => {
    const mesh = ref.current;
    if (!mesh) return;
    const target = game.get().lights[circuit] ? points.length : 0;
    const rate = (points.length / 1.5) * Math.min(delta, 0.05);
    shown.current = target > shown.current ? Math.min(target, shown.current + rate) : Math.max(target, shown.current - rate * 2);
    mesh.count = Math.floor(shown.current);
    mesh.visible = mesh.count > 0;
  });
  if (!points.length) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, points.length]} frustumCulled={false}>
      <sphereGeometry args={[size, 6, 4]} />
      <meshBasicMaterial color={bulb} toneMapped={false} />
    </instancedMesh>
  );
}

const line = (out: THREE.Vector3[], a: THREE.Vector3, b: THREE.Vector3, spacing = 0.32) => {
  const n = Math.max(1, Math.round(a.distanceTo(b) / spacing));
  for (let i = 0; i <= n; i++) out.push(a.clone().lerp(b, i / n));
};
const archBulbs = (out: THREE.Vector3[], centres: number[], bottom: number, width: number, spring: number, z: number, y0: number, transform?: (v: THREE.Vector3) => THREE.Vector3) => {
  for (const cx of centres) {
    const pts = archOutline(cx, bottom, width + 0.18, spring, 0, 18);
    for (const p of pts.slice(1, -1)) {
      const v = new THREE.Vector3(p.x, y0 + p.y + 0.04, z);
      out.push(transform ? transform(v) : v);
    }
  }
};

type StoreySpec = { w: number; d: number; h: number; front: number; side: number; archW: number; spring: number; sideArchW?: number; wall?: 'stone' | 'plaster'; cornice?: boolean; thickness?: number };

/** One storey of a pavilion/tower: arcaded walls on four sides around a dark recessed core. */
function Storey({ w, d, h, front, side, archW, spring, sideArchW = archW, wall = 'stone', cornice = true, thickness = 0.45, lit = true }: StoreySpec & { lit?: boolean }) {
  const { mats } = usePalace();
  const frontGeo = useMemo(() => arcadeGeometry({ width: w, height: h, depth: thickness, count: front, archWidth: archW, spring, tile: TILE }), [w, h, thickness, front, archW, spring]);
  const sideGeo = useMemo(() => arcadeGeometry({ width: d - thickness * 2, height: h, depth: thickness, count: side, archWidth: sideArchW, spring, tile: TILE }), [d, h, thickness, side, sideArchW, spring]);
  const corniceGeo = useMemo(() => worldBox(w + 0.5, 0.28, d + 0.5, TILE), [w, d]);
  const bandGeo = useMemo(() => worldBox(w + 0.56, 0.07, d + 0.56, TILE), [w, d]);
  const bulbs = useMemo(() => {
    const out: THREE.Vector3[] = [];
    if (!lit) return out;
    const y = h + 0.3;
    const fz = d / 2 + 0.3;
    const fx = w / 2 + 0.3;
    line(out, new THREE.Vector3(-fx, y, fz), new THREE.Vector3(fx, y, fz));
    line(out, new THREE.Vector3(fx, y, fz), new THREE.Vector3(fx, y, -fz));
    line(out, new THREE.Vector3(-fx, y, fz), new THREE.Vector3(-fx, y, -fz));
    line(out, new THREE.Vector3(-w / 2 - 0.02, 0.1, d / 2 + 0.02), new THREE.Vector3(-w / 2 - 0.02, h, d / 2 + 0.02), 0.36);
    line(out, new THREE.Vector3(w / 2 + 0.02, 0.1, d / 2 + 0.02), new THREE.Vector3(w / 2 + 0.02, h, d / 2 + 0.02), 0.36);
    archBulbs(out, archCentres(w, front), 0, archW, spring, d / 2 + 0.03, 0);
    for (const s of [-1, 1]) archBulbs(out, archCentres(d - thickness * 2, side), 0, sideArchW, spring, 0, 0, (v) => new THREE.Vector3(s * (w / 2 + 0.03), v.y, -v.x * s * -1));
    return out;
  }, [w, d, h, front, side, archW, sideArchW, spring, thickness, lit]);
  const wallMat = wall === 'stone' ? mats.stone : mats.plaster;
  return (
    <group>
      <mesh geometry={frontGeo} material={wallMat} position={[0, 0, d / 2 - thickness / 2]} castShadow receiveShadow />
      <mesh geometry={frontGeo} material={wallMat} position={[0, 0, -d / 2 + thickness / 2]} castShadow receiveShadow />
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={sideGeo} material={wallMat} position={[s * (w / 2 - thickness / 2), 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow />
      ))}
      <mesh material={mats.recess} position={[0, h / 2, 0]}>
        <boxGeometry args={[w - 1.6, h - 0.02, d - 1.6]} />
      </mesh>
      <mesh material={mats.window} position={[0, h * 0.42, d / 2 - 0.78]}>
        <planeGeometry args={[w - 1.7, h * 0.8]} />
      </mesh>
      {cornice && <>
        <mesh geometry={corniceGeo} material={wallMat} position={[0, h + 0.14, 0]} castShadow receiveShadow />
        <mesh geometry={bandGeo} material={mats.trim} position={[0, h + 0.02, 0]} />
      </>}
      <Bulbs points={bulbs} />
    </group>
  );
}

/** Onion dome on a drum, with lotus collar and gilded finial. */
function OnionDome({ radius, height, material, drum = 0.6, ribs = 12 }: { radius: number; height: number; material: THREE.Material; drum?: number; ribs?: number }) {
  const { mats } = usePalace();
  const lathe = useMemo(() => new THREE.LatheGeometry(onionProfile(radius, height), 40), [radius, height]);
  const finial = useMemo(() => new THREE.LatheGeometry(finialProfile(radius * 0.9), 20), [radius]);
  const bulbs = useMemo(() => {
    const out: THREE.Vector3[] = [];
    const prof = onionProfile(radius * 1.015, height, 22);
    for (let k = 0; k < ribs; k++) {
      const a = (k / ribs) * Math.PI * 2;
      for (const p of prof.slice(1, -2)) out.push(new THREE.Vector3(Math.cos(a) * p.x, drum + p.y, Math.sin(a) * p.x));
    }
    for (let k = 0; k < ribs * 3; k++) {
      const a = (k / (ribs * 3)) * Math.PI * 2;
      out.push(new THREE.Vector3(Math.cos(a) * radius * 0.98, drum + 0.02, Math.sin(a) * radius * 0.98));
    }
    return out;
  }, [radius, height, drum, ribs]);
  return (
    <group>
      <mesh material={mats.plaster} position={[0, drum / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[radius * 0.92, radius * 0.95, drum, 32]} />
      </mesh>
      <mesh material={mats.trim} position={[0, drum, 0]}>
        <torusGeometry args={[radius * 0.93, radius * 0.045, 6, 40]} />
      </mesh>
      <mesh geometry={lathe} material={material} position={[0, drum, 0]} castShadow />
      <mesh geometry={finial} material={mats.gilt} position={[0, drum + height * 0.96, 0]} castShadow />
      <Bulbs points={bulbs} size={0.045} circuit="domes" />
    </group>
  );
}

/** Open kiosk (chhatri): four columns, a chajja eave and a small dome. */
function Chhatri({ size = 1.2, domeMat }: { size?: number; domeMat?: THREE.Material }) {
  const { mats } = usePalace();
  const s = size;
  return (
    <group>
      <mesh material={mats.stone} position={[0, 0.08 * s, 0]} castShadow><boxGeometry args={[s, 0.16 * s, s]} /></mesh>
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => (
        <mesh key={`${x}${z}`} material={mats.marble} position={[x * s * 0.4, 0.62 * s, z * s * 0.4]} castShadow>
          <cylinderGeometry args={[0.05 * s, 0.06 * s, 0.92 * s, 10]} />
        </mesh>
      ))}
      <mesh material={mats.stone} position={[0, 1.12 * s, 0]} castShadow><boxGeometry args={[s * 1.18, 0.1 * s, s * 1.18]} /></mesh>
      <group position={[0, 1.17 * s, 0]}>
        <OnionDome radius={s * 0.42} height={s * 0.85} drum={0.12 * s} material={domeMat ?? mats.dome} ribs={6} />
      </group>
    </group>
  );
}

/** Row of balusters along a balcony edge (instanced). */
function Balustrade({ width, z, y }: { width: number; z: number; y: number }) {
  const { mats } = usePalace();
  const ref = useRef<THREE.InstancedMesh>(null);
  const count = Math.floor(width / 0.22);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) ref.current.setMatrixAt(i, m.makeTranslation(-width / 2 + (i + 0.5) * (width / count), y + 0.3, z));
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [count, width, y, z]);
  const lathe = useMemo(() => new THREE.LatheGeometry([[0.0001, -0.3], [0.06, -0.3], [0.06, -0.24], [0.035, -0.2], [0.075, -0.05], [0.04, 0.12], [0.03, 0.2], [0.06, 0.24], [0.06, 0.3], [0.0001, 0.3]].map(([a, b]) => new THREE.Vector2(a, b)), 8), []);
  return (
    <group>
      <instancedMesh ref={ref} args={[lathe, mats.marble, count]} castShadow />
      <mesh material={mats.marble} position={[0, y + 0.64, z]} castShadow><boxGeometry args={[width, 0.08, 0.2]} /></mesh>
    </group>
  );
}

/** Paired marble columns in front of each pier of an arcade. */
function Colonnade({ width, count, z, y, h }: { width: number; count: number; z: number; y: number; h: number }) {
  const { mats } = usePalace();
  const ref = useRef<THREE.InstancedMesh>(null);
  const xs = useMemo(() => {
    const bay = width / count;
    const out: number[] = [];
    for (let i = 1; i < count; i++) out.push(-width / 2 + bay * i - 0.16, -width / 2 + bay * i + 0.16);
    return out;
  }, [width, count]);
  const geo = useMemo(() => new THREE.LatheGeometry([[0.0001, 0], [0.14, 0], [0.14, 0.08], [0.1, 0.14], [0.085, 0.2], [0.075, h - 0.3], [0.1, h - 0.22], [0.14, h - 0.1], [0.14, h], [0.0001, h]].map(([a, b]) => new THREE.Vector2(a, b)), 12), [h]);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const m = new THREE.Matrix4();
    xs.forEach((x, i) => ref.current!.setMatrixAt(i, m.makeTranslation(x, y, z)));
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [xs, y, z]);
  return <instancedMesh ref={ref} args={[geo, mats.marble, xs.length]} castShadow receiveShadow />;
}

/** Long wing: two arcaded storeys with balcony, cornices and parapet, front only (back is solid). */
function Wing({ width, x }: { width: number; x: number }) {
  const { mats } = usePalace();
  const g1 = useMemo(() => arcadeGeometry({ width, height: 5, depth: 0.6, count: Math.round(width / 2.2), archWidth: 1.55, spring: 3.0, tile: TILE }), [width]);
  const g2 = useMemo(() => arcadeGeometry({ width, height: 3.75, depth: 0.5, count: Math.round(width / 2.2), archWidth: 1.2, spring: 2.0, tile: TILE }), [width]);
  const count = Math.round(width / 2.2);
  const mass = useMemo(() => worldBox(width, 9.4, 7.4, TILE), [width]);
  const c1 = useMemo(() => worldBox(width + 0.3, 0.32, 10.2, TILE), [width]);
  const c2 = useMemo(() => worldBox(width + 0.3, 0.32, 9.6, TILE), [width]);
  const parapet = useMemo(() => worldBox(width, 0.75, 0.3, TILE), [width]);
  const bulbs = useMemo(() => {
    const out: THREE.Vector3[] = [];
    for (const [y, z] of [[6.4, 5.15], [10.45, 4.85], [11.25, 4.35]] as const) line(out, new THREE.Vector3(-width / 2, y, z), new THREE.Vector3(width / 2, y, z));
    archBulbs(out, archCentres(width, count), 0, 1.55, 3.0, 4.95, 1.2);
    archBulbs(out, archCentres(width, count), 0, 1.2, 2.0, 4.3, 6.56);
    return out;
  }, [width, count]);
  return (
    <group position={[x, 0, 0]}>
      <mesh geometry={mass} material={mats.plaster} position={[0, 1.2 + 4.7, -1.3]} castShadow receiveShadow />
      <mesh material={mats.window} position={[0, 3.6, 2.42]}><planeGeometry args={[width - 0.2, 4.6]} /></mesh>
      <mesh material={mats.window} position={[0, 8.4, 2.42]}><planeGeometry args={[width - 0.2, 3.4]} /></mesh>
      <mesh geometry={g1} material={mats.stone} position={[0, 1.2, 4.6]} castShadow receiveShadow />
      <mesh material={mats.recess} position={[0, 6.0, 3.5]}><boxGeometry args={[width, 0.35, 2.2]} /></mesh>
      <Colonnade width={width} count={count} z={5.02} y={1.2} h={3.0} />
      <mesh geometry={c1} material={mats.stone} position={[0, 6.38, 0.0]} castShadow receiveShadow />
      <mesh material={mats.trim} position={[0, 6.2, 5.11]}><boxGeometry args={[width + 0.3, 0.08, 0.02]} /></mesh>
      <Balustrade width={width} z={4.75} y={6.54} />
      <mesh geometry={g2} material={mats.plaster} position={[0, 6.54, 4.05]} castShadow receiveShadow />
      <mesh geometry={c2} material={mats.stone} position={[0, 10.45, -0.1]} castShadow receiveShadow />
      <mesh material={mats.trim} position={[0, 10.3, 4.71]}><boxGeometry args={[width + 0.3, 0.08, 0.02]} /></mesh>
      <mesh geometry={parapet} material={mats.stone} position={[0, 10.98, 4.4]} castShadow />
      <Merlons width={width} z={4.4} y={11.35} />
      <Bulbs points={bulbs} />
    </group>
  );
}

/** Small stepped crenellations on top of a parapet. */
function Merlons({ width, z, y }: { width: number; z: number; y: number }) {
  const { mats } = usePalace();
  const ref = useRef<THREE.InstancedMesh>(null);
  const count = Math.floor(width / 0.55);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) ref.current.setMatrixAt(i, m.makeTranslation(-width / 2 + (i + 0.5) * (width / count), y + 0.12, z));
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [count, width, y, z]);
  return <instancedMesh ref={ref} args={[undefined, mats.stone, count]} castShadow><coneGeometry args={[0.16, 0.42, 4]} /></instancedMesh>;
}

function CornerTower({ x }: { x: number }) {
  const { mats } = usePalace();
  return (
    <group position={[x, 1.2, 1.2]}>
      <Storey w={4.6} d={4.6} h={5} front={2} side={2} archW={1.3} spring={2.9} />
      <group position={[0, 5.3, 0]}><Storey w={4.4} d={4.4} h={3.9} front={2} side={2} archW={1.1} spring={2.1} wall="plaster" /></group>
      <group position={[0, 9.5, 0]}><Storey w={4.0} d={4.0} h={3.0} front={3} side={3} archW={0.75} spring={1.6} /></group>
      <group position={[0, 12.8, 0]}><OnionDome radius={1.75} height={3.4} material={mats.dome} drum={0.8} /></group>
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([cx, cz]) => (
        <group key={`${cx}${cz}`} position={[cx * 1.85, 12.8, cz * 1.85]}><Chhatri size={0.55} /></group>
      ))}
    </group>
  );
}

function CentralBlock() {
  const { mats } = usePalace();
  return (
    <group position={[0, 1.2, 2.6]}>
      {/* Projecting durbar block with three great arches */}
      <Storey w={11} d={7.4} h={5} front={3} side={2} archW={2.3} spring={2.9} sideArchW={1.6} />
      <group position={[0, 5.3, 0]}><Storey w={10.6} d={7.0} h={3.9} front={5} side={3} archW={1.25} spring={2.1} wall="plaster" /></group>
      <group position={[0, 9.5, 0]}><Storey w={10.0} d={6.6} h={2.8} front={7} side={4} archW={0.7} spring={1.5} /></group>
      {/* Central tower */}
      <group position={[0, 12.6, -1.4]}>
        <Storey w={6.6} d={6.6} h={3.4} front={3} side={3} archW={1.2} spring={1.9} wall="plaster" />
        <group position={[0, 3.7, 0]}><Storey w={5.2} d={5.2} h={2.4} front={5} side={5} archW={0.55} spring={1.35} /></group>
        <group position={[0, 6.4, 0]}><OnionDome radius={2.05} height={4.4} material={mats.gilt} drum={1.0} ribs={16} /></group>
        {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([cx, cz]) => (
          <group key={`${cx}${cz}`} position={[cx * 2.95, 3.7, cz * 2.95]}><Chhatri size={0.8} /></group>
        ))}
      </group>
      {[[-1, 1], [1, 1]].map(([cx, cz]) => (
        <group key={`${cx}${cz}`} position={[cx * 5.0, 12.6, cz * 2.9]}><Chhatri size={0.95} /></group>
      ))}
    </group>
  );
}

/** Granite plinth with a broad flight of steps toward the durbar block. */
function Plinth() {
  const { mats } = usePalace();
  const base = useMemo(() => worldBox(44, 1.2, 13.6, TILE), []);
  return (
    <group>
      <mesh geometry={base} material={mats.stone} position={[0, 0.6, 0.4]} castShadow receiveShadow />
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} material={mats.stone} position={[0, 0.15 + i * 0.3, 7.95 + (3 - i) * 0.42]} castShadow receiveShadow>
          <boxGeometry args={[9, 0.3, 0.45]} />
        </mesh>
      ))}
    </group>
  );
}

export function Palace({ night, gold, onDiscover }: { night: boolean; gold: string; onDiscover: (d: Discovery) => void }) {
  const arcades = useGame((g) => g.lights.arcades);
  const tex = getSceneTextures();
  const mats = useMemo<PalaceMats>(() => ({
    stone: new THREE.MeshStandardMaterial({ map: tex.stone.map, bumpMap: tex.stone.bump, bumpScale: 3, color: '#e6dccb', roughness: 0.86 }),
    plaster: new THREE.MeshStandardMaterial({ map: tex.plaster.map, bumpMap: tex.plaster.bump, bumpScale: 1.5, color: '#ebe0cc', roughness: 0.9 }),
    marble: new THREE.MeshStandardMaterial({ color: '#efe8dc', roughness: 0.35 }),
    trim: new THREE.MeshStandardMaterial({ color: gold, metalness: 0.9, roughness: 0.32 }),
    dome: new THREE.MeshStandardMaterial({ color: '#b9706a', roughness: 0.42, bumpMap: tex.plaster.bump, bumpScale: 0.8 }),
    gilt: new THREE.MeshStandardMaterial({ color: new THREE.Color(gold).lerp(new THREE.Color('#ffd27a'), 0.4), metalness: 1, roughness: 0.3, emissive: gold, emissiveIntensity: 0.12 }),
    recess: new THREE.MeshStandardMaterial({ color: '#2e2620', roughness: 1 }),
    window: new THREE.MeshStandardMaterial({ color: '#3a2b1f', roughness: 0.9, emissive: '#ffb066', emissiveIntensity: 0 }),
  }), [tex, gold]);
  // Night: interior arcades glow warm; the trims pick up the accent colour.
  useLayoutEffect(() => {
    mats.window.emissiveIntensity = arcades ? 0.22 : 0;
    mats.window.color.set(arcades ? '#4a3420' : night ? '#191512' : '#2c221a');
  }, [arcades, night, mats]);
  useLayoutEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  const bulb = useMemo(() => new THREE.Color(gold).lerp(new THREE.Color('#ffd79a'), 0.55).multiplyScalar(5), [gold]);
  const ctx = useMemo(() => ({ mats, bulb }), [mats, bulb]);
  return (
    <Ctx.Provider value={ctx}>
      <group position={[0, 0, -2]}>
        <Plinth />
        <Wing width={10.6} x={-11.0} />
        <Wing width={10.6} x={11.0} />
        <CentralBlock />
        <CornerTower x={-18.6} />
        <CornerTower x={18.6} />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 11, 11.6, 3.0]}>
            <Chhatri size={1.1} />
          </group>
        ))}
        {[-15.4, -6.6, 6.6, 15.4].map((x) => (
          <group key={x} position={[x, 11.25, 4.3]}><Chhatri size={0.55} /></group>
        ))}
        {/* Discoverable landmarks */}
        <Clickable position={[0, 3.2, 6.4]} title="The central durbar hall" text="The projecting central block, with its three great cusped arches and tall gilded tower, anchors the composition. Mysore Palace (completed 1912, architect Henry Irwin) blends Hindu, Rajput, Mughal and Gothic elements in the Indo-Saracenic style." onDiscover={onDiscover} hit={[11, 5, 0.6]} range={12} />
        <Clickable position={[-11, 3.6, 4.8]} title="Palace arcade" text="Each wing is fronted by a deep arcade of cusped (multifoil) arches on paired marble columns, giving a rhythm of light and shadow along the facade." onDiscover={onDiscover} hit={[10.6, 5, 0.8]} range={10} />
        <Clickable position={[0, 21, -1]} title="The gilded dome" text="The tallest tower carries a gilded onion dome. During Dasara the palace is outlined by tens of thousands of bulbs, switched on together each evening." onDiscover={onDiscover} hit={[5, 5, 5]} range={60} />
        <Clickable position={[18.6, 15, 1.2]} title="Rose-domed towers" text="Corner towers rise in arcaded tiers to domes faced in deep pink, ringed by small open pavilions called chhatris." onDiscover={onDiscover} hit={[5, 6, 5]} range={45} />
      </group>
    </Ctx.Provider>
  );
}

/** Hand-operated fountain: a pool of ballistic water droplets recycled as points. */
function Fountain({ position }: { position: [number, number, number] }) {
  const [on, setOn] = useState(false);
  const points = useRef<THREE.Points>(null);
  const count = 420;
  const data = useMemo(() => ({ pos: new Float32Array(count * 3).fill(-50), vel: new Float32Array(count * 3), head: { i: 0 } }), []);
  const wheel = useRef<THREE.Group>(null);
  const tex = getSceneTextures();
  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const { pos, vel, head } = data;
    if (on) {
      for (let n = 0; n < 7; n++) {
        const i = head.i++ % count;
        const jet = n % 7 === 0;
        const a = clock.elapsedTime * 2.4 + n * 0.9;
        const spread = jet ? 0.12 : 1.05;
        pos[i * 3] = Math.cos(a) * spread * 0.32;
        pos[i * 3 + 1] = 1.05;
        pos[i * 3 + 2] = Math.sin(a) * spread * 0.32;
        vel[i * 3] = Math.cos(a) * spread;
        vel[i * 3 + 1] = jet ? 7.2 : 4.4;
        vel[i * 3 + 2] = Math.sin(a) * spread;
      }
    }
    for (let i = 0; i < count; i++) {
      if (pos[i * 3 + 1] < -20) continue;
      vel[i * 3 + 1] -= 9.8 * dt;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      if (pos[i * 3 + 1] < 0.42) pos[i * 3 + 1] = -50;
    }
    if (points.current) (points.current.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    if (wheel.current) wheel.current.rotation.z += ((on ? 3.2 : 0) - wheel.current.rotation.z) * Math.min(1, dt * 4);
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow><cylinderGeometry args={[2.1, 2.25, 0.6, 40]} /><meshStandardMaterial color="#b2a896" roughness={0.85} /></mesh>
      <mesh position={[0, 0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[1.95, 40]} /><meshStandardMaterial color="#3a6275" metalness={0.5} roughness={0.14} /></mesh>
      <mesh position={[0, 0.8, 0]} castShadow><cylinderGeometry args={[0.13, 0.26, 0.7, 16]} /><meshStandardMaterial color="#b2a896" roughness={0.8} /></mesh>
      <mesh position={[0, 1.15, 0]} castShadow><cylinderGeometry args={[0.46, 0.14, 0.12, 20]} /><meshStandardMaterial color="#b2a896" roughness={0.8} /></mesh>
      <points ref={points} frustumCulled={false}>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[data.pos, 3]} /></bufferGeometry>
        <pointsMaterial size={0.075} map={tex.glow} color="#d9efff" transparent opacity={0.9} depthWrite={false} sizeAttenuation />
      </points>
      <Interactable label={on ? 'Close the fountain valve' : 'Open the fountain valve'} hit={[0.7, 1.1, 0.7]} hitAt={[0, 0.5, 0]} range={3.2} position={[0, 0, 2.62]} onUse={() => {
        setOn((v) => !v);
        sound.splash([position[0], 1, position[2]]);
      }}>
        <mesh position={[0, 0.4, 0]} castShadow><cylinderGeometry args={[0.05, 0.07, 0.8, 8]} /><meshStandardMaterial color="#39372f" metalness={0.6} roughness={0.5} /></mesh>
        <group ref={wheel} position={[0, 0.82, 0]} rotation={[0, 0, 0]}>
          <mesh rotation={[0, 0, 0]}><torusGeometry args={[0.18, 0.02, 6, 20]} /><meshStandardMaterial color="#a3242f" roughness={0.4} metalness={0.3} /></mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.012, 0.012, 0.36, 6]} /><meshStandardMaterial color="#a3242f" /></mesh>
          <mesh><cylinderGeometry args={[0.012, 0.012, 0.36, 6]} /><meshStandardMaterial color="#a3242f" /></mesh>
        </group>
      </Interactable>
    </group>
  );
}

/** A bell hung in a stone frame. It swings when rung, and you hear it from where it hangs. */
function TempleBell({ position }: { position: [number, number, number] }) {
  const swing = useRef<THREE.Group>(null);
  const energy = useRef(0);
  const bell = useMemo(() => new THREE.LatheGeometry([[0.0001, 0.62], [0.12, 0.6], [0.2, 0.42], [0.25, 0.14], [0.36, 0], [0.33, 0.01], [0.21, 0.13], [0.0001, 0.2]].map(([a, b]) => new THREE.Vector2(a, b)), 28), []);
  useFrame(({ clock }, delta) => {
    energy.current *= Math.exp(-delta * 0.9);
    if (swing.current) swing.current.rotation.x = Math.sin(clock.elapsedTime * 5.2) * energy.current * 0.34;
  });
  return (
    <group position={position}>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 0.78, 1.5, 0]} castShadow><boxGeometry args={[0.28, 3, 0.28]} /><meshStandardMaterial color="#a89d8a" roughness={0.88} /></mesh>)}
      <mesh position={[0, 3.04, 0]} castShadow><boxGeometry args={[2, 0.26, 0.4]} /><meshStandardMaterial color="#a89d8a" roughness={0.88} /></mesh>
      <Interactable label="Ring the palace bell" hit={[1.3, 1.5, 1.2]} hitAt={[0, 2.1, 0]} range={3.6} onUse={() => {
        energy.current = 1;
        sound.bell([position[0], 2.4, position[2]]);
      }}>
        <group ref={swing} position={[0, 2.92, 0]}>
          <mesh geometry={bell} position={[0, -0.96, 0]} castShadow><meshStandardMaterial color="#c49a4a" metalness={1} roughness={0.32} side={THREE.DoubleSide} /></mesh>
          <mesh position={[0, -0.34, 0]}><cylinderGeometry args={[0.018, 0.018, 0.1, 6]} /><meshStandardMaterial color="#3a3026" /></mesh>
          <mesh position={[0, -0.96, 0]}><sphereGeometry args={[0.055, 10, 8]} /><meshStandardMaterial color="#3a3026" metalness={0.6} /></mesh>
        </group>
      </Interactable>
    </group>
  );
}

/** The electrician's switchboard: separate circuits for the arcades, domes and floodlights. */
function Switchboard({ position }: { position: [number, number, number] }) {
  const lights = useGame((g) => g.lights);
  const flip = (circuit: keyof typeof lights, name: string) => {
    const on = !game.get().lights[circuit];
    game.set({ lights: { ...game.get().lights, [circuit]: on } });
    game.toast(`${name} ${on ? 'on' : 'off'}.`, 1800);
  };
  return (
    <group position={position}>
      <mesh position={[0, 1.25, -0.28]} castShadow receiveShadow><boxGeometry args={[3.5, 2.5, 0.18]} /><meshStandardMaterial color="#51392a" roughness={0.65} /></mesh>
      <mesh position={[0, 2.62, -0.28]} castShadow><boxGeometry args={[3.8, 0.24, 0.5]} /><meshStandardMaterial color="#3e2a1e" roughness={0.7} /></mesh>
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow><boxGeometry args={[3.4, 0.5, 0.8]} /><meshStandardMaterial color="#6b5a48" roughness={0.85} /></mesh>
      {/* A hooded work lamp, so the board can be found in the dark */}
      <mesh position={[0, 2.5, 0.02]} castShadow><boxGeometry args={[0.9, 0.06, 0.32]} /><meshStandardMaterial color="#2a2a2c" metalness={0.6} roughness={0.5} /></mesh>
      <mesh position={[0, 2.44, 0.02]}><boxGeometry args={[0.7, 0.05, 0.14]} /><meshBasicMaterial color={new THREE.Color(4.5, 3.6, 2.2)} toneMapped={false} /></mesh>
      <pointLight position={[0, 2.2, 0.55]} color="#ffdcaa" intensity={7} distance={7} decay={1.8} />
      <Lever position={[-1.2, 0.5, 0]} on={lights.arcades} label={lights.arcades ? 'Switch off the arcade lights' : 'Switch on the arcade lights'} onToggle={() => flip('arcades', 'Arcade lights')} />
      <Lever position={[-0.4, 0.5, 0]} on={lights.domes} label={lights.domes ? 'Switch off the dome lights' : 'Switch on the dome lights'} onToggle={() => flip('domes', 'Dome lights')} tint="#c79a2c" />
      <Lever position={[0.4, 0.5, 0]} on={lights.flood} label={lights.flood ? 'Switch off the floodlights' : 'Switch on the floodlights'} onToggle={() => flip('flood', 'Floodlights')} tint="#2d6a8a" />
      <Lever position={[1.2, 0.5, 0]} on={false} label="Change the lighting colour" onToggle={() => game.actions.cycleAccent()} tint="#7a3f8f" />
    </group>
  );
}

/** A few visitors taking an evening walk around the fountain, so the forecourt is not deserted. */
function Strollers() {
  const walkers = useMemo(() => [
    { r: 5.2, speed: 0.11, phase: 0, colors: { cloth: '#efe8da', jacket: '#2d5a72', turban: '#e3a62a' } },
    { r: 5.6, speed: 0.11, phase: 0.35, colors: { cloth: '#d9c3c8', jacket: '#8e2433', turban: '#b4232e' } },
    { r: 7.4, speed: -0.08, phase: 2.2, colors: { cloth: '#efe8da', jacket: '#efe8da', turban: '#c23a2a' } },
    { r: 7.8, speed: -0.08, phase: 2.6, colors: { cloth: '#e8d7a8', jacket: '#2f6446', turban: '#e8d7a8' } },
  ], []);
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    walkers.forEach((w, i) => {
      const g = refs.current[i];
      if (!g) return;
      const a = clock.elapsedTime * w.speed + w.phase;
      g.position.set(Math.cos(a) * w.r, 0, 16 + Math.sin(a) * w.r);
      // Face along the circle, in the direction of travel.
      g.rotation.y = -a + (w.speed > 0 ? Math.PI : 0);
    });
  });
  return (
    <group>
      {walkers.map((w, i) => (
        <group key={i} ref={(el) => { refs.current[i] = el; }}>
          <Person role="walker" active colors={w.colors} phase={i * 1.3} />
        </group>
      ))}
    </group>
  );
}

/** Landscaped forecourt: paving, lawns, hedges, palms, floodlights and everything you can operate. */
export function PalaceGrounds({ night }: { night: boolean }) {
  const tex = getSceneTextures();
  const lights = useGame((g) => g.lights);
  const flood = lights.flood;
  const paving = useMemo(() => { const m = tex.paving.map.clone(); m.repeat.set(16, 10); m.needsUpdate = true; const b = tex.paving.bump.clone(); b.repeat.set(16, 10); b.needsUpdate = true; return { m, b }; }, [tex]);
  const lawn = useMemo(() => { const m = tex.grass.map.clone(); m.repeat.set(6, 4); m.needsUpdate = true; return m; }, [tex]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 18]} receiveShadow>
        <planeGeometry args={[90, 50]} />
        <meshStandardMaterial map={paving.m} bumpMap={paving.b} bumpScale={1.2} roughness={0.8} color="#d8d2c6" />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[s * 14, 0.03, 15]} receiveShadow>
            <planeGeometry args={[16, 9]} />
            <meshStandardMaterial map={lawn} roughness={1} />
          </mesh>
          <Hedge position={[s * 14, 0, 10.3]} length={16} />
          <Hedge position={[s * 14, 0, 19.7]} length={16} />
          {[-6, -2, 2, 6].map((dx) => <Palm key={dx} position={[s * 14 + dx, 0, 15]} seed={dx * 7 + s * 3 + 20} height={7 + ((dx + 6) % 3)} />)}
          <Tree position={[s * 39, 0, 6]} seed={s + 5} scale={1.4} />
          <Tree position={[s * 37, 0, -8]} seed={s + 9} scale={1.6} />
          <Tree position={[s * 42, 0, 26]} seed={s + 13} scale={1.3} />
        </group>
      ))}
      {/* Kept mounted and dimmed rather than removed: changing the light count recompiles every shader. */}
      {[-14, 0, 14].map((x) => (
        <AimedSpot key={x} position={[x, 0.5, 22]} target={[x * 0.8, 9, -2]} angle={0.5} penumbra={0.8} intensity={flood ? (night ? 180 : 60) : 0} distance={60} color="#ffc98a" />
      ))}
      {/* Warm light spilling off the illuminated facade onto the forecourt where you stand */}
      <pointLight position={[0, 7, 11]} color="#ffbe7c" intensity={(lights.arcades ? 90 : 0) + (lights.domes ? 50 : 0)} distance={46} decay={1.45} />
      <Suspense fallback={null}><Strollers /></Suspense>
      <Switchboard position={[-8, 0, 7.6]} />
      <TempleBell position={[8, 0, 7.4]} />
      <Fountain position={[0, 0, 16]} />
      <Interactable label="Step through the great arch into the Durbar Hall" hit={[2.6, 3.4, 1.2]} hitAt={[0, 1.8, 0]} range={5} position={[0, 1.2, 4.6]} onUse={() => {
        sound.whoosh();
        game.actions.travel('durbar');
      }} />
      <Portal to="savari" name="Jamboo Savari Route" position={[33, 0, 28]} rotation={-0.7} />
      <Portal to="chamundi" name="Chamundi Hill" position={[-33, 0, 28]} rotation={0.7} />
    </group>
  );
}
