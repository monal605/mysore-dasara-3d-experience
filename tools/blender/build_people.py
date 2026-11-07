"""Builds public/models/person.glb and crowd.glb from the CC0 Quaternius packs.

Usage:
  blender --background --factory-startup --python tools/blender/build_people.py -- \
      <Superhero_Male_FullBody.gltf> <Superhero_Female_FullBody.gltf> <UAL1_Standard.glb> <output_dir> [preview.png]

Clothes are cut from the body mesh by bone weight, so they inherit the skin weights and
deform with the skeleton. The turban is modelled here and weighted to the head bone.
"""
import math
import sys

import bmesh
import bpy
from mathutils import Vector

ARGS = sys.argv[sys.argv.index('--') + 1:]
MALE, FEMALE, UAL, OUT = ARGS[:4]
PREVIEW = ARGS[4] if len(ARGS) > 4 else None
CLIPS = ['Walk_Formal_Loop', 'Walk_Loop', 'Idle_Loop', 'Idle_Torch_Loop', 'Sitting_Idle_Loop', 'Dance_Loop', 'Driving_Loop', 'Jog_Fwd_Loop', 'Interact', 'Swim_Fwd_Loop']
COAT_BONES = ('spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'pelvis')
DHOTI_BONES = ('pelvis', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r')


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, rough=0.8, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    return m


def dominant_weights(obj):
    names = {g.index: g.name for g in obj.vertex_groups}
    out = []
    for v in obj.data.vertices:
        weights = {names[g.group]: g.weight for g in v.groups}
        out.append(weights)
    return out


def body_of(arm_children):
    return max((o for o in arm_children if o.type == 'MESH'), key=lambda o: len(o.data.polygons))


def cut_garment(body, name, mat, select, inflate, smooth=8):
    """Duplicate faces whose vertices all satisfy select(index, co, weights); push out along normals."""
    g = body.copy()
    g.data = body.data.copy()
    g.name = name
    bpy.context.scene.collection.objects.link(g)
    weights = dominant_weights(g)
    keep = [select(i, v.co, weights[i]) for i, v in enumerate(g.data.vertices)]
    bm = bmesh.new()
    bm.from_mesh(g.data)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not all(keep[v.index] for v in f.verts)], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    # Relax the anatomy away before inflating, so cloth does not show sculpted muscles.
    for _ in range(smooth):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    amount = inflate if callable(inflate) else (lambda _co: inflate)
    for v in bm.verts:
        v.co += v.normal * amount(v.co)
    bm.to_mesh(g.data)
    bm.free()
    g.data.materials.clear()
    g.data.materials.append(mat)
    for p in g.data.polygons:
        p.use_smooth = True
    return g


def hide_covered_skin(body, covered, keep_rings=2):
    """Delete skin well inside the clothing; a margin stays so no gap opens at garment edges."""
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bm.verts.ensure_lookup_table()
    inside = {v.index for v in bm.verts if covered(v.index)}
    for _ in range(keep_rings):
        edge = {v.index for v in bm.verts if v.index in inside and any(e.other_vert(v).index not in inside for e in v.link_edges)}
        inside -= edge
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v.index in inside for v in f.verts)], context='FACES')
    bm.to_mesh(body.data)
    bm.free()


def turban(arm, head_center, radius, matT, matG):
    """Mysore peta: overlapping wrapped bands that rise to the back, with a gold band and crest."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=14, radius=radius * 1.12, location=head_center + Vector((0, 0.012, radius * 0.5)))
    crown = bpy.context.object
    crown.scale = (1, 1.08, 0.62)
    bands = [crown]
    for i in range(5):
        t = i / 4
        bpy.ops.mesh.primitive_torus_add(major_segments=32, minor_segments=8, major_radius=radius * (1.02 + 0.03 * math.sin(t * 3.1)), minor_radius=radius * 0.15,
                                         location=head_center + Vector((0, 0.01 + t * 0.012, radius * (0.2 + t * 0.62))), rotation=(math.radians(-8 + t * 16), math.radians(-6 + (i % 2) * 12), 0))
        bands.append(bpy.context.object)
    bpy.ops.object.select_all(action='DESELECT')
    for o in bands:
        o.select_set(True)
    bpy.context.view_layer.objects.active = crown
    bpy.ops.object.join()
    t_obj = bpy.context.object
    t_obj.name = 'Turban'
    bpy.ops.object.shade_smooth()
    t_obj.data.materials.clear()
    t_obj.data.materials.append(matT)

    bpy.ops.mesh.primitive_torus_add(major_segments=32, minor_segments=6, major_radius=radius * 1.14, minor_radius=radius * 0.04, location=head_center + Vector((0, 0, radius * 0.44)))
    band = bpy.context.object
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=radius * 0.13, radius2=0, depth=radius * 0.62, location=head_center + Vector((0, -radius * 1.0, radius * 1.05)), rotation=(math.radians(-18), 0, 0))
    crest = bpy.context.object
    bpy.ops.object.select_all(action='DESELECT')
    band.select_set(True)
    crest.select_set(True)
    bpy.context.view_layer.objects.active = band
    bpy.ops.object.join()
    g_obj = bpy.context.object
    g_obj.name = 'TurbanGold'
    bpy.ops.object.shade_smooth()
    g_obj.data.materials.clear()
    g_obj.data.materials.append(matG)
    for o in (t_obj, g_obj):
        vg = o.vertex_groups.new(name='Head')
        vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
        o.parent = arm
        o.matrix_parent_inverse = arm.matrix_world.inverted()
        mod = o.modifiers.new('Armature', 'ARMATURE')
        mod.object = arm
    return t_obj, g_obj


def trim_hem(obj, z):
    """Cuts a clean horizontal hem; bmesh interpolates the skin weights along the cut."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z), plane_no=(0, 0, 1), clear_inner=True)
    bm.to_mesh(obj.data)
    bm.free()


