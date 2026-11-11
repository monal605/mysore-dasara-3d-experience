"""Builds public/models/temple.glb (gopuram, compound wall, sanctum tower) and public/models/nandi.glb.

Usage: blender --background --factory-startup --python tools/blender/build_chamundi.py -- <output_dir> [preview_dir]

Both are original procedural interpretations, generated entirely by this script.
The temple follows the Dravidian gopuram vocabulary: a granite base storey (adhishthana moulding,
pilasters, niches, a deep doorway), then tapering stucco tiers, each with pilasters, sculpture niches,
an overhanging cornice and a parapet (hara) of miniature shrines: square kutas at the corners, barrel-
vaulted shalas at the centre and horseshoe-arched panjaras between. A wagon-vault crown carries
seven gilded kalashas. The niche figures are low-poly standing deities, also generated here.

The Nandi is a recumbent monolithic bull: soft forms fused by a voxel remesh so carved ornaments
(bell chains, saddle-cloth bands) read as cut from the same stone, plus a marigold garland.
Surfaces get a baked procedural colour multiplied by baked ambient occlusion: realism at no runtime cost.
Axes: front faces Blender -Y, which glTF export turns into +Z in the app.
"""
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT = ARGS[0]
PREVIEW = ARGS[1] if len(ARGS) > 1 else None
V = Vector


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, color, rough=0.85, metal=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    return m


class Builder:
    """Accumulates boxes and lathes into per-material bmeshes, then makes one object per material."""

    def __init__(self):
        self.parts = {}

    def bm(self, material):
        if material not in self.parts:
            self.parts[material] = bmesh.new()
        return self.parts[material]

    def box(self, material, center, size, rot_z=0.0):
        b = self.bm(material)
        res = bmesh.ops.create_cube(b, size=1.0)
        m = Matrix.Translation(V(center)) @ Matrix.Rotation(rot_z, 4, 'Z') @ Matrix.Diagonal((*size, 1))
        bmesh.ops.transform(b, matrix=m, verts=res['verts'])

    def lathe(self, material, center, profile, segs=16, scale=(1, 1, 1)):
        b = self.bm(material)
        rings = []
        for r, z in profile:
            ring = []
            for i in range(segs):
                a = i / segs * math.tau
                ring.append(b.verts.new((center[0] + math.cos(a) * r * scale[0], center[1] + math.sin(a) * r * scale[1], center[2] + z * scale[2])))
            rings.append(ring)
        for k in range(len(rings) - 1):
            for i in range(segs):
                j = (i + 1) % segs
                b.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))

    def vault(self, material, center, length, radius, height, segs=12, axis='X'):
        """Barrel (wagon) vault: a half-ellipse extruded along an axis, with end caps."""
        b = self.bm(material)
        ends = []
        for side in (-1, 1):
            ring = []
            for i in range(segs + 1):
                a = i / segs * math.pi
                u = math.cos(a) * radius
                w = math.sin(a) * height
                if axis == 'X':
                    ring.append(b.verts.new((center[0] + side * length / 2, center[1] + u, center[2] + w)))
                else:
                    ring.append(b.verts.new((center[0] + u, center[1] + side * length / 2, center[2] + w)))
            ends.append(ring)
        for i in range(segs):
            b.faces.new((ends[0][i], ends[0][i + 1], ends[1][i + 1], ends[1][i]))
        for ring in ends:
            if len(ring) >= 3:
                b.faces.new(ring)

    def horseshoe(self, material, center, radius, thick, depth, facing_y=-1, rot_z=0.0, segs=14):
        """A kudu (horseshoe) arch: a thick open ring of about 260 degrees, standing upright."""
        b = self.bm(material)
        start, end = -math.pi * 0.22, math.pi * 1.22
        outer, inner = [], []
        for i in range(segs + 1):
            a = start + (end - start) * i / segs
            for lst, r in ((outer, radius), (inner, radius - thick)):
                lst.append((math.cos(a) * r, math.sin(a) * r))
        layers = []
        for d in (-depth / 2, depth / 2):
            rot = Matrix.Rotation(rot_z, 3, 'Z')
            o = [b.verts.new(V(center) + rot @ V((x, d, z))) for x, z in outer]
            n = [b.verts.new(V(center) + rot @ V((x, d, z))) for x, z in inner]
            layers.append((o, n))
        (o0, n0), (o1, n1) = layers
        # Recessed panel filling the arch, carved with a simple face boss
        fill_mat = self._fill if hasattr(self, '_fill') else material
        fb = self.bm(fill_mat)
        rot = Matrix.Rotation(rot_z, 3, 'Z')
        back = depth * 0.1
        pts = [fb.verts.new(V(center) + rot @ V((x, back, z))) for x, z in inner]
        pts.append(fb.verts.new(V(center) + rot @ V((0, back, -(radius - thick) * 0.62))))
        fb.faces.new(pts)
        boss = bmesh.ops.create_uvsphere(fb, u_segments=8, v_segments=6, radius=(radius - thick) * 0.42)
        bmesh.ops.transform(fb, matrix=Matrix.Translation(V(center) + rot @ V((0, back - (radius - thick) * 0.15, 0))) @ Matrix.Diagonal((1, 0.45, 1, 1)), verts=boss['verts'])
        for i in range(segs):
            b.faces.new((o0[i], o0[i + 1], o1[i + 1], o1[i]))
            b.faces.new((n0[i + 1], n0[i], n1[i], n1[i + 1]))
            b.faces.new((o0[i + 1], o0[i], n0[i], n0[i + 1]))
            b.faces.new((o1[i], o1[i + 1], n1[i + 1], n1[i]))

    def objects(self, prefix):
        out = []
        for material, b in self.parts.items():
            me = bpy.data.meshes.new(f'{prefix}_{material.name}')
            b.to_mesh(me)
            b.free()
            o = bpy.data.objects.new(me.name, me)
            o.data.materials.append(material)
            bpy.context.scene.collection.objects.link(o)
            out.append(o)
        self.parts = {}
        return out


