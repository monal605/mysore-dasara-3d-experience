import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import * as THREE from 'three';
import { groundAt, isMovementBlocked, pushFromMovers, surfaceOf } from '../systems/CollisionSystem';
import { sound } from '../systems/AudioSystem';
import { game, useGame } from '../systems/GameState';
import { getSceneTextures } from '../systems/TextureSystem';
import { activateFocus } from './Interaction';
import type { SceneId } from './shared';

/** What the player's body is doing this frame, written by the controller and read by the body. */
export const motion = { feet: new THREE.Vector3(), yaw: 0, speed: 0, forward: 1, airborne: false, gesture: -10 };

/** Where you arrive in each scene and which way you are facing (yaw 0 looks toward -z). */
export const spawns: Record<SceneId, { pos: [number, number]; yaw: number }> = {
  palace: { pos: [0, 30], yaw: 0 },
  savari: { pos: [16, 1.6], yaw: Math.PI / 2 },
  parade: { pos: [0, 16], yaw: 0 },
  durbar: { pos: [0, 19], yaw: 0 },
  chamundi: { pos: [0, 26], yaw: 0 },
};

const EYE = 1.62;
const WALK = 3.4;
const RUN = 7;
const FLY = 18;

/**
 * First-person controller: mouse-look with pointer lock (dragging also works if the pointer is free),
 * WASD walking with acceleration, step climbing, head bob, footsteps, flight and riding on moving objects.
 */
