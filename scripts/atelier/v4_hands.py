"""Continuous, posed hands in the coordinate system of the Atelier rig."""
import fast_simplification
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import map_coordinates
from scipy.sparse import coo_matrix
from skimage.measure import marching_cubes

NAIL_RINGS, NAIL_SAMPLES = 7, 24


def smooth(x, lo, hi):
    t = np.clip((x-lo)/(hi-lo), 0, 1)
    return t*t*(3-2*t)


def bell(x, center, width):
    return np.exp(-.5*((x-center)/width)**2)


def unit(x):
    return x/np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-10)


def wrist_blend(y):
    return smooth(y, 393., 477.)


def union(a, b, radius):
    return np.minimum(a, b)-.25/radius*np.maximum(radius-np.abs(a-b), 0)**2


# Across the palm towards the thumb, down from the wrist, towards the
# back of the hand, and the radius of the soft tissue at each joint (mm).
# All five digits grow from within the palm, including their web spaces.
DIGITS = {
    'index': [(17, 30, 0, 10), (20.6, 44, 1.2, 9.1), (23.7, 54, .4, 7.55),
              (25.6, 63.2, -1.3, 7.25), (26, 72.6, -6.6, 6.25), (24.8, 79, -12.7, 6.1)],
    'middle': [(6, 31, 1.6, 10.2), (6.8, 46, 3.2, 9.5), (7.5, 56, 1.9, 7.55),
               (7.6, 65, -1.4, 7.45), (7.7, 74.4, -9.5, 6.55), (8.5, 79.6, -18, 6.45)],
    'ring': [(-7, 30, 1, 10), (-7.3, 44.5, 2.2, 9.1), (-9.1, 54, .7, 7.25),
             (-9.7, 62.7, -3.4, 7.05), (-8, 70.2, -13, 6.35), (-6.9, 73.6, -22, 6.1)],
    'little': [(-18, 27, -1, 9.3), (-20, 40, -.9, 8.4), (-23.7, 49, -3, 6.65),
               (-24.5, 56.6, -7, 6.45), (-23.4, 62.3, -15, 5.75), (-21.5, 65.1, -22, 5.35)],
    'thumb': [(12, 12, -6, 13), (21, 21, -8, 12.3), (30.4, 29.6, -10.4, 10.4),
              (35.5, 37.5, -14.5, 9.1), (36.8, 45.4, -19.8, 7.7), (35.7, 51.8, -24.5, 7.25)],
}


def paths(sign):
    fingers = []
    for i, control in enumerate(DIGITS.values()):
        knots = np.array(control, dtype=float)
        # Let the last three fingers curl together, leaving a little more
        # extension between the thumb and index on the forward hand.
        curl = [-1.9, -1.3, -.55, .45, .65][i]*sign
        knots[-3:, 2] += np.array([.19, .62, 1.])*curl
        knots[-2:, 1] += np.array([.36, .9])*curl
        knots[-3:, 0] += np.array([.13, .41, 1.])*[-1.9, -.9, .2, 1.3, 1.6][i]*sign
        fingers.append(CubicSpline(np.arange(len(knots)), knots)(np.linspace(0, len(knots)-1, 17)))
    return fingers


def finger_distance(points, path):
    d = np.full(len(points), 100., dtype=np.float32)
    for a, b in zip(path, path[1:]):
        delta = b[:3]-a[:3]
        offset = points-a[:3]
        t = np.clip(np.einsum('ij,j->i', offset, delta)/np.dot(delta, delta), 0, 1)
        r = a[3]+(b[3]-a[3])*t
        q = offset-delta*t[:, None]
        d = np.minimum(d, np.sqrt(np.einsum('ij,ij->i', q, q))-r)
    return d


