import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { game } from '../systems/GameState';
import { sound } from '../systems/AudioSystem';
import { getSceneTextures } from '../systems/TextureSystem';
import { Portal, City } from './Backdrop';
import { Person, goldMaterial } from './Figures';
import { seeded, taperedTube, worldBox } from './geometry';
import { Clickable, Interactable } from './Interaction';
import { Palm, Tree } from './Nature';
import { AimedSpot, useInstances, type Discovery } from './shared';

/**
 * Chamundi Hill, looking down on the city at dusk. Here the festival's legend is lived rather than read:
 * Navaratri means nine nights, so nine lamps wait to be lit. Each tells part of the story, and when
 * all nine burn the sky answers with a vast mandala of light and the rising of sky lanterns.
 */
const nights = [
  'The first night. Mahishasura, a buffalo demon, wins a boon: no man or god can slay him.',
  'The second night. Protected by his boon, he overruns the three worlds, and the land suffers.',
  'The third night. The defeated gods gather and pool their power, and their light takes form.',
  'The fourth night. From that light rises the goddess Durga, armed by every god. Here she is Chamundeshwari.',
  'The fifth night. She rides out on her lion, and the demon\'s armies come to meet her.',
  'The sixth night. His generals fall one by one, but the battle goes on without rest.',
  'The seventh night. He changes shape again and again: buffalo, lion, man, elephant.',
  'The eighth night. The hills shake, and still she does not tire.',
  'The ninth night. She strikes him down on this very hill. The tenth dawn is Vijayadashami, the day of victory, and the city that bears his name still celebrates it.',
];

