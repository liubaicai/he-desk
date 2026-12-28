"""Build the public, skinned V4 avatar. See README for dependencies.

    python scripts/atelier/attach_v4.py <HZ_3D_V4 directory>

Use the approved portrait GLB and matching eyebrow, lash and hair guides.
The generated base is bundled in Android and served as a public asset.
"""
import argparse
import hashlib
import json
from pathlib import Path
import struct

import cv2
import numpy as np
from v4_hair import ribbons, root_material

from v4_body import remodel, smooth, unit

ROOT = Path(__file__).resolve().parents[2]
STOCK = ROOT / 'assets/resources/character/atelier-v3/base.glb'
DEST = ROOT / 'public/assets/models/try-on/atelier-v3/base.glb'


def read(path):
    data = path.read_bytes()
    magic, version, size, length, chunk = struct.unpack_from('<4sIIII', data)
    if (magic, version, size, chunk) != (b'glTF', 2, len(data), 0x4e4f534a):
        raise ValueError(f'Invalid GLB: {path}')
    doc = json.loads(data[20:20+length])
    body = data[28+length:]
    return doc, [body[v.get('byteOffset', 0):v.get('byteOffset', 0)+v['byteLength']]
                 for v in doc['bufferViews']]


def save(doc, blocks, output):
    # Remove all unused portrait parts, morph channels, textures and binary
    # buffers. Preserve the bind matrices shared with the wardrobe.
    def compact(key, refs):
        used = sorted(set(owner[i] for owner, i in refs))
        remap = {old: new for new, old in enumerate(used)}
        for owner, i in refs:
            owner[i] = remap[owner[i]]
        doc[key] = [doc[key][i] for i in used]
        return used

    def entries(items):
        return [(items, i) for i in range(len(items))]

    nodes = doc['nodes']
    rig = doc['skins'][0]
    refs = entries(doc['scenes'][0]['nodes']) + entries(rig['joints'])
    if 'skeleton' in rig:
        refs.append((rig, 'skeleton'))
    for node in nodes:
        refs += entries(node.get('children', []))
    access = [(rig, 'inverseBindMatrices')]
    for anim in doc['animations']:
        anim['samplers'] = [anim['samplers'][c['sampler']] for c in anim['channels']]
        for i, c in enumerate(anim['channels']):
            c['sampler'] = i
            refs.append((c['target'], 'node'))
            access += [(anim['samplers'][i], key) for key in ('input', 'output')]
    compact('nodes', refs)
    compact('meshes', [(n, 'mesh') for n in doc['nodes'] if 'mesh' in n])
    primitives = [p for mesh in doc['meshes'] for p in mesh['primitives']]
    for p in primitives:
        if 'baseColorTexture' not in doc['materials'][p['material']]['pbrMetallicRoughness']:
            p['attributes'].pop('TEXCOORD_0', None)
        access.append((p, 'indices'))
        for attrs in [p['attributes'], *p.get('targets', [])]:
            access.extend((attrs, k) for k in attrs)
    compact('accessors', access)
    compact('materials', [(p, 'material') for p in primitives])
    refs = []
    for mat in doc['materials']:
        for fields in [mat, mat['pbrMetallicRoughness']]:
            refs += [(v, 'index') for k, v in fields.items() if k.endswith('Texture')]
    compact('textures', refs)
    compact('images', [(t, 'source') for t in doc['textures']])
    used = compact('bufferViews', [(x, 'bufferView') for x in doc['accessors']+doc['images']])
    body = bytearray()
    for v, k in zip(doc['bufferViews'], used):
        v['byteOffset'] = len(body)
        body.extend(blocks[k])
        body.extend(bytes(-len(body) % 4))
    doc['buffers'] = [{'byteLength': len(body)}]
    meta = json.dumps(doc, separators=(',', ':')).encode()
    meta += b' ' * (-len(meta) % 4)
    output.parent.mkdir(parents=True, exist_ok=True)
    tmp = output.with_suffix('.tmp')
    with tmp.open('wb') as f:
        f.write(struct.pack('<4sIIII', b'glTF', 2, 28+len(meta)+len(body), len(meta), 0x4e4f534a))
        f.write(meta)
        f.write(struct.pack('<II', len(body), 0x004e4942))
        f.write(body)
    tmp.replace(output)
    print(output, output.stat().st_size, 'bytes')


def throat_weight(mm):
    _, y, z = mm.T
    # The nape joins the skull much higher than the underside of the chin.
    side, back = smooth(28-z, 0, 22), smooth(-z, 0, 45)
    return smooth(-y, 52-16*side-11*back, 79-5*side-5*back)*smooth(47-z, 0, 10)


def fit(mm):
    # Y-up millimetres. Keep the face at uniform scale. Taper only the
    # throat, centring it on the existing 52 mm collar and its moving joint.
    x, y, z = mm.T
    throat = throat_weight(mm)
    v = mm * 1.62 + [0, 851, -3]
    jaw = np.exp(-.5*((y+49)/10)**2)*smooth(abs(x), 26, 51)*smooth(63-z, 0, 30)
    v[:, 0] *= 1-.28*throat-.049*jaw
    v[:, 2] += throat*((z+9)*1.08-v[:, 2])
    return v/1000