def kalasha_profile(s):
    p = [(0.0001, 0), (0.32, 0), (0.34, 0.06), (0.22, 0.14), (0.36, 0.34), (0.38, 0.48), (0.26, 0.64), (0.1, 0.72), (0.18, 0.8), (0.08, 0.9), (0.06, 1.18), (0.12, 1.26), (0.03, 1.46), (0.0001, 1.55)]
    return [(r * s, z * s) for r, z in p]


def kuta(B, M, x, y, z, s, facing):
    """Corner pavilion: square base, pilastered body, cornice and an octagonal domed roof."""
    B.box(M['stucco'], (x, y, z + 0.18 * s), (0.9 * s, 0.9 * s, 0.36 * s))
    B.box(M['stucco'], (x, y, z + 0.62 * s), (0.72 * s, 0.72 * s, 0.56 * s))
    B.box(M['shadow'], (x, y + facing * 0.37 * s, z + 0.62 * s), (0.34 * s, 0.02, 0.42 * s))
    B.box(M['stucco'], (x, y, z + 0.95 * s), (0.98 * s, 0.98 * s, 0.12 * s))
    B.lathe(M['stucco'], (x, y, z + 1.0 * s), [(0.46 * s, 0), (0.48 * s, 0.12 * s), (0.36 * s, 0.38 * s), (0.18 * s, 0.52 * s), (0.0001, 0.58 * s)], segs=8)
    B.lathe(M['stucco'], (x, y, z + 1.56 * s), [(0.0001, 0), (0.07 * s, 0.02 * s), (0.09 * s, 0.12 * s), (0.03 * s, 0.26 * s), (0.0001, 0.3 * s)], segs=8)


def shala(B, M, x, y, z, length, s, facing):
    """Barrel-vaulted pavilion running along the parapet, with a horseshoe gable facing out."""
    B.box(M['stucco'], (x, y, z + 0.18 * s), (length, 0.9 * s, 0.36 * s))
    B.box(M['stucco'], (x, y, z + 0.62 * s), (length * 0.9, 0.72 * s, 0.56 * s))
    for k in range(int(length / (0.5 * s))):
        px = x - length * 0.42 + k * 0.5 * s
        B.box(M['shadow'], (px + 0.25 * s, y + facing * 0.37 * s, z + 0.62 * s), (0.18 * s, 0.02, 0.38 * s))
    B.box(M['stucco'], (x, y, z + 0.94 * s), (length, 0.96 * s, 0.1 * s))
    B.vault(M['stucco'], (x, y, z + 0.99 * s), length * 0.96, 0.46 * s, 0.56 * s, segs=10, axis='X')
    B.horseshoe(M['stucco'], (x, y + facing * 0.44 * s, z + 1.22 * s), 0.36 * s, 0.1 * s, 0.12 * s)
    for k in range(3):
        px = x + (k - 1) * length * 0.3
        B.lathe(M['stucco'], (px, y, z + 1.53 * s), [(0.0001, 0), (0.06 * s, 0.02 * s), (0.08 * s, 0.1 * s), (0.02 * s, 0.24 * s), (0.0001, 0.27 * s)], segs=8)


def panjara(B, M, x, y, z, s, facing):
    """Small nest-shrine with a horseshoe-arched front between the larger pavilions."""
    B.box(M['stucco'], (x, y, z + 0.32 * s), (0.5 * s, 0.6 * s, 0.64 * s))
    B.horseshoe(M['stucco'], (x, y + facing * 0.3 * s, z + 0.78 * s), 0.26 * s, 0.08 * s, 0.1 * s)


