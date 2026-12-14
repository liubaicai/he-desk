"""Blender mesh helpers. Coordinates are front X offset, down Y and side-view X, in pixels."""
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / "assets/resources/character"
OUT = ROOT / "public/assets/models/try-on/turnaround-v2"
WORK = ROOT / "preview/studio"
SCALE = 955


def xyz(p):
    x, y, d = p
    return (x / SCALE, (d - 776) / SCALE, (982 - y) / SCALE)


def pixels(v):
    return v.x * SCALE, 982 - v.z * SCALE, 776 + v.y * SCALE


def smooth(a, b, t):
    u = np.clip((t - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def mix(a, b, t):
    return a + (b - a) * t


def curve(points, t):
    """Nonuniform cubic Hermite samples, with one-sided tangents at endpoints."""
    a = np.array(points, dtype=float)
    ts, p = a[:, 0], a[:, 1:]
    m = np.gradient(p, ts, axis=0)
    i = np.clip(np.searchsorted(ts, t) - 1, 0, len(a) - 2)
    h = ts[i + 1] - ts[i]
    u = np.clip((t - ts[i]) / h, 0, 1)[..., None]
    return (mix(p[i], p[i + 1], u*u*(3 - 2*u))
            + h[..., None] * u * (1-u) * ((1-u)*m[i] - u*m[i+1]))


def srgb(hexcolor):
    return np.array(list(bytes.fromhex(hexcolor))) / 255


def rgb(hexcolor):
    c = srgb(hexcolor)
    return tuple(np.where(c < .04045, c / 12.92, ((c + .055) / 1.055)**2.4))


def material(name, color="ffffff", *, image=None, glow=.2, rough=.8, vertex=False):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb(color), 1.)
    tree = m.node_tree
    if tree is None:
        m.use_nodes = True
        tree = m.node_tree
    p = tree.nodes.get('Principled BSDF')
    p.inputs['Roughness'].default_value = rough
    p.inputs['Specular IOR Level'].default_value = .13
    p.inputs['Emission Strength'].default_value = glow
    for target in ('Base Color', 'Emission Color'):
        p.inputs[target].default_value = m.diffuse_color
    if image or vertex:
        tex = tree.nodes.new('ShaderNodeTexImage' if image else 'ShaderNodeVertexColor')
        tex.location = (-460, 210)
        if image:
            tex.image = image
        else:
            tex.layer_name = "Pigment"
        tree.links.new(tex.outputs[0], p.inputs['Base Color'])
        if glow and image:
            tree.links.new(tex.outputs[0], p.inputs['Emission Color'])
    return m


def texture(name, data):
    # Blender's byte-backed image API exposes normalized sRGB, including the source WebP.
    h, w = data.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=False)
    pixels = np.ones((h, w, 4), np.float32)
    pixels[..., :3] = np.clip(data[::-1], 0., 1.)
    im.pixels.foreach_set(pixels.ravel())
    im.update()
    im.filepath_raw = '//' + name + '.png'
    im.file_format = 'PNG'
    im.pack()
    return im


def reference():
    im = bpy.data.images.load(str(ART / "turnaround.webp"))
    w, h = im.size
    assert (w, h) == (1536, 1024)
    data = np.empty((h, w, 4), dtype=np.float32)
    im.pixels.foreach_get(data.ravel())
    bpy.data.images.remove(im)
    data = data[::-1, :, :3]

    def sample(x, y):
        x, y = np.broadcast_arrays(np.clip(x, 0, w - 1.001), np.clip(y, 0, h - 1.001))
        i, j = x.astype(int), y.astype(int)
        u, v = (x-i)[..., None], (y-j)[..., None]
        return mix(mix(data[j, i], data[j, i+1], u),
                   mix(data[j+1, i], data[j+1, i+1], u), v)
    return sample


def blend_bones(a, b, y, lo, hi):
    t = max(0., min(1., (y-lo)/(hi-lo)))
    t = t*t*(3-2*t)
    return {a: 1-t, b: t}


def head_weight(x, y, d):
    return {'head': 1.}


