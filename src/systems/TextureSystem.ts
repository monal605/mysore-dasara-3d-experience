import * as THREE from 'three';

/**
 * Procedural texture generation.
 *
 * Every surface map is painted on a 2D canvas at start-up from seeded fractal value noise,
 * so the project needs no downloaded image assets. Colour maps are tagged sRGB; height
 * maps (used as bump maps) stay linear.
 */

const SIZE = 512;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tileable 2D value noise summed over octaves (fractal Brownian motion). */
function makeFbm(seed: number, baseCells = 8, octaves = 5) {
  const rand = mulberry32(seed);
  const lattices: Float32Array[] = [];
  for (let o = 0; o < octaves; o++) {
    const cells = baseCells << o;
    const lattice = new Float32Array(cells * cells);
    for (let i = 0; i < lattice.length; i++) lattice[i] = rand();
    lattices.push(lattice);
  }
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (u: number, v: number) => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      const cells = baseCells << o;
      const x = u * cells;
      const y = v * cells;
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const fx = smooth(x - x0);
      const fy = smooth(y - y0);
      const l = lattices[o];
      const at = (ix: number, iy: number) => l[((iy % cells) + cells) % cells * cells + (((ix % cells) + cells) % cells)];
      const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
      const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
      sum += (a + (b - a) * fy) * amp;
      norm += amp;
      amp *= 0.5;
    }
    return sum / norm;
  };
}

type RGB = [number, number, number];
const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function canvas(size = SIZE) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is not available');
  return { c, ctx };
}

/** Paint every pixel from a callback returning colour and an optional height value. */
function paint(size: number, fn: (u: number, v: number, x: number, y: number) => { color: RGB; height?: number }) {
  const color = canvas(size);
  const height = canvas(size);
  const ci = color.ctx.createImageData(size, size);
  const hi = height.ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = fn(x / size, y / size, x, y);
      const i = (y * size + x) * 4;
      ci.data[i] = r.color[0];
      ci.data[i + 1] = r.color[1];
      ci.data[i + 2] = r.color[2];
      ci.data[i + 3] = 255;
      const h = Math.max(0, Math.min(255, (r.height ?? 0.5) * 255));
      hi.data[i] = hi.data[i + 1] = hi.data[i + 2] = h;
      hi.data[i + 3] = 255;
    }
  }
  color.ctx.putImageData(ci, 0, 0);
  height.ctx.putImageData(hi, 0, 0);
  return { color: color.c, height: height.c };
}

