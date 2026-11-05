import * as THREE from 'three';

/**
 * Geometry builders shared by the procedural scenes.
 * All UVs are scaled to world units (divided by `tile`) so a texture keeps the same
 * physical size on a small pillar and on a long wall.
 */

/** Box whose UVs are in world units / tile on every face. */
export function worldBox(w: number, h: number, d: number, tile = 4) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  // Face order in BoxGeometry: +x, -x, +y, -y, +z, -z (4 vertices each).
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, (uv.getX(k) * dims[f][0]) / tile, (uv.getY(k) * dims[f][1]) / tile);
    }
  }
  return g;
}

/**
 * Outline of a cusped (multifoil) arch opening, the motif of Indo-Saracenic arcades.
 * Points run clockwise from the bottom-left jamb, over the arch, to the bottom-right jamb.
 */
export function archOutline(cx: number, bottom: number, width: number, spring: number, lobes = 5, segments = 40) {
  const r = width / 2;
  const pts: THREE.Vector2[] = [new THREE.Vector2(cx - r, bottom), new THREE.Vector2(cx - r, bottom + spring)];
  for (let i = 1; i < segments; i++) {
    const t = Math.PI - (i / segments) * Math.PI;
    const lobe = lobes > 0 ? 0.9 + 0.1 * Math.abs(Math.sin(t * lobes)) : 1;
    // Slightly pointed crown (stilted arch) reads as more architectural than a semicircle.
    const crown = 1 + 0.18 * Math.pow(Math.sin(t), 6);
    pts.push(new THREE.Vector2(cx + Math.cos(t) * r * lobe, bottom + spring + Math.sin(t) * r * lobe * 1.08 * crown));
  }
  pts.push(new THREE.Vector2(cx + r, bottom + spring), new THREE.Vector2(cx + r, bottom));
  return pts;
}

export type ArcadeSpec = {
  width: number; height: number; depth: number; count: number;
  archWidth: number; spring: number; bottom?: number; lobes?: number; tile?: number;
};

/** Evenly spaced arch centres for an arcade. */
export function archCentres(width: number, count: number) {
  const bay = width / count;
  return Array.from({ length: count }, (_, i) => -width / 2 + bay * (i + 0.5));
}

/** A wall slab pierced by a row of arches, extruded to `depth` and centred on z = 0. */
export function arcadeGeometry({ width, height, depth, count, archWidth, spring, bottom = 0, lobes = 5, tile = 4 }: ArcadeSpec) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(width / 2, height);
  shape.lineTo(-width / 2, height);
  shape.closePath();
  for (const cx of archCentres(width, count)) {
    const hole = new THREE.Path(archOutline(cx, bottom, archWidth, spring, lobes).reverse());
    shape.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 });
  g.translate(0, 0, -depth / 2);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile);
  g.computeVertexNormals();
  return g;
}

/** Onion-dome profile for LatheGeometry: bulb swelling past the drum, then an ogee taper to a point. */
export function onionProfile(radius: number, height: number, segments = 36) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    let r: number;
    if (t <= 0.35) r = 0.9 + 0.25 * Math.sin((t / 0.35) * Math.PI / 2);
    else {
      const s = (t - 0.35) / 0.65;
      r = 1.15 * Math.pow(Math.max(0, Math.cos((s * Math.PI) / 2)), 0.8 + 1.6 * s * s);
    }
    pts.push(new THREE.Vector2(Math.max(0.0001, r * radius), t * height));
  }
  return pts;
}

/** Stacked kalasha finial profile (pot-and-spire) for domes. */
export function finialProfile(scale: number) {
  const p: [number, number][] = [[0.0, 0], [0.16, 0], [0.18, 0.05], [0.1, 0.12], [0.22, 0.28], [0.24, 0.38], [0.16, 0.5], [0.06, 0.56], [0.12, 0.62], [0.05, 0.7], [0.04, 0.95], [0.08, 1.02], [0.02, 1.18], [0.0001, 1.25]];
  return p.map(([x, y]) => new THREE.Vector2(x * scale, y * scale));
}

/** Four-sided hipped roof with overhanging eaves and world-scaled UVs. */
export function hipRoof(w: number, d: number, h: number, overhang = 0.5, tile = 2) {
  const hw = w / 2 + overhang;
  const hd = d / 2 + overhang;
  const ridge = Math.max(0, hw - hd);
  const a = new THREE.Vector3(-hw, 0, hd), b = new THREE.Vector3(hw, 0, hd), c = new THREE.Vector3(hw, 0, -hd), e = new THREE.Vector3(-hw, 0, -hd);
  const r1 = new THREE.Vector3(-ridge, h, 0), r2 = new THREE.Vector3(ridge, h, 0);
  const tris: THREE.Vector3[][] = [[a, b, r2], [a, r2, r1], [b, c, r2], [c, e, r1], [c, r1, r2], [e, a, r1]];
  const pos: number[] = [];
  const uvs: number[] = [];
  for (const t of tris) {
    const n = new THREE.Vector3().subVectors(t[1], t[0]).cross(new THREE.Vector3().subVectors(t[2], t[0])).normalize();
    // Project onto the face plane: u along the eave, v up the slope.
    const along = new THREE.Vector3(n.z, 0, -n.x).normalize();
    for (const p of t) {
      pos.push(p.x, p.y, p.z);
      uvs.push(p.dot(along) / tile, (p.y * 1.6) / tile);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

/** Tube along a curve whose radius tapers from r0 to r1 (trunks, tusks, tails, palm trunks). */
export function taperedTube(curve: THREE.Curve<THREE.Vector3>, segments: number, r0: number, r1: number, radial = 12, profile?: (t: number) => number) {
  const g = new THREE.TubeGeometry(curve, segments, 1, radial, false);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, p);
    const r = profile ? profile(t) : THREE.MathUtils.lerp(r0, r1, t);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, k).sub(p).multiplyScalar(r).add(p);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

/** A frond strip bent downward along its length (palm leaves, banana leaves). */
export function bentStrip(length: number, width: number, droop: number, segments = 10) {
  const g = new THREE.PlaneGeometry(length, width, segments, 2);
  g.translate(length / 2, 0, 0);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const t = x / length;
    pos.setY(i, -droop * t * t + Math.abs(pos.getZ(i)) * 0.25);
  }
  g.computeVertexNormals();
  return g;
}

/** Deterministic pseudo-random generator so scenes look the same on every load. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