class Mesh:
    def __init__(self):
        self.vertices, self.faces, self.uv, self.colors = [], [], [], []

    def rings(self, grid, *, uv=None, colors=None, cap=True, reverse=False, wrap=True):
        """Sweep a grid of closed sections. Duplicate only loop UVs at the seam."""
        g = np.asarray(grid)
        rows, n = g.shape[:2]
        count = n if wrap else n-1
        first = len(self.vertices)
        self.vertices.extend(map(xyz, g.reshape(-1, 3)))
        if colors is not None:
            self.colors.extend(np.asarray(colors).reshape(-1, 3))
        if uv is None:
            uv = np.stack(np.meshgrid(np.linspace(0, 1, count+1), np.linspace(1, 0, rows)), -1)
        for j in range(rows-1):
            for i in range(count):
                a = first + j*n + i
                b = first + j*n + (i+1) % n
                self.faces.append((a, a+n, b+n, b))
                self.uv.extend((uv[j, i], uv[j+1, i], uv[j+1, i+1], uv[j, i+1]))
        if cap:
            for row, order in [(0, range(n)), (rows-1, reversed(range(n)))]:
                self.faces.append(tuple(first + row*n + i for i in order))
                self.uv.extend(uv[row, :n] if row == 0 else uv[row, :n][::-1])
        if reverse:
            start = len(self.faces) - (rows-1)*count - (2 if cap else 0)
            k = 4*(rows-1)*count + (2*n if cap else 0)
            for j in range(start, len(self.faces)):
                self.faces[j] = self.faces[j][::-1]
                size = len(self.faces[j])
                a = len(self.uv) - k
                self.uv[a:a+size] = self.uv[a:a+size][::-1]
                k -= size

    def tube(self, path, *, n=10, color=None, flat=1., seed=0, guide=(0, 0, 1)):
        """Transport a frame along a tapered lock or finger. Path columns x, y, d, radius."""
        path = np.asarray(path)
        center, width = path[:, :3], path[:, 3:]
        tangent = np.gradient(center, axis=0)
        tangent /= np.linalg.norm(tangent, axis=1, keepdims=True)
        edge = []
        axis = np.asarray(guide, float)
        for t in tangent:
            axis = axis - t * np.dot(t, axis)
            axis /= np.linalg.norm(axis)
            edge.append(axis)
        # Pixel space x, down, depth has the same handedness as Blender.
        edge = np.asarray(edge)
        cross = np.cross(tangent, edge)
        a = np.arange(n) * tau/n
        phase = np.linspace(0, 1, len(path))[:, None]
        offset = (edge[:, None] * (flat * np.cos(a))[None, :, None]
                  + cross[:, None] * np.sin(a)[None, :, None])
        g = center[:, None] + width[:, None] * offset
        pigment = None
        if color is not None:
            power = (1 + .16*np.sin(5*a + seed) + .09*np.cos(7*a - 2*seed)
                     + .08*np.sin(3*a + 3*phase + seed))
            pigment = power[..., None] * np.array(color).reshape(-1, 1, 3)
        self.rings(g, colors=pigment, reverse=True)

    def object(self, name, mat, rig, weight=head_weight):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.vertices, [], self.faces)
        data.update()
        data.materials.append(mat)
        layer = data.uv_layers.new(name="Design UV")
        layer.data.foreach_set("uv", np.asarray(self.uv, np.float32).ravel())
        if self.colors:
            col = data.color_attributes.new(name="Pigment", type='BYTE_COLOR', domain='POINT')
            cs = np.ones((len(self.colors), 4), np.float32)
            cs[:, :3] = np.clip(self.colors, 0, 1)
            col.data.foreach_set('color', cs.ravel())
            data.color_attributes.active_color = col
            mat.diffuse_color = (*np.median(cs[:, :3], axis=0), 1.)
        data.polygons.foreach_set("use_smooth", np.array([len(f) <= 4 for f in self.faces], bool))
        obj = bpy.data.objects.new(name, data)
        bpy.context.scene.collection.objects.link(obj)
        obj.parent = rig
        obj["avatarPart"] = name
        obj.modifiers.new("GirlRig", 'ARMATURE').object = rig
        if weight is head_weight:
            obj.vertex_groups.new(name="head").add(list(range(len(data.vertices))), 1., 'REPLACE')
        else:
            groups = {}
            for v in data.vertices:
                for key, w in weight(*pixels(v.co)).items():
                    if w < 1e-6:
                        continue
                    if key not in groups:
                        groups[key] = obj.vertex_groups.new(name=key)
                    groups[key].add([v.index], w, 'REPLACE')
        return obj
