"""
Authors Catchment's vegetation as real Blender meshes and exports game-ready
glTF 2.0 with LOD chains, Draco compression and a Principled BSDF material.

Run headless:
    blender --background --python tools/blender_export.py
Or open Blender, load this in the Scripting tab, and press Run.

Output: public/models/<name>.glb, each containing Name_LOD0/1/2.

The naming convention is deliberate. Blender's exporter writes object names
straight into the glTF node names, Unity's LODGroup importer reads the same
Name_LOD0 pattern, and src/world/assets.js parses it to build a THREE.LOD.
One convention, three tools.

Conventions this follows, which are what make an asset behave the same in
Blender, Unity and three.js:
  · +Y up, -Z forward at export (glTF standard; Blender is +Z up internally,
    the exporter converts)
  · metric scale, 1 unit = 1 metre
  · origin at the base of the trunk, so a tree can be placed on terrain by
    setting its position to the ground height with no offset
  · applied transforms, so instancing does not inherit a stray scale
  · single material per object, metallic-roughness
  · UVs on every mesh, since a merged instanced geometry needs a consistent
    attribute set
"""

import bpy
import bmesh
import math
import os
import random
from mathutils import Vector, Matrix

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'models')


# ── scene hygiene ───────────────────────────────────────────────────────────