function toTexture(source: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(source);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export type MapPair = { map: THREE.Texture; bump: THREE.Texture };

/** Dressed ashlar masonry: staggered courses, per-block tone, weathering and recessed joints. */
function ashlar(seed: number, base: string, light: string, courses = 8, blocksPerRow = 4): MapPair {
  const grain = makeFbm(seed, 16, 5);
  const stain = makeFbm(seed + 7, 4, 4);
  const blockRand = mulberry32(seed + 3);
  const tones = Array.from({ length: courses * blocksPerRow * 2 }, () => blockRand());
  const b = hex(base);
  const l = hex(light);
  const { color, height } = paint(SIZE, (u, v) => {
    const row = Math.floor(v * courses);
    const fy = v * courses - row;
    const offset = row % 2 ? 0.5 / blocksPerRow : 0;
    const bu = (u + offset) * blocksPerRow;
    const col = Math.floor(bu);
    const fx = bu - col;
    const joint = Math.min(fy, 1 - fy, (fx * courses) / blocksPerRow, ((1 - fx) * courses) / blocksPerRow);
    const tone = tones[(row * blocksPerRow * 2 + ((col % (blocksPerRow * 2)) + blocksPerRow * 2)) % tones.length];
    const g = grain(u, v);
    const s = stain(u, v);
    let c = mix(b, l, 0.25 + tone * 0.45 + (g - 0.5) * 0.5);
    c = mix(c, [c[0] * 0.78, c[1] * 0.76, c[2] * 0.74], Math.max(0, s - 0.55) * 1.6);
    const inJoint = joint < 0.035;
    if (inJoint) c = mix(c, [c[0] * 0.62, c[1] * 0.6, c[2] * 0.58], 0.9);
    const bevel = Math.min(1, joint / 0.07);
    return { color: c, height: inJoint ? 0.1 : 0.45 + bevel * 0.3 + (g - 0.5) * 0.35 };
  });
  return { map: toTexture(color), bump: toTexture(height, false) };
}

/** Lime plaster / whitewash: smooth with soft mottling and rain streaks. */
function plaster(seed: number, base: string, dark: string): MapPair {
  const n = makeFbm(seed, 6, 5);
  const fine = makeFbm(seed + 11, 48, 3);
  const streak = makeFbm(seed + 5, 24, 3);
  const b = hex(base);
  const d = hex(dark);
  const { color, height } = paint(SIZE, (u, v) => {
    const s = streak(u * 0.15, v * 2.5);
    const m = n(u, v);
    const t = Math.max(0, m - 0.5) * 0.9 + Math.max(0, s - 0.62) * 0.8 + (fine(u, v) - 0.5) * 0.12;
    return { color: mix(b, d, Math.max(0, t)), height: 0.5 + (fine(u, v) - 0.5) * 0.6 + (m - 0.5) * 0.3 };
  });
  return { map: toTexture(color), bump: toTexture(height, false) };
}

function grass(seed: number): MapPair {
  const large = makeFbm(seed, 4, 4);
  const mid = makeFbm(seed + 1, 24, 4);
  const blades = makeFbm(seed + 2, 128, 2);
  const dry = hex('#8a8150');
  const lush = hex('#3f5a2a');
  const deep = hex('#2b4220');
  const { color, height } = paint(SIZE, (u, v) => {
    const l = large(u, v);
    const m = mid(u, v);
    const bl = blades(u, v * 0.4);
    let c = mix(deep, lush, m);
    c = mix(c, dry, Math.max(0, l - 0.52) * 1.4);
    c = mix(c, [c[0] * 1.25, c[1] * 1.25, c[2] * 1.1], Math.max(0, bl - 0.55) * 1.2);
    return { color: c, height: bl * 0.7 + m * 0.3 };
  });
  return { map: toTexture(color), bump: toTexture(height, false) };
}

/** Compacted earth with gravel: used for the procession route and parade ground. */
function earth(seed: number, base: string, light: string): MapPair {
  const n = makeFbm(seed, 8, 5);
  const pebble = makeFbm(seed + 9, 96, 2);
  const b = hex(base);
  const l = hex(light);
  const { color, height } = paint(SIZE, (u, v) => {
    const m = n(u, v);
    const p = pebble(u, v);
    let c = mix(b, l, m);
    const stone = p > 0.68;
    if (stone) c = mix(c, [c[0] * 1.18, c[1] * 1.16, c[2] * 1.12], 0.8);
    if (p < 0.25) c = mix(c, [c[0] * 0.7, c[1] * 0.68, c[2] * 0.66], 0.6);
    return { color: c, height: stone ? 0.85 : 0.35 + m * 0.3 };
  });
  return { map: toTexture(color), bump: toTexture(height, false) };
}

/** Large granite flagstones for the palace forecourt. */
function paving(seed: number): MapPair {
  const grain = makeFbm(seed, 32, 4);
  const blotch = makeFbm(seed + 4, 4, 3);
  const r = mulberry32(seed);
  const tones = Array.from({ length: 64 }, () => r());
  const b = hex('#8d867a');
  const l = hex('#b9b2a4');
  const { color, height } = paint(SIZE, (u, v) => {
    const gx = u * 4;
    const gy = v * 4;
    const cx = Math.floor(gx);
    const cy = Math.floor(gy);
    const fx = gx - cx;
    const fy = gy - cy;
    const edge = Math.min(fx, 1 - fx, fy, 1 - fy);
    const tone = tones[(cy * 8 + cx) % 64];
    let c = mix(b, l, 0.3 + tone * 0.4 + (grain(u, v) - 0.5) * 0.6);
    c = mix(c, [c[0] * 0.85, c[1] * 0.84, c[2] * 0.82], Math.max(0, blotch(u, v) - 0.5));
    const joint = edge < 0.012;
    if (joint) c = [c[0] * 0.55, c[1] * 0.55, c[2] * 0.55];
    return { color: c, height: joint ? 0.15 : 0.55 + (grain(u, v) - 0.5) * 0.25 };
  });
  return { map: toTexture(color), bump: toTexture(height, false) };
}

/** Mangalore clay roof tiles. */
function roofTiles(seed: number): MapPair {
  const n = makeFbm(seed, 16, 4);
  const r = mulberry32(seed);
  const tones = Array.from({ length: 256 }, () => r());
  const b = hex('#8e3b22');
  const l = hex('#c0603a');
  const rows = 10;
  const cols = 8;
  const { color, height } = paint(SIZE, (u, v) => {
    const row = Math.floor(v * rows);
    const fy = v * rows - row;
    const off = row % 2 ? 0.5 : 0;
    const cu = u * cols + off;
    const col = Math.floor(cu);
    const fx = cu - col;
    const curve = Math.sin(fx * Math.PI);
    const tone = tones[(row * 16 + (col % 16)) % 256];
    let c = mix(b, l, tone * 0.6 + (n(u, v) - 0.5) * 0.6);
    c = mix(c, [c[0] * 0.55, c[1] * 0.5, c[2] * 0.45], (1 - curve) * 0.6 + fy * 0.35);
    if (fy > 0.9) c = [c[0] * 0.4, c[1] * 0.38, c[2] * 0.36];
    return { color: c, height: curve * 0.7 + (1 - fy) * 0.3 };
  });
  return { map: toTexture(color), bump: toTexture(height, false) };
}

/** Wrinkled elephant hide (used mainly as a bump map). */
function hide(seed: number): MapPair {
  const n = makeFbm(seed, 6, 4);
  const w1 = makeFbm(seed + 1, 40, 3);
  const w2 = makeFbm(seed + 2, 90, 2);
  const b = hex('#8a837c');
  const d = hex('#615a55');
  const { color, height } = paint(SIZE, (u, v) => {
    const cracks = Math.abs(w1(u, v) - 0.5) * 2;
    const fine = Math.abs(w2(u, v) - 0.5) * 2;
    const h = Math.pow(cracks, 0.5) * 0.6 + Math.pow(fine, 0.6) * 0.4;
    const c = mix(d, b, 0.35 + h * 0.5 + (n(u, v) - 0.5) * 0.4);
    return { color: c, height: h };
  });
  return { map: toTexture(color), bump: toTexture(height, false) };
}

/** Velvet caparison cloth with a woven gold zari border along the bottom edge. */
function caparison(): MapPair {
  const n = makeFbm(51, 64, 3);
  const red = hex('#7a0f1d');
  const red2 = hex('#9d1b2b');
  const gold = hex('#d9a441');
  const goldDark = hex('#8e6420');
  const { color, height } = paint(SIZE, (u, v) => {
    const nap = n(u, v);
    let c = mix(red, red2, nap);
    let h = 0.5 + (nap - 0.5) * 0.2;
    if (v > 0.66) {
      const bv = (v - 0.66) / 0.34;
      const band = bv < 0.08 || (bv > 0.86 && bv < 0.94);
      const motifU = (u * 16) % 1;
      const motifV = (bv - 0.12) / 0.7;
      const motif = motifV > 0 && motifV < 1 && Math.hypot(motifU - 0.5, motifV - 0.5) < 0.38 && Math.hypot(motifU - 0.5, motifV - 0.5) > 0.22;
      const dot = motifV > 0 && motifV < 1 && Math.hypot(motifU - 0.5, motifV - 0.5) < 0.1;
      if (band || motif || dot) {
        c = mix(goldDark, gold, 0.5 + nap * 0.5);
        h = 0.85;
      }
      if (bv > 0.95) {
        c = mix(goldDark, gold, ((u * 120) % 1) > 0.5 ? 0.9 : 0.3);
        h = 0.7;
      }
    }
    return { color: c, height: h };
  });
  const map = toTexture(color);
  map.wrapT = THREE.ClampToEdgeWrapping;
  const bump = toTexture(height, false);
  bump.wrapT = THREE.ClampToEdgeWrapping;
  return { map, bump };
}

/** Wide alternating stripes for stall awnings. */
function stripes(a: string, b: string): THREE.Texture {
  const { c, ctx } = canvas(256);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? b : a;
    ctx.fillRect(i * 32, 0, 32, 256);
  }
  const n = makeFbm(77, 32, 3);
  const img = ctx.getImageData(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const i = (y * 256 + x) * 4;
    const k = 0.88 + n(x / 256, y / 256) * 0.2;
    img.data[i] *= k; img.data[i + 1] *= k; img.data[i + 2] *= k;
  }
  ctx.putImageData(img, 0, 0);
  return toTexture(c);
}

