import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls, PerformanceMonitor, Stars } from '@react-three/drei';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { getSceneTextures } from '../systems/TextureSystem';
import { sound } from '../systems/AudioSystem';
import { useGame, type TimeOfDay } from '../systems/GameState';
import { City, Hills } from './Backdrop';
import { ChamundiHill } from './Chamundi';
import { DurbarHall } from './Durbar';
import { Parade, Savari } from './Environments';
import { InteractionSystem } from './Interaction';
import { FirstPerson, PetalThrower, PlayerBody } from './Player';
import { Palace, PalaceGrounds } from './Palace';
import type { Discovery, SceneId } from './shared';

export type { Discovery, SceneId } from './shared';

type WorldProps = {
  quality: string; replayKey: number; scene: SceneId; time: TimeOfDay; procession: boolean; parade: boolean; gold: string;
  onDiscover: (item: Discovery) => void; aerial: boolean; onCaptureReady: (capture: () => void) => void; hero?: boolean; immersive?: boolean;
  /** Menus are showing: the world keeps animating, but at a lower frame rate to save power. */
  paused?: boolean; batterySaver?: boolean;
};

/** Overhead camera for the aerial view, and a static framing behind the menus. */
const views: Record<SceneId, { pos: [number, number, number]; target: [number, number, number]; aerial: [number, number, number]; max: number }> = {
  palace: { pos: [6, 5.5, 40], target: [0, 8.5, 0], aerial: [34, 38, 52], max: 110 },
  savari: { pos: [14, 2.6, 3.4], target: [0, 2.6, -0.8], aerial: [30, 34, 34], max: 110 },
  parade: { pos: [0, 5.5, 21], target: [0, 4.5, -2], aerial: [0, 26, 26], max: 70 },
  durbar: { pos: [0, 2.6, 17], target: [0, 3, -14], aerial: [0, 7.4, 19], max: 24 },
  chamundi: { pos: [4, 4, 30], target: [0, 7, -14], aerial: [28, 34, 48], max: 110 },
};