function Gopura({ position }: { position: [number, number, number] }) {
  const tex = getSceneTextures();
  const tiers = useMemo(() => Array.from({ length: 7 }, (_, i) => ({ w: 12 - i * 1.45, h: 2.5 - i * 0.14, d: 7.5 - i * 0.85 })), []);
  let y = 5.4;
  return (
    <group position={position}>
      <mesh position={[0, 2.7, 0]} castShadow receiveShadow><boxGeometry args={[13, 5.4, 9]} /><meshStandardMaterial map={tex.stone.map} color="#a59a85" roughness={0.92} /></mesh>
      <mesh position={[0, 2.1, 4.52]}><planeGeometry args={[2.6, 4.2]} /><meshStandardMaterial color="#160f0a" emissive="#ff9a44" emissiveIntensity={0.6} /></mesh>
      {tiers.map((t, i) => {
        const at = y + t.h / 2;
        y += t.h;
        return (
          <group key={i} position={[0, at, 0]}>
            <mesh castShadow receiveShadow><boxGeometry args={[t.w, t.h, t.d]} /><meshStandardMaterial color={i % 2 ? '#d7c8a8' : '#c9b48c'} roughness={0.85} /></mesh>
            <mesh position={[0, t.h / 2 + 0.05, 0]} castShadow><boxGeometry args={[t.w + 0.5, 0.14, t.d + 0.5]} /><meshStandardMaterial color="#8f7f68" roughness={0.9} /></mesh>
            {Array.from({ length: Math.max(3, 9 - i) }, (_, k, ) => {
              const n = Math.max(3, 9 - i);
              return (
                <group key={k} position={[-t.w / 2 + ((k + 0.5) * t.w) / n, -0.2, t.d / 2 + 0.05]}>
                  <mesh castShadow><boxGeometry args={[0.46, t.h * 0.56, 0.2]} /><meshStandardMaterial color={['#a9765a', '#7d8b78', '#b89a62', '#8f7486'][(k + i) % 4]} roughness={0.75} /></mesh>
                  <mesh position={[0, t.h * 0.34, 0]}><sphereGeometry args={[0.2, 10, 8]} /><meshStandardMaterial color="#efe0bd" roughness={0.75} /></mesh>
                </group>
              );
            })}
          </group>
        );
      })}
      <group position={[0, y, 0]}>
        <mesh position={[0, 0.5, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><capsuleGeometry args={[0.72, 1.1, 8, 16]} /><meshStandardMaterial color="#c9b48c" roughness={0.85} /></mesh>
        {[-1, 0, 1].map((s) => <mesh key={s} material={goldMaterial()} position={[s * 0.75, 1.55, 0]} castShadow><coneGeometry args={[0.17, 0.75, 14]} /></mesh>)}
      </group>
    </group>
  );
}

function MahishasuraStatue({ position, onDiscover }: { position: [number, number, number]; onDiscover: (d: Discovery) => void }) {
  const snake = useMemo(() => {
    const pts = Array.from({ length: 9 }, (_, i) => new THREE.Vector3(0.55 + Math.sin(i * 0.8) * 0.16, 1.15 + i * 0.1, Math.cos(i * 0.8) * 0.13));
    return taperedTube(new THREE.CatmullRomCurve3(pts), 40, 0.05, 0.018, 8);
  }, []);
  return (
    <group position={position}>
      <mesh position={[0, 1, 0]} castShadow receiveShadow><cylinderGeometry args={[1.9, 2.2, 2, 24]} /><meshStandardMaterial color="#8d8574" roughness={0.9} /></mesh>
      <group position={[0, 2, 0]} scale={3} rotation={[0, -Math.PI / 2 - 0.5, 0]}>
        <Person colors={{ cloth: '#3f6b54', jacket: '#3f6b54', turban: '#30553f', skin: '#7ba387' }} role="idle" />
        <mesh position={[0.2, 1.05, 0.33]} rotation={[0, 0, -0.1]} castShadow><boxGeometry args={[0.05, 0.9, 0.08]} /><meshStandardMaterial color="#3f6b54" roughness={0.7} /></mesh>
        <mesh geometry={snake} castShadow><meshStandardMaterial color="#2e5240" roughness={0.65} /></mesh>
      </group>
      <Clickable title="the Mahishasura statue" text="A towering, brightly painted statue of the demon Mahishasura, holding a sword and a snake, stands on Chamundi Hill. The city's name, Mysuru, is traditionally traced to him: Mahishuru, the town of Mahisha. This figure is an imagined stand-in, not a copy of the statue." onDiscover={onDiscover} hit={[4, 7, 4]} hitAt={[0, 4.5, 0]} range={12} />
    </group>
  );
}

function NandiBull({ position }: { position: [number, number, number] }) {
  const granite = useMemo(() => new THREE.MeshStandardMaterial({ color: '#28282a', roughness: 0.32, metalness: 0.3 }), []);
  return (
    <group position={position}>
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow><boxGeometry args={[4.6, 0.9, 2.8]} /><meshStandardMaterial color="#8d8574" roughness={0.9} /></mesh>
      <group position={[0, 0.9, 0]} scale={1.15}>
        <mesh material={granite} position={[-0.3, 0.72, 0]} scale={[1.45, 0.78, 0.74]} castShadow><sphereGeometry args={[1, 26, 18]} /></mesh>
        <mesh material={granite} position={[0.7, 1.32, 0]} scale={[0.48, 0.5, 0.46]} castShadow><sphereGeometry args={[1, 20, 14]} /></mesh>
        <mesh material={granite} position={[1.32, 1.62, 0]} scale={[0.56, 0.44, 0.34]} castShadow><sphereGeometry args={[1, 20, 14]} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} material={granite} position={[1.28, 2.05, s * 0.22]} rotation={[s * 0.35, 0, -0.1]} castShadow><coneGeometry args={[0.07, 0.42, 10]} /></mesh>)}
        {[-1, 1].map((s) => <mesh key={s} material={granite} position={[0.75, 0.2, s * 0.42]} scale={[0.72, 0.2, 0.24]} castShadow><sphereGeometry args={[1, 14, 10]} /></mesh>)}
        {[-1, 1].map((s) => <mesh key={s} material={granite} position={[-0.9, 0.22, s * 0.56]} scale={[0.72, 0.24, 0.26]} castShadow><sphereGeometry args={[1, 14, 10]} /></mesh>)}
        <mesh material={goldMaterial()} position={[0.92, 1.0, 0]} rotation={[0.1, Math.PI / 2, 0.2]}><torusGeometry args={[0.42, 0.035, 8, 26]} /></mesh>
      </group>
    </group>
  );
}

