import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { sound } from '../systems/AudioSystem';
import { game, useGame } from '../systems/GameState';
import { getSceneTextures } from '../systems/TextureSystem';
import { Portal } from './Backdrop';
import { Crowd, Elephant, Person, goldMaterial } from './Figures';
import { hipRoof, seeded, worldBox } from './geometry';
import { Palm, Tree } from './Nature';
import { Palace } from './Palace';
import { Clickable, Interactable, Lever } from './Interaction';
import { type Discovery, useInstances } from './shared';

/* ───────────────────────── shared props ───────────────────────── */

/** Cast-iron street lamp with its own switch at the base. Lit lamps throw a warm pool on the ground. */
function StreetLamp({ position, night, light = false, reach = 3.4 }: { position: [number, number, number]; night: boolean; light?: boolean; reach?: number }) {
  const tex = getSceneTextures();
  const [on, setOn] = useState(night);
  useEffect(() => setOn(night), [night]);
  const post = useMemo(() => new THREE.LatheGeometry([[0.0001, 0], [0.2, 0], [0.2, 0.12], [0.13, 0.2], [0.13, 0.5], [0.08, 0.6], [0.06, 3.2], [0.09, 3.3], [0.05, 3.4], [0.0001, 3.4]].map(([a, b]) => new THREE.Vector2(a, b)), 12), []);
  return (
    <Interactable label={on ? 'Switch off this street lamp' : 'Switch on this street lamp'} hit={[0.8, 4, 0.8]} hitAt={[0, 2, 0]} range={reach} position={position} onUse={() => {
      setOn((v) => !v);
      sound.click([position[0], 1.2, position[2]]);
    }}>
      <mesh geometry={post} castShadow><meshStandardMaterial color="#1f2a24" metalness={0.6} roughness={0.45} /></mesh>
      <mesh position={[0, 1.15, 0.09]} castShadow><boxGeometry args={[0.13, 0.2, 0.06]} /><meshStandardMaterial color="#b58a3c" metalness={0.9} roughness={0.35} /></mesh>
      <mesh position={[0, 1.2, 0.125]}><sphereGeometry args={[0.014, 8, 6]} /><meshBasicMaterial color={on ? new THREE.Color(0.6, 3, 0.8) : new THREE.Color(0.35, 0.08, 0.05)} toneMapped={false} /></mesh>
      <mesh position={[0, 3.62, 0]}>
        <cylinderGeometry args={[0.16, 0.11, 0.42, 6]} />
        <meshStandardMaterial color={on ? '#fff2d8' : '#8d8778'} emissive="#ffc46b" emissiveIntensity={on ? 6 : 0} toneMapped={!on} roughness={0.2} />
      </mesh>
      <mesh position={[0, 3.9, 0]}><coneGeometry args={[0.22, 0.2, 6]} /><meshStandardMaterial color="#1f2a24" metalness={0.6} roughness={0.45} /></mesh>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={on}>
        <circleGeometry args={[4.2, 24]} />
        <meshBasicMaterial map={tex.glow} color="#ffb862" transparent opacity={night ? 0.4 : 0.08} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {light && <pointLight position={[0, 3.5, 0]} color="#ffb862" intensity={on ? 14 : 0} distance={11} decay={2} />}
    </Interactable>
  );
}

/** A catenary string of HDR bulbs between two points (festival lighting). */
function BulbString({ a, b, sag = 0.5, spacing = 0.28, colors = ['#ffd38a'], night }: { a: THREE.Vector3; b: THREE.Vector3; sag?: number; spacing?: number; colors?: string[]; night: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const items = useMemo(() => {
    const n = Math.max(2, Math.round(a.distanceTo(b) / spacing));
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n;
      const p = a.clone().lerp(b, t);
      p.y -= Math.sin(Math.PI * t) * sag;
      return { p, c: new THREE.Color(colors[i % colors.length]).multiplyScalar(night ? 5 : 0.6) };
    });
  }, [a, b, sag, spacing, colors, night]);
  useInstances(ref, items);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} frustumCulled={false}>
      <sphereGeometry args={[0.045, 6, 4]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

/** Triangular pennant bunting along a sagging cord. */
function Bunting({ a, b, sag = 0.6 }: { a: THREE.Vector3; b: THREE.Vector3; sag?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const items = useMemo(() => {
    const n = Math.round(a.distanceTo(b) / 0.24);
    const cols = ['#c0262f', '#e8a825', '#f2ead6', '#1f6f5b'];
    const dir = b.clone().sub(a);
    const yaw = Math.atan2(-dir.z, dir.x);
    return Array.from({ length: n }, (_, i) => {
      const t = (i + 0.5) / n;
      const p = a.clone().lerp(b, t);
      p.y -= Math.sin(Math.PI * t) * sag + 0.1;
      return { p, r: new THREE.Euler(0, yaw, Math.PI), c: new THREE.Color(cols[i % cols.length]) };
    });
  }, [a, b, sag]);
  useInstances(ref, items);
  const tri = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.075, 0.08, 0, 0.075, 0.08, 0, 0, -0.11, 0], 3)); g.computeVertexNormals(); return g; }, []);
  return (
    <instancedMesh ref={ref} args={[tri, undefined, items.length]} castShadow>
      <meshStandardMaterial side={THREE.DoubleSide} roughness={0.8} />
    </instancedMesh>
  );
}

/* ───────────────────────── Jamboo Savari ───────────────────────── */

const performerColors = [
  { cloth: '#f1ebdc', jacket: '#b51f2e', turban: '#e3a62a' },
  { cloth: '#f1ebdc', jacket: '#e3a62a', turban: '#b51f2e' },
  { cloth: '#f1ebdc', jacket: '#1f5f7a', turban: '#e8d7a8' },
  { cloth: '#ece2c8', jacket: '#efe8da', turban: '#c23a2a' },
];

/** Street frontage: shops and old city buildings with arcaded ground floors and painted signs. */
function ShopRow({ from, to, z, night, seed }: { from: number; to: number; z: number; night: boolean; seed: number }) {
  const blocks = useMemo(() => {
    const r = seeded(seed);
    const out: { x: number; w: number; h: number; c: string; awn: string }[] = [];
    let x = from;
    while (x < to) {
      const w = 7 + r() * 6;
      out.push({ x: x + w / 2, w, h: 6 + r() * 7, c: ['#e6d3b3', '#d9a98a', '#c8d2c8', '#eadfca', '#d4b48c'][Math.floor(r() * 5)], awn: ['#a3242f', '#1f6f5b', '#c79a2c', '#2d5a72'][Math.floor(r() * 4)] });
      x += w + 0.4;
    }
    return out;
  }, [from, to, seed]);
  const s = Math.sign(z);
  return (
    <group>
      {blocks.map((b, i) => (
        <group key={i} position={[b.x, 0, z]}>
          <mesh position={[0, b.h / 2, s * 3]} castShadow receiveShadow><boxGeometry args={[b.w, b.h, 6]} /><meshStandardMaterial color={b.c} roughness={0.9} /></mesh>
          <mesh position={[0, b.h + 0.25, s * 3]} castShadow><boxGeometry args={[b.w + 0.4, 0.5, 6.4]} /><meshStandardMaterial color="#8f7f68" roughness={0.9} /></mesh>
          {/* Lit shopfront and upper windows on the street side */}
          <mesh position={[0, 1.5, -s * 0.01]} rotation={[0, s > 0 ? Math.PI : 0, 0]}>
            <planeGeometry args={[b.w - 1.2, 2.3]} />
            <meshStandardMaterial color="#231a12" emissive="#d98a42" emissiveIntensity={night ? 0.42 : 0.03} />
          </mesh>
          <mesh position={[0, 3, -s * 0.9]} rotation={[s * -0.35, 0, 0]} castShadow><boxGeometry args={[b.w - 0.6, 0.05, 1.9]} /><meshStandardMaterial color={b.awn} roughness={0.85} /></mesh>
          {Array.from({ length: Math.max(2, Math.floor(b.w / 2.6)) }, (_, k, ) => {
            const count = Math.max(2, Math.floor(b.w / 2.6));
            return (
              <mesh key={k} position={[-b.w / 2 + ((k + 0.5) * b.w) / count, Math.min(b.h - 1.3, 4.9), -s * 0.01]} rotation={[0, s > 0 ? Math.PI : 0, 0]}>
                <planeGeometry args={[1.1, 1.5]} />
                <meshStandardMaterial color="#2b2a2a" emissive="#e2a25a" emissiveIntensity={night && (k + i) % 3 !== 0 ? 0.42 : 0} roughness={0.25} />
              </mesh>
            );
          })}
        </group>
      ))}
    </group>
  );
}

