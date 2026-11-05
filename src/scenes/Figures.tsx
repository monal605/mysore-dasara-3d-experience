import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getSceneTextures } from '../systems/TextureSystem';
import { finialProfile, onionProfile, seeded, taperedTube } from './geometry';
import { useInstances } from './shared';

/**
 * Animated figures: a caparisoned elephant carrying a golden howdah, costumed performers,
 * torch bearers and an instanced crowd. Bodies are built from smooth lathe/tube/ellipsoid
 * forms with jointed limbs (hip → knee) animated procedurally with gait phase offsets.
 */

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

let goldCache: THREE.MeshStandardMaterial | null = null;
export const goldMaterial = () => (goldCache ??= new THREE.MeshStandardMaterial({ color: '#e8b64e', metalness: 1, roughness: 0.3, emissive: '#d9a640', emissiveIntensity: 0.12 }));

/** Draped cloth over an ellipsoidal back: angle a from the spine down each flank; v = 1 at the hem. */
function drapeGeometry(length: number, ry: number, rz: number, maxAngle: number) {
  const g = new THREE.PlaneGeometry(1, 1, 28, 28);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const a = py * 2 * maxAngle;
    // Over the back the cloth follows the ellipsoid; past the widest point it hangs straight down.
    const sag = 1 + 0.05 * Math.pow(Math.abs(px) * 2, 2);
    const half = Math.PI / 2;
    const y = Math.abs(a) <= half ? Math.cos(a) * ry : -(Math.abs(a) - half) * ry * 0.85 * sag;
    const z = Math.abs(a) <= half ? Math.sin(a) * rz : Math.sign(a) * rz * (1 - (Math.abs(a) - half) * 0.08);
    pos.setXYZ(i, px * length, y, z);
    uv.setXY(i, px + 0.5, Math.abs(py) * 2);
  }
  g.computeVertexNormals();
  return g;
}

function ElephantLeg({ position, phase, front, active, hide }: { position: [number, number, number]; phase: number; front: boolean; active: boolean; hide: THREE.Material }) {
  const hip = useRef<THREE.Group>(null);
  const knee = useRef<THREE.Group>(null);
  const upper = useMemo(() => new THREE.CylinderGeometry(front ? 0.36 : 0.4, front ? 0.29 : 0.31, 1.1, 28, 4).translate(0, -0.5, 0), [front]);
  const lower = useMemo(() => new THREE.CylinderGeometry(0.3, 0.33, 0.98, 28, 4).translate(0, -0.47, 0), []);
  useFrame(({ clock }) => {
    if (!hip.current || !knee.current) return;
    if (!active) { hip.current.rotation.z *= 0.9; knee.current.rotation.z *= 0.9; return; }
    const t = clock.elapsedTime * 1.6 * Math.PI * 2 * 0.32 + phase * Math.PI * 2;
    const swing = Math.sin(t);
    hip.current.rotation.z = swing * 0.26;
    // The knee flexes only while the foot is lifted (forward swing).
    const lift = Math.max(0, Math.cos(t));
    knee.current.rotation.z = (front ? -1 : 1) * lift * 0.35;
  });
  return (
    <group ref={hip} position={position}>
      <mesh geometry={upper} material={hide} castShadow />
      <group ref={knee} position={[0, -1.0, 0]}>
        <mesh geometry={lower} material={hide} castShadow />
        <mesh material={hide} position={[0, -0.98, 0]} castShadow><cylinderGeometry args={[0.36, 0.38, 0.16, 18]} /></mesh>
        {[-0.5, 0, 0.5].map((a) => (
          <mesh key={a} position={[Math.cos(a) * 0.33, -1.0, Math.sin(a) * 0.33]}><sphereGeometry args={[0.07, 8, 6]} /><meshStandardMaterial color="#cfc3a8" roughness={0.6} /></mesh>
        ))}
        <mesh material={goldMaterial()} position={[0, -0.75, 0]}><torusGeometry args={[0.32, 0.035, 6, 20]} /></mesh>
      </group>
    </group>
  );
}