function NightLamp({ index, position, lit, onLight }: { index: number; position: [number, number, number]; lit: boolean; onLight: () => void }) {
  const tex = getSceneTextures();
  const flame = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (flame.current) flame.current.scale.y = 1 + Math.sin(clock.elapsedTime * 13 + index) * 0.15;
  });
  return (
    <Interactable label={lit ? `The ${['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'][index]} lamp burns` : `Light the ${['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'][index]} lamp`} hit={[1.1, 1.8, 1.1]} hitAt={[0, 0.9, 0]} range={3.8} position={position} onUse={onLight}>
      <mesh position={[0, 0.5, 0]} castShadow><cylinderGeometry args={[0.1, 0.38, 1, 18]} /><meshStandardMaterial color="#8d8574" roughness={0.9} /></mesh>
      <mesh position={[0, 1.02, 0]} castShadow><cylinderGeometry args={[0.34, 0.08, 0.1, 18]} /><meshStandardMaterial color="#b58a3c" metalness={1} roughness={0.3} /></mesh>
      <group ref={flame} position={[0, 1.27, 0]} visible={lit}>
        <sprite scale={[0.5, 0.82, 1]}><spriteMaterial map={tex.glow} color={new THREE.Color(2.4, 1.0, 0.18)} toneMapped={false} transparent blending={THREE.AdditiveBlending} depthWrite={false} /></sprite>
      </group>
    </Interactable>
  );
}