def field(points, fingers):
    u, t, v = points.T
    # The heel of the hand continues the forearm. A shallow wrist fold
    # and two padded eminences give the palm a distinct front and back.
    fold = t-2.2-.004*u**2-.065*u
    width = 25.2+5.6*bell(t, 30, 16)+.229*np.maximum(-t, 0)-.85*bell(fold, 2., 2.5)
    thick = 22.35-7.9*smooth(t, 4, 44)+.29*np.maximum(-t, 0)
    thick -= (1.55-.75*smooth(v, -12, 12))*bell(fold, 0, 1.9)
    center = -1.25*bell(t, 17, 11)+2.1*bell(t, 35, 8)-.004*u**2*smooth(t, 6, 39)
    knuckles = np.maximum((t-32+.009*u*u-.07*u)/20.5, 0)
    power = 2+.34*smooth(t, -14, 13)
    contour = (np.abs(u/width)**power+np.abs((v-center)/thick)**power+knuckles**power)**(1/power)
    sdf = (contour-1)*19
    for center, size in [([13, 23, -10], [15.6, 21, 12.3]), ([-14, 25, -7.7], [13, 21, 10.3])]:
        d = np.linalg.norm((points-center)/size, axis=1)-1
        sdf = union(sdf, d*min(size), 4.3)
    for i, path in enumerate(fingers):
        lo, hi = path[:, :3].min(0)-18, path[:, :3].max(0)+18
        mask = np.all((points>lo)&(points<hi), axis=1)
        distance = finger_distance(points[mask], path)
        # Work in each bent phalanx's own frame so the pads and creases
        # wrap around the finger even when the fingertip turns inwards.
        for j, depth in [(9, .44), (13, .29)]:
            tangent = unit(path[j+1, :3]-path[j-1, :3])
            along = (points[mask]-path[j, :3])@tangent
            distance += depth*bell(along, .65, .88)-.26*bell(along, -1.8, 1.6)
        blend = 5.8-5.45*smooth(t[mask], 38, 54) if i<4 else 7-6.4*smooth(t[mask], 25, 46)
        sdf[mask] = union(sdf[mask], distance, blend)
    return sdf.astype(np.float32)


def skin_surface(fingers):
    # Sample an actual volume. Smooth after simplification to maintain
    # connected knuckles, distinct finger gaps and softly rounded pads.
    start = np.array([-37., -16., -38.])
    step = .85
    size = np.ceil(([51, 94, 31]-start)/step).astype(int)
    grid = np.indices(size, dtype=np.float32).reshape(3, -1).T*step+start
    density = field(grid, fingers).reshape(size)
    vertices, faces, _, _ = marching_cubes(density, 0, allow_degenerate=False)
    vertices, faces = fast_simplification.simplify(
        np.ascontiguousarray(vertices*step+start), np.ascontiguousarray(faces), target_count=21300)
    edges = faces[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2)
    unique, times = np.unique(np.sort(edges, axis=1), axis=0, return_counts=True)
    border = np.unique(unique[times==1])
    if not len(border) or vertices[border, 1].max()>-14:
        raise ValueError('Expected the wrist to be the only opening')
    graph = coo_matrix((np.ones(len(edges)), edges.T), shape=(len(vertices),)*2).tocsr()
    degree = graph.sum(1).A
    for amount in (.56, -.35, .49, -.27, .41):
        vertices += amount*((graph@vertices)/degree-vertices)
    vertices[border, 1] = -16.
    a, b, c = vertices[faces].transpose(1, 0, 2)
    if (a*np.cross(b, c)).sum()<0:
        faces = faces[:, ::-1]

    def distance(p):
        return map_coordinates(density, ((p-start)/step).T, order=1, mode='nearest')
    return vertices, faces, distance, border