/** A clock tower closing the view along the road, in the manner of Mysuru's old city landmarks. */
function ClockTower({ position, night }: { position: [number, number, number]; night: boolean }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.6, 0]} castShadow receiveShadow><boxGeometry args={[6, 1.2, 6]} /><meshStandardMaterial color="#b3a892" roughness={0.9} /></mesh>
      <mesh position={[0, 8, 0]} castShadow receiveShadow><boxGeometry args={[3.2, 14, 3.2]} /><meshStandardMaterial color="#d9cdb6" roughness={0.88} /></mesh>
      <mesh position={[0, 15.4, 0]} castShadow><boxGeometry args={[3.9, 0.8, 3.9]} /><meshStandardMaterial color="#a89d8a" roughness={0.88} /></mesh>
      {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((a) => (
        <group key={a} rotation={[0, a, 0]} position={[0, 13, 0]}>
          <mesh position={[0, 0, 1.62]}><circleGeometry args={[1.05, 32]} /><meshStandardMaterial color="#f4ecd8" emissive="#ffe6b0" emissiveIntensity={night ? 1.5 : 0} /></mesh>
          <mesh position={[0, 0.3, 1.64]}><boxGeometry args={[0.07, 0.65, 0.02]} /><meshStandardMaterial color="#201a14" /></mesh>
          <mesh position={[0.26, 0, 1.64]} rotation={[0, 0, Math.PI / 2]}><boxGeometry args={[0.06, 0.5, 0.02]} /><meshStandardMaterial color="#201a14" /></mesh>
        </group>
      ))}
      <mesh position={[0, 17.2, 0]} castShadow><coneGeometry args={[2.5, 2.8, 4]} /><meshStandardMaterial color="#7f3b2c" roughness={0.75} /></mesh>
    </group>
  );
}

const ROUTE_START = -6;
const ROUTE_END = 82;

export function Savari({ active, replayKey, onDiscover, night, gold }: { active: boolean; replayKey: number; onDiscover: (d: Discovery) => void; night: boolean; gold: string }) {
  const tex = getSceneTextures();
  const procession = useRef<THREE.Group>(null);
  const travel = useRef(0);
  const [feedKey, setFeedKey] = useState(0);
  const ride = useGame((g) => g.ride);
  useEffect(() => { travel.current = 0; if (procession.current) { procession.current.position.x = ROUTE_START; procession.current.rotation.y = 0; } }, [replayKey]);
  useEffect(() => () => { game.movers.delete('elephant'); sound.setLoop('dollu', null); }, []);
  useEffect(() => { if (!active) sound.setLoop('dollu', null); }, [active]);
  useFrame((_, rawDelta) => {
    const g = procession.current;
    if (!g) return;
    // Capped so returning to the tab does not make the procession leap down the road.
    const delta = Math.min(rawDelta, 0.05);
    if (active) {
      // Ping-pong along the whole road; the formation turns around at each end.
      travel.current += (delta * 0.75) / (ROUTE_END - ROUTE_START);
      const phase = travel.current % 2;
      const forward = phase < 1;
      const k = forward ? phase : 2 - phase;
      g.position.x = THREE.MathUtils.lerp(ROUTE_START, ROUTE_END, k);
      const yaw = forward ? 0 : Math.PI;
      g.rotation.y += (yaw - g.rotation.y) * Math.min(1, delta * 1.2);
      sound.setLoop('dollu', [g.position.x + (forward ? 5.8 : -5.8), 1.2, 0], [1, 0, 1, 1, 0, 1, 1, 0], 128, 170);
    }
    game.movers.set('elephant', { x: g.position.x, z: 0, r: ride === 'howdah' ? 0 : 2.7 });
  });
  const road = useMemo(() => {
    const m = tex.earth.map.clone(); m.repeat.set(50, 2.2); m.needsUpdate = true;
    const b = tex.earth.bump.clone(); b.repeat.set(50, 2.2); b.needsUpdate = true;
    return { m, b };
  }, [tex]);
  const crowdSpots = useMemo(() => [
    { x0: -26, x1: 26, z: 5.6, rows: 3, facing: -1 },
    { x0: -26, x1: 26, z: -5.6, rows: 3, facing: 1 },
    { x0: 26, x1: 92, z: 5.6, rows: 1, facing: -1 },
    { x0: 26, x1: 92, z: -5.6, rows: 1, facing: 1 },
  ], []);
  const kerb = useMemo(() => worldBox(200, 0.18, 0.3, 2), []);
  const lampsX = [-21, -14, -7, 0, 7, 14, 21, 28, 35, 42, 49, 56, 63, 70, 77, 84, 91];
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[31, 0.015, 0]} receiveShadow>
        <planeGeometry args={[200, 9]} />
        <meshStandardMaterial map={road.m} bumpMap={road.b} bumpScale={2} roughness={0.95} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh geometry={kerb} position={[31, 0.09, s * 4.6]} receiveShadow castShadow>
            <meshStandardMaterial map={tex.stone.map} color="#d8d0c0" roughness={0.9} />
          </mesh>
          {/* Barricade rail in front of the crowd */}
          <mesh position={[31, 0.95, s * 5.05]}><boxGeometry args={[200, 0.06, 0.06]} /><meshStandardMaterial color="#c9b27a" metalness={0.6} roughness={0.4} /></mesh>
          {Array.from({ length: 44 }, (_, i) => (
            <mesh key={i} position={[-34 + i * 3, 0.5, s * 5.05]}><cylinderGeometry args={[0.035, 0.035, 1, 6]} /><meshStandardMaterial color="#c9b27a" metalness={0.6} roughness={0.4} /></mesh>
          ))}
          {lampsX.map((x, i) => <StreetLamp key={x} position={[x, 0, s * 4.85]} night={night} light={i < 7 && i % 2 === 1} />)}
          {s < 0 && lampsX.slice(0, -1).map((x, i) => <Bunting key={x} a={new THREE.Vector3(x, 4.3, s * 4.85)} b={new THREE.Vector3(lampsX[i + 1], 4.3, s * 4.85)} sag={0.35} />)}
          {night && lampsX.slice(0, -1).map((x, i) => <BulbString key={`b${x}`} night={night} a={new THREE.Vector3(x, 3.42, s * 4.85)} b={new THREE.Vector3(lampsX[i + 1], 3.42, s * 4.85)} sag={0.7} />)}
          {[-24, -12, 12, 24].map((x, i) => <Tree key={x} position={[x + 2, 0, s * 12]} seed={i * 3 + (s > 0 ? 1 : 7)} scale={1.5} />)}
          {[-18, -6, 6, 18].map((x, i) => <Palm key={x} position={[x, 0, s * 9.5]} seed={i + (s > 0 ? 30 : 40)} height={8 + (i % 2)} />)}
          <ShopRow from={30} to={118} z={s * 8.4} night={night} seed={s > 0 ? 3 : 8} />
        </group>
      ))}
      <Crowd spots={crowdSpots} />
      {/* The palace closes the vista, as the procession sets out from its gates. */}
      <group position={[0, 0, -42]} scale={0.95}>
        <Palace night={night} gold={gold} onDiscover={onDiscover} />
      </group>
      <ClockTower position={[122, 0, 0]} night={night} />
      <Portal to="palace" name="Palace Forecourt" position={[-33, 0, 0]} rotation={Math.PI / 2} />
      <Portal to="parade" name="Bannimantap Grounds" position={[94, 0, 0]} rotation={-Math.PI / 2} />
      <group ref={procession} position={[ROUTE_START, 0, 0]}>
        <Elephant active={active} replayKey={replayKey} feedKey={feedKey} />
        {/* Torchlight that travels with the procession after dark */}
        <pointLight position={[1.4, 5.8, 3.4]} color="#ffb060" intensity={night ? 34 : 0} distance={17} decay={1.6} />
        <pointLight position={[1.4, 5.8, -3.4]} color="#ffb060" intensity={night ? 22 : 0} distance={15} decay={1.6} />
        <Interactable label="Climb up into the golden howdah" hit={[3.4, 3.4, 2.6]} hitAt={[-0.2, 2.6, 0]} range={5} onUse={() => {
          game.set({ ride: 'howdah' });
          sound.whoosh();
          game.toast('You are riding the howdah. Look around, press Q to shower petals, press E to climb down.', 6000);
        }} />
        <Interactable label="Offer the elephant sugarcane" hit={[1.4, 3, 1.8]} hitAt={[2.7, 1.7, 0]} range={3.5} onUse={() => {
          setFeedKey((k) => k + 1);
          const x = procession.current?.position.x ?? 0;
          sound.trumpet([x + 2.8, 2, 0]);
          game.toast('The elephant takes the sugarcane and trumpets.', 2600);
        }} />
        <Clickable title="the Jamboo Savari" text="The Vijayadashami procession is led by a caparisoned elephant carrying the 750 kg golden howdah (ambari) bearing the idol of goddess Chamundeshwari, accompanied by musicians, dancers, mounted police and tableaux from across Karnataka." onDiscover={onDiscover} hit={[4.5, 1.3, 2.6]} hitAt={[-0.1, 4.8, 0]} range={14} />
        <Interactable label={active ? 'Signal the drummers to halt' : 'Signal the drummers to march'} hit={[2.6, 2.2, 3]} hitAt={[5.9, 1, 0]} range={5} onUse={() => {
          sound.drum(140, [(procession.current?.position.x ?? 0) + 5.8, 1, 0]);
          game.actions.toggleProcession();
        }} />
        {[[5.2, 0.9], [5.2, -0.9], [6.6, 0.9], [6.6, -0.9]].map(([x, z], i) => (
          <group key={i} position={[x, 0, z]}><Person role="drummer" active={active} phase={i * 0.7} colors={performerColors[i % 2]} /></group>
        ))}
        {[[3.6, 1.6], [3.6, -1.6]].map(([x, z], i) => (
          <group key={i} position={[x, 0, z]}><Person role="flag" active={active} phase={i * 1.3 + 0.4} colors={performerColors[2]} /></group>
        ))}
        {[[-3.4, 1.1], [-3.4, -1.1], [-4.6, 0]].map(([x, z], i) => (
          <group key={i} position={[x, 0, z]}><Person role="walker" active={active} phase={i * 0.9 + 0.2} colors={performerColors[3]} /></group>
        ))}
      </group>
    </group>
  );
}