def figure_template():
    """A standing deity, as carved in gopuram niches: a tall crown (kirita), four arms, a lower garment
    flaring at the ankles, on a lotus pedestal, framed by a halo arch (prabhavali). One unit tall, low-poly."""
    bm = bmesh.new()

    def ell(loc, r, rot=0.0):
        m = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
        for v in m['verts']:
            p = Matrix.Rotation(rot, 3, 'Y') @ V((v.co.x * r[0], v.co.y * r[1], v.co.z * r[2]))
            v.co = p + V(loc)

    def limb(a, b, r0, r1, n=4):
        for k in range(n + 1):
            t = k / n
            rr = r0 + (r1 - r0) * t
            ell(V(a).lerp(V(b), t), (rr, rr, rr))

    ell((0, 0, 0.04), (0.17, 0.12, 0.05))           # lotus pedestal
    ell((0, 0, 0.11), (0.12, 0.08, 0.03))
    limb((0, 0, 0.13), (0, 0, 0.42), 0.075, 0.1)     # lower garment, flaring at the ankles
    ell((0, 0, 0.47), (0.12, 0.075, 0.07))           # hips and girdle
    limb((0, 0, 0.5), (0, 0, 0.66), 0.075, 0.1)      # torso
    ell((0, 0, 0.67), (0.13, 0.07, 0.05))            # shoulders
    ell((0, 0, 0.76), (0.055, 0.05, 0.065))          # head
    limb((0, 0, 0.81), (0, 0, 0.93), 0.05, 0.018, 3)  # kirita crown
    for sx in (-1, 1):
        limb((sx * 0.12, 0, 0.66), (sx * 0.16, -0.03, 0.52), 0.028, 0.022, 3)   # lower arms, raised in blessing
        limb((sx * 0.16, -0.03, 0.52), (sx * 0.12, -0.07, 0.6), 0.022, 0.02, 2)
        limb((sx * 0.11, 0, 0.68), (sx * 0.2, 0.01, 0.78), 0.024, 0.018, 3)     # upper arms holding emblems
        ell((sx * 0.21, 0.01, 0.82), (0.025, 0.02, 0.03))
    # Halo arch behind the figure
    for i in range(17):
        a = math.pi * i / 16
        ell((math.cos(a) * 0.2, 0.06, 0.7 + math.sin(a) * 0.2), (0.025, 0.02, 0.025))
    for sx in (-1, 1):
        limb((sx * 0.2, 0.06, 0.12), (sx * 0.2, 0.06, 0.7), 0.022, 0.022, 4)
    me = bpy.data.meshes.new('deity')
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('deity', me)
    bpy.context.scene.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    for kind, props in (('REMESH', {'mode': 'VOXEL', 'voxel_size': 0.022}), ('DECIMATE', {'ratio': 0.055})):
        m = o.modifiers.new(kind, kind)
        for k, val in props.items():
            setattr(m, k, val)
        bpy.ops.object.modifier_apply(modifier=m.name)
    print('DEITY', len(o.data.polygons))
    data = o.data.copy()
    bpy.data.objects.remove(o, do_unlink=True)
    return data


def add_figure(B, material, template, pos, height, facing_y):
    b = B.bm(material)
    tmp = bmesh.new()
    tmp.from_mesh(template)
    # Template is Y-up from glTF import converted to Z-up already; normalise height.
    zs = [v.co.z for v in tmp.verts]
    h = max(zs) - min(zs)
    s = height / h
    yaw = 0 if facing_y < 0 else math.pi
    m = Matrix.Translation(V(pos)) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Diagonal((s, s, s, 1)) @ Matrix.Translation(V((0, 0, -min(zs))))
    bmesh.ops.transform(tmp, matrix=m, verts=tmp.verts)
    me = bpy.data.meshes.new('tmpfig')
    tmp.to_mesh(me)
    tmp.free()
    b.from_mesh(me)
    bpy.data.meshes.remove(me)