/** Alpha-tested foliage card: a cluster of leaves on transparent background. */
function leafCluster(seed: number, light: string, dark: string): THREE.Texture {
  const { c, ctx } = canvas(256);
  const r = mulberry32(seed);
  const l = hex(light);
  const d = hex(dark);
  for (let i = 0; i < 140; i++) {
    const a = r() * Math.PI * 2;
    const rad = Math.pow(r(), 0.6) * 100;
    const x = 128 + Math.cos(a) * rad;
    const y = 128 + Math.sin(a) * rad;
    const tone = mix(d, l, r());
    ctx.fillStyle = `rgb(${tone[0] | 0},${tone[1] | 0},${tone[2] | 0})`;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(r() * Math.PI * 2);
    ctx.beginPath();
    ctx.ellipse(0, 0, 9 + r() * 6, 4 + r() * 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const t = toTexture(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Pinnate coconut-palm frond with tapering leaflets, for an alpha-tested strip. */
function palmFrond(): THREE.Texture {
  const { c, ctx } = canvas(256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = '#6e7a3a';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(0, 128); ctx.lineTo(256, 128); ctx.stroke();
  const r = mulberry32(9);
  for (let i = 4; i < 252; i += 4) {
    const t = i / 256;
    const len = 110 * Math.sin(Math.PI * Math.min(1, t * 1.05)) * (0.85 + r() * 0.15);
    for (const side of [-1, 1]) {
      const g = 90 + r() * 50;
      ctx.strokeStyle = `rgb(${g * 0.55 | 0},${g | 0},${g * 0.35 | 0})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(i, 128);
      ctx.quadraticCurveTo(i + 14, 128 + side * len * 0.5, i + 26, 128 + side * len);
      ctx.stroke();
    }
  }
  const t = toTexture(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Soft radial sprite for bulbs, flames and firework sparks. */
function glow(): THREE.Texture {
  const { c, ctx } = canvas(64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.15)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Painted rangoli for the village courtyard. */
function rangoli(): THREE.Texture {
  const { c, ctx } = canvas(512);
  ctx.translate(256, 256);
  const rings = [
    { r: 240, n: 16, col: '#c2412c' }, { r: 200, n: 12, col: '#e8b13a' },
    { r: 160, n: 16, col: '#2f7d6a' }, { r: 115, n: 8, col: '#f2ecdc' }, { r: 70, n: 8, col: '#b8325a' },
  ];
  for (const ring of rings) {
    ctx.fillStyle = ring.col;
    for (let i = 0; i < ring.n; i++) {
      ctx.save();
      ctx.rotate((i / ring.n) * Math.PI * 2);
      ctx.beginPath();
      ctx.ellipse(0, -ring.r * 0.72, ring.r * 0.12, ring.r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.fillStyle = '#e8b13a';
  ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2ecdc';
  for (let i = 0; i < 64; i++) {
    ctx.beginPath(); ctx.arc(Math.cos(i / 64 * Math.PI * 2) * 248, Math.sin(i / 64 * Math.PI * 2) * 248, 4, 0, Math.PI * 2); ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export type SceneTextures = {
  stone: MapPair; plaster: MapPair; whitewash: MapPair; redOxide: MapPair; grass: MapPair; earth: MapPair; darkEarth: MapPair;
  paving: MapPair; tiles: MapPair; hide: MapPair; caparison: MapPair;
  awningRed: THREE.Texture; awningGreen: THREE.Texture; leaves: THREE.Texture; leavesDark: THREE.Texture; frond: THREE.Texture;
  glow: THREE.Texture; rangoli: THREE.Texture;
};

let cache: SceneTextures | null = null;

/** Lazily builds the shared texture set once per page load. */
export function getSceneTextures(): SceneTextures {
  if (cache) return cache;
  cache = {
    stone: ashlar(3, '#a99f8e', '#ddd5c4'),
    plaster: plaster(12, '#e6dccb', '#a69b86'),
    whitewash: plaster(21, '#ece6da', '#a9a294'),
    redOxide: plaster(33, '#94442e', '#5e2a1d'),
    grass: grass(5),
    earth: earth(8, '#8c6c4a', '#c2a27a'),
    darkEarth: earth(14, '#3b3029', '#6a5848'),
    paving: paving(19),
    tiles: roofTiles(23),
    hide: hide(29),
    caparison: caparison(),
    awningRed: stripes('#a3242f', '#efe3c8'),
    awningGreen: stripes('#20604f', '#efe3c8'),
    leaves: leafCluster(41, '#6f8f3c', '#24401c'),
    leavesDark: leafCluster(43, '#4f7a3a', '#173322'),
    frond: palmFrond(),
    glow: glow(),
    rangoli: rangoli(),
  };
  return cache;
}

/** Returns a cheap clone that shares the image but has its own tiling. */
export function tiled<T extends THREE.Texture>(texture: T, x: number, y: number): T {
  const t = texture.clone() as T;
  t.repeat.set(x, y);
  t.needsUpdate = true;
  return t;
}
