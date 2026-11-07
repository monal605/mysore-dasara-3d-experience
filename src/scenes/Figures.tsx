import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { game } from '../systems/GameState';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getSceneTextures } from '../systems/TextureSystem';
import { finialProfile, onionProfile, seeded } from './geometry';
import { useInstances } from './shared';

/**
 * Animated figures, loaded from glTF models built by tools/blender/:
 *  - elephant.glb: an original rigged Asian elephant with baked hide maps and Walk/Idle clips
 *  - person.glb:   a rigged human (CC0 base + animation clips) dressed in a coat, dhoti and peta
 *  - crowd_*.glb:  static low-poly posed figures, drawn with instancing and tinted per instance
 * The caparison, howdah and hand-held props stay procedural and follow the skeleton each frame.
 */

const modelUrl = (name: string) => `${import.meta.env.BASE_URL}models/${name}.glb`;
const ELEPHANT = modelUrl('elephant');
const PERSON = modelUrl('person');
const CROWD_MALE = modelUrl('crowd_male');
const CROWD_FEMALE = modelUrl('crowd_female');
[ELEPHANT, PERSON, CROWD_MALE, CROWD_FEMALE].forEach((url) => useGLTF.preload(url));

let goldCache: THREE.MeshStandardMaterial | null = null;
export const goldMaterial = () => (goldCache ??= new THREE.MeshStandardMaterial({ color: '#e8b64e', metalness: 1, roughness: 0.3, emissive: '#d9a640', emissiveIntensity: 0.12 }));

function requireClip(animations: THREE.AnimationClip[], name: string) {
  const clip = THREE.AnimationClip.findByName(animations, name);
  if (!clip) throw new Error(`Missing animation clip: ${name}`);
  return clip;
}

function prepareSkinned(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false; // Skinned bounds come from the rest pose, so culling would pop limbs.
  });
}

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

