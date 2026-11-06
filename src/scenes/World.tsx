import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls, Stars } from '@react-three/drei';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { isMovementBlocked } from '../systems/CollisionSystem';
import { getSceneTextures } from '../systems/TextureSystem';
import { Exhibition, Parade, Savari, Village } from './Environments';
import { Palace, PalaceGrounds } from './Palace';
import type { Discovery, SceneId } from './shared';

export type { Discovery, SceneId } from './shared';

type WorldProps = {
  quality: string; replayKey: number; scene: SceneId; night: boolean; procession: boolean; parade: boolean; gold: string;
  onDiscover: (item: Discovery) => void; aerial: boolean; onCaptureReady: (capture: () => void) => void; hero?: boolean;
};

/** Camera position and orbit target for each scene (walk and aerial views). */
const views: Record<SceneId, { pos: [number, number, number]; target: [number, number, number]; aerial: [number, number, number]; max: number }> = {
  palace: { pos: [6, 5.5, 40], target: [0, 8.5, 0], aerial: [34, 38, 52], max: 80 },
  savari: { pos: [14, 2.6, 3.4], target: [0, 2.6, -0.8], aerial: [0, 26, 30], max: 55 },
  village: { pos: [3, 4.2, 19], target: [0, 2, 0], aerial: [0, 24, 24], max: 45 },
  exhibition: { pos: [4, 3.6, 16], target: [0, 3.2, -3], aerial: [0, 22, 24], max: 45 },
  parade: { pos: [0, 5.5, 21], target: [0, 4.5, -2], aerial: [0, 26, 24], max: 45 },
};