def fit_normals(mm, normals):
    # Transform the original smooth normals by the inverse transpose of
    # the local deformation, including across the back UV seam.
    x, y, z = [fit(mm+d)-fit(mm-d) for d in np.eye(3)*.1]
    return unit(np.cross(y, z)*normals[:, :1] + np.cross(z, x)*normals[:, 1:2]
                + np.cross(x, y)*normals[:, 2:])


def blink(mm):
    # V4 has continuous textured lids and corneas. Close the aperture and
    # move the lashes with it, feathering out before the brows and nose.
    x, y, z = mm.T
    a = abs(x)
    crease = -.85 + .012*(a-22)**2 + .22*(x < 0)
    w = smooth(a, 8, 14)*smooth(41-a, 0, 7)*smooth(z, 46, 59)
    w *= smooth(13-abs(y), 0, 7.8)
    closed = mm.copy()
    closed[:, 1] += w*.956*(crease-y)
    closed[:, 2] += .28*w
    return fit(closed)-fit(mm)


def portrait_tint(mm, normals):
    x, y, z = mm.T
    # Soft occlusion below the jaw, less yellow on the neck, a little
    # vascular warmth through the cheeks and the cups of the ears.
    ao = 1 - .19*throat_weight(mm) - .22*np.maximum(-normals[:, 1], 0)*smooth(-y, 20, 66)
    cheek = np.exp(-.5*(((abs(x)-37)/15)**2 + ((y+25)/13)**2))*smooth(z, 24, 46)
    warmth = .105*cheek + .09*smooth(abs(x), 59, 69)*smooth(20-y, 8, 20)
    tint = ao[:, None]*(1-warmth[:, None]*[0, 1, .55])
    return tint