export function FirstPerson({ scene, enabled, onUnlock }: { scene: SceneId; enabled: boolean; onUnlock?: () => void }) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const keys = useRef(new Set<string>());
  const look = useRef({ yaw: 0, pitch: 0 });
  const vel = useRef(new THREE.Vector3());
  const floor = useRef(0);
  const bob = useRef(0);
  const stepPhase = useRef(0);
  const vertical = useRef({ jump: 0, v: 0 });
  const rideYaw = useRef<number | null>(null);
  const standing = useRef(new THREE.Vector3());
  const resume = useRef<{ scene: SceneId; x: number; z: number; yaw: number; pitch: number } | null>(null);
  const scratch = useMemo(() => ({ fwd: new THREE.Vector3(), right: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ'), p: new THREE.Vector3(), target: new THREE.Vector3() }), []);

  if (import.meta.env.DEV) (window as unknown as { __player: unknown }).__player = { look, camera };

  // Arrive at the scene's entrance whenever the scene changes or walking resumes.
  useEffect(() => {
    if (!enabled) return;
    const s = spawns[scene];
    const back = resume.current?.scene === scene ? resume.current : null;
    const x = back ? back.x : s.pos[0];
    const z = back ? back.z : s.pos[1];
    floor.current = groundAt(scene, x, z);
    camera.position.set(x, floor.current + EYE, z);
    look.current = back ? { yaw: back.yaw, pitch: back.pitch } : { yaw: s.yaw, pitch: 0.02 };
    vel.current.set(0, 0, 0);
    game.set({ ride: null, flying: false });
    const c = camera as THREE.PerspectiveCamera;
    c.fov = 72;
    c.updateProjectionMatrix();
    return () => {
      // Remember where you stood, so leaving the aerial view puts you back in the same spot.
      resume.current = { scene, x: standing.current.x, z: standing.current.z, yaw: look.current.yaw, pitch: look.current.pitch };
      c.fov = 45;
      c.updateProjectionMatrix();
    };
  }, [camera, enabled, scene]);

  useEffect(() => {
    game.set({ immersive: enabled });
    if (!enabled && document.pointerLockElement) document.exitPointerLock();
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const canvas = gl.domElement;
    const apply = (dx: number, dy: number, sensitivity: number) => {
      look.current.yaw -= dx * sensitivity;
      look.current.pitch = THREE.MathUtils.clamp(look.current.pitch - dy * sensitivity, -1.45, 1.45);
    };
    let dragging = false;
    let moved = 0;
    const down = (e: PointerEvent) => {
      sound.unlock();
      if (document.pointerLockElement === canvas) {
        if (e.button === 0 && activateFocus()) motion.gesture = performance.now();
        return;
      }
      dragging = true;
      moved = 0;
    };
    const move = (e: PointerEvent) => {
      if (document.pointerLockElement === canvas) return apply(e.movementX, e.movementY, 0.0021);
      if (!dragging) return;
      moved += Math.abs(e.movementX) + Math.abs(e.movementY);
      apply(e.movementX, e.movementY, 0.0034);
    };
    const up = () => {
      // A click without dragging steps into the world; a drag just looks around.
      if (dragging && moved < 5 && document.pointerLockElement !== canvas) {
        const request = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        request?.catch?.(() => {});
      }
      dragging = false;
    };
    const lockChange = () => {
      const locked = document.pointerLockElement === canvas;
      game.set({ locked });
      keys.current.clear();
      if (!locked) onUnlock?.();
    };
    canvas.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    document.addEventListener('pointerlockchange', lockChange);
    return () => {
      canvas.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.removeEventListener('pointerlockchange', lockChange);
    };
  }, [enabled, gl, onUnlock]);

  useEffect(() => {
    if (!enabled) return;
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const k = e.key.toLowerCase();
      keys.current.add(k);
      if (e.repeat) return;
      if (k === 'e') {
        sound.unlock();
        if (game.get().ride) {
          // Climb down where you climbed up.
          camera.position.copy(standing.current);
          floor.current = groundAt(scene, standing.current.x, standing.current.z);
          game.set({ ride: null });
          rideYaw.current = null;
          game.toast('You step back down.', 1800);
        } else if (activateFocus()) motion.gesture = performance.now();
      }
      if (k === 'f') {
        const flying = !game.get().flying;
        game.set({ flying, ride: null });
        rideYaw.current = null;
        sound.whoosh();
        if (!flying) {
          sound.setWindSpeed(0);
          // Coming down onto a rooftop or inside a wall would trap you, so return to where you last stood.
          if (isMovementBlocked(scene, camera.position.x, camera.position.z, groundAt(scene, camera.position.x, camera.position.z))) {
            camera.position.copy(standing.current);
          }
          floor.current = groundAt(scene, camera.position.x, camera.position.z);
        }
        game.toast(flying ? 'You rise like Garuda. W flies where you look; Space climbs, C descends.' : 'You settle back on the ground.', 3200);
      }
      if (k === 'g' && game.get().held) {
        game.toast(`You set down the ${game.get().held}.`, 1800);
        game.set({ held: null });
      }
      if (k === ' ' && !game.get().flying && vertical.current.jump === 0) vertical.current.v = 3.6;
      if (k === ' ') e.preventDefault();
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const blur = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [enabled, camera, scene]);

  useFrame((_, rawDelta) => {
    if (!enabled) return;
    const dt = Math.min(rawDelta, 0.05);
    const k = keys.current;
    const { ride, flying } = game.get();
    const { e, fwd, right, q, p } = scratch;

    if (ride) {
      const anchor = game.anchors[ride];
      if (anchor) {
        anchor.getWorldPosition(p);
        camera.position.lerp(p, Math.min(1, dt * 7));
        // Turn with the carrier, so you stay facing forward when the elephant turns around.
        anchor.getWorldQuaternion(q);
        const yaw = new THREE.Euler().setFromQuaternion(q, 'YXZ').y;
        if (rideYaw.current !== null) look.current.yaw += yaw - rideYaw.current;
        else {
          // Start each ride facing the view: forward on the howdah, down the hall from the throne.
          look.current.yaw = ride === 'howdah' ? yaw - Math.PI / 2 : Math.PI;
          look.current.pitch = -0.04;
        }
        rideYaw.current = yaw;
      }
      vel.current.set(0, 0, 0);
    } else {
      const axisF = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
      const axisR = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
      e.set(flying ? look.current.pitch : 0, look.current.yaw, 0);
      fwd.set(0, 0, -1).applyEuler(e);
      right.set(1, 0, 0).applyEuler(e);
      const speed = flying ? FLY * (k.has('shift') ? 2.2 : 1) : k.has('shift') ? RUN : WALK;
      const wish = p.set(0, 0, 0).addScaledVector(fwd, axisF).addScaledVector(right, axisR);
      if (wish.lengthSq() > 1) wish.normalize();
      wish.multiplyScalar(speed);
      if (flying) wish.y += ((k.has(' ') ? 1 : 0) - (k.has('c') ? 1 : 0)) * speed * 0.7;
      vel.current.lerp(wish, 1 - Math.exp(-dt * (flying ? 3 : 11)));

      if (flying) {
        camera.position.addScaledVector(vel.current, dt);
        camera.position.x = THREE.MathUtils.clamp(camera.position.x, -170, 170);
        camera.position.z = THREE.MathUtils.clamp(camera.position.z, -170, 170);
        camera.position.y = THREE.MathUtils.clamp(camera.position.y, 1.8, 90);
        sound.setWindSpeed(vel.current.length());
        floor.current = groundAt(scene, camera.position.x, camera.position.z);
      } else {
        pushFromMovers(camera.position);
        // Slide along walls by testing each axis on its own.
        const cur = floor.current;
        const nx = camera.position.x + vel.current.x * dt;
        const nz = camera.position.z + vel.current.z * dt;
        if (!isMovementBlocked(scene, nx, camera.position.z, cur)) camera.position.x = nx; else vel.current.x = 0;
        if (!isMovementBlocked(scene, camera.position.x, nz, cur)) camera.position.z = nz; else vel.current.z = 0;
        const target = groundAt(scene, camera.position.x, camera.position.z);
        floor.current += (target - floor.current) * Math.min(1, dt * (target > floor.current ? 14 : 8));

        const v = vertical.current;
        if (v.v !== 0 || v.jump > 0) {
          v.jump += v.v * dt;
          v.v -= 11 * dt;
          if (v.jump <= 0) {
            v.jump = 0;
            v.v = 0;
            sound.footstep(surfaceOf(scene));
          }
        }
        const moving = Math.hypot(vel.current.x, vel.current.z);
        if (moving > 0.4 && v.jump === 0) {
          stepPhase.current += moving * dt * 1.75;
          if (Math.floor(stepPhase.current / Math.PI) !== Math.floor((stepPhase.current - moving * dt * 1.75) / Math.PI)) sound.footstep(surfaceOf(scene));
        }
        const amp = Math.min(moving / WALK, 1.4);
        bob.current += (Math.sin(stepPhase.current * 2) * 0.032 * amp - bob.current) * Math.min(1, dt * 14);
        camera.position.y = floor.current + EYE + bob.current + v.jump;
        standing.current.copy(camera.position);
      }
    }
    e.set(look.current.pitch, look.current.yaw, 0);
    camera.quaternion.setFromEuler(e);
    fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
    sound.updateListener(camera.position, fwd);
    // Hand the body everything it needs to walk, run, sit or fly in step with the view.
    const flat = Math.hypot(vel.current.x, vel.current.z);
    motion.feet.set(camera.position.x, floor.current + vertical.current.jump, camera.position.z);
    motion.yaw = look.current.yaw;
    motion.speed = flat;
    motion.forward = flat > 0.05 ? Math.sign(-Math.sin(look.current.yaw) * vel.current.x - Math.cos(look.current.yaw) * vel.current.z) || 1 : 1;
    motion.airborne = vertical.current.jump > 0.05;
  });
  return null;
}

const BODY_URL = `${import.meta.env.BASE_URL}models/person.glb`;
const LEGS = /^(root|pelvis|thigh|calf|foot|ball)/;
const blendCache = new Map<string, THREE.AnimationClip>();

/** A clip whose legs come from one animation and whose upper body comes from another. */
function mixClip(clips: THREE.AnimationClip[], legsName: string, upperName: string) {
  const key = `${legsName}+${upperName}`;
  const hit = blendCache.get(key);
  if (hit) return hit;
  const legs = THREE.AnimationClip.findByName(clips, legsName);
  const upper = THREE.AnimationClip.findByName(clips, upperName);
  if (!legs || !upper) throw new Error(`Missing clip ${legsName} or ${upperName}`);
  const bone = (t: THREE.KeyframeTrack) => t.name.split('.')[0];
  const clip = new THREE.AnimationClip(key, legs.duration, [...legs.tracks.filter((t) => LEGS.test(bone(t))), ...upper.tracks.filter((t) => !LEGS.test(bone(t)))]);
  blendCache.set(key, clip);
  return clip;
}

/**
 * Your own body. The same rigged figure as the performers, standing under the camera with its head
 * hidden, so looking down shows your legs walking, and your arms reach out when you use something.
 * It also carries whatever you hold, and that light moves with your hand.
 */
export function PlayerBody({ visible }: { visible: boolean }) {
  const { scene, animations } = useGLTF(BODY_URL);
  const camera = useThree((s) => s.camera);
  const held = useGame((s) => s.held);
  const ride = useGame((s) => s.ride);
  const flying = useGame((s) => s.flying);
  const model = useMemo(() => {
    const c = cloneSkinned(scene);
    const tint: Record<string, string> = { Coat: '#f1ebdd', Dhoti: '#ede4cf', MI_Superhero_Male: '#e7b996' };
    c.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      const name = (mesh.material as THREE.Material).name;
      // The head, face and turban are hidden: the camera is where your eyes are.
      if (/Turban|Eyes|Gold/.test(mesh.name) || name === 'Turban' || name === 'Gold' || /Eye/.test(name)) mesh.visible = false;
      if (tint[name]) {
        const m = (mesh.material as THREE.MeshStandardMaterial).clone();
        m.color.set(tint[name]);
        mesh.material = m;
      }
    });
    return c;
  }, [scene]);
  const mixer = useMemo(() => new THREE.AnimationMixer(model), [model]);
  const hands = useMemo(() => ({ right: model.getObjectByName('hand_r'), left: model.getObjectByName('hand_l'), head: model.getObjectByName('neck_01'), skull: model.getObjectByName('Head') }), [model]);
  const holder = useRef<THREE.Group>(null);
  const flame = useRef<THREE.Group>(null);
  const light = useRef<THREE.PointLight>(null);
  const current = useRef<{ key: string; action: THREE.AnimationAction } | null>(null);
  const v = useMemo(() => new THREE.Vector3(), []);
  const tex = getSceneTextures();

  const play = (key: string, clip: THREE.AnimationClip, speed = 1) => {
    if (current.current?.key === key) {
      current.current.action.timeScale = speed;
      return;
    }
    const action = mixer.clipAction(clip);
    action.reset();
    action.timeScale = speed;
    action.fadeIn(0.22).play();
    current.current?.action.fadeOut(0.22);
    current.current = { key, action };
  };

  useFrame(({ clock }, delta) => {
    const now = performance.now();
    const gesturing = now - motion.gesture < 950;
    const run = motion.speed > 5;
    const moving = motion.speed > 0.35;
    let legs = moving ? (run ? 'Jog_Fwd_Loop' : 'Walk_Loop') : 'Idle_Loop';
    // Carrying something, both hands come forward to hold it in front of you.
    let upper = held ? 'Driving_Loop' : legs;
    if (gesturing) upper = 'Interact';
    if (ride) { legs = 'Sitting_Idle_Loop'; upper = gesturing ? 'Interact' : held ? 'Driving_Loop' : 'Sitting_Idle_Loop'; }
    if (flying) { legs = 'Swim_Fwd_Loop'; upper = held ? 'Driving_Loop' : 'Swim_Fwd_Loop'; }
    const key = `${legs}+${upper}`;
    const clip = legs === upper ? THREE.AnimationClip.findByName(animations, legs) : mixClip(animations, legs, upper);
    if (clip) play(key, clip, moving && !ride && !flying ? motion.forward * Math.min(1.5, motion.speed / (run ? 6 : 1.6)) : 1);
    mixer.update(Math.min(delta, 0.05));
    // The clips animate the head's scale too, so it is collapsed again after every update.
    hands.skull?.scale.setScalar(0.001);

    // Stand under the camera, a little behind it, so the view is from the face and not inside the neck.
    const yaw = motion.yaw;
    model.rotation.y = yaw + Math.PI;
    // Close enough that looking down shows your chest and stride; the near clip trims the collar away.
    const back = 0.04;
    model.position.set(motion.feet.x + Math.sin(yaw) * back, motion.feet.y, motion.feet.z + Math.cos(yaw) * back);
    if (ride || flying) {
      // Seated or flying, the body hangs from the head instead of standing on the floor.
      model.updateMatrixWorld(true);
      if (hands.head) {
        hands.head.getWorldPosition(v);
        model.position.y += camera.position.y - 0.12 - v.y;
        model.position.x += camera.position.x + Math.sin(yaw) * back - v.x;
        model.position.z += camera.position.z + Math.cos(yaw) * back - v.z;
      }
    }
    model.scale.setScalar(0.93);
    if (holder.current && hands.left && hands.right) {
      model.updateMatrixWorld(true);
      const h = holder.current;
      // Held between both hands, tipped a little forward so the flame is in view.
      hands.left.getWorldPosition(h.position);
      hands.right.getWorldPosition(v);
      h.position.lerp(v, 0.65);
      // Off to the right and out ahead, like a torch-bearer holds it, rather than in front of your eyes.
      h.position.x += -Math.sin(yaw) * 0.16 + Math.cos(yaw) * 0.2;
      h.position.z += -Math.cos(yaw) * 0.16 - Math.sin(yaw) * 0.2;
      h.position.y -= 0.12;
      h.rotation.set(-0.42, yaw, -0.18, 'YXZ');
      h.scale.setScalar(0.8);
    }
    const t = clock.elapsedTime;
    if (flame.current) flame.current.scale.y = 1 + Math.sin(t * 17) * 0.12 + Math.sin(t * 31) * 0.07;
    if (light.current) light.current.intensity = held ? (held === 'torch' ? 20 : 9) * (0.86 + Math.sin(t * 13) * 0.08 + Math.sin(t * 29) * 0.06) : 0;
  });
  useEffect(() => () => { mixer.stopAllAction(); }, [mixer]);

  return (
    <>
      <primitive object={model} visible={visible} />
      <group ref={holder}>
        {/* Stays mounted with zero intensity: adding a light at runtime would force every shader to recompile. */}
        <pointLight ref={light} position={[0, 0.7, 0]} color={held === 'lamp' ? '#ffd08a' : '#ff9a44'} intensity={0} distance={13} decay={1.6} />
        {visible && held === 'torch' && (
          <group>
            <mesh position={[0, 0.2, 0]} castShadow><cylinderGeometry args={[0.02, 0.026, 0.72, 8]} /><meshStandardMaterial color="#4a3020" roughness={0.9} /></mesh>
            <mesh position={[0, 0.58, 0]}><cylinderGeometry args={[0.05, 0.032, 0.12, 8]} /><meshStandardMaterial color="#22180f" roughness={1} /></mesh>
            <group ref={flame} position={[0, 0.74, 0]}>
              <sprite scale={[0.26, 0.5, 1]}><spriteMaterial map={tex.glow} color={new THREE.Color(1.9, 0.62, 0.08)} toneMapped={false} transparent blending={THREE.AdditiveBlending} depthWrite={false} /></sprite>
              <sprite scale={[0.11, 0.24, 1]}><spriteMaterial map={tex.glow} color={new THREE.Color(2.4, 1.7, 0.6)} toneMapped={false} transparent blending={THREE.AdditiveBlending} depthWrite={false} /></sprite>
            </group>
          </group>
        )}
        {visible && held === 'lamp' && (
          <group position={[0, 0.05, 0]}>
            <mesh position={[0, 0.02, 0]} castShadow><cylinderGeometry args={[0.1, 0.035, 0.05, 16]} /><meshStandardMaterial color="#b58a3c" metalness={1} roughness={0.3} /></mesh>
            <mesh position={[0, -0.06, 0]}><cylinderGeometry args={[0.025, 0.04, 0.12, 10]} /><meshStandardMaterial color="#b58a3c" metalness={1} roughness={0.3} /></mesh>
            <group ref={flame} position={[0, 0.11, 0]}>
              <sprite scale={[0.12, 0.22, 1]}><spriteMaterial map={tex.glow} color={new THREE.Color(2.4, 1.05, 0.2)} toneMapped={false} transparent blending={THREE.AdditiveBlending} depthWrite={false} /></sprite>
            </group>
          </group>
        )}
      </group>
    </>
  );
}

/** Press Q to toss a handful of marigold petals from your hand. */
export function PetalThrower({ enabled }: { enabled: boolean }) {
  const camera = useThree((s) => s.camera);
  const tex = getSceneTextures();
  const count = 260;
  const points = useRef<THREE.Points>(null);
  const data = useMemo(() => {
    const colors = new Float32Array(count * 3);
    const palette = [[1.1, 0.5, 0.05], [1.2, 0.8, 0.1], [1, 0.16, 0.1], [1.15, 0.65, 0.08]];
    for (let i = 0; i < count; i++) colors.set(palette[i % 4], i * 3);
    return { positions: new Float32Array(count * 3).fill(-500), colors, vel: new Float32Array(count * 3), next: { i: 0 } };
  }, []);
  useEffect(() => {
    if (!enabled) return;
    const dir = new THREE.Vector3();
    const down = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'q' || e.repeat) return;
      sound.unlock();
      camera.getWorldDirection(dir);
      for (let n = 0; n < 34; n++) {
        const i = data.next.i++ % count;
        data.positions[i * 3] = camera.position.x + dir.x * 0.6;
        data.positions[i * 3 + 1] = camera.position.y + dir.y * 0.6 - 0.15;
        data.positions[i * 3 + 2] = camera.position.z + dir.z * 0.6;
        const s = 3.5 + Math.random() * 4.5;
        data.vel[i * 3] = dir.x * s + (Math.random() - 0.5) * 1.6;
        data.vel[i * 3 + 1] = dir.y * s + 2.2 + Math.random() * 1.8;
        data.vel[i * 3 + 2] = dir.z * s + (Math.random() - 0.5) * 1.6;
      }
      sound.cheer();
      motion.gesture = performance.now();
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [enabled, camera, data]);
  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const { positions: p, vel: v } = data;
    for (let i = 0; i < count; i++) {
      if (p[i * 3 + 1] < -100) continue;
      // Petals are light: heavy drag, slow fall, and a flutter from side to side.
      const flutter = Math.sin(clock.elapsedTime * 4 + i) * 0.7;
      v[i * 3] += (-v[i * 3] * 1.7 + flutter) * dt;
      v[i * 3 + 2] += (-v[i * 3 + 2] * 1.7 + flutter * 0.7) * dt;
      v[i * 3 + 1] += (-v[i * 3 + 1] * 1.3 - 1.9) * dt;
      p[i * 3] += v[i * 3] * dt;
      p[i * 3 + 1] += v[i * 3 + 1] * dt;
      p[i * 3 + 2] += v[i * 3 + 2] * dt;
      if (p[i * 3 + 1] < 0.03) p[i * 3 + 1] = -500;
    }
    if (points.current) (points.current.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  });
  return (
    <points ref={points} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[data.positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[data.colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.05} map={tex.glow} vertexColors transparent alphaTest={0.25} depthWrite={false} sizeAttenuation toneMapped={false} />
    </points>
  );
}
