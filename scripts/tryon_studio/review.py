"""Render static studies directly from evaluated studio meshes and a GLB round trip."""
import sys
from math import radians
from pathlib import Path

import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import ART, WORK, rgb
from studio import camera, render, studio
from wardrobe import DEFAULT, SOURCE, play, select_outfit

draft = '--draft' in sys.argv


def shot(objs, shift, azimuth, tag):
    deps = bpy.context.evaluated_depsgraph_get()
    mat = Matrix.Translation((shift, 0, 0)) @ Matrix.Rotation(radians(azimuth), 4, 'Z')
    for original in objs:
        if original.hide_render:
            continue
        ev = original.evaluated_get(deps)
        data = bpy.data.meshes.new_from_object(ev, depsgraph=deps)
        ob = bpy.data.objects.new(tag+original.name, data)
        bpy.context.scene.collection.objects.link(ob)
        ob.matrix_world = mat @ ev.matrix_world


def proof(name, azimuths, poses, separation, height, scale, w, h, *, glb=False, mint=False):
    if glb:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.scene.render.fps = 30
        bpy.ops.import_scene.gltf(filepath=str(ART/'turnaround-dressed.glb'))
        studio()
    else:
        bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
    sc = bpy.context.scene
    # Blender 5.3 creates an unskinned Icosphere as an armature display shape on import.
    src = [ob for ob in sc.objects if ob.type == 'MESH' and any(m.type == 'ARMATURE' for m in ob.modifiers)]
    for j, (angle, (clothes, action, frame)) in enumerate(zip(azimuths, poses, strict=True)):
        if glb:
            # Hold the asymmetry of the original front portrait only there.
            sc.objects['GirlRig'].data.pose_position = 'POSE' if j == 0 else 'REST'
            sc.frame_set(1)
        else:
            select_outfit(clothes)
            play(action, frame)
        offset = (j-(len(poses)-1)/2)*separation
        shot(src, offset, angle, f'Pose{j}_')
    for ob in src:
        bpy.data.objects.remove(ob, do_unlink=True)
    if mint:
        mix = next(n for n in sc.world.node_tree.nodes if n.type == 'MIX_RGB')
        mix.inputs[2].default_value = (*(c*1.14 for c in rgb('39cba3')), 1.)
    if draft:
        w, h = w//2, h//2
    camera(0, height, scale, w, h)
    path = (WORK if draft else ART) / ('turnaround-'+name+'.png')
    render(path, 5 if draft else 26)


normal = (DEFAULT, 'Idle', 1)
if '--fits' in sys.argv:
    proof('fittings', [15, -19, -18],
          [((1, 2, 2, 1, 2), 'Wave', 24), ((3, 1, 1, 0, 1), 'Idle', 35),
           ((2, 2, 2, 0, 0), 'Idle', 1)], .612, .536, 1.82, 2100, 1360)
elif '--face' in sys.argv:
    proof('head', [-39, -6, 56], [normal, normal, ((1, 3, 3, 0, 1), 'Idle', 1)],
          .397, .885, 1.198, 2304, 876)
elif '--check-layers' in sys.argv:
    proof("layers", [0, 0, 40, 0], [((0, 0, 0, 0, 0), 'Idle', 1),
        ((1, 1, 2, 0, 2), 'Idle', 15), ((2, 3, 2, 0, 0), 'Wave', 24),
        ((0, 2, 3, 0, 1), 'Idle', 1)], .64, .53, 2.54, 3336, 1512)
else:
    proof("views", [0, -90, 180], [normal]*3, .51, .493, 1.613, 2304, 1536, glb=True, mint=True)