def build_gopuram(M, fig):
    B = Builder()
    B._fill = M['figure']
    W, D = 14.0, 10.0
    # ---- Granite base storey ----
    # Adhishthana: stepped mouldings
    for i, (h, inset) in enumerate([(0.35, 0), (0.25, 0.18), (0.3, 0.1), (0.2, 0.3), (0.3, 0.2)]):
        z0 = sum(x[0] for x in [(0.35, 0), (0.25, 0.18), (0.3, 0.1), (0.2, 0.3), (0.3, 0.2)][:i])
        B.box(M['granite'], (0, 0, z0 + h / 2), (W + 0.6 - inset * 2, D + 0.6 - inset * 2, h))
    base_top = 1.4
    wall_h = 6.4
    door_w, door_h = 3.0, 6.0
    # Walls around the doorway passage (front and back) and the side walls
    side_w = (W - door_w) / 2
    for sx in (-1, 1):
        B.box(M['granite'], (sx * (door_w / 2 + side_w / 2), 0, base_top + wall_h / 2), (side_w, D, wall_h))
    B.box(M['granite'], (0, 0, base_top + door_h + (wall_h - door_h) / 2), (door_w, D, wall_h - door_h))
    # Passage: dark lining with a lamp glowing at the far end
    for sx in (-1, 1):
        B.box(M['shadow'], (sx * (door_w / 2 - 0.02), 0, base_top + door_h / 2), (0.04, D - 0.2, door_h))
    B.box(M['shadow'], (0, 0, base_top + door_h - 0.02), (door_w, D - 0.2, 0.04))
    B.box(M['shadow'], (0, D / 2 - 0.3, base_top + door_h / 2), (door_w, 0.1, door_h))
    B.box(M['granite'], (0, 0, base_top - 0.02), (door_w, D, 0.04))
    # Door frame: stepped jambs and a heavy lintel
    for k, (w, d) in enumerate([(0.5, 0.3), (0.32, 0.5)]):
        for sx in (-1, 1):
            B.box(M['granite'], (sx * (door_w / 2 + w / 2 - 0.05 + k * 0.32), -D / 2 - d / 2 + 0.05, base_top + door_h / 2), (w, d, door_h + 0.2))
        B.box(M['granite'], (0, -D / 2 - d / 2 + 0.05, base_top + door_h + 0.2 + k * 0.15), (door_w + 1.2 + k * 0.6, d, 0.4))
    # Pilasters and sculpture niches along the base walls (front, back and sides)
    for face in (-1, 1):
        for i in range(6):
            x = -W / 2 + 0.6 + i * ((W - 1.2) / 5)
            if abs(x) < door_w / 2 + 0.9:
                continue
            B.box(M['granite'], (x, face * (D / 2 + 0.12), base_top + wall_h / 2), (0.42, 0.24, wall_h))
            B.box(M['granite'], (x, face * (D / 2 + 0.2), base_top + wall_h - 0.4), (0.62, 0.36, 0.3))
            B.box(M['granite'], (x, face * (D / 2 + 0.2), base_top + 0.3), (0.62, 0.36, 0.3))
        for i in range(5):
            x0 = -W / 2 + 0.6 + (i + 0.5) * ((W - 1.2) / 5)
            if abs(x0) < door_w / 2 + 0.9:
                continue
            B.box(M['shadow'], (x0, face * (D / 2 + 0.01), base_top + 2.9), (0.95, 0.04, 2.1))
            B.box(M['granite'], (x0, face * (D / 2 + 0.1), base_top + 4.15), (1.25, 0.25, 0.25))
            B.box(M['granite'], (x0, face * (D / 2 + 0.1), base_top + 1.75), (1.15, 0.25, 0.18))
            add_figure(B, M['figure'], fig, (x0, face * (D / 2 + 0.12), base_top + 1.84), 1.95, face)
    for side in (-1, 1):
        for j in range(4):
            y = -D / 2 + 1.2 + j * ((D - 2.4) / 3)
            B.box(M['granite'], (side * (W / 2 + 0.12), y, base_top + wall_h / 2), (0.24, 0.42, wall_h))
    # Base cornice (kapota)
    top = base_top + wall_h
    B.box(M['granite'], (0, 0, top + 0.15), (W + 0.9, D + 0.9, 0.3))
    B.box(M['granite'], (0, 0, top + 0.42), (W + 0.5, D + 0.5, 0.24))
    z = top + 0.54
    # ---- Seven stucco tiers ----
    tiers = 7
    w, d = W - 0.6, D - 0.6
    for t in range(tiers):
        h = 2.35 - t * 0.12
        # Body
        B.box(M['stucco'], (0, 0, z + h * 0.45), (w, d, h * 0.9))
        # Pilasters and niches with figures, front and back
        bays = max(3, 9 - t)
        for face in (-1, 1):
            for i in range(bays + 1):
                x = -w / 2 + i * (w / bays)
                B.box(M['stucco'], (x, face * (d / 2 + 0.08), z + h * 0.45), (0.22, 0.16, h * 0.9))
            for i in range(bays):
                x = -w / 2 + (i + 0.5) * (w / bays)
                B.box(M['shadow'], (x, face * (d / 2 + 0.005), z + h * 0.42), (min(0.75, w / bays * 0.6), 0.02, h * 0.62))
                B.horseshoe(M['stucco'], (x, face * (d / 2 + 0.06), z + h * 0.78), 0.26, 0.07, 0.1)
                add_figure(B, M['figure'], fig, (x, face * (d / 2 + 0.08), z + h * 0.12), h * 0.6, face)
        for side in (-1, 1):
            sbays = max(2, int(d / 1.6))
            for j in range(sbays + 1):
                y = -d / 2 + j * (d / sbays)
                B.box(M['stucco'], (side * (w / 2 + 0.08), y, z + h * 0.45), (0.16, 0.22, h * 0.9))
            for j in range(sbays):
                y = -d / 2 + (j + 0.5) * (d / sbays)
                B.box(M['shadow'], (side * (w / 2 + 0.005), y, z + h * 0.42), (0.02, min(0.7, d / sbays * 0.6), h * 0.6))
        # Overhanging cornice
        B.box(M['stucco'], (0, 0, z + h * 0.9 + 0.08), (w + 0.5, d + 0.5, 0.16))
        B.box(M['stucco'], (0, 0, z + h * 0.9 + 0.2), (w + 0.25, d + 0.25, 0.1))
        # Parapet (hara): kutas at corners, a shala at each face centre, panjaras between
        hz = z + h * 0.9 + 0.25
        s = 0.95 - t * 0.06
        for fx in (-1, 1):
            for fy in (-1, 1):
                kuta(B, M, fx * (w / 2 - 0.35 * s), fy * (d / 2 - 0.35 * s), hz, s, fy)
        for face in (-1, 1):
            shala(B, M, 0, face * (d / 2 - 0.35 * s), hz, max(1.4, w * 0.3), s, face)
            for fx in (-1, 1):
                for k in range(max(1, int((w * 0.35 - 1.0) / 0.9))):
                    px = fx * (w * 0.17 + 0.5 + k * 0.9)
                    if abs(px) < w / 2 - 0.9:
                        panjara(B, M, px, face * (d / 2 - 0.3 * s), hz, s, face)
        for side in (-1, 1):
            for k in range(max(1, int((d - 2.0) / 1.0))):
                py = -d / 2 + 1.1 + k * 1.0
                if abs(py) < d / 2 - 0.9:
                    panjara(B, M, side * (w / 2 - 0.3 * s), py, hz, s, 0)
        z += h
        w -= 1.3
        d -= 0.75
    # ---- Crown: wagon vault with horseshoe gables and seven kalashas ----
    B.box(M['stucco'], (0, 0, z + 0.4), (w + 0.4, d + 0.3, 0.8))
    B.box(M['stucco'], (0, 0, z + 0.86), (w + 0.8, d + 0.6, 0.14))
    B.vault(M['stucco'], (0, 0, z + 0.92), w + 0.2, d / 2 + 0.2, 2.6, segs=16, axis='X')
    for sx in (-1, 1):
        B.horseshoe(M['stucco'], (sx * (w / 2 + 0.15), 0, z + 2.0), 1.15, 0.26, 0.3, rot_z=math.pi / 2)
    for face in (-1, 1):
        B.horseshoe(M['stucco'], (0, face * (d / 2 + 0.25), z + 1.7), 0.7, 0.2, 0.25)
    kal = []
    for k in range(7):
        x = -w / 2 + 0.3 + k * ((w - 0.6) / 6)
        kal.append((x, 0, z + 0.92 + 2.6 - 0.05))
    for p in kal:
        B.lathe(M['gold'], p, kalasha_profile(1.15), segs=16)
    # ---- Studded doors, swung open ----
    for sx in (-1, 1):
        hinge = V((sx * door_w / 2, -D / 2 + 0.25, base_top))
        rot = Matrix.Rotation(sx * -1.2, 4, 'Z')
        c = hinge + (rot @ V((-sx * door_w / 4, 0, 0, 1))).to_3d() + V((0, 0, door_h / 2 - 0.1))
        B.box(M['wood'], c, (door_w / 2 - 0.05, 0.14, door_h - 0.3), rot_z=sx * -1.2)
        for i in range(5):
            for j in range(9):
                lx = -sx * (0.25 + i * 0.27)
                p = hinge + (rot @ V((lx, -0.09, 0, 1))).to_3d() + V((0, 0, 0.4 + j * 0.62))
                B.lathe(M['brass'], p, [(0.0001, -0.04), (0.06, -0.02), (0.05, 0.03), (0.0001, 0.05)], segs=6)
    return B.objects('Gopuram')


