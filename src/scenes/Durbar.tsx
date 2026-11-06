import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { game } from '../systems/GameState';
import { sound } from '../systems/AudioSystem';
import { getSceneTextures } from '../systems/TextureSystem';
import { goldMaterial } from './Figures';
import { archOutline, seeded } from './geometry';
import { Clickable, Interactable, WallSwitch } from './Interaction';
import { AimedSpot, useInstances, type Discovery } from './shared';

/**
 * A walk-in interpretation of a palace durbar hall: gilded peacock-blue columns, an inlaid floor,
 * stained-glass skylights and chandeliers, each lit from a real switch on the wall by the door.
 */
function inlaidFloor() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = '#d9cdb8';
  x.fillRect(0, 0, 512, 512);
  const r = seeded(4);
  for (let i = 0; i < 900; i++) {
    x.fillStyle = `rgba(${90 + r() * 60},${80 + r() * 50},${70 + r() * 40},${r() * 0.05})`;
    x.fillRect(r() * 512, r() * 512, r() * 40, r() * 4);
  }
  x.translate(256, 256);
  x.strokeStyle = '#7a3a2a';
  x.lineWidth = 8;
  x.strokeRect(-246, -246, 492, 492);
  ['#2a5866', '#a98a4c', '#6e3a30', '#3f5c4c'].forEach((col, ring) => {
    x.fillStyle = col;
    const n = 8 + ring * 4;
    for (let i = 0; i < n; i++) {
      x.save();
      x.rotate((i / n) * Math.PI * 2);
      x.beginPath();
      x.ellipse(0, -(50 + ring * 44), 15 + ring * 2, 34 + ring * 3, 0, 0, Math.PI * 2);
      x.fill();
      x.restore();
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function stainedGlass() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = '#10201f';
  x.fillRect(0, 0, 512, 512);
  x.translate(256, 256);
  const cols = ['#d9a01f', '#1f7f8f', '#b42a3a', '#3f8f4f', '#e8d48a', '#2a4aa0'];
  [230, 180, 130, 84, 44].forEach((rad, ring) => {
    const n = 24 - ring * 3;
    for (let i = 0; i < n; i++) {
      x.save();
      x.rotate((i / n) * Math.PI * 2);
      x.fillStyle = cols[(i + ring) % cols.length];
      x.beginPath();
      x.moveTo(0, 0);
      x.lineTo(-rad * 0.17, -rad * 0.8);
      x.quadraticCurveTo(0, -rad * 1.1, rad * 0.17, -rad * 0.8);
      x.closePath();
      x.fill();
      x.strokeStyle = '#120d0a';
      x.lineWidth = 3.5;
      x.stroke();
      x.restore();
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Chandelier({ position, on }: { position: [number, number, number]; on: boolean }) {
  const bulbs = useRef<THREE.InstancedMesh>(null);
  const items = useMemo(() => {
    const out: { p: THREE.Vector3; c: THREE.Color }[] = [];
    [[1.15, 16, 0], [0.76, 10, 0.42], [0.36, 6, 0.86]].forEach(([r, n, y]) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        out.push({ p: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), c: new THREE.Color(5.2, 3.6, 1.9) });
      }
    });
    return out;
  }, []);
  useInstances(bulbs, items);
  return (
    <group position={position}>
      <mesh position={[0, 1.55, 0]}><cylinderGeometry args={[0.018, 0.018, 1.5, 6]} /><meshStandardMaterial color="#8a6a2a" metalness={1} roughness={0.35} /></mesh>
      {[1.15, 0.76, 0.36].map((r, i) => <mesh key={r} material={goldMaterial()} position={[0, [0, 0.42, 0.86][i], 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[r, 0.03, 8, 40]} /></mesh>)}
      <instancedMesh ref={bulbs} args={[undefined, undefined, items.length]} visible={on} frustumCulled={false}>
        <sphereGeometry args={[0.055, 8, 6]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <mesh visible={!on} position={[0, 0.3, 0]}><sphereGeometry args={[0.05, 6, 5]} /><meshStandardMaterial color="#c9bfa8" /></mesh>
      {/* Stays mounted so that switching never forces a shader recompile. */}
      <pointLight position={[0, -0.3, 0]} color="#ffcf92" intensity={on ? 62 : 0} distance={19} decay={1.7} />
    </group>
  );
}

function Column({ position, height }: { position: [number, number, number]; height: number }) {
  const shaft = useMemo(() => new THREE.LatheGeometry([[0.0001, 0], [0.6, 0], [0.6, 0.3], [0.46, 0.52], [0.36, 0.72], [0.3, height - 1.1], [0.42, height - 0.8], [0.56, height - 0.42], [0.72, height - 0.22], [0.72, height], [0.0001, height]].map(([a, b]) => new THREE.Vector2(a, b)), 24), [height]);
  return (
    <group position={position}>
      <mesh geometry={shaft} castShadow receiveShadow><meshStandardMaterial color="#1b6a7c" metalness={0.5} roughness={0.28} /></mesh>
      {[0.6, height - 1.14, height - 0.8].map((y) => <mesh key={y} material={goldMaterial()} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.37, 0.045, 8, 24]} /></mesh>)}
    </group>
  );
}

function Throne({ onDiscover }: { onDiscover: (d: Discovery) => void }) {
  const gold = goldMaterial();
  const crimson = useMemo(() => new THREE.MeshStandardMaterial({ color: '#7a1020', roughness: 0.7 }), []);
  return (
    <group position={[0, 0, -17.5]}>
      {[0, 1].map((i) => <mesh key={i} position={[0, 0.125 + i * 0.25, 0]} castShadow receiveShadow><boxGeometry args={[8 - i * 2, 0.25, 5 - i * 1.4]} /><meshStandardMaterial color={i ? '#7a1020' : '#b3a68e'} roughness={0.7} /></mesh>)}
      <Interactable label="Sit upon the throne" hit={[1.6, 2.6, 1.4]} hitAt={[0, 1.8, 0]} range={3.8} onUse={() => {
        game.set({ ride: 'throne' });
        sound.whoosh();
        game.toast('From here a ruler looked out over the whole court. Press E to rise.', 4500);
      }}>
        <mesh material={gold} position={[0, 0.72, 0]} castShadow><boxGeometry args={[1.5, 0.45, 1.1]} /></mesh>
        <mesh material={crimson} position={[0, 1.0, 0.04]}><boxGeometry args={[1.25, 0.14, 0.9]} /></mesh>
        <mesh material={gold} position={[0, 1.9, -0.5]} castShadow><boxGeometry args={[1.45, 1.9, 0.14]} /></mesh>
        <mesh material={crimson} position={[0, 1.72, -0.42]}><boxGeometry args={[1.05, 1.25, 0.03]} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} material={gold} position={[s * 0.72, 1.3, 0.05]} castShadow><boxGeometry args={[0.14, 0.75, 0.95]} /></mesh>)}
        {[-1, 1].map((s) => <mesh key={s} material={gold} position={[s * 0.72, 3.15, -0.5]}><sphereGeometry args={[0.14, 14, 10]} /></mesh>)}
        <mesh material={gold} position={[0, 3.25, -0.5]} rotation={[0, 0, 0]}><coneGeometry args={[0.4, 0.75, 16]} /></mesh>
        {/* The royal parasol */}
        <mesh material={gold} position={[0, 3.7, 0]}><cylinderGeometry args={[0.03, 0.03, 2, 8]} /></mesh>
        <mesh position={[0, 4.7, 0]} castShadow><coneGeometry args={[1.55, 0.72, 24, 1, true]} /><meshStandardMaterial color="#c98e24" metalness={0.75} roughness={0.35} side={THREE.DoubleSide} /></mesh>
      </Interactable>
      <object3D ref={(o) => { if (o) { game.anchors.throne = o; } }} position={[0, 2.05, 0.05]} />
      <Clickable title="the royal throne" text="During Dasara a jewelled golden throne, the Ratna Simhasana, is assembled in the palace and used by the Wadiyar royal family for the private durbar. This model is an imagined interpretation, not a copy." onDiscover={onDiscover} hit={[2.6, 3.8, 2]} hitAt={[0, 2.2, 0]} range={9} />
    </group>
  );
}