def build(source):
    doc, blocks = read(STOCK)
    head, parts = read(source / 'GLB/HZ_V4_71.glb')
    nodes = doc['nodes']
    ids = {n['name']: i for i, n in enumerate(nodes)}
    rig = doc['skins'][0]
    joints = [nodes[i]['name'] for i in rig['joints']]
    if len(joints) != 37:
        raise ValueError('Expected the Atelier v3 wardrobe skeleton')

    def block(data, target=None):
        info = {'buffer': 0, 'byteLength': len(data)}
        if target:
            info['target'] = target
        doc['bufferViews'].append(info)
        blocks.append(data)
        return len(blocks)-1

    def accessor(values, kind='VEC3', dtype='<f4', bounds=False):
        data = np.ascontiguousarray(values, dtype=dtype)
        view = block(data.tobytes(), 34963 if kind == 'SCALAR' else 34962)
        a = dict(bufferView=view, componentType={'<f4': 5126, '<u4': 5125, '<u2': 5123, 'u1': 5121}[dtype],
                 type=kind, count=len(data))
        if bounds:
            a.update(min=data.min(axis=0).tolist(), max=data.max(axis=0).tolist())
        doc['accessors'].append(a)
        return len(doc['accessors'])-1

    def color(rgb):
        rgba = np.column_stack([np.clip(rgb, 0, 1), np.ones(len(rgb))])
        index = accessor(np.round(255*rgba), 'VEC4', 'u1')
        doc['accessors'][index]['normalized'] = True
        return index

    def replace(slot, name, mm, normals, triangles, material, uv=None, animate=False):
        v = fit(mm)
        idx = np.zeros((len(v), 4), dtype=np.uint8)
        idx[:, 0] = joints.index('head')
        idx[:, 1] = joints.index('neck')
        w = np.zeros_like(idx, dtype=np.float32)
        w[:, 0] = 1
        # The fine hairs over the nape must follow the same head/neck
        # transition as the skin when the head turns during Idle or Wave.
        if slot in ('Body_Face', 'Head_Hair'):
            w[:, 1] = throat_weight(mm)
            w[:, 0] -= w[:, 1]
        if slot == 'Body_Face':
            normals = fit_normals(mm, normals)
        idx[w == 0] = 0
        attrs = dict(POSITION=accessor(v, bounds=True), NORMAL=accessor(unit(normals)),
                     JOINTS_0=accessor(idx, 'VEC4', 'u1'), WEIGHTS_0=accessor(w, 'VEC4'))
        if uv is not None:
            attrs['TEXCOORD_0'] = accessor(uv, 'VEC2')
            attrs['COLOR_0'] = color(portrait_tint(mm, normals))
        indices = accessor(triangles.ravel(), 'SCALAR', '<u4' if len(v)>65535 else '<u2')
        prim = dict(attributes=attrs, indices=indices, material=material)
        mesh = dict(name=name, primitives=[prim])
        if animate:
            prim['targets'] = [dict(POSITION=accessor(blink(mm), bounds=True))]
            mesh.update(weights=[0.], extras={'targetNames': ['Blink']})
        node = nodes[ids[slot]]
        node.update(name=name, extras={'avatarPart': name})
        doc['meshes'][node['mesh']] = mesh

    # V4 comes with both ears, eyes and mouth. Keep only the old body,
    # wardrobe switches, and the nodes that will receive V4 geometry.
    keep = {'Body_Face', 'Body_OriginalCalves', 'Body_Socks', 'Hands', 'Nails',
            'Neck', 'Head_Bow', 'Head_Hair', 'Lash.L'}
    # The stock export groups everything under an identity transform.
    # Skinned nodes live in world space, so place them at the scene root.
    parent = nodes[ids['Atelier']]
    meshes = [k for k in parent['children'] if 'mesh' in nodes[k]]
    parent['children'] = [k for k in parent['children'] if k not in meshes]
    doc['scenes'][0]['nodes'] += [k for k in meshes if nodes[k]['name'].startswith('Base_')
                                  or nodes[k]['name'] in keep]
    for anim in doc['animations']:
        # Reuse the original single-channel blink timing on both meshes.
        channels = []
        for c in anim['channels']:
            t = c['target']
            if t['path'] == 'weights':
                if t['node'] == ids['Eye.L']:
                    t['node'] = ids['Body_Face']
                elif t['node'] != ids['Lash.L']:
                    continue
            channels.append(c)
        anim['channels'] = channels

    def material(name):
        return next(i for i, m in enumerate(doc['materials']) if m['name'] == name)

    def skin(name, rgb):
        mat = doc['materials'][material(name)]
        linear = ((np.array(rgb)/255+.055)/1.055)**2.4
        mat['pbrMetallicRoughness']['baseColorFactor'] = [*linear, 1.]
        mat['emissiveFactor'] = (.19*linear).tolist()
        mat['pbrMetallicRoughness']['roughnessFactor'] = .69
        mat['extensions']['KHR_materials_specular']['specularFactor'] = .22

    skin('Nectar', [215, 177, 153])
    skin('Shell', [226, 180, 164])
    remodel(doc, blocks, accessor, material('Nectar'), color)

    prim = head['meshes'][0]['primitives'][0]

    def source_values(key, width):
        a = head['accessors'][prim['attributes'][key] if key else prim['indices']]
        dtype = {5125: '<u4', 5126: '<f4'}[a['componentType']]
        return np.frombuffer(parts[a['bufferView']], dtype).reshape(-1, width)

    mm = source_values('POSITION', 3)*1000
    normals, tri = source_values('NORMAL', 3), source_values(None, 3)
    uv = source_values('TEXCOORD_0', 2)

    portrait = head['materials'][0]
    portrait['name'] = 'V4 Portrait'
    pbr = portrait['pbrMetallicRoughness']
    for i, key in enumerate(('baseColorTexture', 'metallicRoughnessTexture')):
        data = parts[head['images'][i]['bufferView']]
        tex = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
        if i == 0:
            tex = root_material(mm, uv, tex)
        else:
            tex = cv2.resize(tex, (768, 640), interpolation=cv2.INTER_AREA)
        ok, jpg = cv2.imencode('.jpg', tex, [cv2.IMWRITE_JPEG_QUALITY, 94])
        if not ok:
            raise ValueError('Could not encode V4 material')
        pbr[key] = dict(index=len(doc['textures']))
        doc['textures'].append(dict(sampler=0, source=len(doc['images'])))
        doc['images'].append(dict(bufferView=block(jpg.tobytes()), mimeType='image/jpeg'))
    portrait.update(emissiveFactor=[.33, .344, .36], emissiveTexture=pbr['baseColorTexture'].copy())
    slot = material('Portrait')
    doc['materials'][slot] = portrait
    replace('Body_Face', 'Body_Face', mm, normals, tri, slot, uv, True)
    hair = len(doc['materials'])
    # Subpixel opaque strands flicker in the phone view. Broader translucent
    # ribbons give the same coverage when the whole figure is 300 px tall.
    for name, alpha in [('V4 Hair', .205), ('V4 Brows', .43)]:
        doc['materials'].append(dict(name=name, doubleSided=True, alphaMode='BLEND',
            pbrMetallicRoughness=dict(metallicFactor=0., roughnessFactor=.85,
                                      baseColorFactor=[.052, .031, .024, alpha])))
    with np.load(source / '_work/groom1.npz') as groom:
        # Head_Bow is the wardrobe's existing accessory switch. Hats cover
        # the long crown wisps and leave the temple hair and eyebrows intact.
        for key, geometry in zip(('Head_Hair', 'Head_Bow'), ribbons(groom, mm, normals, tri)):
            replace(key, key, *geometry, hair)
    with np.load(source / '_work/brows71.npz') as brows:
        v = brows['v'].reshape(-1, 5, 3)*[1, -1, 1]
        n = v-v.mean(axis=1, keepdims=True)
        tri = brows['f'][:, [0, 2, 1, 0, 3, 2]]
        v += 1.5*n
        replace('Lash.L', 'V4_Brows_Lashes', v.reshape(-1, 3), n.reshape(-1, 3), tri, hair+1, animate=True)
    doc['asset']['generator'] = 'Atelier v3 + V4.3 portrait and body'
    save(doc, blocks, DEST)
    print('PIN', hashlib.sha256(DEST.read_bytes()).hexdigest())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    build(parser.parse_args().source)