/** A mandala of stars: concentric lotus petals in the sky, blooming outward ring by ring. */
function SkyMandala({ visible }: { visible: boolean }) {
  const ref = useRef<THREE.Points>(null);
  const bloom = useRef(0);
  const tex = getSceneTextures();
  const { positions, colors, radii } = useMemo(() => {
    const pts: number[] = [];
    const cols: number[] = [];
    const rad: number[] = [];
    const push = (x: number, y: number, c: [number, number, number]) => {
      pts.push(x, y, 0);
      cols.push(...c);
      rad.push(Math.hypot(x, y));
    };
    const palette: [number, number, number][] = [[2.8, 1.7, 0.5], [2.6, 0.75, 0.45], [2.8, 2.3, 1.2]];
    for (let ring = 0; ring < 7; ring++) {
      const r = 16 + ring * 15;
      const petals = 8 + ring * 4;
      const c = palette[ring % 3];
      for (let p = 0; p < petals; p++) {
        const base = (p / petals) * Math.PI * 2;
        const width = (Math.PI * 2) / petals / 2;
        for (let t = 0; t <= 1.001; t += 0.05) {
          const lift = 15 * Math.sin(t * Math.PI);
          const left = base - width * (1 - t);
          const right = base + width * (1 - t);
          push(Math.cos(left) * (r + 15 * t + lift * 0), Math.sin(left) * (r + 15 * t), c);
          push(Math.cos(right) * (r + 15 * t), Math.sin(right) * (r + 15 * t), c);
        }
      }
      for (let i = 0; i < 180; i++) {
        const a = (i / 180) * Math.PI * 2;
        push(Math.cos(a) * r, Math.sin(a) * r, [2.2, 2, 1.6]);
      }
    }
    return { positions: new Float32Array(pts), colors: new Float32Array(cols), radii: rad };
  }, []);
  const shown = useMemo(() => new Float32Array(positions.length), [positions]);
  useFrame((_, delta) => {
    const pts = ref.current;
    if (!pts) return;
    if (!visible && bloom.current <= 0) { pts.visible = false; return; }
    pts.visible = true;
    bloom.current = THREE.MathUtils.clamp(bloom.current + delta * (visible ? 16 : -40), 0, 130);
    for (let i = 0; i < radii.length; i++) {
      const on = radii[i] < bloom.current;
      shown[i * 3] = on ? positions[i * 3] : 0;
      shown[i * 3 + 1] = on ? positions[i * 3 + 1] : 0;
      shown[i * 3 + 2] = on ? 0 : -9999;
    }
    (pts.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    pts.rotation.z += delta * 0.03;
  });
  return (
    <points ref={ref} position={[0, 130, -210]} frustumCulled={false} visible={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[shown, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={1.3} map={tex.glow} vertexColors transparent blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation toneMapped={false} fog={false} />
    </points>
  );
}

/** Paper sky lanterns that rise from the lit lamps and drift out over the city. */
function SkyLanterns({ count, origin }: { count: number; origin: [number, number, number][] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const n = 90;
  const data = useMemo(() => {
    const r = seeded(3);
    return Array.from({ length: n }, () => ({ start: r() * 34, sx: (r() - 0.5) * 26, sz: (r() - 0.5) * 26, sway: r() * 6, drift: 0.5 + r() * 0.7, speed: 1 + r() * 0.9 }));
  }, []);
  const started = useRef(-1);
  const m = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh || count < 9) return;
    if (started.current < 0) started.current = clock.elapsedTime;
    const age = clock.elapsedTime - started.current;
    data.forEach((d, i) => {
      const t = age - d.start;
      if (t < 0) m.scale.setScalar(0.0001);
      else m.scale.setScalar(1);
      const lt = Math.max(0, t);
      const o = origin[i % origin.length];
      m.position.set(o[0] + Math.sin(lt * 0.5 + d.sway) * 1.6 + d.sx * Math.min(1, lt / 40), o[1] + 1.4 + lt * d.speed, o[2] + d.sz * Math.min(1, lt / 40) - lt * d.drift);
      m.updateMatrix();
      mesh.setMatrixAt(i, m.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, n]} frustumCulled={false} visible={count >= 9}>
      <cylinderGeometry args={[0.32, 0.22, 0.56, 10]} />
      <meshBasicMaterial color={new THREE.Color(3.2, 1.7, 0.6)} toneMapped={false} fog={false} />
    </instancedMesh>
  );
}

function Terrain({ night }: { night: boolean }) {
  const tex = getSceneTextures();
  const plaza = useMemo(() => {
    const m = tex.paving.map.clone(); m.repeat.set(14, 14); m.needsUpdate = true;
    const b = tex.paving.bump.clone(); b.repeat.set(14, 14); b.needsUpdate = true;
    return { m, b };
  }, [tex]);
  const hillside = useMemo(() => {
    const m = tex.grass.map.clone(); m.repeat.set(40, 6); m.needsUpdate = true;
    const profile = [[42, 0], [52, -1.4], [70, -14], [110, -38], [165, -60], [220, -72]].map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(profile, 64);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      if (pos.getY(i) < -1) pos.setY(i, pos.getY(i) + Math.sin(x * 0.11) * Math.cos(z * 0.09) * 3);
    }
    g.computeVertexNormals();
    return { m, g };
  }, [tex]);
  const scrub = useRef<THREE.InstancedMesh>(null);
  const scrubItems = useMemo(() => {
    const r = seeded(13);
    return Array.from({ length: 150 }, () => {
      const a = r() * Math.PI * 2;
      const d = 55 + r() * 120;
      const y = d < 70 ? -2 - (d - 52) * 0.7 : d < 110 ? -14 - (d - 70) * 0.6 : -38 - (d - 110) * 0.4;
      const k = 1.5 + r() * 2.4;
      return { p: new THREE.Vector3(Math.cos(a) * d, y + k * 0.6, Math.sin(a) * d), s: new THREE.Vector3(k, k * 0.8, k), c: new THREE.Color().setHSL(0.27, 0.32, 0.17 + r() * 0.08) };
    });
  }, []);
  useInstances(scrub, scrubItems);
  const rail = useMemo(() => worldBox(1, 1, 1, 1), []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <circleGeometry args={[52, 64]} />
        <meshStandardMaterial map={plaza.m} bumpMap={plaza.b} bumpScale={1.2} color="#c9c0ae" roughness={0.85} />
      </mesh>
      <mesh geometry={hillside.g} receiveShadow><meshStandardMaterial map={hillside.m} color="#a6a98a" roughness={1} side={THREE.DoubleSide} /></mesh>
      <instancedMesh ref={scrub} args={[undefined, undefined, scrubItems.length]}>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={1} />
      </instancedMesh>
      {/* The low parapet where you can lean out over the view */}
      {[[0, 34.6, 68.6, 0.5], [0, -30.6, 68.6, 0.5], [-34.4, 2, 0.5, 65.6], [34.4, 2, 0.5, 65.6]].map(([x, z, w, d], i) => (
        <mesh key={i} geometry={rail} position={[x, 0.5, z]} scale={[w, 1, d]} castShadow receiveShadow><meshStandardMaterial color="#9a917f" roughness={0.9} /></mesh>
      ))}
      {/* City and lake far below */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -74, 0]}><circleGeometry args={[1200, 48]} /><meshStandardMaterial color={night ? '#1a2013' : '#50603c'} roughness={1} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[110, -73.6, -320]}><circleGeometry args={[46, 32]} /><meshStandardMaterial color="#27455a" metalness={0.5} roughness={0.15} /></mesh>
      <City night={night} inner={220} outer={560} y={-74} count={600} />
      {/* The illuminated palace, a tiny jewel far away below */}
      <group position={[-40, -74, -330]}>
        <mesh position={[0, 5, 0]}><boxGeometry args={[34, 10, 16]} /><meshStandardMaterial color="#c9b48c" emissive="#ffb35c" emissiveIntensity={night ? 2.4 : 0.1} /></mesh>
        <mesh position={[0, 16, 0]}><coneGeometry args={[4, 14, 10]} /><meshStandardMaterial color="#d9a640" emissive="#ffb35c" emissiveIntensity={night ? 3.4 : 0.1} /></mesh>
      </group>
    </group>
  );
}