export function Elephant({ active, replayKey, feedKey = 0 }: { active: boolean; replayKey: number; feedKey?: number }) {
  const { scene, animations } = useGLTF(ELEPHANT);
  const model = useMemo(() => {
    const c = cloneSkinned(scene);
    prepareSkinned(c);
    return c;
  }, [scene]);
  const mixer = useMemo(() => new THREE.AnimationMixer(model), [model]);
  const actions = useMemo(() => ({
    walk: mixer.clipAction(requireClip(animations, 'Walk')),
    idle: mixer.clipAction(requireClip(animations, 'Idle')),
  }), [mixer, animations]);
  useEffect(() => {
    const next = active ? actions.walk : actions.idle;
    const prev = active ? actions.idle : actions.walk;
    next.reset().fadeIn(0.5).play();
    prev.fadeOut(0.5);
  }, [active, actions, replayKey]);
  useEffect(() => () => { mixer.stopAllAction(); }, [mixer]);

  const tex = getSceneTextures();
  const cloth = useMemo(() => new THREE.MeshStandardMaterial({ map: tex.caparison.map, bumpMap: tex.caparison.bump, bumpScale: 2, roughness: 0.75, side: THREE.DoubleSide }), [tex]);
  const drape = useMemo(() => drapeGeometry(2.3, 1.26, 1.1, 2.15), []);
  const plate = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0.55); s.quadraticCurveTo(0.5, 0.55, 0.42, 0.1); s.lineTo(0.12, -0.9); s.lineTo(0, -1.15); s.lineTo(-0.12, -0.9); s.lineTo(-0.42, 0.1); s.quadraticCurveTo(-0.5, 0.55, 0, 0.55);
    return new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
  }, []);

  // Regalia rides on the skeleton: it copies the height change of the spine and head bones.
  const saddle = useRef<THREE.Group>(null);
  const face = useRef<THREE.Group>(null);
  const spine = useMemo(() => model.getObjectByName('spine'), [model]);
  const head = useMemo(() => model.getObjectByName('head'), [model]);
  const rest = useRef<{ spine: number; head: number } | null>(null);
  const v = useMemo(() => new THREE.Vector3(), []);
  // Offered food, the elephant curls its trunk up for a moment before settling back.
  const trunkBones = useMemo(() => [1, 2, 3, 4, 5].map((i) => model.getObjectByName(`trunk${i}`)).filter(Boolean) as THREE.Object3D[], [model]);
  const feedStart = useRef(-100);
  const clockNow = useRef(0);
  useEffect(() => { if (feedKey) feedStart.current = clockNow.current; }, [feedKey]);
  useFrame(({ clock }, delta) => {
    clockNow.current = clock.elapsedTime;
    mixer.update(Math.min(delta, 0.05));
    const age = clock.elapsedTime - feedStart.current;
    if (age < 3.6) {
      const env = Math.sin(Math.min(1, age / 3.6) * Math.PI);
      trunkBones.forEach((b, i) => b.rotateX(env * (0.22 + i * 0.09)));
    }
    if (!spine || !head || !saddle.current || !face.current) return;
    const parent = saddle.current.parent;
    if (!parent) return;
    const sy = parent.worldToLocal(spine.getWorldPosition(v)).y;
    const hy = parent.worldToLocal(head.getWorldPosition(v)).y;
    rest.current ??= { spine: sy, head: hy };
    saddle.current.position.y = sy - rest.current.spine;
    face.current.position.y = hy - rest.current.head;
  });
  return (
    <group>
      <primitive object={model} />
      <group ref={saddle}>
        <mesh geometry={drape} material={cloth} position={[-0.05, 2.64, 0]} castShadow receiveShadow />
        <group position={[-0.05, 3.88, 0]}><Howdah /></group>
        <object3D ref={(o) => { if (o) game.anchors.howdah = o; }} position={[0.12, 5.02, 0]} />
        <mesh material={goldMaterial()} position={[1.35, 2.4, 0]} rotation={[0, Math.PI / 2, 0.35]} scale={[1.02, 1.28, 1]}><torusGeometry args={[0.95, 0.04, 8, 48]} /></mesh>
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} material={goldMaterial()} position={[1.42 + Math.abs(i - 3) * 0.02, 1.52 + Math.abs(i - 3) * 0.15, (i - 3) * 0.26]}><sphereGeometry args={[0.07, 10, 8]} /></mesh>
        ))}
        <group position={[1.78, 3.1, 0]}><Person seated colors={{ cloth: '#efe8da', jacket: '#efe8da', turban: '#b4232e' }} /></group>
      </group>
      <group ref={face}>
        <mesh geometry={plate} material={goldMaterial()} position={[2.6, 3.28, 0]} rotation={[0, Math.PI / 2, 0]} scale={[0.52, 0.56, 1]} />
      </group>
    </group>
  );
}

type PersonColors = { cloth: string; jacket: string; turban: string; skin?: string };
type Role = 'walker' | 'drummer' | 'torch' | 'flag' | 'idle' | 'dancer';

const LEG_BONE = /^(root|pelvis|thigh|calf|foot|ball)/;
const trackBone = (t: THREE.KeyframeTrack) => t.name.split('.')[0];
const clipCache = new Map<string, THREE.AnimationClip>();

/** Mixes a clip's legs with another clip's upper body, so walkers can hold props while walking. */
function blendClip(animations: THREE.AnimationClip[], legsName: string, upperName: string) {
  const key = `${legsName}+${upperName}`;
  const hit = clipCache.get(key);
  if (hit) return hit;
  const legs = requireClip(animations, legsName);
  const upper = requireClip(animations, upperName);
  const tracks = [
    ...legs.tracks.filter((t) => LEG_BONE.test(trackBone(t))),
    ...upper.tracks.filter((t) => !LEG_BONE.test(trackBone(t))),
  ];
  const clip = new THREE.AnimationClip(key, legs.duration, tracks);
  clipCache.set(key, clip);
  return clip;
}

/**
 * A skinned human facing +x. Upper-body clips are chosen by role; hand props and the drum are
 * placed from the live bone positions each frame, kept upright rather than tilting with the wrist.
 */