/* ───────────────────────── Heritage village ───────────────────────── */

/** Karnataka village house: stone plinth, whitewashed walls with red-oxide dado, timber veranda and a Mangalore-tile hip roof. */
function VillageHouse({ position, rotation = 0, night, title, text, onDiscover, children }: { position: [number, number, number]; rotation?: number; night: boolean; title: string; text: string; onDiscover: (d: Discovery) => void; children?: React.ReactNode }) {
  const tex = getSceneTextures();
  // The veranda oil lamp: lit by hand, and it warms the windows and veranda when burning.
  const [lit, setLit] = useState(night);
  useEffect(() => setLit(night), [night]);
  const flame = useRef<THREE.Group>(null);
  useFrame(({ clock }) => { if (flame.current) flame.current.scale.y = 1 + Math.sin(clock.elapsedTime * 15 + position[0]) * 0.16; });
  const roof = useMemo(() => hipRoof(5.2, 4.6, 1.9, 0.9, 1.6), []);
  const wall = useMemo(() => worldBox(5.2, 2.6, 3.4, 3), []);
  const dado = useMemo(() => worldBox(5.24, 0.7, 3.44, 3), []);
  const plinth = useMemo(() => worldBox(6.2, 0.5, 5.4, 2.5), []);
  const tiles = useMemo(() => { const m = tex.tiles.map.clone(); m.needsUpdate = true; return m; }, [tex]);
  const post = useMemo(() => new THREE.LatheGeometry([[0.0001, 0], [0.13, 0], [0.13, 0.12], [0.08, 0.2], [0.07, 2.2], [0.11, 2.3], [0.11, 2.42], [0.0001, 2.42]].map(([a, b]) => new THREE.Vector2(a, b)), 10), []);
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh geometry={plinth} position={[0, 0.25, 0.3]} castShadow receiveShadow><meshStandardMaterial map={tex.stone.map} bumpMap={tex.stone.bump} bumpScale={2} color="#a99c88" roughness={0.95} /></mesh>
      <mesh geometry={wall} position={[0, 1.8, -0.6]} castShadow receiveShadow><meshStandardMaterial map={tex.whitewash.map} bumpMap={tex.whitewash.bump} bumpScale={1.5} roughness={0.95} /></mesh>
      <mesh geometry={dado} position={[0, 0.85, -0.6]} receiveShadow><meshStandardMaterial map={tex.redOxide.map} bumpMap={tex.redOxide.bump} bumpScale={1} roughness={0.9} /></mesh>
      {/* Door and windows */}
      <mesh position={[0, 1.55, 1.11]}><boxGeometry args={[1.0, 2.0, 0.08]} /><meshStandardMaterial color="#4a2e1c" roughness={0.75} emissive="#ff9a40" emissiveIntensity={lit ? 0.15 : 0} /></mesh>
      <mesh position={[0, 2.63, 1.12]}><boxGeometry args={[1.25, 0.14, 0.12]} /><meshStandardMaterial color="#5b3a22" roughness={0.8} /></mesh>
      {[-1.7, 1.7].map((x) => (
        <group key={x} position={[x, 1.9, 1.11]}>
          <mesh><boxGeometry args={[0.8, 0.75, 0.06]} /><meshStandardMaterial color="#20150f" emissive="#ffa24a" emissiveIntensity={lit ? 1.4 : 0} /></mesh>
          {[-0.24, -0.08, 0.08, 0.24].map((bx) => <mesh key={bx} position={[bx, 0, 0.04]}><boxGeometry args={[0.04, 0.75, 0.04]} /><meshStandardMaterial color="#5b3a22" /></mesh>)}
          <mesh position={[0, 0.42, 0.02]}><boxGeometry args={[0.95, 0.1, 0.12]} /><meshStandardMaterial color="#5b3a22" /></mesh>
        </group>
      ))}
      {/* Veranda posts on the jagali (raised platform) */}
      {[-2.6, -0.9, 0.9, 2.6].map((x) => <mesh key={x} geometry={post} position={[x, 0.5, 2.6]} castShadow><meshStandardMaterial color="#5a3a24" roughness={0.7} /></mesh>)}
      <mesh position={[0, 2.95, 2.6]} castShadow><boxGeometry args={[5.6, 0.16, 0.2]} /><meshStandardMaterial color="#5a3a24" roughness={0.7} /></mesh>
      <mesh geometry={roof} position={[0, 2.95, 0.3]} castShadow receiveShadow>
        <meshStandardMaterial map={tiles} bumpMap={tex.tiles.bump} bumpScale={4} roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
      <pointLight position={[-1.8, 1.5, 2.5]} color="#ffa04a" intensity={lit ? 9 : 0} distance={8} decay={2} />
      <Interactable label={lit ? 'Blow out the oil lamp' : 'Light the oil lamp'} hit={[0.7, 1.1, 0.7]} hitAt={[0, 0.5, 0]} range={3.6} position={[-1.8, 0.5, 2.5]} onUse={() => {
        setLit((v) => !v);
        sound.ignite();
      }}>
        <mesh position={[0, 0.3, 0]} castShadow><cylinderGeometry args={[0.05, 0.13, 0.6, 12]} /><meshStandardMaterial color="#b58a3c" metalness={1} roughness={0.32} /></mesh>
        <mesh position={[0, 0.62, 0]} castShadow><cylinderGeometry args={[0.14, 0.05, 0.07, 14]} /><meshStandardMaterial color="#b58a3c" metalness={1} roughness={0.32} /></mesh>
        <group ref={flame} position={[0, 0.74, 0]} visible={lit}>
          <sprite scale={[0.18, 0.32, 1]}><spriteMaterial map={tex.glow} color={new THREE.Color(2.4, 1.05, 0.2)} toneMapped={false} transparent blending={THREE.AdditiveBlending} depthWrite={false} /></sprite>
        </group>
      </Interactable>
      <Clickable position={[0, 1.6, 2.2]} title={title} text={text} onDiscover={onDiscover} hit={[5.6, 3.2, 1.2]} range={9}>
        {children}
      </Clickable>
    </group>
  );
}