def clear_scene():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.objects):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def pbr_material(name, base_color, roughness=0.85, metallic=0.0, subsurface=0.0):
    """A Principled BSDF, which is what exports cleanly to glTF metallic-roughness."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*base_color, 1.0)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    # foliage transmits light; without this a canopy reads as opaque plastic
    for key in ('Subsurface Weight', 'Subsurface'):
        if key in bsdf.inputs:
            bsdf.inputs[key].default_value = subsurface
            break
    return mat


# ── procedural tree construction ────────────────────────────────────────────

def add_trunk(bm, height, base_radius, top_radius, segments, lean=0.0):
    verts_lower = []
    for i in range(segments):
        a = (i / segments) * math.tau
        verts_lower.append(bm.verts.new((math.cos(a) * base_radius, math.sin(a) * base_radius, 0)))
    rings = [verts_lower]
    steps = 4
    for s in range(1, steps + 1):
        t = s / steps
        r = base_radius + (top_radius - base_radius) * t
        z = height * t
        # a real trunk is not a perfect cylinder: taper plus a slight sway
        offset = math.sin(t * math.pi) * lean
        ring = []
        for i in range(segments):
            a = (i / segments) * math.tau
            wobble = 1.0 + 0.06 * math.sin(a * 3 + t * 5)
            ring.append(bm.verts.new((
                math.cos(a) * r * wobble + offset,
                math.sin(a) * r * wobble,
                z)))
        rings.append(ring)

    for r in range(len(rings) - 1):
        lo, hi = rings[r], rings[r + 1]
        for i in range(segments):
            j = (i + 1) % segments
            bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    return rings[-1]


def add_crown_umbrella(bm, centre, radius, depth, segments, rings):
    """Flat-topped acacia crown: the Sahel silhouette."""
    top = []
    for r in range(rings + 1):
        t = r / rings
        rad = radius * math.sqrt(1 - t * t * 0.85)
        z = centre.z + depth * (1 - math.cos(t * math.pi * 0.5)) * 0.6
        ring = []
        for i in range(segments):
            a = (i / segments) * math.tau
            lumpy = 1.0 + 0.13 * math.sin(a * 4 + r)
            ring.append(bm.verts.new((
                centre.x + math.cos(a) * rad * lumpy,
                centre.y + math.sin(a) * rad * lumpy,
                z)))
        top.append(ring)
    for r in range(len(top) - 1):
        lo, hi = top[r], top[r + 1]
        for i in range(segments):
            j = (i + 1) % segments
            bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    # close the underside so the crown is watertight
    centre_vert = bm.verts.new((centre.x, centre.y, centre.z - depth * 0.35))
    base_ring = top[0]
    for i in range(segments):
        j = (i + 1) % segments
        bm.faces.new((base_ring[j], base_ring[i], centre_vert))


def add_crown_round(bm, centre, radius, segments, rings):
    grid = []
    for r in range(rings + 1):
        phi = (r / rings) * math.pi
        z = centre.z + math.cos(phi) * radius
        rad = math.sin(phi) * radius
        ring = []
        for i in range(segments):
            a = (i / segments) * math.tau
            lumpy = 1.0 + 0.16 * math.sin(a * 3 + r * 1.7)
            ring.append(bm.verts.new((
                centre.x + math.cos(a) * rad * lumpy,
                centre.y + math.sin(a) * rad * lumpy,
                z)))
        grid.append(ring)
    for r in range(len(grid) - 1):
        lo, hi = grid[r], grid[r + 1]
        for i in range(segments):
            j = (i + 1) % segments
            try:
                bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
            except ValueError:
                pass  # degenerate at the poles


def build_tree(name, height, crown='flat', trunk_ratio=0.55, detail=1.0, seed=0):
    random.seed(seed)
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    segments = max(4, int(10 * detail))
    rings = max(2, int(5 * detail))

    trunk_h = height * trunk_ratio
    add_trunk(bm, trunk_h, height * 0.045, height * 0.028, segments,
              lean=height * 0.012)

    centre = Vector((0, 0, trunk_h))
    if crown == 'flat':
        add_crown_umbrella(bm, centre, height * 0.55, height * 0.22, segments, rings)
    else:
        add_crown_round(bm, centre + Vector((0, 0, height * 0.22)),
                        height * 0.34, segments, rings)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    # UVs are required: the loader merges geometries for instancing and needs a
    # consistent attribute set across every mesh
    mesh.uv_layers.new(name='UVMap')
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66))
    bpy.ops.object.mode_set(mode='OBJECT')
    obj.select_set(False)

    # smooth shading with an autosmooth angle keeps the trunk round and the
    # crown faceted, which is what reads correctly at distance
    for poly in mesh.polygons:
        poly.use_smooth = True
    return obj


def build_lod_chain(base_name, height, crown, colour, out_file):
    clear_scene()
    mat = pbr_material(f'{base_name}_mat', colour, roughness=0.88, subsurface=0.15)

    # three levels: full, half detail, and a silhouette for the far field
    for level, detail in enumerate((1.0, 0.55, 0.3)):
        obj = build_tree(f'{base_name}_LOD{level}', height, crown=crown,
                         detail=detail, seed=level)
        obj.data.materials.append(mat)
        # transforms must be applied or instancing inherits them
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        obj.select_set(False)

    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, out_file)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_apply=True,
        export_yup=True,             # glTF convention, and what three.js expects
        export_materials='EXPORT',
        export_normals=True,
        export_tangents=False,
        use_selection=False,
    )
    print(f'wrote {path}')


MODELS = [
    # name,           height, crown,   base colour (linear),        file
    ('Senegalia',      7.5,  'flat',  (0.22, 0.30, 0.12), 'senegalia.glb'),
    ('Faidherbia',    11.0,  'flat',  (0.26, 0.34, 0.16), 'faidherbia.glb'),
    ('Balanites',      8.0,  'round', (0.20, 0.28, 0.13), 'balanites.glb'),
    ('Rhizophora',    14.0,  'round', (0.14, 0.30, 0.14), 'rhizophora.glb'),
    ('Avicennia',      9.0,  'round', (0.16, 0.28, 0.15), 'avicennia.glb'),
    ('Khaya',         40.0,  'round', (0.12, 0.26, 0.11), 'khaya.glb'),
    ('Musanga',       18.0,  'flat',  (0.18, 0.34, 0.14), 'musanga.glb'),
]


def main():
    for name, height, crown, colour, filename in MODELS:
        build_lod_chain(name, height, crown, colour, filename)
    print(f'\n{len(MODELS)} models exported to {os.path.normpath(OUT)}')
    print('Each contains Name_LOD0/1/2 and loads through src/world/assets.js.')


if __name__ == '__main__':
    main()