/** Golden howdah (ambari): stepped base, pierced balustrade, slender pillars and an onion canopy. */
function Howdah() {
  const gold = goldMaterial();
  const dome = useMemo(() => new THREE.LatheGeometry(onionProfile(0.62, 1.05), 28), []);
  const finial = useMemo(() => new THREE.LatheGeometry(finialProfile(0.5), 14), []);
  return (
    <group>
      <mesh material={gold} position={[0, 0.1, 0]} castShadow><boxGeometry args={[1.7, 0.2, 1.35]} /></mesh>
      <mesh material={gold} position={[0, 0.38, 0]} castShadow><boxGeometry args={[1.5, 0.36, 1.18]} /></mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 0.38, s * 0.6]}><boxGeometry args={[1.3, 0.22, 0.02]} /><meshStandardMaterial color="#7a1622" roughness={0.6} /></mesh>
      ))}
      <mesh position={[0, 0.62, 0]}><boxGeometry args={[1.25, 0.14, 0.95]} /><meshStandardMaterial color="#8c1a28" roughness={0.75} /></mesh>
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => (
        <mesh key={`${x}${z}`} material={gold} position={[x * 0.62, 1.05, z * 0.47]} castShadow><cylinderGeometry args={[0.04, 0.05, 0.85, 10]} /></mesh>
      ))}
      <mesh material={gold} position={[0, 1.5, 0]} castShadow><boxGeometry args={[1.45, 0.08, 1.15]} /></mesh>
      <mesh geometry={dome} material={gold} position={[0, 1.54, 0]} castShadow />
      <mesh geometry={finial} material={gold} position={[0, 2.55, 0]} />
    </group>
  );
}