/** Gradient sky dome (zenith → horizon, with a warm glow around the sun), unaffected by fog. */
function GradientSky({ top, horizon, glow, sun }: { top: string; horizon: string; glow: string; sun: [number, number, number] }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(top) }, horizon: { value: new THREE.Color(horizon) }, glow: { value: new THREE.Color(glow) },
      sunDir: { value: new THREE.Vector3(...sun).normalize() },
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 glow; uniform vec3 sunDir; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 c = mix(horizon, top, pow(h, 0.5));
        float s = max(dot(d, sunDir), 0.0);
        c += glow * (pow(s, 8.0) * 0.35 + pow(s, 600.0) * 6.0);
        c = mix(c, horizon * 0.9, smoothstep(0.0, -0.08, d.y));
        // Dither to hide 8-bit banding in the smooth gradient.
        c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.012;
        gl_FragColor = vec4(c, 1.0);
      }`,
  }), [top, horizon, glow, sun]);
  return (
    <mesh material={mat} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[2000, 32, 16]} />
    </mesh>
  );
}

function Moon() {
  return (
    <mesh position={[-120, 110, -260]}>
      <sphereGeometry args={[4.5, 32, 16]} />
      <meshBasicMaterial color={new THREE.Color(2.2, 2.15, 2.0)} toneMapped={false} fog={false} />
    </mesh>
  );
}

/** Lighting rig: physically-motivated sun/moon, sky fill, image-based reflections and fog. */
function Atmosphere({ night, quality }: { night: boolean; quality: string }) {
  const { scene } = useThree();
  useEffect(() => {
    scene.fog = new THREE.FogExp2(night ? '#0d1424' : '#c4d5e2', night ? 0.011 : 0.0042);
    return () => { scene.fog = null; };
  }, [scene, night]);
  const mapSize = quality === 'High' ? 4096 : 2048;
  const sunPos: [number, number, number] = night ? [-30, 45, 20] : [-62, 34, 22];
  return (
    <>
      {night
        ? <><GradientSky top="#03060d" horizon="#1a2440" glow="#3a2c2a" sun={[-120, 110, -260]} /><Moon /><Stars radius={300} depth={60} count={2500} factor={6} saturation={0} fade speed={0.4} /></>
        : <GradientSky top="#3f74b5" horizon="#c9dbe8" glow="#fff0d0" sun={sunPos} />}
      <hemisphereLight args={[night ? '#3d4f78' : '#d6e6ff', night ? '#14100c' : '#8a7458', night ? 0.35 : 0.5]} />
      {/* Keyed by resolution: a shadow map cannot be resized once allocated, or it samples stale regions. */}
      <directionalLight
        key={mapSize}
        position={sunPos}
        intensity={night ? 0.55 : 4.2}
        color={night ? '#a8bce6' : '#ffeed6'}
        castShadow
        shadow-mapSize={[mapSize, mapSize]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.05}
      >
        {/* The shadow frustum must be attached as a camera so its projection matrix is rebuilt. */}
        <orthographicCamera attach="shadow-camera" args={[-50, 50, 42, -34, 1, 180]} />
      </directionalLight>
      {/* Image-based lighting from a procedural studio of light panels: gives metals and glazes real reflections. */}
      <Environment key={night ? 'n' : 'd'} resolution={128} frames={1} environmentIntensity={night ? 0.12 : 0.16}>
        <color attach="background" args={[night ? '#0a0f1c' : '#9fb7cf']} />
        <Lightformer form="rect" intensity={night ? 0.6 : 3} color={night ? '#6d84b8' : '#ffffff'} position={[0, 12, 0]} rotation-x={Math.PI / 2} scale={[40, 40, 1]} />
        <Lightformer form="rect" intensity={night ? 2 : 6} color={night ? '#ffb46a' : '#fff1dc'} position={[-10, 5, 8]} scale={[10, 4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={night ? 0.3 : 1.2} color={night ? '#30406a' : '#c8d8ff'} position={[10, 3, -8]} scale={[12, 3, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={night ? 0.1 : 0.8} color={night ? '#1a1410' : '#b49a78'} position={[0, -6, 0]} rotation-x={-Math.PI / 2} scale={[40, 40, 1]} />
      </Environment>
    </>
  );
}

function Ground({ scene }: { scene: SceneId }) {
  const tex = getSceneTextures();
  const maps = useMemo(() => {
    const m = tex.grass.map.clone(); m.repeat.set(60, 60); m.needsUpdate = true;
    const b = tex.grass.bump.clone(); b.repeat.set(60, 60); b.needsUpdate = true;
    return { m, b };
  }, [tex]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
      <planeGeometry args={[600, 600]} />
      <meshStandardMaterial map={maps.m} bumpMap={maps.b} bumpScale={3} color={scene === 'parade' ? '#5d5a4a' : '#ffffff'} roughness={1} />
    </mesh>
  );
}

function PostFX({ quality, night }: { quality: string; night: boolean }) {
  const dpr = useThree((state) => state.viewport.dpr);
  if (quality === 'Low') return null;
  const high = quality === 'High';
  return (
    // Keyed so every buffer is rebuilt at the new size; ambient occlusion otherwise samples stale depth.
    <EffectComposer key={`${quality}-${dpr}`} multisampling={0}>
      <N8AO halfRes={!high} aoRadius={1.6} distanceFalloff={0.6} intensity={night ? 1.6 : 2.6} quality={high ? 'high' : 'medium'} />
      <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.2} intensity={night ? 1.25 : 0.35} radius={0.78} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.28} darkness={night ? 0.62 : 0.4} />
      <SMAA />
    </EffectComposer>
  );
}

/** WASD walking: moves the camera and the orbit target together, with bounds and simple collision. */
function KeyboardWalk({ enabled, scene }: { enabled: boolean; scene: SceneId }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const keys = useRef(new Set<string>());
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (!(e.target instanceof HTMLInputElement)) keys.current.add(e.key.toLowerCase()); };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const blur = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, []);
  useFrame((_, delta) => {
    if (!enabled) return;
    const k = keys.current;
    const v = new THREE.Vector3();
    if (k.has('w') || k.has('arrowup')) v.z -= 1;
    if (k.has('s') || k.has('arrowdown')) v.z += 1;
    if (k.has('a') || k.has('arrowleft')) v.x -= 1;
    if (k.has('d') || k.has('arrowright')) v.x += 1;
    if (!v.lengthSq()) return;
    v.applyQuaternion(camera.quaternion);
    v.y = 0;
    v.normalize().multiplyScalar(Math.min(delta, 0.05) * (k.has('shift') ? 14 : 7));
    const next = camera.position.clone().add(v);
    next.x = THREE.MathUtils.clamp(next.x, -45, 45);
    next.z = THREE.MathUtils.clamp(next.z, -40, 50);
    if (isMovementBlocked(scene, next.x, next.z)) return;
    const applied = next.sub(camera.position);
    camera.position.add(applied);
    camera.position.y = Math.max(1.7, camera.position.y);
    if (controls) { controls.target.add(applied); controls.update(); }
  });
  return null;
}

function CameraRig({ scene, aerial, hero }: { scene: SceneId; aerial: boolean; hero: boolean }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  useEffect(() => {
    const v = views[scene];
    const pos: [number, number, number] = hero ? [-6, 4.5, 44] : aerial ? v.aerial : v.pos;
    const target: [number, number, number] = hero ? [-11, 9.5, 0] : v.target;
    camera.position.set(...pos);
    if (controls) { controls.target.set(...target); controls.update(); } else camera.lookAt(...target);
  }, [camera, controls, scene, aerial, hero]);
  return null;
}

function SceneContent({ scene, night, procession, parade, replayKey, gold, onDiscover, aerial, quality, hero = false }: WorldProps) {
  const isNight = night || scene === 'parade';
  return (
    <>
      <Atmosphere night={isNight} quality={quality} />
      <Ground scene={scene} />
      {scene === 'palace' && <><Palace night={isNight} gold={gold} onDiscover={onDiscover} /><PalaceGrounds night={isNight} /></>}
      {scene === 'savari' && <Suspense fallback={null}><Savari active={procession} replayKey={replayKey} onDiscover={onDiscover} night={isNight} gold={gold} /></Suspense>}
      {scene === 'village' && <Suspense fallback={null}><Village onDiscover={onDiscover} night={isNight} /></Suspense>}
      {scene === 'exhibition' && <Suspense fallback={null}><Exhibition onDiscover={onDiscover} night={isNight} /></Suspense>}
      {scene === 'parade' && <Suspense fallback={null}><Parade active={parade} replayKey={replayKey} onDiscover={onDiscover} /></Suspense>}
      <OrbitControls makeDefault enableDamping dampingFactor={0.08} minDistance={3} maxDistance={aerial ? views[scene].max * 1.3 : views[scene].max} maxPolarAngle={Math.PI / 2.06} enablePan />
      <CameraRig scene={scene} aerial={aerial} hero={hero} />
      <KeyboardWalk enabled={!aerial && !hero} scene={scene} />
      <PostFX quality={quality} night={isNight} />
    </>
  );
}

export default function World(props: WorldProps) {
  const dpr: number | [number, number] = props.quality === 'Low' ? 1 : props.quality === 'High' ? [1.5, 2] : [1, 1.5];
  const capture = useRef<(() => void) | null>(null);
  const activeScene = useRef(props.scene);
  useEffect(() => { activeScene.current = props.scene; }, [props.scene]);
  useEffect(() => { props.onCaptureReady(() => capture.current?.()); }, [props.onCaptureReady]);
  return (
    <Canvas
      shadows={props.quality === 'Low' ? false : 'soft'}
      dpr={dpr}
      camera={{ position: [0, 7, 30], fov: 45, near: 0.1, far: 6000 }}
      gl={{ antialias: props.quality === 'Low', powerPreference: 'high-performance', preserveDrawingBuffer: true }}
      onCreated={(state) => {
        const { gl } = state;
        if (import.meta.env.DEV) (window as unknown as { __r3f: unknown }).__r3f = state;
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.0;
        capture.current = () => {
          gl.domElement.toBlob((blob) => {
            if (!blob) return;
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `mysore-dasara-${activeScene.current}.png`;
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 3000);
          }, 'image/png');
        };
      }}
    >
      <SceneContent {...props} />
    </Canvas>
  );
}
