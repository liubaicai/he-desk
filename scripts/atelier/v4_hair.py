"""V4.2 scalp field and short tapered locks. The crown and nape share one flow."""
import numpy as np
import cv2
from scipy.spatial import cKDTree

from v4_body import smooth, unit, bell


def nape(mm):
    x, y, z = mm.T
    edge = (-6-32*smooth(-z, 5, 24)-7*smooth(-z, 16, 46)
            -3.7*bell(x, 18, 13)+2.6*np.sin(.104*x+.6)
            +1.6*np.sin(.31*x+.075*z)+1.15*np.cos(.55*x-.12*z))
    return y-edge


def whorl(mm):
    x, y, z = mm.T
    # Local chart about a slightly offset crown. The part opens in a
    # curved spiral and dissolves before the hair turns down the back.
    a, b = x+11, .59*(y-83)+.81*(z+47)
    r = np.hypot(a, b)
    angle = np.arctan2(b, a)+1.8*np.log1p(.23*r)
    return r, angle


def density(mm):
    x, y, z = mm.T
    r, angle = whorl(mm)
    texture = (.058*np.sin(.081*x+.11*y+.7*np.cos(.135*z))
               +.042*np.sin(.142*x-.06*z+.04*y)
               +.028*np.cos(.278*x+.107*y-.132*z))
    growth = (.43+.105*bell(y, 22, 31)-.15*smooth(y, 43, 99)
              -.077*bell(y, -21, 15)-.06*smooth(z, 2, 49))
    swirl = bell(r, 0, 29)*(.13*np.cos(2*angle)+.075*np.cos(5*angle+.5)-.23*bell(r, 0, 8))
    return np.clip(growth+.75*texture+swirl, .12, .65)*smooth(nape(mm), -9, 24)


