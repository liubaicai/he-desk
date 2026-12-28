"""Fitting geometry for the local portrait. Y-up in Atelier millimetres."""
import numpy as np
from scipy.interpolate import CubicSpline
from v4_pose import stance
from v4_hands import build_hands, wrist_blend


def smooth(x, lo, hi):
    t = np.clip((x-lo)/(hi-lo), 0, 1)
    return t*t*(3-2*t)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def bell(x, center, width):
    return np.exp(-.5*((x-center)/width)**2)


ARM_SAMPLES = 64

# Cross-sections are (height, distance from centre, depth, half-width,
# half-depth). Separate arm pieces meet on exactly the same elbow ring.
ARM = [
    (452, 203, 5.8, 27.9, 30), (464, 198, 4.2, 31.3, 33.2),
    (484, 190.5, 1.6, 36.5, 38.3), (501, 183, -.8, 38.7, 40.8),
    (517, 174, -3.7, 39.1, 41), (531, 167, -5, 38.7, 40.5),
    (541, 162.4, -6.1, 38.8, 40), (552, 158.8, -5.8, 39.8, 41.9),
    (562, 155.6, -4.8, 40.1, 42.8), (583, 145, -2, 40.9, 44.6),
    (606, 135, 1.2, 42.6, 46.1), (631, 125, 1.5, 42.2, 46.8),
    (654, 115, 0, 40.8, 44.6), (671, 109.2, -1, 38.1, 41.8),
    (686, 102.3, -2, 30.4, 34.5), (697, 97, -2, 17, 20), (701, 95, -2, 2, 3),
]
LEG = [
    (77, 69, -6, 27, 29), (111, 69, -8, 32.7, 35.8), (136, 69.6, -8.7, 37.3, 39.6),
    (162, 70.3, -8.2, 41.6, 43.6), (184, 69.2, -5.6, 43.3, 45.6), (203, 66.7, 2, 41.5, 43),
    (218, 64.4, 8.5, 40.6, 43.9), (233, 63, 12, 43.8, 47.4), (250, 61, 11, 47.5, 52),
    (274, 59.5, 9, 52.1, 61), (296, 58.7, 8, 54.3, 65.6), (317, 58, 7, 54.6, 68),
    (347, 57, 4, 55, 73), (380, 56, 0, 53.4, 71), (406, 56, -1, 50, 68),
]