def decimate(obj, ratio):
    bpy.context.view_layer.objects.active = obj
    m = obj.modifiers.new('Dec', 'DECIMATE')
    m.ratio = ratio
    # Evaluate only the decimate, keeping the armature modifier and weights.
    obj.modifiers.move(len(obj.modifiers) - 1, 0)
    bpy.ops.object.modifier_apply(modifier=m.name)


def tris(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def import_character(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == 'ARMATURE')
    for o in new:
        if o.type == 'MESH' and not o.data.materials:
            bpy.data.objects.remove(o, do_unlink=True)
    return arm, [o for o in bpy.data.objects if o.type == 'MESH' and o.parent == arm]


def dress(arm, meshes, female=False):
    body = body_of(meshes)
    matC = material('Coat', (0.7, 0.1, 0.12))
    matD = material('Dhoti', (0.9, 0.87, 0.78))
    bones = {b.name: b for b in arm.data.bones}
    to_mesh = body.matrix_world.inverted() @ arm.matrix_world
    z_of = lambda n: (to_mesh @ bones[n].head_local).z
    pelvis = z_of('pelvis')
    weights = dominant_weights(body)

    def is_coat(i, co, w):
        top = max(w, key=w.get) if w else ''
        low = top in ('thigh_l', 'thigh_r') and co.z > pelvis - 0.34  # coat skirt hangs over the dhoti
        return (low or (top in COAT_BONES and co.z > pelvis - 0.34)) and w.get('neck_01', 0) < 0.8 and 'Head' not in w
    def is_dhoti(i, co, w):
        top = max(w, key=w.get) if w else ''
        return top in DHOTI_BONES and co.z < pelvis + 0.02

    coat = cut_garment(body, 'Coat', matC, is_coat, 0.025 if female else 0.04, smooth=6)
    # Flared, hanging cloth: inflate grows from the hips to the shin.
    ankle = z_of('foot_l')
    hem = pelvis - 0.27
    flare = lambda co: 0.004 + 0.06 * max(0.0, min(1.0, (hem - co.z) / max(0.01, hem - ankle)))
    dhoti = cut_garment(body, 'Dhoti', matD, is_dhoti, flare, smooth=14)

    coat_set = [is_coat(i, v.co, weights[i]) for i, v in enumerate(body.data.vertices)]
    dhoti_set = [is_dhoti(i, v.co, weights[i]) for i, v in enumerate(body.data.vertices)]
    hide_covered_skin(body, lambda i: coat_set[i] or dhoti_set[i])
    return body, coat, dhoti


def load_clips(arm):
    """Append the CC0 animation clips onto arm as NLA tracks (the skeletons share all 65 bones)."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=UAL)
    for o in [o for o in bpy.data.objects if o not in before]:
        bpy.data.objects.remove(o, do_unlink=True)
    arm.animation_data_create()
    for name in CLIPS:
        act = bpy.data.actions.get(name)
        if not act:
            raise RuntimeError(f'missing clip {name}; have {sorted(a.name for a in bpy.data.actions)}')
        act.use_fake_user = True
        track = arm.animation_data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, int(act.frame_range[0]), act)
        if act.slots:
            try:
                strip.action_slot = act.slots[0]
            except Exception:
                pass
    arm.animation_data.action = None


def shrink_images(max_size=1024):
    for img in bpy.data.images:
        if img.size[0] > max_size:
            img.scale(max_size, max_size)


def export(path, objs, anim):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=82,
                              export_animations=anim, export_animation_mode='NLA_TRACKS', export_skins=anim, export_morph=False, export_yup=True,
                              export_apply=False, export_tangents=False)


def build_person():
    reset()
    arm, meshes = import_character(MALE)
    body, coat, dhoti = dress(arm, meshes)
    head = (arm.matrix_world @ arm.data.bones['Head'].head_local) + Vector((0, 0, 0.1))
    top = max((body.matrix_world @ v.co).z for v in body.data.vertices)
    head = Vector((head.x, head.y, top - 0.075))
    t, g = turban(arm, head, 0.098, material('Turban', (0.8, 0.15, 0.1), 0.7), material('Gold', (0.9, 0.65, 0.2), 0.35, 1.0))
    decimate(body, 0.45)
    decimate(coat, 0.75)
    decimate(dhoti, 0.7)
    pelvis = (coat.matrix_world.inverted() @ arm.matrix_world @ arm.data.bones['pelvis'].head_local).z
    trim_hem(coat, pelvis - 0.27)
    load_clips(arm)
    shrink_images()
    parts = [o for o in bpy.data.objects if o.type == 'MESH' and o.parent == arm]
    for o in parts:
        if o.name.startswith('Eyebrows'):
            bpy.data.objects.remove(o, do_unlink=True)
    parts = [o for o in bpy.data.objects if o.type == 'MESH' and o.parent == arm]
    print('PERSON', [(o.name, tris(o)) for o in parts], 'total', sum(tris(o) for o in parts))
    export(f'{OUT}/person.glb', [arm, *parts], True)
    return arm, parts


def build_crowd_variant(path, key, ratio_skin=0.05, ratio_cloth=0.07):
    """Bakes the idle pose into static low-poly meshes for instancing; tinted per instance at runtime."""
    reset()
    arm, meshes = import_character(path)
    body, coat, dhoti = dress(arm, meshes, female=key == 'female')
    for o in list(meshes):
        if o is not body:
            bpy.data.objects.remove(o, do_unlink=True)
    load_clips(arm)
    for tr in list(arm.animation_data.nla_tracks):
        arm.animation_data.nla_tracks.remove(tr)
    idle = bpy.data.actions['Idle_Loop']
    arm.animation_data.action = idle
    if idle.slots:
        arm.animation_data.action_slot = idle.slots[0]
    bpy.context.scene.frame_set(int(idle.frame_range[0]))
    bpy.context.view_layer.update()
    for obj, ratio in ((body, ratio_skin), (coat, ratio_cloth), (dhoti, ratio_cloth)):
        bpy.context.view_layer.objects.active = obj
        for m in list(obj.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)
        world = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = world
        obj.vertex_groups.clear()
        m = obj.modifiers.new('Dec', 'DECIMATE')
        m.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.select_all(action='DESELECT')
    coat.select_set(True)
    dhoti.select_set(True)
    bpy.context.view_layer.objects.active = coat
    bpy.ops.object.join()
    cloth = bpy.context.object
    body.name, cloth.name = 'skin', 'cloth'
    for obj in (body, cloth):
        obj.data.materials.clear()
    bpy.data.objects.remove(arm, do_unlink=True)
    print('CROWD', key, tris(body), tris(cloth))
    export(f'{OUT}/crowd_{key}.glb', [body, cloth], False)


if __name__ == '__main__':
    build_crowd_variant(FEMALE, 'female')
    build_crowd_variant(MALE, 'male')
    arm, parts = build_person()
    if PREVIEW:
        s = bpy.context.scene
        walk = bpy.data.actions['Walk_Formal_Loop']
        for tr in list(arm.animation_data.nla_tracks):
            arm.animation_data.nla_tracks.remove(tr)
        arm.animation_data.action = walk
        if walk.slots:
            arm.animation_data.action_slot = walk.slots[0]
        s.frame_set(int(walk.frame_range[0]) + 8)
        s.render.engine = 'BLENDER_EEVEE'
        s.render.resolution_x = s.render.resolution_y = 900
        w = bpy.data.worlds.new('w')
        w.use_nodes = True
        w.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.78, 0.82, 1)
        s.world = w
        cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
        s.collection.objects.link(cam)
        s.camera = cam
        cam.location = (2.2, -3.2, 1.2)
        cam.rotation_euler = (Vector((0, 0, 0.95)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
        sun.data.energy = 3
        s.collection.objects.link(sun)
        sun.rotation_euler = (0.8, 0, 0.6)
        s.render.filepath = PREVIEW
        bpy.ops.render.render(write_still=True)
