import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getSceneTextures } from '../systems/TextureSystem';
import { Crowd, Elephant, Person, goldMaterial } from './Figures';
import { hipRoof, seeded, worldBox } from './geometry';
import { Palm, Tree } from './Nature';
import { Palace } from './Palace';
import { Clickable, type Discovery, useInstances } from './shared';

/* ───────────────────────── shared props ───────────────────────── */

/** Cast-iron street lamp with a glowing lantern. */
function StreetLamp({ position, night, light = false }: { position: [number, number, number]; night: boolean; light?: boolean }) {
  const post = useMemo(() => new THREE.LatheGeometry([[0.0001, 0], [0.2, 0], [0.2, 0.12], [0.13, 0.2], [0.13, 0.5], [0.08, 0.6], [0.06, 3.2], [0.09, 3.3], [0.05, 3.4], [0.0001, 3.4]].map(([a, b]) => new THREE.Vector2(a, b)), 12), []);
  return (
    <group position={position}>
      <mesh geometry={post} castShadow><meshStandardMaterial color="#1f2a24" metalness={0.6} roughness={0.45} /></mesh>
      <mesh position={[0, 3.62, 0]}>
        <cylinderGeometry args={[0.16, 0.11, 0.42, 6]} />
        <meshStandardMaterial color="#fff2d8" emissive="#ffc46b" emissiveIntensity={night ? 6 : 0.05} toneMapped={!night} roughness={0.2} />
      </mesh>
      <mesh position={[0, 3.9, 0]}><coneGeometry args={[0.22, 0.2, 6]} /><meshStandardMaterial color="#1f2a24" metalness={0.6} roughness={0.45} /></mesh>
      {night && light && <pointLight position={[0, 3.5, 0]} color="#ffb862" intensity={14} distance={11} decay={2} />}
    </group>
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

export function Savari({ active, replayKey, onDiscover, night, gold }: { active: boolean; replayKey: number; onDiscover: (d: Discovery) => void; night: boolean; gold: string }) {
  const tex = getSceneTextures();
  const procession = useRef<THREE.Group>(null);
  const travel = useRef(0);
  useEffect(() => { travel.current = 0; if (procession.current) { procession.current.position.x = -6; procession.current.rotation.y = 0; } }, [replayKey]);
  useFrame((_, delta) => {
    const g = procession.current;
    if (!g || !active) return;
    // Ping-pong along the route; the whole formation turns around at each end.
    travel.current += delta * 0.045;
    const phase = travel.current % 2;
    const forward = phase < 1;
    const k = forward ? phase : 2 - phase;
    g.position.x = THREE.MathUtils.lerp(-6, 10, k);
    const yaw = forward ? 0 : Math.PI;
    g.rotation.y += (yaw - g.rotation.y) * Math.min(1, delta * 1.2);
  });
  const road = useMemo(() => {
    const m = tex.earth.map.clone(); m.repeat.set(16, 2.2); m.needsUpdate = true;
    const b = tex.earth.bump.clone(); b.repeat.set(16, 2.2); b.needsUpdate = true;
    return { m, b };
  }, [tex]);
  const crowdSpots = useMemo(() => [
    { x0: -26, x1: 26, z: 5.6, rows: 3, facing: -1 },
    { x0: -26, x1: 26, z: -5.6, rows: 3, facing: 1 },
  ], []);
  const kerb = useMemo(() => worldBox(64, 0.18, 0.3, 2), []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} receiveShadow>
        <planeGeometry args={[64, 9]} />
        <meshStandardMaterial map={road.m} bumpMap={road.b} bumpScale={2} roughness={0.95} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh geometry={kerb} position={[0, 0.09, s * 4.6]} receiveShadow castShadow>
            <meshStandardMaterial map={tex.stone.map} color="#d8d0c0" roughness={0.9} />
          </mesh>
          {/* Barricade rail in front of the crowd */}
          <mesh position={[0, 0.95, s * 5.05]}><boxGeometry args={[64, 0.06, 0.06]} /><meshStandardMaterial color="#c9b27a" metalness={0.6} roughness={0.4} /></mesh>
          {Array.from({ length: 22 }, (_, i) => (
            <mesh key={i} position={[-31 + i * 3, 0.5, s * 5.05]} castShadow><cylinderGeometry args={[0.035, 0.035, 1, 6]} /><meshStandardMaterial color="#c9b27a" metalness={0.6} roughness={0.4} /></mesh>
          ))}
          {[-21, -14, -7, 0, 7, 14, 21].map((x, i) => <StreetLamp key={x} position={[x, 0, s * 4.85]} night={night} light={i % 2 === 1} />)}
          {s < 0 && [-21, -14, -7, 0, 7, 14].map((x) => <Bunting key={x} a={new THREE.Vector3(x, 4.3, s * 4.85)} b={new THREE.Vector3(x + 7, 4.3, s * 4.85)} sag={0.35} />)}
          {night && [-21, -14, -7, 0, 7, 14].map((x) => <BulbString key={`b${x}`} night={night} a={new THREE.Vector3(x, 3.42, s * 4.85)} b={new THREE.Vector3(x + 7, 3.42, s * 4.85)} sag={0.7} />)}
          {[-24, -12, 12, 24].map((x, i) => <Tree key={x} position={[x + 2, 0, s * 12]} seed={i * 3 + (s > 0 ? 1 : 7)} scale={1.5} />)}
          {[-18, -6, 6, 18].map((x, i) => <Palm key={x} position={[x, 0, s * 9.5]} seed={i + (s > 0 ? 30 : 40)} height={8 + (i % 2)} />)}
        </group>
      ))}
      <Crowd spots={crowdSpots} />
      {/* The palace closes the vista, as the procession sets out from its gates. */}
      <group position={[0, 0, -42]} scale={0.95}>
        <Palace night={night} gold={gold} onDiscover={onDiscover} />
      </group>
      <group ref={procession} position={[-6, 0, 0]}>
        <Clickable title="Jamboo Savari" text="The Vijayadashami procession is led by a caparisoned elephant carrying the 750 kg golden howdah (ambari) bearing the idol of goddess Chamundeshwari, accompanied by musicians, dancers, mounted police and tableaux from across Karnataka." onDiscover={onDiscover}>
          <Elephant active={active} replayKey={replayKey} />
        </Clickable>
        <Clickable title="Dollu Kunitha drummers" text="Dollu Kunitha is a vigorous drum dance from Karnataka. Performers carry large barrel drums slung at the waist and dance in formation while drumming." onDiscover={onDiscover}>
          {[[5.2, 0.9], [5.2, -0.9], [6.6, 0.9], [6.6, -0.9]].map(([x, z], i) => (
            <group key={i} position={[x, 0, z]}><Person role="drummer" active={active} phase={i * 0.7} colors={performerColors[i % 2]} /></group>
          ))}
        </Clickable>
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
      <mesh position={[0, 1.55, 1.11]}><boxGeometry args={[1.0, 2.0, 0.08]} /><meshStandardMaterial color="#4a2e1c" roughness={0.75} emissive="#ff9a40" emissiveIntensity={night ? 0.15 : 0} /></mesh>
      <mesh position={[0, 2.63, 1.12]}><boxGeometry args={[1.25, 0.14, 0.12]} /><meshStandardMaterial color="#5b3a22" roughness={0.8} /></mesh>
      {[-1.7, 1.7].map((x) => (
        <group key={x} position={[x, 1.9, 1.11]}>
          <mesh><boxGeometry args={[0.8, 0.75, 0.06]} /><meshStandardMaterial color="#20150f" emissive="#ffa24a" emissiveIntensity={night ? 1.4 : 0} /></mesh>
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
      {night && <pointLight position={[0, 2.4, 2.2]} color="#ffa04a" intensity={6} distance={7} decay={2} />}
      {night && (
        <mesh position={[0, 2.55, 2.3]}><sphereGeometry args={[0.08, 10, 8]} /><meshBasicMaterial color={new THREE.Color(5, 2.6, 0.9)} toneMapped={false} /></mesh>
      )}
      <Clickable position={[0, 1.6, 2.2]} title={title} text={text} onDiscover={onDiscover}>
        <mesh visible={false}><boxGeometry args={[5.6, 3.2, 1.2]} /></mesh>
        {children}
      </Clickable>
    </group>
  );
}

/** Yakshagana performer: towering kirita crown, red-and-gold costume, flared skirt. */
function YakshaganaFigure({ position }: { position: [number, number, number] }) {
  const crown = useRef<THREE.Group>(null);
  useFrame(({ clock }) => { if (crown.current) crown.current.rotation.y = Math.sin(clock.elapsedTime * 0.8) * 0.25; });
  return (
    <group position={position} rotation={[0, Math.PI / 2, 0]}>
      <group ref={crown}>
        <Person colors={{ cloth: '#c9a02e', jacket: '#a31b24', turban: '#a31b24', skin: '#c48a5c' }} role="idle" />
        <mesh position={[0, 0.65, 0]} castShadow><coneGeometry args={[0.42, 0.55, 18, 1, true]} /><meshStandardMaterial color="#e2b23a" side={THREE.DoubleSide} roughness={0.5} /></mesh>
        <mesh material={goldMaterial()} position={[-0.05, 1.95, 0]} rotation={[0, 0, Math.PI / 2]}><torusGeometry args={[0.28, 0.05, 8, 24, Math.PI * 1.4]} /></mesh>
        <mesh material={goldMaterial()} position={[-0.06, 1.95, 0]} rotation={[0, Math.PI / 2, 0]}><circleGeometry args={[0.26, 24]} /></mesh>
      </group>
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
          <group key={x} position={[x, -0.65, 0.3]} rotation={[0, 0, Math.PI / 2]}>
            <mesh castShadow><cylinderGeometry args={[0.24 - i * 0.03, 0.24 - i * 0.03, 0.55, 20]} /><meshStandardMaterial color={['#7a2a1d', '#5d3a20', '#8e5a2a'][i]} roughness={0.6} /></mesh>
            {[-1, 1].map((s) => <mesh key={s} position={[0, s * 0.28, 0]}><cylinderGeometry args={[0.23 - i * 0.03, 0.23 - i * 0.03, 0.012, 20]} /><meshStandardMaterial color="#e3d2ad" /></mesh>)}
          </group>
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
      <group position={[-9, 0, 6]}>
        <mesh position={[0, 0.45, 0]} castShadow receiveShadow><cylinderGeometry args={[0.9, 0.95, 0.9, 24, 1, true]} /><meshStandardMaterial map={tex.stone.map} side={THREE.DoubleSide} color="#bbb09a" /></mesh>
        <mesh position={[0, 0.3, 0]}><circleGeometry args={[0.85, 24]} /><meshStandardMaterial color="#0d1418" roughness={0.1} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} position={[s * 0.85, 1.3, 0]}><boxGeometry args={[0.12, 1.4, 0.12]} /><meshStandardMaterial color="#5a3a24" /></mesh>)}
        <mesh position={[0, 2, 0]}><boxGeometry args={[1.9, 0.12, 0.12]} /><meshStandardMaterial color="#5a3a24" /></mesh>
      </group>
      {[[-14, -8], [-4, -10], [5, -11], [14, -7], [-16, 4], [16, 3]].map(([x, z], i) => <Palm key={i} position={[x, 0, z]} seed={i + 61} height={7.5 + (i % 3)} />)}
      {[[-11, -11], [11, -12], [0, -15]].map(([x, z], i) => <Tree key={i} position={[x, 0, z]} seed={i + 21} scale={1.4} />)}
      {[[-4.5, 4.5], [5, 4.8], [-12.5, 1], [12.5, 0.5]].map(([x, z], i) => <Tree key={`s${i}`} position={[x, -0.6, z]} seed={i + 81} scale={0.42} />)}
      {night && <pointLight position={[0, 2.5, 5]} color="#ffb060" intensity={10} distance={12} decay={2} />}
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
      <BulbString night={night} a={new THREE.Vector3(-1.6, 2.5, 1.55)} b={new THREE.Vector3(1.6, 2.5, 1.55)} sag={0.18} spacing={0.22} colors={['#ffd38a', '#ff8a5a', '#9fe3c8']} />
      {night && index % 2 === 0 && <pointLight position={[0, 2.2, 1.4]} color="#ffbe7a" intensity={7} distance={6} decay={2} />}
      <Clickable position={[0, 1.3, 0.9]} title={stallInfo[index].title} text={stallInfo[index].text} onDiscover={onDiscover}>
        <mesh visible={false}><boxGeometry args={[2.8, 2.4, 1.0]} /></mesh>
      </Clickable>
    </group>
  );
}