export function ChamundiHill({ onDiscover, night }: { onDiscover: (d: Discovery) => void; night: boolean }) {
  const lamps = useMemo<[number, number, number][]>(() => Array.from({ length: 9 }, (_, i) => {
    const a = -Math.PI * 0.82 + (i / 8) * Math.PI * 0.64 * 1;
    return [Math.cos(a) * 12, 0, 6 + Math.sin(a) * 12];
  }), []);
  const [lit, setLit] = useState<boolean[]>(() => Array(9).fill(false));
  const count = lit.filter(Boolean).length;
  useEffect(() => () => game.set({ legend: false }), []);
  const light = (i: number) => {
    if (lit[i]) return;
    if (!game.get().held) {
      game.toast('The lamp needs a flame. Take a brass oil lamp from the temple doorway first.', 3400);
      return;
    }
    const n = lit.filter(Boolean).length;
    const next = [...lit];
    next[i] = true;
    setLit(next);
    sound.ignite(lamps[i]);
    sound.chime(n, lamps[i]);
    game.toast(nights[n], n === 8 ? 12000 : 8000);
    if (n === 8) {
      game.set({ legend: true });
      window.setTimeout(() => {
        sound.bell([0, 8, -14]);
        game.actions.discover({ title: 'The Nine Nights', text: 'You have lit all nine lamps of Navaratri. Dasara, the tenth day, celebrates the triumph of good over evil. Look up: the sky above the city blooms in answer, and lanterns rise over Mysuru.' });
      }, 1200);
    }
  };
  return (
    <group>
      <Terrain night={night} />
      <Gopura position={[0, 0, -19]} />
      {/* A brass lamp burning in the temple doorway: carry its flame to the nine lamps */}
      <Interactable label="Take a brass oil lamp from the doorway" hit={[2.8, 3.4, 1.6]} hitAt={[0, 1.7, 0]} range={4} position={[0, 0, -13.3]} onUse={() => {
        game.set({ held: 'lamp' });
        sound.ignite([0, 1, -13]);
        game.toast('You carry the temple lamp. Its flame will light the nine lamps.', 3800);
      }}>
        {[-0.7, 0.7].map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <mesh position={[0, 0.45, 0]} castShadow><cylinderGeometry args={[0.06, 0.2, 0.9, 14]} /><meshStandardMaterial color="#b58a3c" metalness={1} roughness={0.32} /></mesh>
            <mesh position={[0, 0.92, 0]}><cylinderGeometry args={[0.16, 0.05, 0.06, 14]} /><meshStandardMaterial color="#b58a3c" metalness={1} roughness={0.32} /></mesh>
          </group>
        ))}
      </Interactable>
      <MahishasuraStatue position={[18, 0, 4]} onDiscover={onDiscover} />
      <NandiBull position={[-18, 0, 2]} />
      {lamps.map((p, i) => <NightLamp key={i} index={i} position={p} lit={lit[i]} onLight={() => light(i)} />)}
      <pointLight position={[0, 3, -2]} color="#ff9a44" intensity={count * 7} distance={32} decay={1.6} />
      {/* Temple floodlights */}
      <AimedSpot position={[-9, 0.5, -7]} target={[0, 14, -19]} angle={0.55} penumbra={0.7} intensity={night ? 240 : 0} distance={44} color="#ffcf9a" />
      <AimedSpot position={[9, 0.5, -7]} target={[0, 14, -19]} angle={0.55} penumbra={0.7} intensity={night ? 240 : 0} distance={44} color="#ffcf9a" />
      <AimedSpot position={[14, 0.5, 11]} target={[18, 6, 4]} angle={0.55} penumbra={0.8} intensity={night ? 130 : 0} distance={22} color="#ffdcae" />
      <AimedSpot position={[-14, 0.5, 8]} target={[-18, 1.6, 2]} angle={0.55} penumbra={0.8} intensity={night ? 80 : 0} distance={20} color="#ffdcae" />
      <SkyMandala visible={count >= 9} />
      <SkyLanterns count={count} origin={lamps} />
      {[[-27, -15], [27, -14], [-27, 22], [27, 24]].map(([x, z], i) => <Tree key={i} position={[x, 0, z]} seed={i + 90} scale={1.35} />)}
      {[[-30, 8], [30, 10]].map(([x, z], i) => <Palm key={i} position={[x, 0, z]} seed={i + 94} height={8} />)}
      <Clickable position={[0, 0, -14.2]} title="the Chamundeshwari Temple" text="Atop Chamundi Hill stands the temple of goddess Chamundeshwari, the patron deity of the Mysore royal family, with a towering seven-tiered gateway. Pilgrims climb about a thousand stone steps to reach it, and the Jamboo Savari honours her. The gateway here is an interpretation." onDiscover={onDiscover} hit={[13, 26, 1]} hitAt={[0, 11, 0]} range={22} />
      <Clickable position={[-18, 0, 2]} title="the Nandi bull" text="Part way up Chamundi Hill sits a great monolithic Nandi, Shiva's bull, carved in the 17th century from a single block of black granite and about 4.9 metres tall." onDiscover={onDiscover} hit={[5, 4, 3]} hitAt={[0, 1.8, 0]} range={9} />
      <Portal to="parade" name="Torchlight Parade" position={[-9, 0, 31]} rotation={Math.PI} />
      <Portal to="palace" name="Palace Forecourt" position={[9, 0, 31]} rotation={Math.PI} />
    </group>
  );
}