def nails(fingers, distance):
    # Rounded nail beds projected onto the distal phalanges. The thumb
    # turns towards the index finger and has its own nail orientation.
    plates, triangles = [], []
    rings, count = NAIL_RINGS, NAIL_SAMPLES
    for i, path in enumerate(fingers):
        end, radius = path[-1, :3], path[-1, 3]
        forward = unit(end-path[-3, :3])
        across = unit(np.cross(forward, [1, 0, .21] if i==4 else [0, 0, 1]))
        dorsal = np.cross(across, forward)
        angle = np.tile(np.arange(count)*2*np.pi/count, rings)
        r = np.r_[0., np.repeat(np.arange(1, rings+1)/rings, count)]
        a = np.r_[0., np.cos(angle)]
        b = np.r_[0., np.sin(angle)]
        x = np.sign(a)*abs(a)**.72*r*radius*.625
        y = np.sign(b)*abs(b)**.79*r*radius*.78
        q = end+across*x[:, None]+forward*(y-1.95)[:, None]
        lo, hi = np.zeros(len(q)), np.full(len(q), radius*1.55)
        for _ in range(10):
            h = (lo+hi)/2
            inside = distance(q+dorsal*h[:, None])<0
            lo, hi = np.where(inside, h, lo), np.where(inside, hi, h)
        plates.append(q+dorsal*(lo+.35-.42*r**5)[:, None])
        order = np.arange(1, len(q)).reshape(rings, count)
        after = np.roll(order, -1, axis=1)
        tri = np.vstack([np.column_stack([np.zeros(count, int), order[0], after[0]]),
                         np.stack([order[:-1], order[1:], after[1:]], axis=2).reshape(-1, 3),
                         np.stack([order[:-1], after[1:], after[:-1]], axis=2).reshape(-1, 3)])
        triangles.append(tri+i*len(q))
    return np.vstack(plates), np.vstack(triangles)


def normals(v, faces):
    a, b, c = v[faces].transpose(1, 0, 2)
    n = np.zeros_like(v)
    np.add.at(n, faces.ravel(), np.repeat(np.cross(b-a, c-a), 3, axis=0))
    return unit(n)


def place(v, sign):
    u, t, depth = v.T
    # Progressive pronation from the round wrist through the palm.
    angle = np.deg2rad(28+4*sign)*smooth(t, -12, 41)
    x = 210.35 + .39*np.minimum(t, 0)+7.9*np.tanh(np.maximum(t, 0)/20)
    z = 8.4 + .137*np.minimum(t, 0)+3.6*np.tanh(np.maximum(t, 0)/26)
    x += depth*np.cos(angle)-u*np.sin(angle)
    z += depth*np.sin(angle)+u*np.cos(angle)
    return np.column_stack([sign*x, 433.05-t, z])


def binding(v, fingers, joints, side):
    t = v[:, 1]
    distances = np.stack([finger_distance(v, path) for path in fingers], axis=1)
    influence = np.exp(-np.maximum(distances, 0)/1.65)
    influence[:, :4] *= smooth(t, 32, 58)[:, None]
    influence[:, 4] *= smooth(t, 14, 41)
    forearm = wrist_blend(433.05-t)
    finger = np.minimum(influence.sum(1), 1-forearm)
    weights = np.column_stack([forearm, 1-forearm-finger, influence*(
        finger/np.maximum(influence.sum(1), 1e-9))[:, None]])
    ids = np.array([joints.index(name+side) for name in ('forearm', 'hand', *DIGITS)])
    order = np.argsort(-weights, axis=1)[:, :4]
    w = np.take_along_axis(weights, order, axis=1)
    w[w<1e-5] = 0
    return np.where(w>0, ids[order], 0), w/w.sum(1, keepdims=True)


def hand_colors(v, normal, distance, fingers):
    u, t, d = v.T
    # Soft contact shadow between adjacent digits and at the thumb web.
    ao = np.ones(len(v))
    for size, amount in [(2.5, .13), (6., .22), (12., .095)]:
        ao -= amount*np.clip(1-distance(v+size*normal)/size, 0, 1)
    fold = t-2.2-.004*u**2-.065*u
    ao -= .095*bell(fold, 0, 1.45)+.025*bell(fold, 4.7, 1.2)
    ao -= .082*np.maximum(-normal[:, 2], 0)**2
    for i, path in enumerate(fingers):
        q = v-path[9, :3]
        nearby = np.linalg.norm(q, axis=1)<10
        plane = q[nearby]@unit(path[10, :3]-path[8, :3])
        ao[nearby] -= .095*bell(plane, .65, .85)+.04*bell(plane, -1.1, .63)
        if i<4:
            ao -= .052*bell(u, path[4, 0], 3.2)*bell(t, path[5, 1], 3.9)*smooth(d, 5, 12)
    flush = .048+.15*smooth(t, 47, 79)+.08*bell(t, 42, 7)+.068*smooth(-d, 3, 15)
    return ao[:, None]*(1-flush[:, None]*[0, 1, .76])