export function Elephant({ active, replayKey }: { active: boolean; replayKey: number }) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const trunk = useRef<THREE.Group>(null);
  const ears = useRef<THREE.Group[]>([]);
  const tail = useRef<THREE.Group>(null);
  useEffect(() => { if (root.current) root.current.rotation.set(0, 0, 0); }, [replayKey]);
  const tex = getSceneTextures();
  const hide = useMemo(() => {
    const map = tex.hide.map.clone(); map.repeat.set(3, 3); map.needsUpdate = true;
    const bump = tex.hide.bump.clone(); bump.repeat.set(3, 3); bump.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2.5, color: '#d6cdc4', roughness: 0.9 });
  }, [tex]);
  const cloth = useMemo(() => new THREE.MeshStandardMaterial({ map: tex.caparison.map, bumpMap: tex.caparison.bump, bumpScale: 2, roughness: 0.75, side: THREE.DoubleSide }), [tex]);
  const drape = useMemo(() => drapeGeometry(2.3, 1.26, 1.1, 2.15), []);
  const trunkGeo = useMemo(() => taperedTube(new THREE.CatmullRomCurve3([v3(0, 0, 0), v3(0.35, -0.55, 0), v3(0.42, -1.3, 0), v3(0.3, -1.9, 0), v3(0.5, -2.2, 0)]), 40, 0, 0, 16, (t) => 0.4 - t * 0.29), []);
  const tuskGeo = useMemo(() => taperedTube(new THREE.CatmullRomCurve3([v3(0, 0, 0), v3(0.35, -0.3, 0.05), v3(0.75, -0.25, 0.08), v3(0.95, 0.0, 0.05)]), 16, 0.09, 0.025, 10), []);
  const tailGeo = useMemo(() => taperedTube(new THREE.CatmullRomCurve3([v3(0, 0, 0), v3(-0.15, -0.5, 0), v3(-0.12, -1.2, 0)]), 12, 0.07, 0.035, 8), []);
  const plate = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0.55); s.quadraticCurveTo(0.5, 0.55, 0.42, 0.1); s.lineTo(0.12, -0.9); s.lineTo(0, -1.15); s.lineTo(-0.12, -0.9); s.lineTo(-0.42, 0.1); s.quadraticCurveTo(-0.5, 0.55, 0, 0.55);
    return new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
  }, []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (body.current) body.current.position.y = active ? Math.sin(t * 1.6 * Math.PI * 2 * 0.32 * 2) * 0.035 : 0;
    if (trunk.current) { trunk.current.rotation.z = Math.sin(t * 0.9) * 0.1 - 0.05; trunk.current.rotation.y = Math.sin(t * 0.6) * 0.12; }
    ears.current.forEach((e, i) => { if (e) e.rotation.y = (i ? -1 : 1) * (0.15 + Math.sin(t * 1.3 + i) * 0.12); });
    if (tail.current) tail.current.rotation.x = Math.sin(t * 1.7) * 0.25;
  });

  const legs: { p: [number, number, number]; phase: number; front: boolean }[] = [
    { p: [1.0, 2.05, 0.5], phase: 0.25, front: true }, { p: [1.0, 2.05, -0.5], phase: 0.75, front: true },
    { p: [-1.15, 2.05, 0.5], phase: 0.0, front: false }, { p: [-1.15, 2.05, -0.5], phase: 0.5, front: false },
  ];
  return (
    <group ref={root}>
      {legs.map((l, i) => <ElephantLeg key={i} position={l.p} phase={l.phase} front={l.front} active={active} hide={hide} />)}
      <group ref={body}>
        <mesh material={hide} position={[0, 2.5, 0]} scale={[1.75, 1.18, 1.0]} castShadow receiveShadow><sphereGeometry args={[1, 40, 28]} /></mesh>
        <mesh material={hide} position={[-1.05, 2.4, 0]} scale={[0.95, 1.05, 0.95]} castShadow><sphereGeometry args={[1, 32, 24]} /></mesh>
        <mesh material={hide} position={[0.95, 2.6, 0]} scale={[0.9, 1.1, 0.95]} castShadow><sphereGeometry args={[1, 32, 24]} /></mesh>
        {/* Head with the twin-domed forehead of an Asian elephant */}
        <group position={[1.9, 2.95, 0]}>
          <mesh material={hide} scale={[0.75, 0.9, 0.78]} castShadow><sphereGeometry args={[1, 32, 24]} /></mesh>
          {[-1, 1].map((s) => <mesh key={s} material={hide} position={[0.2, 0.55, s * 0.24]} scale={[0.5, 0.42, 0.42]} castShadow><sphereGeometry args={[1, 20, 14]} /></mesh>)}
          {[-1, 1].map((s, i) => (
            <group key={s} ref={(el) => { if (el) ears.current[i] = el; }} position={[-0.15, 0.15, s * 0.7]}>
              <mesh material={hide} position={[-0.25, -0.25, s * 0.08]} scale={[0.55, 0.75, 0.07]} castShadow><sphereGeometry args={[1, 20, 14]} /></mesh>
            </group>
          ))}
          {[-1, 1].map((s) => <mesh key={s} position={[0.55, 0.12, s * 0.5]}><sphereGeometry args={[0.055, 10, 8]} /><meshStandardMaterial color="#120d0a" roughness={0.2} /></mesh>)}
          {[-1, 1].map((s) => <mesh key={s} geometry={tuskGeo} position={[0.45, -0.55, s * 0.32]} scale={[1, 1, s]}><meshStandardMaterial color="#efe6d0" roughness={0.35} /></mesh>)}
          <group ref={trunk} position={[0.62, -0.35, 0]}>
            <mesh geometry={trunkGeo} material={hide} castShadow />
          </group>
          {/* Gilded face ornament (mukhapatta) */}
          <mesh geometry={plate} material={goldMaterial()} position={[0.7, 0.3, 0]} rotation={[0, Math.PI / 2, 0]} scale={[0.55, 0.6, 1]} />
        </group>
        <mesh material={goldMaterial()} position={[1.35, 2.4, 0]} rotation={[0, 0, Math.PI / 2 - 0.35]}><torusGeometry args={[0.95, 0.05, 8, 40]} /></mesh>
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} material={goldMaterial()} position={[1.22 - Math.abs(i - 3) * 0.05, 1.55 + Math.abs(i - 3) * 0.12, (i - 3) * 0.28]}><sphereGeometry args={[0.08, 10, 8]} /></mesh>
        ))}
        <group ref={tail} position={[-1.95, 2.6, 0]}><mesh geometry={tailGeo} material={hide} /></group>
        {/* Caparison and howdah */}
        <mesh geometry={drape} material={cloth} position={[-0.05, 2.62, 0]} castShadow receiveShadow />
        <group position={[-0.05, 3.88, 0]}><Howdah /></group>
        <group position={[1.45, 3.45, 0]} rotation={[0, 0, 0]}>
          <Person seated colors={{ cloth: '#efe8da', jacket: '#efe8da', turban: '#b4232e' }} />
        </group>
      </group>
    </group>
  );
}