def limbs(leg, joints):
    rows = np.array(LEG if leg else ARM)
    y = np.unique(np.r_[np.arange(rows[0, 0], rows[-1, 0], 3.), rows[:, 0]])[:, None]
    cx, cz, rx, rz = np.hsplit(CubicSpline(rows[:, 0], rows[:, 1:])(y[:, 0]), 4)
    count = 48 if leg else ARM_SAMPLES
    a = np.arange(count)*2*np.pi/count
    outside, front = np.sin(a), np.cos(a)
    x, z = cx+rx*outside, cz+rz*front
    if leg:
        # Allow for compression inside the fitted shorts. Both shells
        # move with the thigh but differ in their blend to the pelvis.
        inset = 4.9*smooth(y, 292, 324)
        x -= inset*outside
        z -= inset*front
        # Soft patellar dome, inner thigh and the hollow behind the knee.
        z += 4.9*bell(y, 233, 13)*np.maximum(front, 0)**5
        z += 3.2*bell(y, 222+outside*3, 4)*np.maximum(-front, 0)**4
        z -= 1.8*bell(y, 255+outside*3, 3.5)*np.maximum(front, 0)**3
        x -= 1.7*bell(y, 256, 18)*np.maximum(-outside, 0)**3
        flush = .17*bell(y, 232, 18)*np.maximum(front, 0)**2
        shade = 1-.135*bell(y, 308, 25)-.155*bell(y, 222, 4)*np.maximum(-front, 0)
        shade -= .14*np.maximum(-outside, 0)**4
        weights = [('foot', 1-smooth(y, 81, 115)), ('shin', 1-smooth(y, 181, 289)),
                   ('thigh', 1-smooth(y, 331, 446)), ('hips', np.ones_like(y))]
        cuts = [('Body_OriginalCalves', y[:, 0]>0)]
    else:
        # An oblique, curved fold on the inside of the bent elbow. The
        # back of the elbow stays convex, with a soft pad over the point.
        inside = np.maximum(front-.15*outside, 0)**2
        fold = 540.2+2.3*outside-4.7*outside**2
        crease = bell(y, fold, 2.8)*inside
        z -= 3.35*crease+1.2*bell(y, fold+1, 8)*inside
        z -= 3.8*bell(y, 537, 11)*np.maximum(-front, 0)**4
        x += 2.4*bell(y, 498, 20)*np.maximum(outside, 0)**3
        x -= 1.75*bell(y, 562, 14)*np.maximum(-outside, 0)**3
        z += 2.35*bell(y, 592, 19)*np.maximum(front, 0)**3
        flush = .125*bell(y, 540, 18)+.062*bell(y, 458, 16)+.032*bell(y, 598, 19)
        shade = 1-.215*crease-.065*bell(y, fold, 8)*inside
        shade -= (.105+.15*bell(y, 615, 42))*np.maximum(-outside, 0)**3
        weights = [('hand', 1-wrist_blend(y)), ('forearm', 1-smooth(y, 492, 589)),
                   ('upper_arm', 1-.25*smooth(y, 656, 701)), ('collar', np.ones_like(y))]
        cuts = [('Base_ForeArms', y[:, 0]<=562), ('Base_UpperArms', y[:, 0]>=562)]
    verts = np.stack([x, np.broadcast_to(y, x.shape), z], axis=2)
    across = np.roll(verts, -1, axis=1)-np.roll(verts, 1, axis=1)
    normals = unit(np.cross(across, np.gradient(verts, y[:, 0], axis=0)))
    shade -= .08*np.maximum(-normals[:, :, 1], 0)
    tint = shade[:, :, None]*(1-flush[:, :, None]*[0, 1, .86])
    cumulative = np.column_stack([v for _, v in weights])
    w = np.diff(cumulative, axis=1, prepend=0)
    for name, mask in cuts:
        v, n = verts[mask].reshape(-1, 3), normals[mask].reshape(-1, 3)
        colors = tint[mask].reshape(-1, 3)
        weight = np.repeat(w[mask], count, axis=0)
        idx = np.arange(len(v)).reshape(-1, count)
        i, j = idx[:-1].ravel(), np.roll(idx[:-1], -1, axis=1).ravel()
        tri = np.vstack([np.column_stack([i, j, i+count]), np.column_stack([j, j+count, i+count])])
        for end in (0, -1):
            if not leg and y[mask][end, 0] in (452, 562):
                continue
            ring = idx[end]
            if end == 0:
                ring = ring[::-1]
            tri = np.vstack([tri, np.column_stack([np.full(count-2, ring[0]), ring[1:-1], ring[2:]])])
        ids = []
        for side in ('.L', '.R'):
            order = [joints.index(k+side if k!='hips' else k) for k, _ in weights]
            ids.append(np.where(weight>0, order, 0))
        mirror = [-1, 1, 1]
        yield (name, np.vstack([v, v*mirror]), np.vstack([n, n*mirror]),
               np.vstack([tri, tri[:, ::-1]+len(v)]), np.vstack(ids),
               np.tile(weight, (2, 1)), np.tile(colors, (2, 1)))


def shorts(part, joints, accessor, color):
    # Each half of the waistband flows continuously into one leg opening.
    # The two panels share the centre seam until the inseam separates.
    y = np.unique(np.r_[np.arange(307., 508., 3.), 310, 314, 318, 332, 489, 498, 506, 508])[:, None]
    t = np.linspace(0, np.pi, 65)[None, :]
    leg = smooth(424-y, 0, 92)
    top = bell(y, 497, 10)
    hem = 1.8*bell(y, 312, 3.5)
    radius = 121-15.6*smooth(y, 398, 495)+1.8*top
    split = (1-smooth(y, 307, 332))*2
    x = radius*np.sin(t)*(1-leg)+(60.2+split-(58.8+hem-1.4*smooth(y, 309, 321))*np.cos(2*t))*leg
    x -= 2.8*leg*smooth(y, 307, 332)*np.cos(t)**6
    z = (4+3*leg + (96+3*top)*np.cos(t)*(1-leg) + (82+hem)*np.sin(2*t)*leg)
    z += 5*bell(y, 383, 26)*np.sin(2*t)
    # Leave room under the skirt when the free knee comes forward. Bring
    # in the high waist inside the vest and the fitted dress waistband.
    z -= 7.3*leg*smooth(z, 0, 62)*(1-smooth(y, 340, 392))
    z -= (1-leg)*np.cos(t)*(6.2+10*smooth(y, 412, 491))
    z += (1-leg)*smooth(-z, 0, 66)*2.6
    v = np.stack([x, y+.9*leg*np.cos(4*t), z], axis=2)
    n = unit(np.cross(np.gradient(v, axis=1), np.gradient(v, y[:, 0], axis=0)))
    # At the common seam the adjacent panel has the opposite X derivative.
    for k in (0, -1):
        n[:, k, 0] *= smooth(392-y[:, 0], 0, 60)
    n = unit(n).reshape(-1, 3)
    uv = np.stack(np.broadcast_arrays(t/np.pi, (508-y)/201), axis=2).reshape(-1, 2)
    idx = np.arange(x.size).reshape(x.shape)
    a, b, c, d = [k.ravel() for k in (idx[:-1, :-1], idx[:-1, 1:], idx[1:, :-1], idx[1:, 1:])]
    tri = np.vstack([np.column_stack([a, b, c]), np.column_stack([b, d, c])])
    shade = 1-.09*bell(y, 486, 2.6)-.1*bell(y, 318, 2.2)-.16*leg*np.cos(t)**6
    colors = np.repeat(shade.reshape(-1, 1), 3, axis=1)
    # Fade the thigh weight to zero on the central seam above the openings.
    blend = ((1-smooth(y, 332, 446))*(1-smooth(y, 310, 332)*np.cos(t)**4)).ravel()
    weights = np.column_stack([1-blend, blend, np.zeros((len(blend), 2))])
    bones = [np.where(weights>0, [joints.index('hips'), joints.index('thigh'+s), 0, 0], 0)
             for s in ('.L', '.R')]
    v = v.reshape(-1, 3)
    mirror = [-1, 1, 1]
    part['attributes'] = dict(POSITION=accessor(np.vstack([v, v*mirror])/1000, bounds=True),
        NORMAL=accessor(np.vstack([n, n*mirror])), TEXCOORD_0=accessor(np.tile(uv, (2, 1)), 'VEC2'),
        JOINTS_0=accessor(np.vstack(bones), 'VEC4', 'u1'), WEIGHTS_0=accessor(np.tile(weights, (2, 1)), 'VEC4'),
        COLOR_0=color(np.tile(colors, (2, 1))))
    part['indices'] = accessor(np.vstack([tri, tri[:, ::-1]+len(v)]).ravel(), 'SCALAR', '<u2')