export function Person({ colors, role = 'idle', active = false, phase = 0, seated = false }: { colors: PersonColors; role?: Role; active?: boolean; phase?: number; seated?: boolean }) {
  const { scene, animations } = useGLTF(PERSON);
  const model = useMemo(() => {
    const c = cloneSkinned(scene);
    prepareSkinned(c);
    return c;
  }, [scene]);
  const materials = useMemo(() => {
    const created: THREE.Material[] = [];
    const tint: Record<string, string> = { Coat: colors.jacket, Dhoti: colors.cloth, Turban: colors.turban, MI_Superhero_Male: colors.skin ?? '#f2c9a6' };
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const source = mesh.material as THREE.MeshStandardMaterial;
      if (source.name === 'Gold') { mesh.material = goldMaterial(); return; }
      if (!tint[source.name]) return;
      const m = source.clone();
      m.color.set(tint[source.name]);
      mesh.material = m;
      created.push(m);
    });
    return created;
  }, [model, colors.cloth, colors.jacket, colors.turban, colors.skin]);
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials]);

  const mixer = useMemo(() => new THREE.AnimationMixer(model), [model]);
  useEffect(() => {
    const legs = active ? 'Walk_Formal_Loop' : 'Idle_Loop';
    let clip: THREE.AnimationClip;
    if (seated) clip = requireClip(animations, 'Sitting_Idle_Loop');
    else if (role === 'dancer') clip = requireClip(animations, active ? 'Dance_Loop' : 'Idle_Loop');
    else if (role === 'torch' || role === 'flag') clip = blendClip(animations, legs, 'Idle_Torch_Loop');
    else if (role === 'drummer') clip = blendClip(animations, legs, 'Driving_Loop');
    else clip = requireClip(animations, legs);
    const action = mixer.clipAction(clip);
    action.reset();
    action.time = (phase * 0.37) % clip.duration;
    action.fadeIn(0.35).play();
    return () => { action.fadeOut(0.35); };
  }, [mixer, animations, role, active, seated, phase]);
  useEffect(() => () => { mixer.stopAllAction(); }, [mixer]);

  const root = useRef<THREE.Group>(null);
  const flame = useRef<THREE.Group>(null);
  const handProp = useRef<THREE.Group>(null);
  const drum = useRef<THREE.Group>(null);
  const stickL = useRef<THREE.Group>(null);
  const stickR = useRef<THREE.Group>(null);
  const bones = useMemo(() => ({
    handR: model.getObjectByName('hand_r'), handL: model.getObjectByName('hand_l'), pelvis: model.getObjectByName('pelvis'),
  }), [model]);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }, delta) => {
    mixer.update(Math.min(delta, 0.05));
    const r = root.current;
    if (!r) return;
    const place = (target: THREE.Object3D | null, bone?: THREE.Object3D) => {
      if (!target || !bone) return;
      r.worldToLocal(bone.getWorldPosition(v));
      target.position.copy(v);
    };
    place(handProp.current, bones.handL);
    place(stickR.current, bones.handR);
    place(stickL.current, bones.handL);
    // Alternate drum beats: each stick dips in turn, faster while marching.
    const beat = clock.elapsedTime * (active ? 9 : 4) + phase;
    if (stickR.current) stickR.current.rotation.z = -0.5 + Math.sin(beat) * 0.45;
    if (stickL.current) stickL.current.rotation.z = -0.5 - Math.sin(beat) * 0.45;
    if (drum.current && bones.pelvis) {
      r.worldToLocal(bones.pelvis.getWorldPosition(v));
      drum.current.position.set(v.x + 0.38, v.y + 0.1, v.z);
    }
    if (flame.current) {
      const f = 1 + Math.sin(clock.elapsedTime * 17 + phase * 3) * 0.12 + Math.sin(clock.elapsedTime * 29 + phase) * 0.08;
      flame.current.scale.set(1, f, 1);
    }
  });
  return (
    <group ref={root} scale={0.93}>
      <group rotation={[0, Math.PI / 2, 0]}><primitive object={model} /></group>
      {role === 'torch' && (
        <group ref={handProp}>
          <mesh position={[0, 0.2, 0]} castShadow><cylinderGeometry args={[0.025, 0.03, 1.0, 8]} /><meshStandardMaterial color="#4a3020" roughness={0.9} /></mesh>
          <mesh position={[0, 0.72, 0]}><cylinderGeometry args={[0.06, 0.04, 0.14, 8]} /><meshStandardMaterial color="#2a1d14" roughness={1} /></mesh>
          <group ref={flame} position={[0, 0.9, 0]}>
            <sprite scale={[0.3, 0.56, 1]} position={[0, 0.06, 0]}>
              <spriteMaterial map={getSceneTextures().glow} color={new THREE.Color(1.9, 0.62, 0.08)} toneMapped={false} transparent blending={THREE.AdditiveBlending} depthWrite={false} />
            </sprite>
            <sprite scale={[0.13, 0.27, 1]} position={[0, 0.01, 0]}>
              <spriteMaterial map={getSceneTextures().glow} color={new THREE.Color(2.4, 1.7, 0.6)} toneMapped={false} transparent blending={THREE.AdditiveBlending} depthWrite={false} />
            </sprite>
          </group>
        </group>
      )}
      {role === 'flag' && (
        <group ref={handProp}>
          <mesh position={[0, 0.6, 0]} castShadow><cylinderGeometry args={[0.02, 0.02, 2.6, 6]} /><meshStandardMaterial color="#d9b25a" metalness={0.8} roughness={0.3} /></mesh>
          <mesh position={[-0.36, 1.6, 0]}><planeGeometry args={[0.7, 0.5]} /><meshStandardMaterial color={colors.jacket} side={THREE.DoubleSide} roughness={0.7} /></mesh>
          <mesh material={goldMaterial()} position={[0, 1.95, 0]}><sphereGeometry args={[0.05, 10, 8]} /></mesh>
        </group>
      )}
      {role === 'drummer' && (
        <>
          <group ref={drum} rotation={[Math.PI / 2, 0, 0]}>
            <mesh castShadow><cylinderGeometry args={[0.24, 0.24, 0.5, 20]} /><meshStandardMaterial color="#7a2a1d" roughness={0.6} /></mesh>
            {[-1, 1].map((s) => <mesh key={s} position={[0, s * 0.255, 0]}><cylinderGeometry args={[0.235, 0.235, 0.012, 20]} /><meshStandardMaterial color="#e3d2ad" roughness={0.8} /></mesh>)}
            {[-1, 1].map((s) => <mesh key={s} material={goldMaterial()} position={[0, s * 0.22, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.245, 0.015, 6, 24]} /></mesh>)}
          </group>
          {[stickL, stickR].map((ref, i) => (
            <group key={i} ref={ref}><mesh position={[0.16, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.012, 0.016, 0.36, 6]} /><meshStandardMaterial color="#5a3b22" /></mesh></group>
          ))}
        </>
      )}
    </group>
  );
}

