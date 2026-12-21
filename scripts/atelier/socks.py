"""Run python3 scripts/atelier/socks.py after exporting the Atelier shoes. No Blender required."""
import json
import struct
from math import cos, sin, pi, tau, hypot, copysign
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'public/assets/models/try-on/atelier-v3'
N = 88  # four samples per rib, UV seam at back

# Turnaround coordinates as in figure.py: height, lateral centre, depth, radii.
# The rolled top starts inside the calf. Final column selects yarn below that row.
KNEE = [
    (776, 64, 765, 38, 41, 0), (774, 64, 765, 42, 45, 0),
    (775, 64, 765, 45, 48, 0), (778, 64, 766, 46, 49, 0),
    (782, 64, 767, 46, 49, 1), (788, 65, 771, 47, 50, 0),
    (793, 65, 774, 48, 51, 1), (797, 66, 777, 49, 51, 0),
    (802, 66, 779, 49, 51, 0), (805, 66, 780, 47, 49, 0),
    (817, 66, 782, 47, 49, 0), (828, 66, 783, 46, 48, 0),
    (841, 66, 783, 44, 46.5, 0), (855, 66, 783, 41, 44, 0),
    (866, 66, 782, 39, 42, 0)]
ANKLE = [
    (845, 66, 783, 38, 41, 1), (842, 66, 783, 44, 47, 1),
    (840, 66, 783, 48, 51, 1), (842, 66, 783, 50, 53, 1),
    (846, 66, 783, 49, 52, 0), (850, 66, 783, 45, 48, 0),
    (854, 66, 783, 42, 45, 1), (858, 66, 783, 42, 45, 0),
    (862, 66, 782, 42, 45, 0), (867, 66, 782, 39, 42, 0)]
# Inside the smaller Mary Jane opening and above the sole when shoes are on.
FOOT = [
    (875, 66, 782, 37, 40, 0), (883, 66, 781, 35, 38, 0),
    (894, 66, 780, 33, 36, 0), (906, 66, 780, 32, 37, 0),
    (914, 66, 774, 33, 42, 0), (921, 66, 765, 34, 49, 0),
    (928, 66, 756, 35, 57, 0), (934, 66, 750, 36, 63, 0),
    (940, 66, 745, 37, 68, 0), (948, 66, 743, 38, 71, 0),
    (957, 66, 742, 39, 73, 0), (966, 66, 742, 39, 73, 0),
    (974, 66, 742, 37, 70, 0), (979, 66, 742, 33, 65, 0),
    (981, 66, 742, 26, 55, 0)]


def smooth(x, lo, hi):
    u = min(1, max(0, (x-lo)/(hi-lo)))
    return u*u*(3-2*u)


def ring(row, side, short):
    t, x, d, rx, rz, _ = row
    points = []
    for i in range(N):
        a = tau*i/N - pi
        lace = (1-smooth(t, 842, 854)) if short else 0
        rib = (1-smooth(t, 872, 910)) * (0.55*cos(22*a) + lace*2*cos(11*a))
        exponent = 1 - 0.16*smooth(t, 910, 948)
        def curve(f):
            return copysign(abs(f)**exponent, f)
        points.append(((side*x+(rx+rib)*curve(sin(a)))/956,
                       (984-t-3*lace*cos(11*a))/956,
                       (774-d+(rz+rib)*curve(cos(a)))/956))
    return points


def normal(left, right, above, below):
    x, y, z = (b-a for a, b in zip(above, below))
    u, v, w = (b-a for a, b in zip(left, right))
    n = y*w-z*v, z*u-x*w, x*v-y*u
    length = hypot(*n)
    return tuple(c/length for c in n)


def geometry(rows, short, joints):
    vertices, indices = [], [[], []]
    for side, suffix in [(1, '.L'), (-1, '.R')]:
        rings = [ring(row, side, short) for row in rows]
        thigh, shin, foot = [joints.index(name+suffix) for name in ('thigh', 'shin', 'foot')]
        for j, points in enumerate(rings):
            above, below = rings[max(j-1, 0)], rings[min(j+1, len(rows)-1)]
            for i in range(N+1):
                p = points[i % N]
                n = normal(points[i-1], points[(i+1)%N], above[i%N], below[i%N])
                t = 984-p[1]*956
                # Match figure.leg at both the knee and ankle.
                a, b, f = (thigh, shin, smooth(t, 707, 811)) if t < 842 else (shin, foot, smooth(t, 874, 924))
                k = len(vertices)
                vertices.append((p, n, (i/N, j/(len(rows)-1)), (a, b, 0, 0), (1-f, f, 0, 0)))
                if i < N and j+1 < len(rows):
                    l = k + N + 1
                    indices[rows[j][-1]].extend((k, l, k+1, k+1, l, l+1))
        # Flat contact surface with its own normals and planar UVs.
        start = len(vertices)
        for i, p in enumerate(rings[-1]):
            angle = tau*i/N - pi
            vertices.append((p, (0, -1, 0), (.5+.5*sin(angle), .5+.5*cos(angle)), (foot, 0, 0, 0), (1, 0, 0, 0)))
            if i >= 2:
                indices[0].extend((start, start+i, start+i-1))
    return vertices, indices