/** Yakshagana performer: towering kirita crown, red-and-gold costume, flared skirt. */
function YakshaganaFigure({ position }: { position: [number, number, number] }) {
  const [dancing, setDancing] = useState(false);
  useEffect(() => () => sound.setLoop('chende', null), []);
  return (
    <Interactable label={dancing ? 'Ask the performer to rest' : 'Cue the Yakshagana performance'} hit={[1.2, 2.3, 1.2]} hitAt={[0, 1.1, 0]} range={4.5} position={position} onUse={() => {
      const next = !dancing;
      setDancing(next);
      sound.setLoop('chende', next ? [-7.5, 1.2, 1.5] : null, [1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0], 230, 150);
    }}>
      <group rotation={[0, -Math.PI / 2, 0]}>
        <Person colors={{ cloth: '#c9a02e', jacket: '#a31b24', turban: '#a31b24', skin: '#ffd9b8' }} role="dancer" active={dancing} phase={1} />
        {/* Flared skirt and the kirita halo framing the head */}
        <mesh position={[0, 0.62, 0]} castShadow><coneGeometry args={[0.5, 0.62, 18, 1, true]} /><meshStandardMaterial color="#e2b23a" side={THREE.DoubleSide} roughness={0.5} /></mesh>
        <mesh material={goldMaterial()} position={[-0.14, 1.72, 0]} rotation={[0, Math.PI / 2, 0]}><torusGeometry args={[0.34, 0.035, 8, 32]} /></mesh>
        <mesh position={[-0.15, 1.72, 0]} rotation={[0, Math.PI / 2, 0]}><circleGeometry args={[0.33, 28]} /><meshStandardMaterial color="#a31b24" side={THREE.DoubleSide} roughness={0.55} /></mesh>
      </group>
    </Interactable>
  );
}

/** A drum on the veranda: hit it and it jumps, sounds at its own pitch, and can be played in rhythm. */
function PlayableDrum({ position, radius, color, pitch, name }: { position: [number, number, number]; radius: number; color: string; pitch: number; name: string }) {
  const body = useRef<THREE.Group>(null);
  const kick = useRef(0);
  useFrame((_, delta) => {
    kick.current *= Math.exp(-delta * 10);
    if (body.current) {
      const k = 1 + kick.current * 0.08;
      body.current.scale.set(k, 1 / k, k);
    }
  });
  return (
    <Interactable label={`Beat the ${name}`} hit={[0.75, 0.8, 0.8]} range={3.2} position={position} onUse={() => {
      kick.current = 1;
      sound.drum(pitch);
    }}>
      <group ref={body} rotation={[0, 0, Math.PI / 2]}>
        <mesh castShadow><cylinderGeometry args={[radius, radius, 0.55, 20]} /><meshStandardMaterial color={color} roughness={0.6} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} position={[0, s * 0.28, 0]}><cylinderGeometry args={[radius - 0.01, radius - 0.01, 0.012, 20]} /><meshStandardMaterial color="#e3d2ad" /></mesh>)}
      </group>
    </Interactable>
  );
}

/** Stone well with a working rope and bucket. */
function Well({ position }: { position: [number, number, number] }) {
  const tex = getSceneTextures();
  const bucket = useRef<THREE.Group>(null);
  const rope = useRef<THREE.Mesh>(null);
  const roller = useRef<THREE.Mesh>(null);
  const cycle = useRef(-1);
  const [busy, setBusy] = useState(false);
  useFrame((_, delta) => {
    if (cycle.current < 0) return;
    const before = cycle.current;
    cycle.current += delta / 4.2;
    const t = cycle.current;
    if (before < 0.5 && t >= 0.5) sound.splash(position);
    // Down to the water for the first half, back up for the second.
    const depth = t < 0.5 ? t * 2 : 2 - t * 2;
    const y = 1.45 - depth * 1.3;
    if (bucket.current) bucket.current.position.y = y;
    if (rope.current) {
      const len = 1.95 - y;
      rope.current.scale.y = len;
      rope.current.position.y = 1.95 - len / 2;
    }
    if (roller.current) roller.current.rotation.x = depth * 11;
    if (t >= 1) {
      cycle.current = -1;
      setBusy(false);
      game.toast('You draw up a bucket of cool well water.', 2200);
    }
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow><cylinderGeometry args={[0.9, 0.95, 0.9, 24, 1, true]} /><meshStandardMaterial map={tex.stone.map} side={THREE.DoubleSide} color="#bbb09a" /></mesh>
      <mesh position={[0, 0.22, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.87, 24]} /><meshStandardMaterial color="#123039" metalness={0.5} roughness={0.08} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 0.85, 1.3, 0]} castShadow><boxGeometry args={[0.12, 1.4, 0.12]} /><meshStandardMaterial color="#5a3a24" /></mesh>)}
      <mesh ref={roller} position={[0, 1.95, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.07, 0.07, 1.8, 10]} /><meshStandardMaterial color="#5a3a24" /></mesh>
      <mesh ref={rope} position={[0, 1.7, 0]} scale={[1, 0.5, 1]}><cylinderGeometry args={[0.012, 0.012, 1, 6]} /><meshStandardMaterial color="#b49a6a" /></mesh>
      <group ref={bucket} position={[0, 1.45, 0]}>
        <mesh castShadow><cylinderGeometry args={[0.13, 0.1, 0.2, 12, 1, true]} /><meshStandardMaterial color="#6e5230" side={THREE.DoubleSide} /></mesh>
      </group>
      <Interactable label={busy ? 'The bucket is on its way…' : 'Draw water from the well'} hit={[2.1, 2.2, 2.1]} hitAt={[0, 1, 0]} range={3.4} onUse={() => {
        if (cycle.current >= 0) return;
        cycle.current = 0;
        setBusy(true);
        sound.click(position);
      }} />
    </group>
  );
}