function crowdGeometry(scene: THREE.Group, name: string) {
  const mesh = scene.getObjectByName(name) as THREE.Mesh;
  scene.updateMatrixWorld(true);
  return mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
}

/** Instanced spectators: low-poly posed figures with per-instance clothing, skin and hair colours. */
export function Crowd({ spots, seed = 3 }: { spots: { x0: number; x1: number; z: number; rows: number; facing: number; scatter?: number }[]; seed?: number }) {
  const male = useGLTF(CROWD_MALE);
  const female = useGLTF(CROWD_FEMALE);
  const geos = useMemo(() => ({
    mCloth: crowdGeometry(male.scene, 'cloth'), mSkin: crowdGeometry(male.scene, 'skin'),
    fCloth: crowdGeometry(female.scene, 'cloth'), fSkin: crowdGeometry(female.scene, 'skin'),
  }), [male.scene, female.scene]);
  const refs = {
    mCloth: useRef<THREE.InstancedMesh>(null), mSkin: useRef<THREE.InstancedMesh>(null), mHair: useRef<THREE.InstancedMesh>(null),
    fCloth: useRef<THREE.InstancedMesh>(null), fSkin: useRef<THREE.InstancedMesh>(null), fHair: useRef<THREE.InstancedMesh>(null),
  };
  const data = useMemo(() => {
    geos.mSkin.computeBoundingBox();
    geos.fSkin.computeBoundingBox();
    const top = { m: geos.mSkin.boundingBox!.max.y, f: geos.fSkin.boundingBox!.max.y };
    const r = seeded(seed);
    const palette = ['#8e2433', '#c48a2a', '#e8e1d0', '#2d5a72', '#5e3a6e', '#2f6446', '#b4562b', '#d9c3c8', '#25303f', '#a8966e', '#efe9dc', '#6b2a2a'].map((c) => new THREE.Color(c));
    const skins = ['#7a4c33', '#946043', '#a8734f', '#65402c'].map((c) => new THREE.Color(c));
    const dark = new THREE.Color('#1a1411');
    type Item = { p: THREE.Vector3; r: THREE.Euler; s: THREE.Vector3; c: THREE.Color };
    const out: Record<'mCloth' | 'mSkin' | 'mHair' | 'fCloth' | 'fSkin' | 'fHair', Item[]> = { mCloth: [], mSkin: [], mHair: [], fCloth: [], fSkin: [], fHair: [] };
    for (const spot of spots) {
      for (let row = 0; row < spot.rows; row++) {
        for (let x = spot.x0; x < spot.x1; x += 0.52 + r() * (0.26 + (spot.scatter ?? 0) * 1.5)) {
          const female = r() < 0.45;
          const k = (0.88 + r() * 0.12) * (r() < 0.08 ? 0.72 : 1);
          const loose = spot.scatter ?? 0;
          const p = new THREE.Vector3(x + (r() - 0.5) * (0.2 + loose), 0, spot.z + spot.facing * -row * 0.65 + (r() - 0.5) * (0.18 + loose * 2));
          // Figures are modelled facing +z, so facing +1 looks along +z and -1 along -z.
          const rot = new THREE.Euler(0, (spot.facing > 0 ? 0 : Math.PI) + (r() - 0.5) * (0.9 + loose * 1.6), 0);
          const s = new THREE.Vector3(k, k, k);
          const g = female ? 'f' : 'm';
          out[`${g}Cloth`].push({ p, r: rot, s, c: palette[Math.floor(r() * palette.length)] });
          out[`${g}Skin`].push({ p, r: rot, s, c: skins[Math.floor(r() * skins.length)] });
          out[`${g}Hair`].push({ p: p.clone().setY((top[g] - 0.085) * k), r: rot, s, c: dark });
        }
      }
    }
    return out;
  }, [geos, spots, seed]);
  useInstances(refs.mCloth, data.mCloth);
  useInstances(refs.mSkin, data.mSkin);
  useInstances(refs.mHair, data.mHair);
  useInstances(refs.fCloth, data.fCloth);
  useInstances(refs.fSkin, data.fSkin);
  useInstances(refs.fHair, data.fHair);
  useLayoutEffect(() => () => Object.values(geos).forEach((g) => g.dispose()), [geos]);
  // Each figure sways and shifts its weight a little, offset by its instance number, so the crowd
  // feels alive. It is done in the vertex shader, so it costs almost nothing.
  const sway = useMemo(() => ({ value: 0 }), []);
  const shaders = useMemo(() => {
    const make = (rough: number) => {
      const m = new THREE.MeshStandardMaterial({ roughness: rough });
      m.onBeforeCompile = (shader) => {
        shader.uniforms.uSway = sway;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uSway;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            float id = float(gl_InstanceID);
            float h = clamp(position.y / 1.7, 0.0, 1.0);
            transformed.x += sin(uSway * (0.9 + mod(id, 5.0) * 0.12) + id * 1.7) * 0.045 * h * h;
            transformed.z += cos(uSway * 0.7 + id * 2.3) * 0.03 * h * h;
            transformed.y += max(0.0, sin(uSway * 2.1 + id * 0.9)) * 0.012;`);
      };
      return m;
    };
    return { cloth: make(0.88), skin: make(0.65), hair: make(0.7) };
  }, [sway]);
  useFrame(({ clock }) => { sway.value = clock.elapsedTime; });
  return (
    <group>
      {(['m', 'f'] as const).map((g) => (
        <group key={g}>
          <instancedMesh ref={refs[`${g}Cloth`]} args={[geos[`${g}Cloth`], shaders.cloth, data[`${g}Cloth`].length]} receiveShadow />
          <instancedMesh ref={refs[`${g}Skin`]} args={[geos[`${g}Skin`], shaders.skin, data[`${g}Skin`].length]} />
          <instancedMesh ref={refs[`${g}Hair`]} args={[undefined, shaders.hair, data[`${g}Hair`].length]}>
            <sphereGeometry args={[0.092, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.42]} />
          </instancedMesh>
        </group>
      ))}
    </group>
  );
}