type PersonColors = { cloth: string; jacket: string; turban: string; skin?: string };
type Role = 'walker' | 'drummer' | 'torch' | 'flag' | 'idle';

/**
 * Human figure (~1.7 m) built facing +x: jointed legs and arms, lathe torso, Mysore peta turban.
 * Roles add props: dollu drum, flaming torch or a pennant standard.
 */
export function Person({ colors, role = 'idle', active = false, phase = 0, seated = false }: { colors: PersonColors; role?: Role; active?: boolean; phase?: number; seated?: boolean }) {
  const legs = useRef<(THREE.Group | null)[]>([]);
  const shins = useRef<(THREE.Group | null)[]>([]);
  const arms = useRef<(THREE.Group | null)[]>([]);
  const fore = useRef<(THREE.Group | null)[]>([]);
  const body = useRef<THREE.Group>(null);
  const flame = useRef<THREE.Mesh>(null);
  const skin = colors.skin ?? '#8d5a3d';
  const torso = useMemo(() => new THREE.LatheGeometry([[0.0001, 0], [0.17, 0], [0.19, 0.08], [0.16, 0.22], [0.17, 0.36], [0.2, 0.5], [0.19, 0.56], [0.08, 0.6], [0.0001, 0.6]].map(([a, b]) => new THREE.Vector2(a, b)), 16), []);
  const dhoti = useMemo(() => new THREE.LatheGeometry([[0.0001, 0], [0.19, 0], [0.18, 0.15], [0.15, 0.45], [0.13, 0.8], [0.0001, 0.8]].map(([a, b]) => new THREE.Vector2(a, b)), 14), []);
  const mats = useMemo(() => ({
    cloth: new THREE.MeshStandardMaterial({ color: colors.cloth, roughness: 0.85 }),
    jacket: new THREE.MeshStandardMaterial({ color: colors.jacket, roughness: 0.7 }),
    turban: new THREE.MeshStandardMaterial({ color: colors.turban, roughness: 0.65 }),
    skin: new THREE.MeshStandardMaterial({ color: skin, roughness: 0.6 }),
  }), [colors.cloth, colors.jacket, colors.turban, skin]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 3.2 + phase;
    const k = active ? 1 : 0;
    const walk = Math.sin(t) * k;
    if (!seated) {
      legs.current.forEach((l, i) => { if (l) l.rotation.z = (i ? -walk : walk) * 0.42; });
      shins.current.forEach((s, i) => { if (s) s.rotation.z = -Math.max(0, i ? walk : -walk) * 0.55; });
      if (body.current) body.current.position.y = Math.abs(Math.cos(t)) * 0.03 * k;
    }
    // Arm angles: positive z-rotation swings a hanging limb forward (+x).
    const holds = role === 'torch' || role === 'flag';
    arms.current.forEach((a, i) => {
      if (!a) return;
      if (role === 'drummer') a.rotation.z = 0.5 + Math.sin(t * 2 + i * Math.PI) * 0.12 * (k || 0.3);
      else if (holds && i === 1) a.rotation.z = 0.35;
      else a.rotation.z = (i ? walk : -walk) * 0.45;
    });
    fore.current.forEach((f, i) => {
      if (!f) return;
      if (role === 'drummer') f.rotation.z = 0.9 + Math.sin(t * 2 + i * Math.PI) * 0.35 * (k || 0.3);
      else if (holds && i === 1) f.rotation.z = 1.0;
      else f.rotation.z = 0.25;
    });
    if (flame.current) { const f = 1 + Math.sin(clock.elapsedTime * 17 + phase * 3) * 0.12 + Math.sin(clock.elapsedTime * 29 + phase) * 0.08; flame.current.scale.set(1, f, 1); }
  });
  const hipY = seated ? 0 : 0.9;
  return (
    <group ref={body}>
      {/* Legs: dhoti-clad thigh pivoting at the hip, bare shin pivoting at the knee */}
      {!seated && [-1, 1].map((s, i) => (
        <group key={s} ref={(el) => { legs.current[i] = el; }} position={[0, hipY, s * 0.1]} rotation={seated ? [s * 0.9, 0, Math.PI / 2] : [0, 0, 0]}>
          <mesh material={mats.cloth} position={[0, -0.22, 0]} castShadow><cylinderGeometry args={[0.1, 0.085, 0.46, 10]} /></mesh>
          <group ref={(el) => { shins.current[i] = el; }} position={[0, -0.45, 0]} rotation={seated ? [0, 0, -Math.PI / 2] : [0, 0, 0]}>
            <mesh material={mats.cloth} position={[0, -0.12, 0]}><cylinderGeometry args={[0.085, 0.07, 0.25, 10]} /></mesh>
            <mesh material={mats.skin} position={[0, -0.32, 0]} castShadow><cylinderGeometry args={[0.055, 0.045, 0.2, 8]} /></mesh>
            <mesh material={mats.skin} position={[0.06, -0.43, 0]}><boxGeometry args={[0.2, 0.06, 0.08]} /></mesh>
          </group>
        </group>
      ))}
      {!seated && <mesh geometry={dhoti} material={mats.cloth} position={[0, 0.12, 0]} scale={[1.05, 1, 1.15]} castShadow />}
      <mesh geometry={torso} material={mats.jacket} position={[0, hipY - 0.04, 0]} scale={[0.85, 1, 1.12]} castShadow />
      <mesh material={mats.turban} position={[0, hipY + 0.2, 0]} rotation={[0.5, 0, 0.3]}><torusGeometry args={[0.18, 0.03, 6, 20]} /></mesh>
      <mesh material={mats.skin} position={[0, hipY + 0.62, 0]}><cylinderGeometry args={[0.045, 0.055, 0.1, 8]} /></mesh>
      <group position={[0, hipY + 0.77, 0]}>
        <mesh material={mats.skin} scale={[0.095, 0.115, 0.09]} castShadow><sphereGeometry args={[1, 18, 14]} /></mesh>
        <mesh position={[0.07, -0.04, 0]} scale={[0.04, 0.05, 0.075]}><sphereGeometry args={[1, 10, 8]} /><meshStandardMaterial color="#1b1410" roughness={0.9} /></mesh>
        {/* Mysore peta: wrapped turban with a gold band and a fanned crest */}
        <mesh material={mats.turban} position={[0, 0.08, 0]} castShadow><cylinderGeometry args={[0.12, 0.105, 0.12, 16]} /></mesh>
        <mesh material={mats.turban} position={[-0.01, 0.13, 0]} rotation={[0, 0, 0.08]}><sphereGeometry args={[0.12, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
        <mesh material={goldMaterial()} position={[0, 0.05, 0]}><torusGeometry args={[0.112, 0.012, 6, 20]} /></mesh>
        <mesh material={goldMaterial()} position={[0.1, 0.12, 0]} rotation={[0, 0, -0.3]}><coneGeometry args={[0.025, 0.12, 6]} /></mesh>
      </group>
      {[-1, 1].map((s, i) => (
        <group key={s} ref={(el) => { arms.current[i] = el; }} position={[0, hipY + 0.52, s * 0.21]}>
          <mesh material={mats.jacket} position={[0, -0.15, 0]} castShadow><cylinderGeometry args={[0.05, 0.045, 0.3, 8]} /></mesh>
          <group ref={(el) => { fore.current[i] = el; }} position={[0, -0.3, 0]}>
            <mesh material={mats.skin} position={[0, -0.13, 0]}><cylinderGeometry args={[0.04, 0.035, 0.26, 8]} /></mesh>
            <mesh material={mats.skin} position={[0, -0.28, 0]}><sphereGeometry args={[0.045, 8, 6]} /></mesh>
            {role === 'drummer' && <mesh position={[0.05, -0.3, 0]} rotation={[0, 0, 1.2]}><cylinderGeometry args={[0.012, 0.012, 0.35, 6]} /><meshStandardMaterial color="#5a3b22" /></mesh>}
          </group>
        </group>
      ))}
      {/* Props held in the right hand (hand sits at about x 0.375, y hip + 0.17) */}
      {role === 'torch' && (
        <group position={[0.375, hipY + 0.17, 0.21]}>
          <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[0.025, 0.03, 1.0, 8]} /><meshStandardMaterial color="#4a3020" roughness={0.9} /></mesh>
          <mesh position={[0, 0.72, 0]}><cylinderGeometry args={[0.06, 0.04, 0.14, 8]} /><meshStandardMaterial color="#2a1d14" roughness={1} /></mesh>
          <mesh ref={flame} position={[0, 0.93, 0]}>
            <coneGeometry args={[0.09, 0.42, 10]} />
            <meshBasicMaterial color={new THREE.Color(3.4, 1.15, 0.22)} toneMapped={false} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        </group>
      )}
      {role === 'flag' && (
        <group position={[0.375, hipY + 0.17, 0.21]}>
          <mesh position={[0, 0.6, 0]}><cylinderGeometry args={[0.02, 0.02, 2.6, 6]} /><meshStandardMaterial color="#d9b25a" metalness={0.8} roughness={0.3} /></mesh>
          <mesh position={[-0.36, 1.6, 0]}><planeGeometry args={[0.7, 0.5]} /><meshStandardMaterial color={colors.jacket} side={THREE.DoubleSide} roughness={0.7} /></mesh>
          <mesh material={goldMaterial()} position={[0, 1.95, 0]}><sphereGeometry args={[0.05, 10, 8]} /></mesh>
        </group>
      )}
      {role === 'drummer' && (
        <group position={[0.32, hipY + 0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh castShadow><cylinderGeometry args={[0.24, 0.24, 0.5, 20]} /><meshStandardMaterial color="#7a2a1d" roughness={0.6} /></mesh>
          {[-1, 1].map((s) => <mesh key={s} position={[0, s * 0.255, 0]}><cylinderGeometry args={[0.235, 0.235, 0.012, 20]} /><meshStandardMaterial color="#e3d2ad" roughness={0.8} /></mesh>)}
          {[-1, 1].map((s) => <mesh key={s} material={goldMaterial()} position={[0, s * 0.22, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.245, 0.015, 6, 24]} /></mesh>)}
        </group>
      )}
    </group>
  );
}

/** One merged low-poly human silhouette (legs, torso, arms) for instanced crowds; height ≈ 1.45 m to the shoulders. */
function spectatorGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  for (const x of [-0.09, 0.09]) parts.push(new THREE.CylinderGeometry(0.075, 0.06, 0.82, 7).translate(x, 0.41, 0));
  parts.push(new THREE.LatheGeometry([[0.0001, 0.78], [0.19, 0.8], [0.17, 0.98], [0.18, 1.2], [0.21, 1.36], [0.12, 1.44], [0.0001, 1.46]].map(([a, b]) => new THREE.Vector2(a, b)), 10).scale(1, 1, 0.7));
  for (const s of [-1, 1]) parts.push(new THREE.CylinderGeometry(0.05, 0.04, 0.62, 6).rotateZ(s * 0.12).translate(s * 0.24, 1.08, 0));
  parts.push(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 6).translate(0, 1.48, 0));
  // All parts are indexed, so they merge directly and keep their smooth per-part normals.
  return mergeGeometries(parts, false)!;
}