def build_complex(M):
    """Compound wall either side of the gopuram, and the gilded sanctum tower rising behind it."""
    B = Builder()
    B._fill = M['figure']
    for sx in (-1, 1):
        x0, x1 = sx * 7.4, sx * 32
        cx, L = (x0 + x1) / 2, abs(x1 - x0)
        B.box(M['granite'], (cx, 0, 0.25), (L, 1.4, 0.5))
        B.box(M['stucco'], (cx, 0, 2.3), (L, 1.0, 3.6))
        B.box(M['granite'], (cx, 0, 4.2), (L + 0.2, 1.3, 0.22))
        n = int(L / 2.2)
        for k in range(n + 1):
            x = x0 + sx * k * (L / n)
            B.box(M['stucco'], (x, -0.55, 2.3), (0.3, 0.14, 3.6))
            # Nandi finials along the coping
            if k % 2 == 0:
                B.lathe(M['stucco'], (x, 0, 4.31), [(0.0001, 0), (0.2, 0), (0.22, 0.12), (0.12, 0.3), (0.0001, 0.42)], segs=8)
        for k in range(n):
            x = x0 + sx * (k + 0.5) * (L / n)
            B.box(M['shadow'], (x, -0.51, 2.4), (0.8, 0.02, 1.6))
    # Sanctum tower (vimana) behind the wall, its gilded dome visible over it
    bx, by = 0, 16
    for i in range(4):
        s = 7.5 - i * 1.5
        B.box(M['stucco'], (bx, by, 4.2 + i * 2.1), (s, s, 2.1))
        B.box(M['stucco'], (bx, by, 4.2 + i * 2.1 + 1.1), (s + 0.4, s + 0.4, 0.14))
        for fx in (-1, 1):
            for fy in (-1, 1):
                kuta(B, M, bx + fx * (s / 2 - 0.3), by + fy * (s / 2 - 0.3), 4.2 + i * 2.1 + 1.15, 0.7, fy)
    B.box(M['stucco'], (bx, by, 2.1), (8.5, 8.5, 4.2))
    B.lathe(M['gold'], (bx, by, 12.6), [(1.7, 0), (1.9, 0.5), (1.75, 1.3), (1.1, 2.1), (0.4, 2.5), (0.0001, 2.6)], segs=24)
    B.lathe(M['gold'], (bx, by, 15.15), kalasha_profile(1.3), segs=16)
    return B.objects('Complex')