/** Everything that changes with the hour: sky, sun, fill light, haze and the colour of the far hills. */
const skies: Record<TimeOfDay, { top: string; horizon: string; glow: string; sun: [number, number, number]; sunColor: string; sunPower: number; fillSky: string; fillGround: string; fill: number; fog: string; fogDensity: number; hills: string; env: number }> = {
  dawn: { top: '#3f6ba8', horizon: '#f4c9a8', glow: '#ffcf9e', sun: [-70, 13, 18], sunColor: '#ffc48e', sunPower: 2.8, fillSky: '#c3d0ea', fillGround: '#7c6250', fill: 0.42, fog: '#e7cdb9', fogDensity: 0.0048, hills: '#b9a7a6', env: 0.14 },
  day: { top: '#3f74b5', horizon: '#c9dbe8', glow: '#fff0d0', sun: [-62, 34, 22], sunColor: '#ffeed6', sunPower: 4.2, fillSky: '#d6e6ff', fillGround: '#8a7458', fill: 0.5, fog: '#c4d5e2', fogDensity: 0.0042, hills: '#9eb1b5', env: 0.16 },
  dusk: { top: '#25366e', horizon: '#f2905c', glow: '#ffb070', sun: [72, 9, 24], sunColor: '#ff9f62', sunPower: 2.1, fillSky: '#7c88ba', fillGround: '#4a3428', fill: 0.42, fog: '#cf8f72', fogDensity: 0.0052, hills: '#6d4a5c', env: 0.13 },
  night: { top: '#03060d', horizon: '#1a2440', glow: '#3a2c2a', sun: [-120, 110, -260], sunColor: '#a8bce6', sunPower: 0.55, fillSky: '#3d4f78', fillGround: '#14100c', fill: 0.35, fog: '#0d1424', fogDensity: 0.011, hills: '#0c1220', env: 0.12 },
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

/** Lighting rig: sun or moon, sky fill, image-based reflections and fog, all set by the time of day. */
function Atmosphere({ time, quality }: { time: TimeOfDay; quality: string }) {
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const sky = skies[time];
  const night = time === 'night';
  useEffect(() => {
    scene.fog = new THREE.FogExp2(sky.fog, sky.fogDensity);
    return () => { scene.fog = null; };
  }, [scene, sky]);
  const mapSize = quality === 'High' ? 4096 : 2048;
  const shadowDir: [number, number, number] = night ? [-30, 45, 20] : sky.sun;
  const light = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  // The shadow area travels with you, snapped in steps so shadows do not shimmer as you walk.
  useFrame(() => {
    if (!light.current) return;
    const x = Math.round(camera.position.x / 12) * 12;
    const z = Math.round(camera.position.z / 12) * 12;
    if (target.position.x === x && target.position.z === z && light.current.target === target) return;
    target.position.set(x, 0, z);
    target.updateMatrixWorld();
    light.current.target = target;
    light.current.position.set(x + shadowDir[0], shadowDir[1], z + shadowDir[2]);
  });
  return (
    <>
      <GradientSky top={sky.top} horizon={sky.horizon} glow={sky.glow} sun={sky.sun} />
      {night && <><Moon /><Stars radius={300} depth={60} count={2500} factor={6} saturation={0} fade speed={0.4} /></>}
      <hemisphereLight args={[sky.fillSky, sky.fillGround, sky.fill]} />
      <primitive object={target} />
      {/* Keyed by resolution: a shadow map cannot be resized once allocated, or it samples stale regions. */}
      <directionalLight
        ref={light}
        key={mapSize}
        position={shadowDir}
        intensity={sky.sunPower}
        color={sky.sunColor}
        castShadow
        shadow-mapSize={[mapSize, mapSize]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.05}
      >
        {/* The shadow frustum must be attached as a camera so its projection matrix is rebuilt. */}
        <orthographicCamera attach="shadow-camera" args={[-55, 55, 48, -40, 1, 200]} />
      </directionalLight>
      {/* Image-based lighting from a procedural studio of light panels: gives metals and glazes real reflections. */}
      <Environment key={time} resolution={128} frames={1} environmentIntensity={sky.env}>
        <color attach="background" args={[night ? '#0a0f1c' : time === 'day' ? '#9fb7cf' : '#a8807a']} />
        <Lightformer form="rect" intensity={night ? 0.6 : 3} color={night ? '#6d84b8' : '#ffffff'} position={[0, 12, 0]} rotation-x={Math.PI / 2} scale={[40, 40, 1]} />
        <Lightformer form="rect" intensity={night ? 2 : 6} color={night ? '#ffb46a' : sky.sunColor} position={[-10, 5, 8]} scale={[10, 4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={night ? 0.3 : 1.2} color={night ? '#30406a' : '#c8d8ff'} position={[10, 3, -8]} scale={[12, 3, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={night ? 0.1 : 0.8} color={night ? '#1a1410' : '#b49a78'} position={[0, -6, 0]} rotation-x={-Math.PI / 2} scale={[40, 40, 1]} />
      </Environment>
    </>
  );
}

function Ground({ scene }: { scene: SceneId }) {
  const tex = getSceneTextures();
  const maps = useMemo(() => {
    const m = tex.grass.map.clone(); m.repeat.set(160, 160); m.needsUpdate = true;
    const b = tex.grass.bump.clone(); b.repeat.set(160, 160); b.needsUpdate = true;
    return { m, b };
  }, [tex]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
      <planeGeometry args={[1600, 1600]} />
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
      {/* Ambient occlusion is the most expensive pass, so only High pays for it. */}
      {high ? <N8AO halfRes aoRadius={1.6} distanceFalloff={0.6} intensity={night ? 1.6 : 2.4} quality="medium" /> : <></>}
      <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.2} intensity={night ? 1.2 : 0.35} radius={0.75} resolutionScale={0.5} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.28} darkness={night ? 0.62 : 0.4} />
      <SMAA />
    </EffectComposer>
  );
}

/**
 * Paces rendering instead of drawing as fast as the display allows: 60 fps while you play, 30 with
 * the battery saver, 24 behind menus, nothing at all in a background tab. Moving shadows are redrawn
 * every other frame except on High. This is what keeps a laptop cool.
 */
function FrameDriver({ fps, shadowEvery }: { fps: number; shadowEvery: number }) {
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const frame = useRef(0);
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last >= 1000 / fps - 2) {
        last = t;
        invalidate();
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [fps, invalidate]);
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => { gl.shadowMap.autoUpdate = true; };
  }, [gl]);
  useFrame(() => {
    frame.current++;
    if (frame.current % shadowEvery === 0) gl.shadowMap.needsUpdate = true;
  }, -1);
  return null;
}

/** Static framing behind menus, and the overhead view. First-person movement is handled by FirstPerson. */
function CameraRig({ scene, aerial, hero, immersive }: { scene: SceneId; aerial: boolean; hero: boolean; immersive: boolean }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  useEffect(() => {
    if (immersive) return;
    const v = views[scene];
    const pos: [number, number, number] = hero ? [-6, 4.5, 44] : aerial ? v.aerial : v.pos;
    const target: [number, number, number] = hero ? [-11, 9.5, 0] : v.target;
    camera.position.set(...pos);
    if (controls) { controls.target.set(...target); controls.update(); } else camera.lookAt(...target);
  }, [camera, controls, scene, aerial, hero, immersive]);
  return null;
}

