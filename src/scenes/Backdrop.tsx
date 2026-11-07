import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { game } from '../systems/GameState';
import { sound } from '../systems/AudioSystem';
import { seeded } from './geometry';
import { Interactable } from './Interaction';
import { useInstances, type SceneId } from './shared';

/**
 * What lies beyond each scene: a ring of hills with Chamundi Hill on the skyline, a city of instanced
 * buildings whose windows light up after dusk, and stone gateways that walk you between scenes.
 */
function facadeTextures() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const e = document.createElement('canvas');
  e.width = e.height = 128;
  const x = c.getContext('2d')!;
  const y = e.getContext('2d')!;
  x.fillStyle = '#d9d0bf';
  x.fillRect(0, 0, 128, 128);
  y.fillStyle = '#000';
  y.fillRect(0, 0, 128, 128);
  const r = seeded(17);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const px = 8 + col * 30;
      const py = 8 + row * 30;
      x.fillStyle = '#7d756a';
      x.fillRect(px, py, 20, 20);
      if (r() < 0.32) {
        y.fillStyle = r() < 0.7 ? '#ffc070' : '#ffe6b0';
        y.fillRect(px, py, 20, 20);
      }
    }
  }
  const make = (canvas: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.repeat.set(3, 4);
    return t;
  };
  return { map: make(c, true), emissive: make(e, true) };
}

let facades: ReturnType<typeof facadeTextures> | null = null;

export function City({ night, inner = 120, outer = 340, y = 0, count = 460, avoid }: { night: boolean; inner?: number; outer?: number; y?: number; count?: number; avoid?: (x: number, z: number) => boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  facades ??= facadeTextures();
  const items = useMemo(() => {
    const r = seeded(91);
    const tones = ['#e6d9c4', '#d9b18a', '#c9d2d0', '#e8c9b0', '#bfae98', '#f0e6d2'].map((h) => new THREE.Color(h));
    const out: { p: THREE.Vector3; s: THREE.Vector3; c: THREE.Color; r: THREE.Euler }[] = [];
    while (out.length < count) {
      const a = r() * Math.PI * 2;
      const d = inner + Math.pow(r(), 0.7) * (outer - inner);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (avoid?.(x, z)) continue;
      const h = 5 + r() * r() * 20;
      out.push({ p: new THREE.Vector3(x, y + h / 2, z), s: new THREE.Vector3(7 + r() * 11, h, 7 + r() * 11), c: tones[Math.floor(r() * tones.length)], r: new THREE.Euler(0, Math.floor(r() * 4) * (Math.PI / 2) + r() * 0.2, 0) });
    }
    return out;
  }, [inner, outer, y, count, avoid]);
  useInstances(ref, items);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} frustumCulled={false}>
      <boxGeometry />
      <meshStandardMaterial map={facades.map} emissiveMap={facades.emissive} emissive="#ffffff" emissiveIntensity={night ? 0.5 : 0} roughness={0.92} />
    </instancedMesh>
  );
}

/** Distant hills in a single silhouette. Unfogged, because the colour already includes the aerial haze. */
export function Hills({ color, night, y = 0 }: { color: string; night: boolean; y?: number }) {
  const lamps = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => {
    const segs = 180;
    const pos: number[] = [];
    const index: number[] = [];
    const height = (a: number) => {
      const base = 18 + Math.sin(a * 3 + 1) * 9 + Math.sin(a * 7 + 2) * 6 + Math.sin(a * 17) * 2.4 + Math.sin(a * 31 + 4) * 1.1;
      // Chamundi Hill rises to the south-east of the city.
      const d = Math.atan2(Math.sin(a - 0.9), Math.cos(a - 0.9));
      return base + 62 * Math.exp(-(d * d) / 0.03);
    };
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const r = 370 + Math.sin(a * 5) * 16;
      pos.push(Math.cos(a) * r, 0, Math.sin(a) * r, Math.cos(a) * r, height(a), Math.sin(a) * r);
      if (i < segs) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(index);
    return g;
  }, []);
  const lampItems = useMemo(() => {
    const r = seeded(5);
    return Array.from({ length: 70 }, () => {
      const a = 0.9 + (r() - 0.5) * 0.12;
      const t = r();
      const rad = 368;
      return { p: new THREE.Vector3(Math.cos(a) * rad, 20 + t * 56 * (1 - Math.abs(a - 0.9) * 8), Math.sin(a) * rad), c: new THREE.Color(5, 3.2, 1.3), s: 1 };
    });
  }, []);
  useInstances(lamps, lampItems);
  return (
    <group position={[0, y, 0]}>
      <mesh geometry={geometry}>
        <meshBasicMaterial color={color} side={THREE.DoubleSide} fog={false} />
      </mesh>
      <instancedMesh ref={lamps} args={[undefined, undefined, lampItems.length]} visible={night} frustumCulled={false}>
        <sphereGeometry args={[0.5, 5, 4]} />
        <meshBasicMaterial toneMapped={false} fog={false} />
      </instancedMesh>
    </group>
  );
}

function labelTexture(text: string) {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#231a12';
  x.fillRect(0, 0, 768, 128);
  x.strokeStyle = '#d6ad62';
  x.lineWidth = 6;
  x.strokeRect(8, 8, 752, 112);
  x.fillStyle = '#f1dcae';
  x.font = '600 50px Georgia, serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, 384, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A carved stone gateway you walk up to in order to travel to the next part of the festival. */
export function Portal({ to, name, position, rotation = 0 }: { to: SceneId; name: string; position: [number, number, number]; rotation?: number }) {
  const label = useMemo(() => labelTexture(name), [name]);
  useLayoutEffect(() => () => label.dispose(), [label]);
  const pillar = useMemo(() => new THREE.LatheGeometry([[0.0001, 0], [0.42, 0], [0.42, 0.3], [0.28, 0.5], [0.24, 3.7], [0.36, 3.95], [0.36, 4.15], [0.0001, 4.15]].map(([a, b]) => new THREE.Vector2(a, b)), 12), []);
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={pillar} position={[s * 2.2, 0, 0]} castShadow receiveShadow><meshStandardMaterial color="#b7ad9b" roughness={0.88} /></mesh>
      ))}
      <mesh position={[0, 4.42, 0]} castShadow><boxGeometry args={[5.5, 0.55, 0.75]} /><meshStandardMaterial color="#a89d8a" roughness={0.88} /></mesh>
      <mesh position={[0, 4.42, 0.385]}><planeGeometry args={[4.8, 0.48]} /><meshStandardMaterial map={label} roughness={0.7} /></mesh>
      <mesh position={[0, 4.42, -0.385]} rotation={[0, Math.PI, 0]}><planeGeometry args={[4.8, 0.48]} /><meshStandardMaterial map={label} roughness={0.7} /></mesh>
      <mesh position={[0, 5.0, 0]} castShadow><coneGeometry args={[0.55, 0.7, 4]} /><meshStandardMaterial color="#c79a4a" metalness={0.8} roughness={0.35} /></mesh>
      {/* Marigold garlands */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.1, 3.75, 0]} rotation={[0, 0, Math.PI]}><torusGeometry args={[1.05, 0.05, 6, 20, Math.PI]} /><meshStandardMaterial color="#e88a1e" roughness={0.85} /></mesh>
      ))}
      <Interactable label={`Walk to ${name}`} hit={[4.2, 4, 1.4]} hitAt={[0, 2, 0]} range={7} onUse={() => {
        sound.whoosh();
        game.actions.travel(to);
      }} />
    </group>
  );
}