export function Village({ onDiscover, night }: { onDiscover: (d: Discovery) => void; night: boolean }) {
  const tex = getSceneTextures();
  const yard = useMemo(() => { const m = tex.earth.map.clone(); m.repeat.set(5, 4); m.needsUpdate = true; return m; }, [tex]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 2]} receiveShadow>
        <circleGeometry args={[13, 48]} />
        <meshStandardMaterial map={yard} color="#d4bc98" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 5]}>
        <circleGeometry args={[1.8, 48]} />
        <meshStandardMaterial map={tex.rangoli} transparent roughness={0.95} />
      </mesh>
      <VillageHouse position={[-7.5, 0, -1.2]} rotation={0.35} night={night} onDiscover={onDiscover} title="Yakshagana display" text="Yakshagana is a performance tradition of coastal Karnataka combining dance, music, dialogue and elaborate costume — towering crowns (kirita), painted faces and flared skirts — performed through the night to the beat of the chende drum.">
        <YakshaganaFigure position={[0, -1.1, 0.4]} />
      </VillageHouse>
      <VillageHouse position={[0, 0, -3]} night={night} onDiscover={onDiscover} title="Traditional instruments" text="Karnataka's festival music is carried by the nadaswaram (a long double-reed pipe), the thavil and chende drums, cymbals and the large dollu drum of the Dollu Kunitha dancers.">
        {[-1.2, 0, 1.2].map((x, i) => (
          <PlayableDrum key={x} position={[x, -0.65, 0.3]} radius={0.24 - i * 0.03} color={['#7a2a1d', '#5d3a20', '#8e5a2a'][i]} pitch={[110, 170, 245][i]} name={['big dollu drum', 'chende drum', 'thavil drum'][i]} />
        ))}
      </VillageHouse>
      <VillageHouse position={[7.5, 0, -1.2]} rotation={-0.35} night={night} onDiscover={onDiscover} title="Karnataka folk arts" text="Village crafts include terracotta pottery, Channapatna lacquered wooden toys, Kasuti embroidery and Bidriware. Folk forms such as Veeragase, Kamsale and puppetry are performed at Dasara.">
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} position={[-1.5 + i * 0.5, -0.85 + (i % 2) * 0.05, 0.3]} castShadow>
            <sphereGeometry args={[0.2 + (i % 3) * 0.04, 16, 12]} />
            <meshStandardMaterial color={i % 2 ? '#a34f2a' : ['#c23a2a', '#e8b13a', '#2f7d6a', '#b8325a'][i % 4]} roughness={i % 2 ? 0.9 : 0.35} />
          </mesh>
        ))}
      </VillageHouse>
      {/* Hay stack, well and vegetation */}
      <group position={[10, 0, 6]}>
        <mesh position={[0, 1.1, 0]} castShadow><coneGeometry args={[1.4, 2.4, 18]} /><meshStandardMaterial color="#b49a55" roughness={1} bumpMap={tex.grass.bump} bumpScale={8} /></mesh>
      </group>
      <Well position={[-9, 0, 6]} />
      {[[-14, -8], [-4, -10], [5, -11], [14, -7], [-16, 4], [16, 3]].map(([x, z], i) => <Palm key={i} position={[x, 0, z]} seed={i + 61} height={7.5 + (i % 3)} />)}
      {[[-11, -11], [11, -12], [0, -15]].map(([x, z], i) => <Tree key={i} position={[x, 0, z]} seed={i + 21} scale={1.4} />)}
      {[[-13.5, 6.5], [14, 7.5], [-12.5, 0.5], [12.5, 0.5]].map(([x, z], i) => <Tree key={`s${i}`} position={[x, -0.6, z]} seed={i + 81} scale={0.42} />)}
      {night && <pointLight position={[0, 2.5, 5]} color="#ffb060" intensity={10} distance={12} decay={2} />}
      <Portal to="palace" name="Palace Forecourt" position={[-6, 0, 24]} rotation={0.2} />
      <Portal to="exhibition" name="Exhibition Grounds" position={[6, 0, 24]} rotation={-0.2} />
    </group>
  );
}

/* ───────────────────────── Exhibition grounds ───────────────────────── */

const stallInfo: Discovery[] = [
  { title: 'Handloom textiles', text: 'Handwoven cottons and silks from Karnataka\'s weaving clusters — Ilkal, Molakalmuru and Udupi saris — are a mainstay of the Dasara Exhibition.' },
  { title: 'Festival crafts', text: 'Dasara is also Gombe Habba, the festival of dolls: homes display tiers of traditional dolls, and stalls sell the figures, lamps and decorations for them.' },
  { title: 'Wood carving', text: 'Rosewood and sandalwood carving and inlay are among Mysuru\'s best-known crafts, alongside lacquered Channapatna toys.' },
  { title: 'Brassware', text: 'Cast and beaten brass lamps, bells and vessels are used in festival rituals and household worship.' },
  { title: 'Mysore painting', text: 'Mysore painting is a classical South Indian style known for delicate line work and raised gesso work overlaid with gold leaf.' },
  { title: 'Silk heritage', text: 'Mysore silk, woven from mulberry silk with pure gold zari, carries a Geographical Indication tag and is closely associated with the city.' },
  { title: 'Festival treats', text: 'Mysore pak — a rich sweet of gram flour, ghee and sugar — is said to have been first made in the palace kitchens.' },
];

function Stall({ index, night, onDiscover }: { index: number; night: boolean; onDiscover: (d: Discovery) => void }) {
  const tex = getSceneTextures();
  const goods = useRef<THREE.InstancedMesh>(null);
  const items = useMemo(() => {
    const r = seeded(index * 31 + 7);
    const palettes = [['#b51f2e', '#e3a62a', '#1f5f7a', '#7a3f8f', '#2f7d4f'], ['#e8d7a8', '#c9a02e', '#b8325a'], ['#7a4a2a', '#5a3a24', '#a0703f'], ['#c9a54a', '#b08a3a', '#e0c070'], ['#a31b24', '#e2b23a', '#2a5a7a'], ['#d4a017', '#a31b24', '#2f7d6a', '#7a3f8f'], ['#c98a3a', '#e8c37a', '#7a4a20']][index];
    return Array.from({ length: 14 }, (_, i) => ({
      p: new THREE.Vector3(-1.05 + (i % 7) * 0.35, 1.0 + Math.floor(i / 7) * 0.24, 0.85 - Math.floor(i / 7) * 0.25),
      r: new THREE.Euler(index % 3 === 0 ? Math.PI / 2 : 0, r() * 0.4, 0),
      s: new THREE.Vector3(1, 0.8 + r() * 0.5, 1),
      c: new THREE.Color(palettes[i % palettes.length]),
    }));
  }, [index]);
  useInstances(goods, items);
  const x = (index - 3) * 3.6;
  const awning = index % 2 ? tex.awningGreen : tex.awningRed;
  const [lit, setLit] = useState(night);
  useEffect(() => setLit(night), [night]);
  return (
    <group position={[x, 0, 0]}>
      {[[-1.5, -1.1], [1.5, -1.1], [-1.5, 1.2], [1.5, 1.2]].map(([px, pz]) => (
        <mesh key={`${px}${pz}`} position={[px, 1.35, pz]} castShadow><cylinderGeometry args={[0.05, 0.05, 2.7, 8]} /><meshStandardMaterial color="#6b4a2a" roughness={0.8} /></mesh>
      ))}
      <mesh position={[0, 1.5, -1.12]} receiveShadow><planeGeometry args={[3, 2.4]} /><meshStandardMaterial map={tex.caparison.map} color={index % 2 ? '#9fb4a8' : '#ffffff'} roughness={0.9} side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, 2.85, 0.1]} rotation={[0.28, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.3, 0.03, 2.9]} />
        <meshStandardMaterial map={awning} roughness={0.85} />
      </mesh>
      {/* Scalloped valance */}
      {Array.from({ length: 11 }, (_, i) => (
        <mesh key={i} position={[-1.5 + i * 0.3, 2.42, 1.5]} rotation={[0, 0, 0]}><circleGeometry args={[0.15, 12, Math.PI, Math.PI]} /><meshStandardMaterial color={index % 2 ? '#20604f' : '#a3242f'} side={THREE.DoubleSide} roughness={0.85} /></mesh>
      ))}
      <mesh position={[0, 0.45, 0.85]} castShadow receiveShadow><boxGeometry args={[2.6, 0.9, 0.7]} /><meshStandardMaterial color="#7a5232" roughness={0.75} /></mesh>
      <mesh position={[0, 0.91, 0.85]}><boxGeometry args={[2.7, 0.04, 0.8]} /><meshStandardMaterial color="#e9dfc8" roughness={0.9} /></mesh>
      <instancedMesh ref={goods} args={[undefined, undefined, items.length]} castShadow>
        <cylinderGeometry args={[0.13, 0.13, 0.22, 12]} />
        <meshStandardMaterial roughness={0.55} metalness={index === 3 ? 0.9 : 0} />
      </instancedMesh>
      {lit && <BulbString night={night} a={new THREE.Vector3(-1.6, 2.5, 1.55)} b={new THREE.Vector3(1.6, 2.5, 1.55)} sag={0.18} spacing={0.22} colors={['#ffd38a', '#ff8a5a', '#9fe3c8']} />}
      {index % 2 === 0 && <pointLight position={[0, 2.2, 1.4]} color="#ffbe7a" intensity={lit ? 7 : 0} distance={6} decay={2} />}
      {/* Pull cord for this stall's string of lights */}
      <Interactable label={lit ? 'Pull the cord: stall lights off' : 'Pull the cord: stall lights on'} hit={[0.42, 1.4, 0.42]} hitAt={[0, -0.45, 0]} range={3.2} position={[1.5, 2.1, 1.48]} onUse={() => {
        setLit((v) => !v);
        sound.click([x + 1.5, 1.8, 1.5]);
      }}>
        <mesh position={[0, -0.4, 0]}><cylinderGeometry args={[0.006, 0.006, 0.8, 5]} /><meshStandardMaterial color="#d8cdb0" /></mesh>
        <mesh position={[0, -0.82, 0]}><sphereGeometry args={[0.028, 8, 6]} /><meshStandardMaterial color="#c79a2c" metalness={0.8} roughness={0.3} /></mesh>
      </Interactable>
      <Clickable position={[0, 1.3, 0.9]} title={stallInfo[index].title} text={stallInfo[index].text} onDiscover={onDiscover} hit={[2.8, 2.4, 1]} range={4.5} />
    </group>
  );
}