def yarn(name, hex_color):
    color = [((v/255+.055)/1.055)**2.4 for v in bytes.fromhex(hex_color)]
    return dict(name=name, doubleSided=True, emissiveFactor=[v*.10 for v in color],
                pbrMetallicRoughness=dict(baseColorFactor=color+[1], metallicFactor=0, roughnessFactor=.86))


def build(short):
    # Reuse the exported rig verbatim, including bone order and inverse binds.
    data = (OUT/'mary-jane.glb').read_bytes()
    size = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20+size])
    skin, = doc['skins']
    joints = [doc['nodes'][i]['name'] for i in skin['joints']]
    acc = doc['accessors'][skin['inverseBindMatrices']]
    view = doc['bufferViews'][acc['bufferView']]
    offset = 28 + size + view.get('byteOffset', 0) + acc.get('byteOffset', 0)
    assert len(joints) == acc['count'] == 37 and acc['type'] == 'MAT4'
    binary = bytearray(data[offset:offset+37*64])
    skin['inverseBindMatrices'] = 0
    doc['accessors'] = [dict(acc, bufferView=0, byteOffset=0)]
    doc['bufferViews'] = [dict(buffer=0, byteLength=len(binary))]
    doc['asset'] = dict(version='2.0', generator='Atelier socks.py')
    doc.pop('extensionsUsed', None)
    key = 'ankle-socks' if short else 'knee-socks'
    node, = [n for n in doc['nodes'] if 'mesh' in n]
    node.update(name='Wear_'+key, extras=dict(garmentId=key))
    doc['materials'] = ([yarn('Ankle knit', 'efa9a2'), yarn('Lace', 'fff0d8')] if short else
                        [yarn('Knee knit', 'ffeccd'), yarn('Twin stripes', '799587')])
    vertices, indices = geometry((ANKLE if short else KNEE)+FOOT, short, joints)

    def add(values, kind, fmt, position=False):
        while len(binary) % 4:
            binary.append(0)
        packed = b''.join(struct.pack('<'+fmt, *v) for v in values)
        accessor = dict(bufferView=len(doc['bufferViews']), count=len(values), type=kind,
                        componentType={'B': 5121, 'H': 5123, 'f': 5126}[fmt[-1]])
        if position:
            coords = list(zip(*struct.iter_unpack('<3f', packed)))
            accessor.update(min=list(map(min, coords)), max=list(map(max, coords)))
        doc['bufferViews'].append(dict(buffer=0, byteOffset=len(binary), byteLength=len(packed),
                                       target=34963 if kind == 'SCALAR' else 34962))
        binary.extend(packed)
        doc['accessors'].append(accessor)
        return len(doc['accessors'])-1

    fields = [('POSITION', 'VEC3', '3f'), ('NORMAL', 'VEC3', '3f'), ('TEXCOORD_0', 'VEC2', '2f'),
              ('JOINTS_0', 'VEC4', '4B'), ('WEIGHTS_0', 'VEC4', '4f')]
    attrs = {name: add(col, kind, fmt, name == 'POSITION') for (name, kind, fmt), col in zip(fields, zip(*vertices))}
    primitives = [dict(attributes=attrs, indices=add([(i,) for i in ids], 'SCALAR', 'H'), material=m)
                  for m, ids in enumerate(indices)]
    doc['meshes'] = [dict(name=node['name']+'_0', primitives=primitives)]
    doc['buffers'] = [dict(byteLength=len(binary))]
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    binary.extend(bytes(-len(binary) % 4))
    header = struct.pack('<4sIII4s', b'glTF', 2, 28+len(text)+len(binary), len(text), b'JSON')
    (OUT/(key+'.glb')).write_bytes(header + text + struct.pack('<I4s', len(binary), b'BIN\0') + binary)


if __name__ == '__main__':
    build(False)
    build(True)
