"""Reopen the studio with scripts disabled. Verify the fitting switches and GLB contract."""
from itertools import product
from pathlib import Path
import json
import struct
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import ART, OUT
from wardrobe import DEFAULT, RULES, SLOTS, SOURCE, play, select_outfit


def read(path):
    data = path.read_bytes()
    magic, ver, length, count, kind = struct.unpack_from('<4sIIII', data)
    assert (magic, ver, length, kind) == (b'glTF', 2, len(data), 0x4e4f534a)
    doc = json.loads(data[20:20+count])
    buf = data[28+count:]

    def rows(index):
        acc = doc['accessors'][index]
        view = doc['bufferViews'][acc['bufferView']]
        dtype = np.dtype({5121: 'u1', 5123: '<u2', 5126: '<f4'}[acc['componentType']])
        n = {'MAT4': 16, 'VEC4': 4, 'VEC3': 3}[acc['type']]
        stride = view.get('byteStride', n*dtype.itemsize)
        offset = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
        return np.ndarray((acc['count'], n), dtype, buf, offset=offset, strides=(stride, dtype.itemsize))

    skin, = doc['skins']
    names = [doc['nodes'][n]['name'] for n in skin['joints']]
    assert len(set(names)) == 20
    for mesh in doc['meshes']:
        for prim in mesh['primitives']:
            a = prim['attributes']
            assert 'TEXCOORD_0' in a and 'NORMAL' in a, path
            indices, weights = rows(a['JOINTS_0']), rows(a['WEIGHTS_0'])
            assert np.isfinite(rows(a['POSITION'])).all()
            assert np.allclose(weights.sum(axis=1), 1, atol=1e-5)
            assert indices.max() < len(names) and weights.min() >= 0
            if mesh['name'].startswith('Head_') or path.stem in ('knit-beanie', 'daisy-hat'):
                assert set(indices[weights > 0]) == {names.index('head')}
            if path.stem in ('mary-jane', 'canvas-sneaker'):
                assert set(indices[weights > 0]) == {names.index('foot.L'), names.index('foot.R')}
                assert (weights.max(axis=1) == 1).all()
    for im in doc.get('images', []):
        assert 'bufferView' in im and 'uri' not in im
    return doc, dict(zip(names, rows(skin['inverseBindMatrices']), strict=True))


def glbs(manifest):
    _, target = read(OUT.parent/'wardrobe-v1/base.glb')
    models = [(OUT/manifest['base'], None), (ART/'turnaround-dressed.glb', None)]
    models.extend((OUT/item['file'], item) for item in manifest['templates'].values())
    for path, item in models:
        doc, binding = read(path)
        assert set(binding) == set(target)
        assert all(np.allclose(binding[k], target[k], rtol=0, atol=1e-6) for k in target), path
        if item:
            assert len(doc['meshes']) == 1 and not doc.get('animations')
            fabrics = {item['fabric'], *item.get('fabricParts', [])}
            assert fabrics <= {m['name'] for m in doc['materials']}
        else:
            assert {a['name'] for a in doc['animations']} == {'Idle', 'Wave'}
            assert all({'weights', 'rotation'} <= {c['target']['path'] for c in a['channels']}
                       for a in doc['animations'])
            face = next(n for n in doc['nodes'] if n['name'] == 'Body_Face')
            keys = doc['meshes'][face['mesh']]['extras']['targetNames']
            assert keys == ['Blink_R', 'Blink_L', 'SoftSmile', 'CheekLift']
            if path.name == 'base.glb':
                parts = {node['name'] for node in doc['nodes'] if 'mesh' in node}
                assert not any(n.startswith('Garment_') for n in parts)
                assert all(set(t['hideBase']) <= parts for t in manifest['templates'].values())
        print('Bound:', path.name)


def check_controls():
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
    sc = bpy.context.scene
    rig, = [o for o in sc.objects if o.type == 'ARMATURE']
    assert len(rig.pose.bones) == 20
    for im in bpy.data.images:
        if im.source == 'FILE':
            assert im.packed_file and im.packed_file.size > 0 and im.size[0] > 0, im.name
    for ob in sc.objects:
        if ob.type != 'MESH':
            continue
        assert ob.parent == rig and ob.find_armature() == rig, ob.name
        if ob.name in RULES:
            assert all(d.driver.is_valid for d in ob.animation_data.drivers)
    total = 0
    for values in product(*(range(len(items)) for label, items in SLOTS.values())):
        select_outfit(values)
        hat, top, bottom, coat, shoe = values
        actual = {ob.name for ob in sc.objects if ob.type == 'MESH' and ob.visible_get()}
        assert actual == {ob.name for ob in sc.objects if ob.type == 'MESH' and not ob.hide_render}
        garments = [("puffer" if coat else [None, 'short-sleeve', 'long-sleeve', 'cardigan'][top]),
                    [None, 'skirt', 'trousers', 'floral-skirt'][bottom],
                    [None, 'knit-beanie', None, 'daisy-hat'][hat],
                    [None, 'mary-jane', 'canvas-sneaker'][shoe]]
        assert {n[8:] for n in actual if n.startswith('Garment_')} == set(garments)-{None}
        assert ('Head_Bow' in actual) == (hat == 0)
        assert ('Base_SockedFeet' in actual) == (shoe == 0)
        assert ('Base_ForeArms' in actual) == (top < 2 and not coat)
        assert ('Base_Top' in actual) == ('Base_UpperArms' in actual) == (top == 0 and not coat)
        assert ('Base_Shorts' in actual) == ('Body_OriginalCalves' in actual) == (bottom != 2)
        total += 1
    print('Verified switch states:', total)
    play('Idle', 15)
    face = sc.objects['Body_Face']
    assert face.data.shape_keys.key_blocks['Blink_R'].value > .95

    def vertices(name):
        obj = sc.objects[name].evaluated_get(bpy.context.evaluated_depsgraph_get())
        dst = np.empty(len(obj.data.vertices)*3, dtype=np.float32)
        obj.data.vertices.foreach_get('co', dst)
        return dst.reshape(-1, 3)

    for idx, name in [(1, 'knit-beanie'), (3, 'daisy-hat')]:
        select_outfit((idx, 3, 3, 0, 1))
        play("Wave", 1)
        tasks = [("Garment_"+name, .008), ("Garment_cardigan", .10), ("Head_Curls", .008)]
        before = [vertices(n) for n, limit in tasks]
        play("Wave", 24)
        for (n, limit), start in zip(tasks, before):
            assert np.max(np.linalg.norm(vertices(n)-start, axis=1)) > limit, n
    play(None)
    for idx, name in [(1, 'mary-jane'), (2, 'canvas-sneaker')]:
        select_outfit((0, 3, 3, 0, idx))
        for s, side in [(1, 'L'), (-1, 'R')]:
            bone = rig.pose.bones['foot.'+side]
            before = vertices('Garment_'+name)
            bone.rotation_euler.x += .36
            bpy.context.view_layer.update()
            delta = np.linalg.norm(vertices('Garment_'+name)-before, axis=1)
            assert delta[s*before[:, 0] > 0].max() > .02
            assert delta[s*before[:, 0] < 0].max() < .0001
            bone.rotation_euler.x -= .36
            bpy.context.view_layer.update()
    select_outfit(DEFAULT)
    print('Verified face, cardigan, two hats and independent foot rotations.')


if __name__ == '__main__':
    glbs(json.loads((OUT/'manifest.json').read_text(encoding='utf-8')))
    check_controls()