const cityAvoid: Partial<Record<SceneId, (x: number, z: number) => boolean>> = {
  savari: (x, z) => Math.abs(z) < 42 && x > -80 && x < 170,
};

function SceneContent({ scene, time, procession, parade, replayKey, gold, onDiscover, aerial, quality, hero = false, immersive = false }: WorldProps) {
  // The parade always happens after dark. The hill waits at dusk, and the ninth lamp brings on the night.
  const legend = useGame((s) => s.legend);
  const hour: TimeOfDay = scene === 'parade' ? 'night' : scene === 'chamundi' ? (legend ? 'night' : 'dusk') : time;
  const isNight = hour === 'night' || hour === 'dusk';
  const outdoors = scene !== 'durbar';
  const noiseFree = hour === 'night';
  useEffect(() => { sound.setAmbience(scene, hour === 'night'); }, [scene, hour]);
  return (
    <>
      <Atmosphere time={hour} quality={quality} />
      {outdoors && scene !== 'chamundi' && (
        <>
          <Ground scene={scene} />
          <City night={isNight} avoid={cityAvoid[scene]} />
        </>
      )}
      {outdoors && <Hills color={skies[hour].hills} night={noiseFree} y={scene === 'chamundi' ? -74 : 0} />}
      {scene === 'palace' && <><Palace night={isNight} gold={gold} onDiscover={onDiscover} /><PalaceGrounds night={isNight} /></>}
      {scene === 'savari' && <Suspense fallback={null}><Savari active={procession} replayKey={replayKey} onDiscover={onDiscover} night={isNight} gold={gold} /></Suspense>}
      {scene === 'parade' && <Suspense fallback={null}><Parade active={parade} replayKey={replayKey} onDiscover={onDiscover} /></Suspense>}
      {scene === 'durbar' && <Suspense fallback={null}><DurbarHall onDiscover={onDiscover} night={isNight} /></Suspense>}
      {scene === 'chamundi' && <Suspense fallback={null}><ChamundiHill onDiscover={onDiscover} night={isNight} /></Suspense>}
      <OrbitControls makeDefault enabled={aerial && !immersive} enableDamping dampingFactor={0.08} minDistance={3} maxDistance={views[scene].max * 1.3} maxPolarAngle={Math.PI / 2.06} enablePan />
      <CameraRig scene={scene} aerial={aerial} hero={hero} immersive={immersive} />
      <FirstPerson scene={scene} enabled={immersive} />
      <InteractionSystem enabled={immersive} />
      <Suspense fallback={null}><PlayerBody visible={!hero && (immersive || aerial)} /></Suspense>
      <PetalThrower enabled={immersive} />
      <PostFX quality={quality} night={isNight} />
    </>
  );
}

export default function World(props: WorldProps) {
  // Base resolution per quality, never above the screen's own; the monitor lowers it if frames drop.
  const base = Math.min(window.devicePixelRatio || 1, props.quality === 'Low' ? 0.75 : props.quality === 'High' ? 1.5 : 1);
  const [scale, setScale] = useState(1);
  const capture = useRef<(() => void) | null>(null);
  const activeScene = useRef(props.scene);
  useEffect(() => { activeScene.current = props.scene; }, [props.scene]);
  useEffect(() => { props.onCaptureReady(() => capture.current?.()); }, [props.onCaptureReady]);
  const fps = props.paused ? 24 : props.batterySaver || props.quality === 'Low' ? 30 : 60;
  return (
    <Canvas
      frameloop="demand"
      shadows={props.quality === 'Low' ? false : props.quality === 'High' ? 'soft' : true}
      dpr={Math.max(0.5, base * scale)}
      camera={{ position: [0, 7, 30], fov: 45, near: 0.16, far: 6000 }}
      gl={{ antialias: props.quality === 'Low', powerPreference: 'high-performance' }}
      onCreated={(state) => {
        const { gl } = state;
        if (import.meta.env.DEV) (window as unknown as { __r3f: unknown }).__r3f = state;
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.0;
        // Render a fresh frame and copy it in the same task, so no preserved drawing buffer is needed.
        capture.current = () => {
          state.advance(performance.now());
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
      <FrameDriver fps={fps} shadowEvery={props.quality === 'High' ? 1 : 2} />
      {!props.paused && <PerformanceMonitor flipflops={4} onDecline={() => setScale((v) => Math.max(0.6, +(v - 0.15).toFixed(2)))} onIncline={() => setScale((v) => Math.min(1, +(v + 0.1).toFixed(2)))} />}
      <SceneContent {...props} />
    </Canvas>
  );
}