def sculpt(name, mm):
    x, y, z = mm.T
    v = mm.copy()
    if name == 'Base_Top':
        # Round out the belly, with less width under the arms.
        v[:, 0] *= 1+.054*bell(y, 506, 34)-.04*bell(y, 597, 29)
        v[:, 2] += 10*bell(y, 513, 33)*smooth(z, 0, 72)
        v[:, 1] -= 3.8*bell(y, 489, 25)*smooth(z, 0, 72)
    elif name == 'Neck':
        v[:, 0] *= 1+.045*bell(y, 713, 11)
        v[:, 2] -= 1.7*bell(y, 721, 6)*smooth(z, 0, 40)
    return v


def remodel(doc, blocks, accessor, skin, color):
    def floats(key, width):
        a = doc['accessors'][key]
        return np.frombuffer(blocks[a['bufferView']], '<f4', count=width*a['count'],
                             offset=a.get('byteOffset', 0)).reshape(-1, width)

    stance(doc, floats, accessor)
    joints = [doc['nodes'][i]['name'] for i in doc['skins'][0]['joints']]
    parts = {m['name']: m['primitives'][0] for m in doc['meshes']}
    for leg in [False, True]:
        for name, v, n, tri, ids, w, tint in limbs(leg, joints):
            attrs = dict(POSITION=accessor(v/1000, bounds=True), NORMAL=accessor(n),
                         JOINTS_0=accessor(ids, 'VEC4', 'u1'), WEIGHTS_0=accessor(w, 'VEC4'),
                         COLOR_0=color(tint))
            parts[name].update(attributes=attrs, indices=accessor(tri.ravel(), 'SCALAR', '<u2'), material=skin)
            if name == 'Base_ForeArms':
                # Pass both ends through unchanged, including normals,
                # skin weights and colours at the clothing visibility cut.
                wrists = [tuple(field[start:start+ARM_SAMPLES] for field in (v, n, ids, w, tint))
                          for start in (0, len(v)//2)]
    shorts(parts['Base_Shorts'], joints, accessor, color)
    build_hands(parts, joints, accessor, color, wrists)
    for name in ['Base_Top', 'Neck']:
        attrs = parts[name]['attributes']
        mm = floats(attrs['POSITION'], 3)*1000
        n = floats(attrs['NORMAL'], 3)
        dx, dy, dz = [sculpt(name, mm+d)-sculpt(name, mm-d) for d in np.eye(3)*.1]
        normal = unit(np.cross(dy, dz)*n[:, :1]+np.cross(dz, dx)*n[:, 1:2]+np.cross(dx, dy)*n[:, 2:])
        v = sculpt(name, mm)
        attrs.update(POSITION=accessor(v/1000, bounds=True), NORMAL=accessor(normal))
        if name == 'Neck':
            parts[name]['material'] = skin
            shade = 1-.14*np.maximum(-normal[:, 1], 0)
            shade *= .83+.12*smooth(725-v[:, 1], 0, 22)
            attrs['COLOR_0'] = color(shade[:, None]*[1, .975, .98])