def bake(objs, size, name, samples=24):
    """Bakes procedural colour and ambient occlusion into one texture, then uses it on one material."""
    scene = bpy.context.scene
    try:
        scene.render.engine = 'CYCLES'
    except TypeError:
        pass
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = name
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.0005)
    bpy.ops.object.mode_set(mode='OBJECT')
    # Imported parts carry their own UV and colour layers; only the baked UVs are needed.
    while obj.data.color_attributes:
        obj.data.color_attributes.remove(obj.data.color_attributes[0])
    while obj.data.uv_layers:
        obj.data.uv_layers.remove(obj.data.uv_layers[0])
    obj.data.uv_layers.new(name='UVMap')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.003)
    bpy.ops.object.mode_set(mode='OBJECT')
    color = bpy.data.images.new(f'{name}_color', size, size)
    ao = bpy.data.images.new(f'{name}_ao', size, size)
    for m in obj.data.materials:
        nt = m.node_tree
        node = nt.nodes.new('ShaderNodeTexImage')
        node.name = 'bake_target'
        nt.nodes.active = node
    for m in obj.data.materials:
        m.node_tree.nodes['bake_target'].image = color
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, margin=6)
    for m in obj.data.materials:
        m.node_tree.nodes['bake_target'].image = ao
    bpy.ops.object.bake(type='AO', margin=6)
    import numpy as np
    c = np.empty(size * size * 4, dtype=np.float32)
    a = np.empty(size * size * 4, dtype=np.float32)
    color.pixels.foreach_get(c)
    ao.pixels.foreach_get(a)
    c = c.reshape(-1, 4)
    a = a.reshape(-1, 4)
    occl = 0.35 + 0.65 * a[:, :1]
    c[:, :3] *= occl
    color.pixels.foreach_set(c.ravel())
    color.pack()
    bpy.data.images.remove(ao)
    baked = bpy.data.materials.new(f'{name}Baked')
    baked.use_nodes = True
    nt = baked.node_tree
    p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = color
    nt.links.new(t.outputs['Color'], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = 0.88
    obj.data.materials.clear()
    obj.data.materials.append(baked)
    return obj


def procedural(name, base, dark, scale=6.0, streak=False, blocks=False, rough=0.9):
    """Material whose colour is noise-driven, so the bake has stains, speckle and joints."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    coord = nt.nodes.new('ShaderNodeTexCoord')
    mapping = nt.nodes.new('ShaderNodeMapping')
    if streak:
        mapping.inputs['Scale'].default_value = (1.0, 1.0, 0.18)
    nt.links.new(coord.outputs['Object'], mapping.inputs['Vector'])
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = scale
    noise.inputs['Detail'].default_value = 9
    nt.links.new(mapping.outputs['Vector'], noise.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.35
    ramp.color_ramp.elements[0].color = (*dark, 1)
    ramp.color_ramp.elements[1].position = 0.75
    ramp.color_ramp.elements[1].color = (*base, 1)
    nt.links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    out = ramp.outputs['Color']
    if blocks:
        brick = nt.nodes.new('ShaderNodeTexBrick')
        brick.inputs['Scale'].default_value = 1.6
        brick.inputs['Mortar Size'].default_value = 0.012
        brick.inputs['Color1'].default_value = (1, 1, 1, 1)
        brick.inputs['Color2'].default_value = (0.86, 0.85, 0.83, 1)
        brick.inputs['Mortar'].default_value = (0.45, 0.42, 0.38, 1)
        nt.links.new(coord.outputs['Object'], brick.inputs['Vector'])
        mult = nt.nodes.new('ShaderNodeMix')
        mult.data_type = 'RGBA'
        mult.blend_type = 'MULTIPLY'
        mult.inputs['Factor'].default_value = 1
        nt.links.new(out, mult.inputs['A'])
        nt.links.new(brick.outputs['Color'], mult.inputs['B'])
        out = mult.outputs['Result']
    nt.links.new(out, p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = rough
    return m


def export(path, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=86, export_yup=True, export_apply=True, export_vertex_color='NONE', export_normals=True)


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def render(objs, path, cam_loc, target, lens=35):
    scene = bpy.context.scene
    for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
        try:
            scene.render.engine = eng
            break
        except TypeError:
            continue
    scene.render.resolution_x, scene.render.resolution_y = 1200, 900
    w = bpy.data.worlds.new('w')
    w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (0.78, 0.7, 0.66, 1)
    bg.inputs[1].default_value = 0.7
    scene.world = w
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    cam.data.lens = lens
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = cam_loc
    cam.rotation_euler = (V(target) - V(cam_loc)).to_track_quat('-Z', 'Y').to_euler()
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
    sun.data.energy = 3.5
    scene.collection.objects.link(sun)
    sun.rotation_euler = (0.9, 0.15, -0.6)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


# =============================== TEMPLE ===============================
reset()
fig = figure_template()
M = {
    'granite': procedural('Granite', (0.46, 0.42, 0.37), (0.24, 0.22, 0.2), scale=14, blocks=True),
    'stucco': procedural('Stucco', (0.93, 0.84, 0.66), (0.7, 0.58, 0.42), scale=3.5, streak=True),
    'figure': procedural('Figure', (0.78, 0.6, 0.42), (0.55, 0.38, 0.26), scale=8),
    'shadow': mat('Shadow', (0.05, 0.04, 0.035), 1.0),
    'wood': procedural('Wood', (0.33, 0.2, 0.11), (0.18, 0.1, 0.05), scale=2, streak=True),
    'gold': mat('Gold', (0.86, 0.62, 0.22), 0.3, 1.0),
    'brass': mat('Brass', (0.78, 0.6, 0.3), 0.35, 1.0),
}
gop = build_gopuram(M, fig)
cpx = build_complex(M)
metal = [o for o in gop + cpx if o.data.materials[0].name in ('Gold', 'Brass')]
stone = [o for o in gop + cpx if o not in metal]
temple = bake(stone, 2048, 'Temple')
bpy.ops.object.select_all(action='DESELECT')
for o in metal:
    o.select_set(True)
bpy.context.view_layer.objects.active = metal[0]
bpy.ops.object.join()
gold = bpy.context.object
gold.name = 'TempleGold'
for p in gold.data.polygons:
    p.use_smooth = True
print('TEMPLE', tris(temple), 'GOLD', tris(gold))
export(f'{OUT}/temple.glb', [temple, gold])
if PREVIEW:
    render([temple, gold], f'{PREVIEW}/temple.png', (14, -34, 9), (0, 0, 13), 30)

# =============================== NANDI ===============================
reset()


class Blobs:
    def __init__(self):
        self.bm = bmesh.new()

    def ell(self, loc, r, rot=None, subd=4):
        m = bmesh.ops.create_icosphere(self.bm, subdivisions=subd, radius=1.0)
        for v in m['verts']:
            p = V((v.co.x * r[0], v.co.y * r[1], v.co.z * r[2]))
            if rot:
                p = rot @ p
            v.co = p + V(loc)

    def chain(self, pts, radii, step=0.05, flat=1.0):
        for i in range(len(pts) - 1):
            a, b = V(pts[i]), V(pts[i + 1])
            n = max(2, int((b - a).length / step))
            for k in range(n):
                t = k / n
                r = radii[i] + (radii[i + 1] - radii[i]) * t
                self.ell(a.lerp(b, t), (r, r * flat, r), subd=3)

    def ring(self, center, radius, tube, axis_rot, n=48, beads=0, bead_r=0.0):
        for i in range(n):
            a = i / n * math.tau
            p = axis_rot @ V((math.cos(a) * radius, math.sin(a) * radius, 0))
            self.ell(V(center) + p, (tube, tube, tube), subd=2)
        for i in range(beads):
            a = i / beads * math.tau
            p = axis_rot @ V((math.cos(a) * radius, math.sin(a) * radius, 0))
            self.ell(V(center) + p, (bead_r, bead_r, bead_r), subd=2)

    def obj(self, name):
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        return o


def mod(o, kind, **props):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new(kind, kind)
    for k, val in props.items():
        setattr(m, k, val)
    bpy.ops.object.modifier_apply(modifier=m.name)


# ---- Pass 1: the body as soft masses, fused and heavily smoothed so no seams between them show ----
b = Blobs()
# Recumbent bull facing +X, lying on its folded legs with the belly almost on the plinth.
b.ell((-0.3, 0, 1.15), (2.25, 1.15, 1.05))            # barrel
b.ell((-1.7, 0, 1.1), (1.05, 1.08, 0.98))             # haunches
b.ell((1.0, 0, 1.3), (1.05, 1.05, 1.1))               # chest and shoulders
b.ell((0.9, 0, 2.2), (0.85, 0.62, 0.58))              # hump
b.chain([(1.35, 0, 1.8), (1.85, 0, 2.3), (2.2, 0, 2.6)], [0.85, 0.7, 0.55])       # thick neck
b.ell((1.85, 0, 1.25), (0.62, 0.24, 0.62))            # dewlap hanging in folds
b.ell((1.5, 0, 0.82), (0.7, 0.26, 0.4))
# Head: long and narrow, sloping down to a broad square muzzle
b.chain([(2.25, 0, 2.78), (2.55, 0, 2.55), (2.85, 0, 2.15)], [0.46, 0.42, 0.36])
b.ell((2.98, 0, 1.98), (0.34, 0.34, 0.3))
for s in (-1, 1):
    # Folded hind leg: the thigh flat against the flank, shank tucked forward under the belly
    b.ell((-1.45, s * 0.98, 0.78), (1.0, 0.38, 0.62))
    b.chain([(-0.8, s * 1.05, 0.28), (0.05, s * 1.05, 0.24)], [0.24, 0.2])
    # Folded foreleg: knee forward, forearm lying back along the plinth
    b.chain([(1.2, s * 0.7, 0.75), (1.7, s * 0.72, 0.32), (1.15, s * 0.72, 0.2)], [0.36, 0.26, 0.21])
body = b.obj('NandiBody')
mod(body, 'REMESH', mode='VOXEL', voxel_size=0.04, use_smooth_shade=True)
mod(body, 'LAPLACIANSMOOTH', iterations=40, lambda_factor=0.9, use_volume_preserve=True)

# ---- Pass 2: crisp carved details, fused onto the smoothed body ----
b = Blobs()
b.bm.from_mesh(body.data)
bpy.data.objects.remove(body, do_unlink=True)
for s in (-1, 1):
    b.ell((2.6, s * 0.3, 2.62), (0.08, 0.07, 0.06))                         # brow ridge
    b.ell((2.62, s * 0.38, 2.42), (0.06, 0.05, 0.045))                      # eye
    b.ell((2.25, s * 0.55, 2.72), (0.32, 0.1, 0.13), Quaternion((0, 0, 1), s * 0.65))  # ears held out sideways
    b.chain([(2.35, s * 0.2, 2.98), (2.28, s * 0.38, 3.2), (2.14, s * 0.46, 3.45)], [0.11, 0.08, 0.03], step=0.025)  # short curved horns
    b.ell((3.18, s * 0.14, 1.96), (0.06, 0.05, 0.05))                       # nostrils
    b.ell((1.25, s * 0.72, 0.12), (0.2, 0.15, 0.1))                         # fore hooves tucked under
    b.ell((0.15, s * 1.04, 0.14), (0.2, 0.15, 0.11))                        # hind hooves
b.chain([(-2.7, 0, 1.3), (-2.9, 0.45, 0.6), (-2.4, 0.98, 0.2), (-1.8, 1.08, 0.15)], [0.1, 0.08, 0.07, 0.05], step=0.03)  # tail curled round the haunch
b.ell((-1.62, 1.1, 0.16), (0.16, 0.12, 0.09))
rx = lambda a: Quaternion((1, 0, 0), a).to_matrix()
ry = lambda a: Quaternion((0, 1, 0), a).to_matrix()
rz = lambda a: Quaternion((0, 0, 1), a).to_matrix()
b.ring((1.9, 0, 2.08), 0.8, 0.05, ry(math.radians(60)), n=64, beads=22, bead_r=0.075)          # bell collar
b.ring((1.5, 0, 1.4), 1.07, 0.045, ry(math.radians(42)), n=72, beads=16, bead_r=0.085)        # chest chain
for i in range(9):
    a = math.radians(-60 + i * 15)
    p = ry(math.radians(42)) @ V((math.cos(a) * 1.07, math.sin(a) * 1.07, 0))
    b.ell(V((1.5, 0, 1.4)) + p + V((0.05, 0, -0.16)), (0.1, 0.1, 0.14), subd=2)            # hanging bells
for x in (-0.25, -0.85):
    b.ring((x, 0, 1.15), 1.1, 0.045, rz(math.pi / 2) @ rx(math.pi / 2), n=96)                # saddle-cloth bands
b.ell((-0.55, 0, 2.18), (0.7, 1.0, 0.06), subd=3)                                             # saddle cloth
b.ell((2.62, 0, 2.66), (0.09, 0.14, 0.14), subd=2)                                            # forehead ornament
nandi = b.obj('Nandi')
mod(nandi, 'REMESH', mode='VOXEL', voxel_size=0.018, use_smooth_shade=True)
mod(nandi, 'LAPLACIANSMOOTH', iterations=4, lambda_factor=0.4, use_volume_preserve=True)
mod(nandi, 'DECIMATE', ratio=max(0.02, 30000 / len(nandi.data.polygons)))
for p in nandi.data.polygons:
    p.use_smooth = True

# Polished black granite with pale speckle; kumkum (vermilion) and turmeric marks on the brow from worship
g = bpy.data.materials.new('NandiStone')
g.use_nodes = True
nt = g.node_tree
P = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
geo = nt.nodes.new('ShaderNodeNewGeometry')
speck = nt.nodes.new('ShaderNodeTexNoise')
speck.inputs['Scale'].default_value = 140
speck.inputs['Detail'].default_value = 2
nt.links.new(geo.outputs['Position'], speck.inputs['Vector'])
sramp = nt.nodes.new('ShaderNodeValToRGB')
sramp.color_ramp.elements[0].position = 0.6
sramp.color_ramp.elements[0].color = (0.035, 0.034, 0.033, 1)
sramp.color_ramp.elements[1].position = 0.7
sramp.color_ramp.elements[1].color = (0.16, 0.15, 0.14, 1)
nt.links.new(speck.outputs['Fac'], sramp.inputs['Fac'])
dist = nt.nodes.new('ShaderNodeVectorMath'); dist.operation = 'DISTANCE'
dist.inputs[1].default_value = (2.74, 0, 2.52 + 0.98)
nt.links.new(geo.outputs['Position'], dist.inputs[0])
mk = nt.nodes.new('ShaderNodeMapRange'); mk.inputs['From Min'].default_value = 0.17; mk.inputs['From Max'].default_value = 0.12
nt.links.new(dist.outputs['Value'], mk.inputs['Value'])
mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
mix.inputs['B'].default_value = (0.55, 0.06, 0.04, 1)
nt.links.new(sramp.outputs['Color'], mix.inputs['A'])
nt.links.new(mk.outputs['Result'], mix.inputs['Factor'])
nt.links.new(mix.outputs['Result'], P.inputs['Base Color'])
nandi.data.materials.append(g)

# Moulded granite pedestal
B = Builder()
pm = procedural('Plinth', (0.6, 0.55, 0.48), (0.38, 0.34, 0.3), scale=10)
for i, (h, inset) in enumerate([(0.25, 0), (0.18, 0.12), (0.4, 0.2), (0.15, 0.1)]):
    z0 = [0, 0.25, 0.43, 0.83][i]
    B.box(pm, (0.1, 0, z0 + h / 2), (7.2 - inset * 2, 3.2 - inset * 2, h))
plinth = B.objects('Plinth')[0]
for o in (nandi,):
    o.location.z += 0.98
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True)
stone = bake([nandi], 2048, 'NandiBaked', samples=32)
stone.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.36
plinth_b = bake([plinth], 1024, 'NandiPlinth')

# Marigold garland draped over the neck: separate, bright, not baked into stone
B = Builder()
gm = mat('Marigold', (0.92, 0.42, 0.04), 0.8)
rm = mat('Rose', (0.62, 0.05, 0.08), 0.75)
rot = ry(math.radians(52))
for i in range(72):
    a = i / 72 * math.tau
    sag = 0.32 * max(0.0, math.cos(a)) ** 2
    p = V((1.5, 0, 1.92 + 0.98)) + rot @ V((math.cos(a) * 1.02, math.sin(a) * 1.02, 0)) + V((0.08 * max(0.0, math.cos(a)), 0, -sag))
    B.lathe(gm if i % 5 else rm, (p.x, p.y, p.z - 0.07), [(0.0001, 0), (0.08, 0.03), (0.09, 0.08), (0.06, 0.13), (0.0001, 0.15)], segs=7)
garland = B.objects('Garland')
print('NANDI', tris(stone), 'PLINTH', tris(plinth_b), 'GARLAND', sum(tris(o) for o in garland))
export(f'{OUT}/nandi.glb', [stone, plinth_b, *garland])
if PREVIEW:
    render([stone], f'{PREVIEW}/nandi.png', (9.5, -7.5, 4.0), (0.6, 0, 2.2), 40)
