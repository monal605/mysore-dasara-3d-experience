import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { sound } from '../systems/AudioSystem';
import { game, useGame } from '../systems/GameState';
import { getSceneTextures } from '../systems/TextureSystem';
import { Portal } from './Backdrop';
import { Crowd, Elephant, Person, goldMaterial } from './Figures';
import { arcadeGeometry, archOutline, onionProfile, seeded, worldBox } from './geometry';
import { Palm, Tree } from './Nature';
import { Clickable, Interactable } from './Interaction';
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

/** The palace's ceremonial gateway, where the procession sets out. Walk through it to return to the palace. */
function PalaceGate({ position, night, gold }: { position: [number, number, number]; night: boolean; gold: string }) {
  const tex = getSceneTextures();
  const stone = useMemo(() => new THREE.MeshStandardMaterial({ map: tex.stone.map, bumpMap: tex.stone.bump, bumpScale: 3, color: '#e6dccb', roughness: 0.86 }), [tex]);
  const arch = useMemo(() => arcadeGeometry({ width: 14, height: 11, depth: 3, count: 1, archWidth: 6, spring: 5.6, tile: 3.6 }), []);
  const side = useMemo(() => arcadeGeometry({ width: 6, height: 7.5, depth: 2.6, count: 1, archWidth: 2.4, spring: 3.6, tile: 3.6 }), []);
  const dome = useMemo(() => new THREE.LatheGeometry(onionProfile(1.4, 2.8), 32), []);
  const bulbs = useRef<THREE.InstancedMesh>(null);
  const bulbItems = useMemo(() => {
    const out: { p: THREE.Vector3; c: THREE.Color }[] = [];
    const c = new THREE.Color(gold).lerp(new THREE.Color('#ffd79a'), 0.55).multiplyScalar(5);
    for (const pt of archOutline(0, 0, 6.2, 5.6, 0, 40).slice(1, -1)) for (const sx of [-1.52, 1.52]) out.push({ p: new THREE.Vector3(sx, pt.y, pt.x), c });
    for (let z = -7; z <= 7; z += 0.34) for (const sx of [-1.55, 1.55]) out.push({ p: new THREE.Vector3(sx, 11.05, z), c });
    return out;
  }, [gold]);
  useInstances(bulbs, bulbItems);
  return (
    <group position={position}>
      <mesh geometry={arch} material={stone} rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow />
      {[-1, 1].map((s) => <mesh key={s} geometry={side} material={stone} rotation={[0, Math.PI / 2, 0]} position={[0, 0, s * 10]} castShadow receiveShadow />)}
      <mesh material={stone} position={[0, 11.4, 0]} castShadow><boxGeometry args={[3.6, 0.8, 15]} /></mesh>
      {[-1, 0, 1].map((s) => (
        <group key={s} position={[0, 11.8, s * 5.2]}>
          <mesh material={stone} position={[0, 0.4, 0]} castShadow><cylinderGeometry args={[1.3, 1.35, 0.8, 24]} /></mesh>
          <mesh geometry={dome} position={[0, 0.8, 0]} castShadow><meshStandardMaterial color={s === 0 ? '#d9a640' : '#b9706a'} metalness={s === 0 ? 1 : 0} roughness={s === 0 ? 0.3 : 0.45} /></mesh>
        </group>
      ))}
      <instancedMesh ref={bulbs} args={[undefined, undefined, bulbItems.length]} visible={night} frustumCulled={false}>
        <sphereGeometry args={[0.05, 6, 4]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <Interactable label="Walk back through the gate to the palace" hit={[2.6, 5, 6]} hitAt={[0, 2.5, 0]} range={6} onUse={() => {
        sound.whoosh();
        game.actions.travel('palace');
      }} />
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
    { x0: -24, x1: 26, z: 5.6, rows: 2, facing: -1 },
    { x0: -24, x1: 26, z: -5.6, rows: 2, facing: 1 },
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
      <PalaceGate position={[-27, 0, 0]} night={night} gold={gold} />
      <ClockTower position={[122, 0, 0]} night={night} />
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

/* ───────────────────────── Court performers (shown in the Durbar Hall) ───────────────────────── */

export function YakshaganaFigure({ position, soundAt, turn = -Math.PI / 2 }: { position: [number, number, number]; soundAt: [number, number, number]; turn?: number }) {
  const [dancing, setDancing] = useState(false);
  useEffect(() => () => sound.setLoop('chende', null), []);
  return (
    <Interactable label={dancing ? 'Ask the performer to rest' : 'Cue the Yakshagana performance'} hit={[1.2, 2.3, 1.2]} hitAt={[0, 1.1, 0]} range={4.5} position={position} onUse={() => {
      const next = !dancing;
      setDancing(next);
      sound.setLoop('chende', next ? soundAt : null, [1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0], 230, 150);
    }}>
      <group rotation={[0, turn, 0]}>
        <Person colors={{ cloth: '#c9a02e', jacket: '#a31b24', turban: '#a31b24', skin: '#ffd9b8' }} role="dancer" active={dancing} phase={1} />
        {/* Flared skirt and the kirita halo framing the head */}
        <mesh position={[0, 0.62, 0]} castShadow><coneGeometry args={[0.5, 0.62, 18, 1, true]} /><meshStandardMaterial color="#e2b23a" side={THREE.DoubleSide} roughness={0.5} /></mesh>
        <mesh material={goldMaterial()} position={[-0.14, 1.72, 0]} rotation={[0, Math.PI / 2, 0]}><torusGeometry args={[0.34, 0.035, 8, 32]} /></mesh>
        <mesh position={[-0.15, 1.72, 0]} rotation={[0, Math.PI / 2, 0]}><circleGeometry args={[0.33, 28]} /><meshStandardMaterial color="#a31b24" side={THREE.DoubleSide} roughness={0.55} /></mesh>
      </group>
    </Interactable>
  );
}

export function PlayableDrum({ position, radius, color, pitch, name }: { position: [number, number, number]; radius: number; color: string; pitch: number; name: string }) {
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