/** Instanced spectators: merged human silhouettes, heads and hair with varied clothing and skin tones. */
export function Crowd({ spots, seed = 3 }: { spots: { x0: number; x1: number; z: number; rows: number; facing: number }[]; seed?: number }) {
  const bodies = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);
  const hair = useRef<THREE.InstancedMesh>(null);
  const bodyGeo = useMemo(() => spectatorGeometry(), []);
  const { b, h, hr } = useMemo(() => {
    const r = seeded(seed);
    const palette = ['#8e2433', '#c48a2a', '#e8e1d0', '#2d5a72', '#5e3a6e', '#2f6446', '#b4562b', '#d9c3c8', '#25303f', '#a8966e', '#efe9dc', '#6b2a2a'].map((c) => new THREE.Color(c));
    const skins = ['#5e3a26', '#7a4c33', '#8f5d40', '#4d2f20'].map((c) => new THREE.Color(c));
    const dark = new THREE.Color('#2a1f18');
    const b: { p: THREE.Vector3; r: THREE.Euler; s: THREE.Vector3; c: THREE.Color }[] = [];
    const h: { p: THREE.Vector3; s: THREE.Vector3; c: THREE.Color }[] = [];
    const hr: { p: THREE.Vector3; s: THREE.Vector3; c: THREE.Color }[] = [];
    for (const spot of spots) {
      for (let row = 0; row < spot.rows; row++) {
        for (let x = spot.x0; x < spot.x1; x += 0.5 + r() * 0.25) {
          const k = 0.92 + r() * 0.16 - (r() < 0.1 ? 0.3 : 0);
          const p = new THREE.Vector3(x + (r() - 0.5) * 0.2, 0, spot.z + spot.facing * -row * 0.62 + (r() - 0.5) * 0.18);
          const yaw = (spot.facing > 0 ? 0 : Math.PI) + (r() - 0.5) * 0.9;
          b.push({ p, r: new THREE.Euler(0, yaw, 0), s: new THREE.Vector3(k * (0.95 + r() * 0.15), k, k), c: palette[Math.floor(r() * palette.length)] });
          const head = p.clone().setY(1.63 * k);
          h.push({ p: head, s: new THREE.Vector3(k, k * 1.12, k), c: skins[Math.floor(r() * skins.length)] });
          hr.push({ p: head.clone().add(new THREE.Vector3(0, 0.025 * k, 0)), s: new THREE.Vector3(k * 1.04, k * 1.0, k * 1.04), c: dark });
        }
      }
    }
    return { b, h, hr };
  }, [spots, seed]);
  useInstances(bodies, b);
  useInstances(heads, h);
  useInstances(hair, hr);
  return (
    <group>
      <instancedMesh ref={bodies} args={[bodyGeo, undefined, b.length]} castShadow receiveShadow>
        <meshStandardMaterial roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, h.length]} castShadow>
        <sphereGeometry args={[0.1, 12, 10]} />
        <meshStandardMaterial roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={hair} args={[undefined, undefined, hr.length]}>
        <sphereGeometry args={[0.1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.4]} />
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
    </group>
  );
}