/** Giant wheel with gondolas that stay level and bulb-lit spokes. */
function GiantWheel({ night, onDiscover }: { night: boolean; onDiscover: (d: Discovery) => void }) {
  const wheel = useRef<THREE.Group>(null);
  const cars = useRef<(THREE.Group | null)[]>([]);
  const n = 12;
  const [running, setRunning] = useState(false);
  const [lit, setLit] = useState(night);
  useEffect(() => setLit(night), [night]);
  const speed = useRef(0);
  useFrame((_, delta) => {
    if (!wheel.current) return;
    // Heavy machinery: it spins up and coasts down rather than snapping on and off.
    speed.current += ((running ? 0.2 : 0) - speed.current) * Math.min(1, delta * 0.7);
    wheel.current.rotation.z += delta * speed.current;
    cars.current.forEach((c) => { if (c) c.rotation.z = -wheel.current!.rotation.z; });
  });
  const steel = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d8dde0', metalness: 0.8, roughness: 0.35 }), []);
  const spokeBulbs = useMemo(() => {
    const out: THREE.Vector3[] = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; for (let r = 0.6; r <= 5.6; r += 0.35) out.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0.2)); }
    for (let i = 0; i < 96; i++) { const a = (i / 96) * Math.PI * 2; out.push(new THREE.Vector3(Math.cos(a) * 5.8, Math.sin(a) * 5.8, 0.2)); }
    return out;
  }, []);
  const ref = useRef<THREE.InstancedMesh>(null);
  const bulbItems = useMemo(() => spokeBulbs.map((p, i) => ({ p, c: new THREE.Color(['#ffd38a', '#ff6a6a', '#7ad8ff', '#b88aff'][Math.floor(i / 15) % 4]).multiplyScalar(lit ? 6 : 0.12) })), [spokeBulbs, lit]);
  useInstances(ref, bulbItems);
  return (
    <group position={[0, 0, -12]}>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh material={steel} position={[-2.2, 3.4, s * 0.7]} rotation={[0, 0, -0.55]} castShadow><cylinderGeometry args={[0.12, 0.16, 7.8, 8]} /></mesh>
          <mesh material={steel} position={[2.2, 3.4, s * 0.7]} rotation={[0, 0, 0.55]} castShadow><cylinderGeometry args={[0.12, 0.16, 7.8, 8]} /></mesh>
        </group>
      ))}
      <group ref={wheel} position={[0, 6.6, 0]}>
        {[-0.45, 0.45].map((z) => <mesh key={z} material={steel} position={[0, 0, z]} castShadow><torusGeometry args={[5.8, 0.07, 8, 96]} /></mesh>)}
        {Array.from({ length: n }, (_, i) => {
          const a = (i / n) * Math.PI * 2;
          return (
            <group key={i}>
              <mesh material={steel} position={[Math.cos(a) * 2.9, Math.sin(a) * 2.9, 0]} rotation={[0, 0, a + Math.PI / 2]}><cylinderGeometry args={[0.04, 0.04, 5.8, 6]} /></mesh>
              <group ref={(el) => { cars.current[i] = el; }} position={[Math.cos(a) * 5.8, Math.sin(a) * 5.8, 0]}>
                <mesh material={steel} position={[0, 0, 0.62]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.03, 0.03, 1.3, 6]} /></mesh>
                <mesh position={[0, -0.55, 1.2]} castShadow><boxGeometry args={[0.8, 0.6, 0.75]} /><meshStandardMaterial color={['#c0262f', '#e8a825', '#1f6f5b', '#2d6a8a'][i % 4]} roughness={0.5} metalness={0.3} /></mesh>
                <mesh material={steel} position={[0, -0.12, 1.2]}><cylinderGeometry args={[0.02, 0.02, 0.4, 4]} /></mesh>
                {i === 9 && <object3D ref={(o) => { if (o) game.anchors.wheel = o; }} position={[0, 0.25, 1.35]} />}
              </group>
            </group>
          );
        })}
        <mesh material={steel} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.35, 0.35, 1.6, 16]} /></mesh>
        <instancedMesh ref={ref} args={[undefined, undefined, bulbItems.length]} frustumCulled={false}>
          <sphereGeometry args={[0.05, 6, 4]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
      </group>
      <Clickable position={[0, 6.6, 0]} title="the festival giant wheel" text="The Dasara Exhibition grounds run for around three months, with rides, a giant wheel, food courts and state government pavilions alongside the craft stalls." onDiscover={onDiscover} hit={[11, 11, 1.2]} range={22} />
      <Lever position={[-3.1, 0, 2.2]} on={running} label={running ? 'Stop the giant wheel' : 'Start the giant wheel'} onToggle={() => {
        setRunning((v) => !v);
        game.toast(running ? 'The wheel coasts to a stop.' : 'The wheel groans and starts to turn.', 2200);
      }} />
      <Lever position={[-2.2, 0, 2.2]} on={lit} label={lit ? 'Switch off the wheel lights' : 'Switch on the wheel lights'} onToggle={() => setLit((v) => !v)} tint="#c79a2c" />
      <Interactable label="Board a gondola and ride the wheel" hit={[1.8, 2.1, 1.8]} hitAt={[0, 1, 0]} range={4.5} position={[0.3, 0, 1.4]} onUse={() => {
        setRunning(true);
        game.set({ ride: 'wheel' });
        sound.whoosh();
        game.toast('Up you go. Look out over the grounds and the city. Press E to get off.', 5000);
      }}>
        <mesh position={[0, 0.1, 0]} receiveShadow castShadow><boxGeometry args={[1.8, 0.2, 1.3]} /><meshStandardMaterial color="#6b4a2a" roughness={0.8} /></mesh>
      </Interactable>
    </group>
  );
}

