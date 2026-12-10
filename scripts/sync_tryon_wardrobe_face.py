"""Synchronize the reviewed head, curls and neck without replacing the wardrobe.

From the repository root:
  blender -b -t 6 --python-exit-code 1 -P scripts/sync_tryon_wardrobe_face.py
"""
from pathlib import Path
import bmesh
import bpy
import sys


def trim_components(obj, *, keep_upper):
    """Upper connected islands are the neck and two curls. Retain skin/UVs."""
    bm = bmesh.new()
    try:
        bm.from_mesh(obj.data)
        seen = set()
        remove = []
        for start in bm.verts:
            if start in seen:
                continue
            seen.add(start)
            todo = [start]
            island = []
            while todo:
                v = todo.pop()
                island.append(v)
                for edge in v.link_edges:
                    n = edge.other_vert(v)
                    if n not in seen:
                        seen.add(n)
                        todo.append(n)
            upper = min(v.co.z for v in island) > .68
            if upper != keep_upper:
                remove.extend(island)
        assert remove and len(remove) < len(bm.verts), obj.name
        bmesh.ops.delete(bm, geom=remove, context='VERTS')
        bm.to_mesh(obj.data)
    finally:
        bm.free()


def sync_head(source, rig, old_face, core):
    before = set(bpy.data.objects)
    with bpy.data.libraries.load(str(source), link=False) as (src, dst):
        assert {'Girl_Face', 'Girl_Body'} <= set(src.objects)
        dst.objects = ['Girl_Face', 'Girl_Body']
    face, upper = dst.objects
    linked_rig = next(m.object for m in face.modifiers if m.type == 'ARMATURE')
    old = {b.name: b.matrix_local for b in rig.data.bones}
    new = {b.name: b.matrix_local for b in linked_rig.data.bones}
    assert len(old) == 20 and old.keys() == new.keys()
    assert all(max(abs(x-y) for a,b in zip(old[k], new[k]) for x,y in zip(a,b)) < 1e-6 for k in old)
    for obj in (face, upper):
        bpy.context.collection.objects.link(obj)
        obj.parent = rig
        for modifier in obj.modifiers:
            if modifier.type == 'ARMATURE':
                modifier.object = rig
    for obj in set(bpy.data.objects) - before - {face, upper}:
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.objects.remove(old_face, do_unlink=True)
    face.name = 'Body_Face'
    face.data.name = 'Body_Face'
    face['avatarPart'] = 'Body_Face'
    trim_components(core, keep_upper=False)
    trim_components(upper, keep_upper=True)
    bpy.ops.object.select_all(action='DESELECT')
    core.select_set(True)
    upper.select_set(True)
    bpy.context.view_layer.objects.active = core
    bpy.ops.object.join()
    # glTF exports the curl material's named vertex colors; the torso/hand
    # material stays on the original UV atlas.
    core.data.color_attributes.active_color = core.data.color_attributes['CurlColor']
    assert {t.name for t in face.data.shape_keys.animation_data.nla_tracks} == {'Idle','Wave'}
    for im in bpy.data.images:
        if im.source == 'FILE' and im.packed_file:
            im.filepath = '//' + Path(im.filepath).name
    return face


def main():
    root = Path.cwd()
    art = root / 'assets/resources/wardrobe'
    live = art / 'wardrobe-v1.blend'
    path = root / 'public/assets/models/try-on/wardrobe-v1/base.glb'
    bpy.ops.wm.open_mainfile(filepath=str(live))
    scene = bpy.context.scene
    by_name = bpy.data.objects
    rig, core, face = by_name['GirlRig'], by_name['Body_Core'], by_name['Body_Face']
    face = sync_head(root / 'assets/resources/character/girl-facefit.blend', rig, face, core)
    parts = [obj for obj in scene.objects if obj.type == 'MESH' and not obj.name.startswith('Garment_')]
    exact = {'Body_Core', 'Body_OriginalCalves', 'Body_Socks', 'Body_Face',
             'Base_Top', 'Base_UpperArms', 'Base_ForeArms', 'Base_Shorts', 'Base_SockedFeet'}
    assert {o.name for o in parts} == exact
    tracks = [t for owner in (rig, face.data.shape_keys) for t in owner.animation_data.nla_tracks]
    visibility = {o.name: o.hide_get() for o in parts}
    bpy.ops.object.select_all(action='DESELECT')
    for obj in [rig, *parts]:
        obj.hide_set(False)
        obj.select_set(True)
    for t in tracks:
        t.mute = False
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True,
        export_animations=True, export_animation_mode='NLA_TRACKS', export_extras=True)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts:
        obj.hide_set(visibility[obj.name])
    for t in tracks:
        t.mute = t.name != 'Idle'
    scene.frame_set(1)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(live), compress=True)


if __name__ == '__main__':
    main()