def root_material(mm, uv, atlas):
    # Bake the smooth component of the 3-D density field into the GLB
    # material. Retain the fine scalp grain from V4 under the ribbons.
    _, y, z = mm.T
    rear = smooth(-z, 13, 36)*smooth(y, -60, -29)
    crown = smooth(y, 16, 72)*smooth(63-z, 0, 55)
    mask = np.maximum(rear, crown)
    rgb = np.array([201., 164., 140.])-density(mm)[:, None]*[147, 124, 109]
    h, w = atlas.shape[:2]
    u, v = (uv*[w-1, h-1]).astype(int).T
    correction = (rgb[:, ::-1]-atlas[v, u])*mask[:, None]
    # Keep islands distinct. Nearby zero-weight samples pin the edges of
    # the generated scalp layer and leave the portrait and ears unchanged.
    shape = (h//3, w//3)
    grid = np.indices(shape).reshape(2, -1).T[:, ::-1]
    tree = cKDTree(uv*[shape[1]-1, shape[0]-1])
    d, i = tree.query(grid, k=4)
    weights = 1/(.5+d**2)
    delta = np.einsum('ij,ijk->ik', weights/weights.sum(1)[:, None], correction[i])
    delta *= (1-smooth(d[:, :1], 5, 13))
    layer = cv2.resize(delta.reshape(*shape, 3), (w, h), interpolation=cv2.INTER_CUBIC)
    return np.clip(atlas+layer, 0, 255).astype(np.uint8)


def posterior(mm, normals, triangles, rng):
    tri = triangles[(mm[triangles, 2]<3).all(1)]
    a, b, c = mm[tri].transpose(1, 0, 2)
    center = (a+b+c)/3
    x, y, z = center.T
    area = np.linalg.norm(np.cross(b-a, c-a), axis=1)
    area *= smooth(-z, 10, 25)*smooth(nape(center), 1, 16)*smooth(99-y, 0, 22)
    area *= density(center)**1.27
    # Paired hairs share a direction near the root, then separate and
    # taper independently. Break up the nape silhouette with single wisps.
    seeds = tri[rng.choice(len(tri), 3700, p=area/area.sum())]
    weights = rng.dirichlet(np.ones(3), len(seeds))[:, :, None]
    anchor = (mm[seeds]*weights).sum(1)
    ix = np.repeat(np.arange(len(seeds)), rng.choice([1, 2, 3], len(seeds), p=[.32, .48, .2]))
    root = anchor[ix].copy()
    n = unit((normals[seeds]*weights).sum(1))[ix]
    jitter = rng.normal(0, .86, root.shape)
    root += jitter-n*(jitter*n).sum(1, keepdims=True)
    stray = rng.random(len(root))**7
    h = nape(root)
    length = rng.uniform(9, 22, len(seeds))[ix]*rng.uniform(.78, 1.26, len(ix))
    length = np.minimum(length, np.maximum(4, h+rng.uniform(-7, 6, len(ix))+stray*10))
    direction = (.19*np.sin(.148*root[:, 0]-.065*root[:, 1])
                 +.14*np.sin(.24*root[:, 0]+.05*root[:, 2])
                 +rng.normal(0, .21, len(seeds))[ix]+rng.normal(0, .079, len(ix)))
    lift = (rng.uniform(.39, 1.55, len(ix))+stray*2.15)[:, None]
    tree = cKDTree(mm)
    points, axes = [root-.13*n], [n]
    q = root
    for step in range(3):
        radial = q-[-11, 83, -47]
        radial = unit(radial-n*(radial*n).sum(1, keepdims=True))
        r, _ = whorl(q)
        turn = .19+1.07*bell(r, 0, 32)
        swirl = radial*np.cos(turn[:, None])+np.cross(n, radial)*np.sin(turn[:, None])
        down = np.column_stack([direction-.003*q[:, 0], -np.ones(len(q)), -.12*np.ones(len(q))])
        down = unit(down-n*(down*n).sum(1, keepdims=True))
        flow = down+(swirl-down)*smooth(q[:, 1:2], -14, 62)
        q = q+length[:, None]*unit(flow)/3
        _, idx = tree.query(q)
        n = normals[idx]
        q -= n*((q-mm[idx])*n).sum(1, keepdims=True)
        points.append(q + n*lift*[.74, 1., .68][step])
        axes.append(n)
    width = rng.uniform(.205, .43, (len(q), 1))*(1-.42*stray[:, None])
    return np.stack(points, 1), (width*[.96, .83, .5, .035])[:, :, None], np.stack(axes, 1)


def ribbons(guides, mm, normals, triangles):
    rng = np.random.default_rng(7142)
    p = guides['p'][1::6, ::2]*[1, -1, 1]
    r = guides['r'][1::6, ::2, None]*13.5
    x, y, z = p[:, 0].T
    # Cross-fade the original fine forehead guides into the crown flow.
    keep = np.maximum(smooth(z, -26, -5), smooth(y, 74, 98))
    keep *= .68+.22*bell(x, -6, 18)+.11*np.sin(.135*x+.065*z)
    active = rng.random(len(p))<keep
    q0, r0 = p[active], r[active]
    n0 = unit(q0-[0, 16, -5])
    q1, r1, n1 = posterior(mm, normals, triangles, rng)
    q, width, n = (np.concatenate(pair) for pair in [(q0, q1), (r0, r1), (n0, n1)])
    # Only the upper part can protrude through the two bundled hats.
    top = q[:, 0, 1] >= 43
    for crown in [False, True]:
        seg, radius, axes = q[top==crown], width[top==crown], n[top==crown]
        tangent = unit(np.gradient(seg, axis=1))
        side = unit(np.cross(axes, tangent)+rng.normal(0, .38, (len(seg), 1, 1))*axes)
        verts = np.stack([seg-radius*side, seg+radius*side], axis=2).reshape(-1, 3)
        axis = np.repeat(axes[:, :, None, :], 2, axis=2).reshape(-1, 3)
        a = np.arange(len(verts)).reshape(-1, seg.shape[1], 2)[:, :-1, 0]
        yield verts, axis, a.reshape(-1, 1)+[0, 1, 2, 2, 1, 3]