export function Exhibition({ onDiscover, night }: { onDiscover: (d: Discovery) => void; night: boolean }) {
  const tex = getSceneTextures();
  const ground = useMemo(() => { const m = tex.earth.map.clone(); m.repeat.set(8, 6); m.needsUpdate = true; const b = tex.earth.bump.clone(); b.repeat.set(8, 6); b.needsUpdate = true; return { m, b }; }, [tex]);
  const crowd = useMemo(() => [{ x0: -12, x1: -6, z: 3.4, rows: 1, facing: -1, scatter: 0.9 }, { x0: -2, x1: 1.5, z: 3.1, rows: 1, facing: -1, scatter: 0.7 }, { x0: 4, x1: 9.5, z: 3.5, rows: 1, facing: -1, scatter: 0.9 }, { x0: -16, x1: -11, z: 10, rows: 1, facing: 1, scatter: 1.4 }, { x0: 11, x1: 17, z: 11, rows: 1, facing: -1, scatter: 1.4 }], []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} receiveShadow>
        <planeGeometry args={[40, 34]} />
        <meshStandardMaterial map={ground.m} bumpMap={ground.b} bumpScale={2} color="#d7c4a8" roughness={1} />
      </mesh>
      {Array.from({ length: 7 }, (_, i) => <Stall key={i} index={i} night={night} onDiscover={onDiscover} />)}
      <GiantWheel night={night} onDiscover={onDiscover} />
      <Crowd spots={crowd} seed={11} />
      {[-13, -6, 6, 13].map((x, i) => <StreetLamp key={x} position={[x, 0, 6]} night={night} light={i % 2 === 0} />)}
      {night && [-13, -6, 6].map((x, i) => <BulbString key={x} night={night} a={new THREE.Vector3(x, 3.45, 6)} b={new THREE.Vector3([-6, 6, 13][i], 3.45, 6)} sag={0.6} colors={['#ffd38a', '#ff8a5a', '#9fe3c8', '#ffd38a']} />)}
      {[[-17, -6], [17, -5], [-15, -14], [15, -15]].map(([x, z], i) => <Tree key={i} position={[x, 0, z]} seed={i + 51} scale={1.5} />)}
      {[[-19, 4], [19, 3]].map(([x, z], i) => <Palm key={i} position={[x, 0, z]} seed={i + 71} height={8} />)}
      {/* A lantern seller: take one and it lights your way */}
      <Interactable label="Take a paper lantern to carry" hit={[1.1, 1.8, 0.9]} hitAt={[0, 1, 0]} range={3.4} position={[9, 0, 4]} onUse={() => {
        game.set({ held: 'lantern' });
        sound.click();
        game.toast('The lantern lights your way. It stays with you between scenes. Press G to set it down.', 4600);
      }}>
        <mesh position={[0, 0.46, 0]} castShadow><boxGeometry args={[1, 0.92, 0.6]} /><meshStandardMaterial color="#6b4a2a" roughness={0.8} /></mesh>
        {[-0.3, 0, 0.3].map((x) => <mesh key={x} position={[x, 1.08, 0]}><cylinderGeometry args={[0.1, 0.12, 0.26, 8]} /><meshStandardMaterial color="#fff0cf" emissive="#ffb255" emissiveIntensity={2.4} /></mesh>)}
      </Interactable>
      <Portal to="village" name="Heritage Village" position={[-23, 0, 16]} rotation={0.9} />
      <Portal to="chamundi" name="Chamundi Hill" position={[23, 0, 16]} rotation={-0.9} />
    </group>
  );
}

/* ───────────────────────── Torchlight parade ───────────────────────── */

export type FireworksHandle = { launch: (x: number, z: number) => void };

/**
 * Point-sprite fireworks. Each shell is a slot in one particle buffer: it rises for 0.8 s, then bursts
 * into a spherical shell with drag and gravity. The show fires them on a timer; you can fire your own.
 */
const Fireworks = forwardRef<FireworksHandle, { active: boolean; replayKey: number }>(function Fireworks({ active, replayKey }, handle) {
  const tex = getSceneTextures();
  const points = useRef<THREE.Points>(null);
  const shells = 7;
  const per = 200;
  const count = shells * per;
  const palette = useMemo(() => [[1, 0.72, 0.3], [1, 0.32, 0.22], [0.45, 0.9, 0.75], [0.85, 0.55, 1], [1, 0.95, 0.8], [0.45, 0.65, 1]], []);
  const slots = useRef(Array.from({ length: shells }, () => ({ start: -100, x: 0, y: 14, z: -8, boomed: true })));
  const clockRef = useRef(0);
  const nextSlot = useRef(0);
  const nextAuto = useRef(0);
  const { positions, colors, base, dirs } = useMemo(() => {
    const r = seeded(99);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);
    const dirs = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const u = r() * 2 - 1;
      const th = r() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u) * (0.9 + r() * 0.2);
      dirs.set([Math.cos(th) * s, u * (0.9 + r() * 0.2), Math.sin(th) * s], i * 3);
    }
    return { positions, colors, base, dirs };
  }, [count]);
  const launch = (x: number, z: number) => {
    const n = nextSlot.current++ % shells;
    const colour = palette[Math.floor(Math.random() * palette.length)];
    const accent = palette[Math.floor(Math.random() * palette.length)];
    for (let i = 0; i < per; i++) base.set(i % 6 === 0 ? accent : colour, (n * per + i) * 3);
    slots.current[n] = { start: clockRef.current, x, y: 15 + Math.random() * 8, z, boomed: false };
    sound.launch([x, 1, z]);
  };
  useImperativeHandle(handle, () => ({ launch }));
  useEffect(() => { nextAuto.current = 0; }, [replayKey]);
  useFrame(({ clock }) => {
    const time = clock.elapsedTime;
    clockRef.current = time;
    if (active && time > nextAuto.current) {
      launch((Math.random() - 0.5) * 34, -12 - Math.random() * 12);
      nextAuto.current = time + 1 + Math.random() * 1.2;
    }
    for (let n = 0; n < shells; n++) {
      const slot = slots.current[n];
      const age = time - slot.start;
      if (age > 0.8 && !slot.boomed) {
        slot.boomed = true;
        sound.boom([slot.x, slot.y, slot.z]);
      }
      for (let k = 0; k < per; k++) {
        const i = n * per + k;
        let x = 0, y = -60, z = 0, b = 0;
        if (age < 0.8) {
          if (k === 0) {
            const t = age / 0.8;
            x = slot.x; z = slot.z;
            y = THREE.MathUtils.lerp(0.5, slot.y, 1 - (1 - t) * (1 - t));
            b = 1.6;
          }
        } else if (age < 3.3) {
          const t = age - 0.8;
          const spread = 6.4 * (1 - Math.exp(-t * 2.4));
          x = slot.x + dirs[i * 3] * spread;
          y = slot.y + dirs[i * 3 + 1] * spread - 1.5 * t * t;
          z = slot.z + dirs[i * 3 + 2] * spread;
          b = Math.max(0, 1 - t / 2.5) * (0.75 + 0.25 * Math.sin(i * 12.9 + time * 30)) * 2.6;
        }
        positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = z;
        colors[i * 3] = base[i * 3] * b; colors[i * 3 + 1] = base[i * 3 + 1] * b; colors[i * 3 + 2] = base[i * 3 + 2] * b;
      }
    }
    const geo = points.current?.geometry;
    if (geo) {
      (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    }
  });
  return (
    <points ref={points} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.6} map={tex.glow} vertexColors transparent blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation toneMapped={false} />
    </points>
  );
});

/** A firework mortar on a stand: aim at it and press E to send up a shell. */
function Mortar({ position, onFire }: { position: [number, number, number]; onFire: (x: number, z: number) => void }) {
  return (
    <Interactable label="Light the fuse and launch a firework" hit={[1.1, 1.3, 1.1]} hitAt={[0, 0.6, 0]} range={3.6} position={position} onUse={() => onFire(position[0] * 2.3, position[2] - 26)}>
      <mesh position={[0, 0.5, 0]} rotation={[0.12, 0, 0]} castShadow><cylinderGeometry args={[0.18, 0.15, 1, 14]} /><meshStandardMaterial color="#2a2a2c" metalness={0.7} roughness={0.4} /></mesh>
      <mesh position={[0, 0.1, 0]} castShadow><boxGeometry args={[0.8, 0.2, 0.8]} /><meshStandardMaterial color="#5a3a24" roughness={0.85} /></mesh>
    </Interactable>
  );
}

const torchColors = [
  { cloth: '#efe8da', jacket: '#efe8da', turban: '#b51f2e' },
  { cloth: '#efe8da', jacket: '#1f3550', turban: '#e3a62a' },
];