/** Giant wheel with gondolas that stay level and bulb-lit spokes. */
function GiantWheel({ night, onDiscover }: { night: boolean; onDiscover: (d: Discovery) => void }) {
  const wheel = useRef<THREE.Group>(null);
  const cars = useRef<(THREE.Group | null)[]>([]);
  const n = 12;
  useFrame((_, delta) => {
    if (!wheel.current) return;
    wheel.current.rotation.z += delta * 0.12;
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
  const bulbItems = useMemo(() => spokeBulbs.map((p, i) => ({ p, c: new THREE.Color(['#ffd38a', '#ff6a6a', '#7ad8ff', '#b88aff'][Math.floor(i / 15) % 4]).multiplyScalar(night ? 6 : 0.5) })), [spokeBulbs, night]);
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
                <mesh position={[0, -0.55, 0]} castShadow><boxGeometry args={[0.8, 0.6, 0.75]} /><meshStandardMaterial color={['#c0262f', '#e8a825', '#1f6f5b', '#2d6a8a'][i % 4]} roughness={0.5} metalness={0.3} /></mesh>
                <mesh material={steel} position={[0, -0.12, 0]}><cylinderGeometry args={[0.02, 0.02, 0.4, 4]} /></mesh>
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
      <Clickable position={[0, 6.6, 0]} title="Festival giant wheel" text="The Dasara Exhibition grounds run for around three months, with rides, a giant wheel, food courts and state government pavilions alongside the craft stalls." onDiscover={onDiscover}>
        <mesh visible={false}><cylinderGeometry args={[6, 6, 1.2, 16]} /></mesh>
      </Clickable>
    </group>
  );
}

export function Exhibition({ onDiscover, night }: { onDiscover: (d: Discovery) => void; night: boolean }) {
  const tex = getSceneTextures();
  const ground = useMemo(() => { const m = tex.earth.map.clone(); m.repeat.set(8, 6); m.needsUpdate = true; const b = tex.earth.bump.clone(); b.repeat.set(8, 6); b.needsUpdate = true; return { m, b }; }, [tex]);
  const crowd = useMemo(() => [{ x0: -10, x1: -5, z: 4.5, rows: 1, facing: 1 }, { x0: 2, x1: 8, z: 5.2, rows: 1, facing: 1 }, { x0: -3, x1: 1, z: 7.5, rows: 2, facing: 1 }], []);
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
      {[-13, -6, 6].map((x, i) => <BulbString key={x} night={night} a={new THREE.Vector3(x, 3.45, 6)} b={new THREE.Vector3([-6, 6, 13][i], 3.45, 6)} sag={0.6} colors={['#ffd38a', '#ff8a5a', '#9fe3c8', '#ffd38a']} />)}
      {[[-17, -6], [17, -5], [-15, -14], [15, -15]].map(([x, z], i) => <Tree key={i} position={[x, 0, z]} seed={i + 51} scale={1.5} />)}
      {[[-19, 4], [19, 3]].map(([x, z], i) => <Palm key={i} position={[x, 0, z]} seed={i + 71} height={8} />)}
    </group>
  );
}