def join_wrist(mm, tri, border, ring, sign):
    # Zipper the irregular marching-cubes rim to the exact first ring of
    # the forearm. Its vertices also carry matching normals and skinning.
    x, _, z = mm[border].T
    theta = np.mod(np.arctan2((sign*x-204.11)/27, (z-6.21)/28.9), 2*np.pi)
    wrist = border[np.argsort(theta)]
    upper = len(mm)+np.arange(len(ring))
    starts = np.r_[np.sort(theta), np.arange(len(ring))*2*np.pi/len(ring)]
    i, j = -1, -1
    bridge = []
    for k in np.argsort(starts):
        if k<len(wrist):
            bridge.append([wrist[i], wrist[i+1], upper[j]])
            i += 1
        else:
            bridge.append([wrist[i], upper[j+1], upper[j]])
            j += 1
    return np.vstack([mm, ring]), np.vstack([tri, bridge])


def build_hands(parts, joints, accessor, color, wrists):
    pieces = {'Hands': [], 'Nails': []}
    for (sign, side), wrist in zip([(1, '.L'), (-1, '.R')], wrists):
        fingers = paths(sign)
        points, faces, distance, border = skin_surface(fingers)
        for name, (v, tri) in [('Hands', (points, faces)), ('Nails', nails(fingers, distance))]:
            ids, weights = binding(v, fingers, joints, side)
            mm = place(v, sign)
            if name=='Hands':
                tint = hand_colors(v, normals(v, tri), distance, fingers)
                ring, end_normals, end_ids, end_weights, end_tint = wrist
                # A finite distance grid ends at the wrist. Fade out the
                # contact shadow before its truncated samples reach the rim.
                angle = np.arctan2(v[:, 2], v[:, 0])
                idx = np.rint(angle*len(ring)/(2*np.pi)).astype(int)%len(ring)
                fade = smooth(v[:, 1], -14, 1)[:, None]
                tint = end_tint[idx]*(1-fade)+tint*fade
                mm, tri = join_wrist(mm, tri, border, ring, sign)
                ids, weights, tint = [np.vstack(pair) for pair in
                    [(ids, end_ids), (weights, end_weights), (tint, end_tint)]]
            else:
                # The edge of the nail is lighter than the nail bed.
                radial = np.tile(np.r_[0., np.repeat(np.arange(1, NAIL_RINGS+1)/NAIL_RINGS,
                                                     NAIL_SAMPLES)], len(fingers))
                tint = 1-(1-radial[:, None]**3)*[.045, .09, .08]
            if sign<0:
                tri = tri[:, ::-1]
            n = normals(mm, tri)
            if name=='Hands':
                n[len(v):] = end_normals
                n[:len(v)] = unit(end_normals[idx]*(1-fade)+n[:len(v)]*fade)
            first = len(pieces[name][0][0]) if pieces[name] else 0
            pieces[name].append((mm, n, tri+first, tint, ids, weights))
    for name, pair in pieces.items():
        mm, n, tri, tint, ids, weights = (np.vstack(field) for field in zip(*pair))
        attrs = dict(POSITION=accessor(mm/1000, bounds=True), NORMAL=accessor(n),
                     JOINTS_0=accessor(ids, 'VEC4', 'u1'), WEIGHTS_0=accessor(weights, 'VEC4'))
        attrs['COLOR_0'] = color(tint)
        parts[name].update(attributes=attrs, indices=accessor(tri.ravel(), 'SCALAR', '<u2'))