export function Parade({ active, replayKey, onDiscover }: { active: boolean; replayKey: number; onDiscover: (d: Discovery) => void }) {
  const tex = getSceneTextures();
  const ring = useRef<THREE.Group>(null);
  const lights = useRef<(THREE.PointLight | null)[]>([]);
  const elapsed = useRef(0);
  useEffect(() => { elapsed.current = 0; if (ring.current) ring.current.rotation.y = 0; }, [replayKey]);
  useFrame(({ clock }, delta) => {
    if (ring.current && active) { elapsed.current += delta; ring.current.rotation.y = elapsed.current * 0.12; }
    lights.current.forEach((l, i) => { if (l) l.intensity = (active ? 16 : 7) * (0.85 + Math.sin(clock.elapsedTime * 13 + i * 2.1) * 0.1 + Math.sin(clock.elapsedTime * 23 + i) * 0.05); });
  });
  const ground = useMemo(() => { const m = tex.darkEarth.map.clone(); m.repeat.set(10, 10); m.needsUpdate = true; const b = tex.darkEarth.bump.clone(); b.repeat.set(10, 10); b.needsUpdate = true; return { m, b }; }, [tex]);
  const n = 20;
  const fireworks = useRef<FireworksHandle>(null);
  const flame = useRef<THREE.Group>(null);
  const cauldronLight = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (flame.current) flame.current.scale.y = 1 + Math.sin(t * 11) * 0.12 + Math.sin(t * 23) * 0.07;
    if (cauldronLight.current) cauldronLight.current.intensity = active ? 60 * (0.88 + Math.sin(t * 13) * 0.08 + Math.sin(t * 29) * 0.04) : 0;
  });
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} receiveShadow>
        <circleGeometry args={[30, 64]} />
        <meshStandardMaterial map={ground.m} bumpMap={ground.b} bumpScale={2} roughness={1} color="#b7a48c" />
      </mesh>
      {/* Spectator stand behind the parade ground */}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[0, 0.25 + i * 0.5, -15 - i * 0.65]} receiveShadow castShadow>
          <boxGeometry args={[34, 0.5 + i * 1.0, 0.65]} />
          <meshStandardMaterial color="#5a5048" roughness={0.9} />
        </mesh>
      ))}
      <group position={[0, 0, 0]}>
        {[0, 1, 2, 3].map((i) => <group key={i} position={[0, 0.5 + i * 0.5, -i * 0.65]}><Crowd spots={[{ x0: -16, x1: 16, z: -15, rows: 1, facing: 1 }]} seed={i * 13 + 5} /></group>)}
      </group>
      <group ref={ring}>
        {Array.from({ length: n }, (_, i) => {
          const a = (i / n) * Math.PI * 2;
          return (
            <group key={i} position={[Math.cos(a) * 7, 0, Math.sin(a) * 7]} rotation={[0, -a - Math.PI / 2 + Math.PI, 0]}>
              <Person role="torch" active={active} phase={i * 0.6} colors={torchColors[i % 2]} />
              {i % 4 === 0 && <pointLight ref={(el) => { lights.current[i / 4] = el; }} position={[0.6, 2.4, 0]} color="#ff9a3c" intensity={6} distance={11} decay={2} />}
            </group>
          );
        })}
      </group>
      <Fireworks ref={fireworks} active={active} replayKey={replayKey} />
      {[-9, 0, 9].map((x) => <Mortar key={x} position={[x, 0, 13]} onFire={(fx, fz) => fireworks.current?.launch(fx, fz)} />)}
      {/* A rack of torches: take one, carry it to the cauldron and light it to begin the parade. */}
      <Interactable label="Take a burning torch" hit={[1.6, 2, 0.9]} hitAt={[0, 1, 0]} range={3.6} position={[-5, 0, 10]} onUse={() => {
        game.set({ held: 'torch' });
        sound.ignite();
        game.toast('You carry a burning torch. Take it to the great cauldron on the dais and press E.', 5000);
      }}>
        <mesh position={[0, 1.1, 0]} castShadow rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.04, 0.04, 1.6, 8]} /><meshStandardMaterial color="#4a3020" /></mesh>
        {[-0.7, 0.7].map((x) => <mesh key={x} position={[x, 0.55, 0]} castShadow><cylinderGeometry args={[0.04, 0.04, 1.1, 8]} /><meshStandardMaterial color="#4a3020" /></mesh>)}
        {[-0.45, 0, 0.45].map((x) => (
          <group key={x} position={[x, 1.3, 0]}>
            <mesh><cylinderGeometry args={[0.022, 0.026, 0.9, 7]} /><meshStandardMaterial color="#5a3a24" /></mesh>
            <sprite position={[0, 0.55, 0]} scale={[0.26, 0.44, 1]}><spriteMaterial map={tex.glow} color={new THREE.Color(1.9, 0.62, 0.08)} toneMapped={false} transparent blending={THREE.AdditiveBlending} depthWrite={false} /></sprite>
          </group>
        ))}
      </Interactable>
      <pointLight ref={cauldronLight} position={[0, 3, 0]} color="#ff9a44" intensity={0} distance={32} decay={1.7} />
      <Interactable label={active ? 'Douse the cauldron and halt the parade' : 'Light the great cauldron'} hit={[2, 2.6, 2]} hitAt={[0, 1.8, 0]} range={5.5} onUse={() => {
        if (!active && game.get().held !== 'torch') {
          game.toast('The cauldron needs a flame. Take a torch from the rack first.', 3200);
          return;
        }
        sound.ignite([0, 2, 0]);
        game.actions.toggleParade();
        if (!active) game.toast('The flame catches, and the torch-bearers begin to march.', 3600);
      }}>
        <mesh position={[0, 1.0, 1.25]} castShadow><cylinderGeometry args={[0.1, 0.16, 0.8, 12]} /><meshStandardMaterial color="#39372f" metalness={0.7} roughness={0.45} /></mesh>
        <mesh position={[0, 1.55, 1.25]} castShadow><cylinderGeometry args={[0.55, 0.18, 0.45, 20, 1, true]} /><meshStandardMaterial color="#6a5a3e" metalness={0.8} roughness={0.42} side={THREE.DoubleSide} /></mesh>
        <group ref={flame} position={[0, 2.25, 1.25]} visible={active}>
          <sprite scale={[1.5, 2.3, 1]} position={[0, 0.3, 0]}><spriteMaterial map={tex.glow} color={new THREE.Color(1.9, 0.62, 0.08)} toneMapped={false} transparent blending={THREE.AdditiveBlending} depthWrite={false} /></sprite>
          <sprite scale={[0.7, 1.15, 1]}><spriteMaterial map={tex.glow} color={new THREE.Color(2.4, 1.7, 0.6)} toneMapped={false} transparent blending={THREE.AdditiveBlending} depthWrite={false} /></sprite>
        </group>
      </Interactable>
      <Portal to="savari" name="Jamboo Savari Route" position={[-24, 0, 14]} rotation={0.9} />
      <Portal to="chamundi" name="Chamundi Hill" position={[24, 0, 14]} rotation={-0.9} />
      <Clickable position={[0, 0, 0]} title="the Torchlight Parade" text="The Panjina Kavayatthu (torchlight parade) at Bannimantap grounds closes Dasara on Vijayadashami night, with mounted police, motorcycle stunts, torch formations and fireworks." onDiscover={onDiscover} hit={[5, 6, 5]} hitAt={[0, 3, 0]} range={11}>
        <mesh position={[0, 0.3, 0]} castShadow receiveShadow><cylinderGeometry args={[2.4, 2.6, 0.6, 32]} /><meshStandardMaterial map={tex.stone.map} color="#c8bba6" roughness={0.85} /></mesh>
        <mesh position={[0, 3.2, 0]} castShadow><cylinderGeometry args={[0.06, 0.06, 5.2, 8]} /><meshStandardMaterial color="#d9b25a" metalness={0.9} roughness={0.3} /></mesh>
        <mesh position={[0.55, 5.3, 0]}><planeGeometry args={[1.1, 0.75]} /><meshStandardMaterial color="#c0262f" side={THREE.DoubleSide} roughness={0.7} /></mesh>
        {Array.from({ length: 16 }, (_, i) => {
          const a = (i / 16) * Math.PI * 2;
          return <mesh key={i} position={[Math.cos(a) * 2.45, 0.62, Math.sin(a) * 2.45]}><sphereGeometry args={[0.06, 8, 6]} /><meshBasicMaterial color={new THREE.Color(5, 2.4, 0.8)} toneMapped={false} /></mesh>;
        })}
      </Clickable>
    </group>
  );
}