/* ───────────────────────── Torchlight parade ───────────────────────── */

function Fireworks({ active, replayKey }: { active: boolean; replayKey: number }) {
  const tex = getSceneTextures();
  const points = useRef<THREE.Points>(null);
  const elapsed = useRef(0);
  useEffect(() => { elapsed.current = 0; }, [replayKey]);
  const bursts = 5;
  const per = 220;
  const count = bursts * per;
  const { positions, colors, base, dirs } = useMemo(() => {
    const r = seeded(99);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);
    const dirs = new Float32Array(count * 3);
    const palette = [[1, 0.72, 0.3], [1, 0.32, 0.22], [0.45, 0.9, 0.75], [0.85, 0.55, 1], [1, 0.95, 0.8]];
    for (let i = 0; i < count; i++) {
      const b = Math.floor(i / per);
      const c = palette[(b + (i % 7 === 0 ? 2 : 0)) % palette.length];
      base.set(c, i * 3);
      // Uniform directions on a sphere, with small speed jitter for a natural shell.
      const u = r() * 2 - 1;
      const th = r() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u) * (0.9 + r() * 0.2);
      dirs.set([Math.cos(th) * s, u * (0.9 + r() * 0.2), Math.sin(th) * s], i * 3);
    }
    return { positions, colors, base, dirs };
  }, [count]);
  useFrame((_, delta) => {
    if (!points.current) return;
    if (active) elapsed.current += delta;
    const time = elapsed.current;
    for (let i = 0; i < count; i++) {
      const b = Math.floor(i / per);
      const period = 3.4;
      const local = (time + b * 0.73) % period;
      const center = [(b - 2) * 6.5 + Math.sin(b * 3.1) * 2, 11 + (b % 3) * 2.2, -9 - (b % 2) * 5];
      let x = 0, y = -50, z = 0, k = 0;
      if (active && local < 0.7) {
        // Rising shell: only one spark per burst shows, as a bright trail head.
        if (i % per === 0) { const t = local / 0.7; x = center[0]; y = THREE.MathUtils.lerp(0.5, center[1], 1 - (1 - t) * (1 - t)); z = center[2]; k = 1.2; }
      } else if (active && local < 2.9) {
        const t = local - 0.7;
        const speed = 5.2 * (1 - Math.exp(-t * 2.6)) / 2.6 * 2.6;
        x = center[0] + dirs[i * 3] * speed;
        y = center[1] + dirs[i * 3 + 1] * speed - 1.6 * t * t;
        z = center[2] + dirs[i * 3 + 2] * speed;
        k = Math.max(0, 1 - t / 2.2) * (0.75 + 0.25 * Math.sin(i * 12.9 + time * 30));
        k *= 2.4;
      }
      positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = z;
      colors[i * 3] = base[i * 3] * k; colors[i * 3 + 1] = base[i * 3 + 1] * k; colors[i * 3 + 2] = base[i * 3 + 2] * k;
    }
    const geo = points.current.geometry;
    (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  });
  return (
    <points ref={points} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.65} map={tex.glow} vertexColors transparent blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation toneMapped={false} />
    </points>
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
    lights.current.forEach((l, i) => { if (l) l.intensity = (active ? 9 : 4) * (0.85 + Math.sin(clock.elapsedTime * 13 + i * 2.1) * 0.1 + Math.sin(clock.elapsedTime * 23 + i) * 0.05); });
  });
  const ground = useMemo(() => { const m = tex.darkEarth.map.clone(); m.repeat.set(10, 10); m.needsUpdate = true; const b = tex.darkEarth.bump.clone(); b.repeat.set(10, 10); b.needsUpdate = true; return { m, b }; }, [tex]);
  const n = 20;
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
              {i % 4 === 0 && <pointLight ref={(el) => { lights.current[i / 4] = el; }} position={[0.6, 2.4, 0]} color="#ff9a3c" intensity={6} distance={9} decay={2} />}
            </group>
          );
        })}
      </group>
      <Fireworks active={active} replayKey={replayKey} />
      <Clickable position={[0, 0, 0]} title="Torchlight Parade" text="The Panjina Kavayatthu (torchlight parade) at Bannimantap grounds closes Dasara on Vijayadashami night, with mounted police, motorcycle stunts, torch formations and fireworks." onDiscover={onDiscover}>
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