export function DurbarHall({ onDiscover, night }: { onDiscover: (d: Discovery) => void; night: boolean }) {
  const tex = getSceneTextures();
  const floor = useMemo(() => { const t = inlaidFloor(); t.repeat.set(6, 12); return t; }, []);
  const glass = useMemo(() => stainedGlass(), []);
  // A tall cusped window, with UVs mapped so the glass pattern fills the arch.
  const windowShape = useMemo(() => {
    const pts = archOutline(0, -2.1, 2, 3.1, 5, 40);
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts));
    const pos = g.attributes.position as THREE.BufferAttribute;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 2.2 + 0.5, (pos.getY(i) + 2.1) / 4.6);
    return g;
  }, []);
  const [front, setFront] = useState(true);
  const [rear, setRear] = useState(true);
  const [sky, setSky] = useState(true);
  const [spot, setSpot] = useState(false);
  useEffect(() => () => { floor.dispose(); glass.dispose(); }, [floor, glass]);
  const W = 21;
  const L = 42;
  const H = 8.6;
  const zs = Array.from({ length: 8 }, (_, i) => -17.5 + i * 5);
  const wall = (position: [number, number, number], size: [number, number, number]) => (
    <mesh position={position} receiveShadow castShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial map={tex.plaster.map} color="#e2c89a" roughness={0.75} />
    </mesh>
  );
  const skylightGlow = sky ? (night ? 0.7 : 1.9) : 0.03;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} receiveShadow>
        <planeGeometry args={[W, L]} />
        <meshStandardMaterial map={floor} roughness={0.2} metalness={0.05} />
      </mesh>
      {wall([-W / 2 - 0.2, H / 2, 0], [0.4, H, L])}
      {wall([W / 2 + 0.2, H / 2, 0], [0.4, H, L])}
      {wall([0, H / 2, -L / 2 - 0.2], [W + 0.8, H, 0.4])}
      {wall([0, H / 2, L / 2 + 0.2], [W + 0.8, H, 0.4])}
      <mesh position={[0, H + 0.2, 0]} castShadow><boxGeometry args={[W + 0.8, 0.4, L + 0.8]} /><meshStandardMaterial color="#c9a56a" roughness={0.6} /></mesh>
      {/* Coffered ceiling beams */}
      {zs.map((z) => <mesh key={z} material={goldMaterial()} position={[0, H - 0.14, z]}><boxGeometry args={[W, 0.26, 0.26]} /></mesh>)}
      {[-1, 1].map((s) => <mesh key={s} material={goldMaterial()} position={[s * 6.4, H - 0.14, 0]}><boxGeometry args={[0.3, 0.28, L]} /></mesh>)}
      {/* Painted dado and gilded picture rail along the walls */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * (W / 2 - 0.01), 0.75, 0]} rotation={[0, -s * Math.PI / 2, 0]}><planeGeometry args={[L, 1.5]} /><meshStandardMaterial color="#6e1f28" roughness={0.6} /></mesh>
          <mesh material={goldMaterial()} position={[s * (W / 2 - 0.03), 1.55, 0]}><boxGeometry args={[0.06, 0.1, L]} /></mesh>
          <mesh material={goldMaterial()} position={[s * (W / 2 - 0.03), 6.8, 0]}><boxGeometry args={[0.06, 0.14, L]} /></mesh>
          {zs.map((z) => <Column key={z} position={[s * 6.4, 0, z]} height={H - 0.28} />)}
          {/* Tall glowing arched windows */}
          {zs.map((z) => (
            <mesh key={`w${z}`} position={[s * (W / 2 - 0.02), 4.2, z]} rotation={[0, -s * Math.PI / 2, 0]}>
              <primitive object={windowShape} attach="geometry" />
              <meshStandardMaterial map={glass} emissiveMap={glass} emissive="#ffffff" emissiveIntensity={night ? 0.2 : 1.1} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Stained-glass skylights */}
      {[-14, -5, 5, 14].map((z) => (
        <group key={z} position={[0, H - 0.03, z]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}><circleGeometry args={[3.1, 48]} /><meshStandardMaterial map={glass} emissiveMap={glass} emissive="#ffffff" emissiveIntensity={skylightGlow} side={THREE.DoubleSide} /></mesh>
          <mesh material={goldMaterial()} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}><torusGeometry args={[3.15, 0.09, 8, 48]} /></mesh>
          <pointLight position={[0, -1, 0]} color="#ffd9a8" intensity={sky ? (night ? 12 : 36) : 0} distance={15} decay={1.7} />
        </group>
      ))}
      {/* Rows of chandeliers, each on its own wall switch */}
      {[-10, 0].map((z) => <Chandelier key={z} position={[0, H - 3, z]} on={rear} />)}
      {[10].map((z) => <Chandelier key={z} position={[0, H - 3, z]} on={front} />)}
      <Throne onDiscover={onDiscover} />
      <AimedSpot position={[0, H - 0.5, -12]} target={[0, 1.4, -17.5]} angle={0.42} penumbra={0.6} intensity={spot ? 260 : 0} distance={17} color="#fff0cc" />
      {/* Switches by the door */}
      <mesh position={[-7.5, 1.45, 20.95]} rotation={[0, 0, 0]} receiveShadow><boxGeometry args={[2.9, 0.7, 0.02]} /><meshStandardMaterial color="#3e2a1e" roughness={0.6} /></mesh>
      <WallSwitch position={[-8.55, 1.45, 20.9]} rotation={[0, Math.PI, 0]} on={front} label={front ? 'Switch off the front chandelier' : 'Switch on the front chandelier'} onToggle={() => setFront((v) => !v)} />
      <WallSwitch position={[-7.85, 1.45, 20.9]} rotation={[0, Math.PI, 0]} on={rear} label={rear ? 'Switch off the throne-end chandeliers' : 'Switch on the throne-end chandeliers'} onToggle={() => setRear((v) => !v)} />
      <WallSwitch position={[-7.15, 1.45, 20.9]} rotation={[0, Math.PI, 0]} on={sky} label={sky ? 'Close the skylight shutters' : 'Open the skylight shutters'} onToggle={() => setSky((v) => !v)} />
      <WallSwitch position={[-6.45, 1.45, 20.9]} rotation={[0, Math.PI, 0]} on={spot} label={spot ? 'Switch off the throne spotlight' : 'Switch on the throne spotlight'} onToggle={() => setSpot((v) => !v)} />
      {/* The way out */}
      <mesh position={[0, 2.4, 20.97]}><boxGeometry args={[3.4, 4.8, 0.05]} /><meshStandardMaterial color="#4a2e1c" roughness={0.55} /></mesh>
      <mesh material={goldMaterial()} position={[0, 4.9, 20.92]}><boxGeometry args={[3.8, 0.18, 0.1]} /></mesh>
      <Interactable label="Leave through the doors to the forecourt" hit={[3.4, 4.6, 0.8]} hitAt={[0, 2.3, 20.6]} range={5} onUse={() => {
        sound.whoosh();
        game.actions.travel('palace');
      }} />
      <Clickable position={[-6.4, 3.5, 0]} title="the durbar hall" text="The palace's public durbar hall and its private Ambavilasa hall are famed for gilded columns, carved ceilings, inlaid floors and stained glass. This hall is an imagined interpretation of that style rather than a measured reconstruction." onDiscover={onDiscover} hit={[1.2, 7, 1.2]} range={9} />
    </group>
  );
}
