"""Three-view head loft, facial relief and a single view-independent UV bake."""
from math import pi, tau
import numpy as np

from geometry import Mesh, curve, material, mix, srgb, smooth, texture

# Down-y, half width (excluding ears), depth of the face plane, occipital depth.
# The profile silhouette at the tip of the nose, lips and chin includes the relief below.
SECTIONS = [
    (27, 2, 780, 785), (30, 26, 749, 816), (37, 51, 726, 836),
    (47, 69, 708, 856), (62, 86, 687, 876), (79, 99, 673, 890),
    (102, 111, 663, 903), (126, 120, 661, 912), (145, 122, 664, 915),
    (160, 119, 668, 915), (173, 115, 668, 913), (187, 109, 666, 908),
    (199, 103, 663, 903), (213, 98, 660, 893), (227, 93, 661, 881),
    (239, 85, 665, 865), (250, 75, 666, 846), (260, 64, 669, 827),
    (270, 50, 671, 806), (277, 38, 675, 785), (282, 27, 683, 766),
    (286, 14, 701, 742), (287.4, 2, 718, 725)
]


def gaussian(x, y, cx, cy, w, h):
    return np.exp(-((x-cx)/w)**2 - ((y-cy)/h)**2)


def face(u, y):
    phase = (2*u-1)*pi
    a = phase - .47*np.sin(phase)  # More loops across the mouth, nose and eyes.
    sn, co = np.sin(a), np.cos(a)
    width, front, back = np.moveaxis(curve(SECTIONS, y), -1, 0)
    q = np.maximum(0., co)
    x = sn*width
    # Hollow the temporal region under the separate ear. Keep volume at the cheeks.
    x *= (1-.105*gaussian(co, y, .01, 208, .27, 30))
    # A shallow front arc merges into the deeper cranium at the temples.
    depth = (back-front)*.5
    d = front + depth*(1-co-.48*(q - q**2.13)*smooth(45, 139, y)*(1-.48*smooth(239, 289, y)))
    # Part and lobes of the swept hair.
    part = smooth(110, 61, y) + smooth(.4, -.6, co)*smooth(265, 84, y)
    y = y + 1.9*gaussian(x, y, 16, 31, 12, 28)
    d -= 3.3*part*np.exp(-((x-8)/7)**2)*smooth(0., -.5, co)
    d -= 4*gaussian(x, y, -55, 104, 32, 45)*q
    ex = np.abs(x)
    eye = ex-36
    g = lambda xx, yy, w, h: gaussian(ex, y, xx, yy, w, h)
    # Brow, recessed orbit, cornea, and a slightly raised lower eyelid.
    eye_line = 168 - .05*eye
    relief = (3*g(36, 145, 25, 9) - 9.7*g(37, 166, 25, 14) - 3.6*g(52, 166, 10, 10)
              + 5.0*g(36, eye_line, 12, 7) + 2.1*g(39, 176, 19, 4.2)
              + 2.0*g(36, eye_line-7+.016*eye**2, 16, 2.5))
    # Nasal bridge, rounded tip, alae, nostrils, philtrum.
    relief += (4.6*g(0, 174, 9, 20) + 15.6*g(0, 192, 13.8, 11.1)
               + 6*g(12, 199, 6.8, 5.2) - 3.2*g(8.6, 201.8, 4.2, 1.9)
               + 2.7*g(0, 201, 3.7, 5.2) - 1.4*g(0, 210, 3.1, 5.3))
    # Full cheeks and a curved oral recess between the lips.
    rim = 218 + .007*ex**2
    lower = 246 - .021*ex**2
    opening = smooth(rim+1, rim+8, y)*smooth(lower-1, lower-6, y)*smooth(31, 23, ex)
    relief += (6.45*g(56, 210, 27, 24) - 2.7*g(32, 226, 5, 5)
               + 4.2*g(0, 219, 38, 26) + 4.4*g(0, rim, 25, 5)
               + 4.9*g(0, lower, 23, 4.6) - 7.1*opening
               + 7.1*g(0, 266, 24, 14.8) - 1.8*g(0, 254, 18, 4.7))
    d -= relief*q
    # A pair of jaw planes rising toward the ear.
    y += (1-co)*(-3.0)*smooth(205, 248, y)*smooth(287, 254, y)
    return x, y, d, co


def bake(sample):
    h, w = 546, 1392
    yy, u = np.mgrid[27:287.4:complex(h), 0:1:complex(w)]
    x, y, d, q = face(u, yy)
    # Register the tilted front view with the neutral cranium. Do not imprint the bow.
    shift = np.interp(y, [25, 60, 95, 123, 166, 198, 227, 268, 287],
                      [-10, -10, -8, 0, 8, 12, 12, 8, 6])
    fx = 283 + shift + x*np.interp(y, [30, 100, 160, 190, 235, 286], [.87, .97, 1., .96, .93, .87])
    fy = np.clip(y-.068*x*smooth(97, 145, y)*smooth(267, 227, y), 42, 284)
    fx = np.maximum(fx, np.interp(fy, [30, 47, 73, 105, 150, 179, 203, 232, 255, 285],
                                  [260, 211, 184, 167, 156, 172, 202, 211, 222, 254]))
    fx = np.minimum(fx, np.interp(fy, [30, 48, 75, 105, 151, 180, 202, 239, 265, 285],
                                  [274, 333, 359, 378, 389, 373, 370, 362, 339, 316]))
    front = sample(fx, fy)
    bow = smooth(244, 231, fx)*smooth(141, 127, fy)*smooth(350, 327, fx+fy)*smooth(43, 56, fy)
    # The local grain runs diagonally from the part toward the temple.
    hx = 774 - .65*(fx-197) - .5*(fy-93)
    hy = 100 + .81*(fy-93) - .16*(fx-197)
    hair = sample(hx, hy)*1.04
    front = mix(front, hair, bow[..., None])
    # Sample the profile starting beyond the far corner of the eye. In particular
    # there is only one set of painted facial features on the entire surface.
    sy = np.clip(y, 43, 281)
    sd = np.maximum(d, np.interp(y, [28, 38, 60, 87, 120, 150, 165, 176, 204, 255, 281],
                                 [788, 749, 702, 683, 674, 685, 700, 700, 669, 683, 712]))
    sd = np.minimum(sd, np.interp(y, [28, 38, 60, 87, 120, 153, 180, 208, 242, 281],
                                 [790, 830, 869, 888, 905, 907, 902, 880, 832, 802]))
    # The side photo has its own ear and hair tie. Their 3D counterparts are independent.
    ear = smooth(170, 189, sy)*smooth(247, 225, sy)
    sd = mix(sd, sd - smooth(746, 779, sd)*26 + smooth(779, 789, sd)*51 - smooth(792, 820, sd)*25, ear)
    sd += (np.maximum(732-sd, 0)*.66 - 4)*smooth(98, 142, sy)*smooth(216, 191, sy)
    sd -= 38*smooth(823, 847, sd)*smooth(910, 870, sd)*smooth(166, 187, sy)*smooth(231, 215, sy)
    # A monotone side mapping keeps swept locks from folding over at the temple.
    sd += 7.5*gaussian(sd, sy, 723, 149, 28, 23)
    side = sample(sd, sy)
    back_y = np.clip(y, 44, 278)
    rx = 1256 - x*.946
    half = np.interp(back_y, [31.5, 40, 55, 75, 105, 141, 173, 194, 229, 245, 260, 276],
                     [2, 52, 72, 92, 104, 115, 108, 88, 83, 77, 59, 41])
    rx = np.clip(rx, 1256-half, 1256+half)
    back = mix(sample(rx, back_y), sample(2512-rx, back_y),
               (smooth(1285, 1322, rx)*smooth(136, 113, back_y))[..., None])
    # Preserve distinct strands along the two hair boundaries and the face edge.
    skin = smooth(140, 167, y)*smooth(285, 260, y)
    wf = smooth(.34+.04*skin, .63+.08*skin, q)
    wf *= 1 - smooth(65, 102, abs(x))*smooth(123, 156, y)*smooth(238, 202, y)*.83
    wb = smooth(.41, .75, -q)
    color = mix(mix(side, front, wf[..., None]), back, wb[..., None])
    # A fixed UV per vertex. No camera, pose or runtime shader input.
    crown = sample(768+x*.65, 44+(d-785)*.16+yy*.19)
    color = mix(color, crown, smooth(51, 36, yy)[..., None])
    return texture('Turnaround.Head', color)


def expressions(obj, grid, old):
    x, y, d = np.moveaxis(grid.reshape(-1, 3), -1, 0)
    key = obj.shape_key_add(name='Basis', from_mix=False)
    basis = np.empty((x.size, 3), np.float32)
    key.data.foreach_get('co', basis.ravel())
    on_face = smooth(745, 710, d)*smooth(115, 140, y)*smooth(277, 258, y)
    for name in ['Blink_R', 'Blink_L', 'SoftSmile', 'CheekLift']:
        ex = np.abs(x)
        if name.startswith("Blink"):
            px = (-x if name.endswith("R") else x)-36
            py = y - (170-.06*px+.003*px*px)
            eye = smooth(26, 12, abs(px))*smooth(21, 7, abs(py))
            dx, dy, dd = 0, -.95*py*eye, -.65*eye
        elif name == 'SoftSmile':
            k = smooth(41, 20, ex)*smooth(28, 10, abs(y-232))
            dx, dy, dd = -.055*x*k, -.65*(y-228)*k, -3*k
        else:
            cheek = gaussian(ex, y, 52, 211, 28, 23)
            dx, dy, dd = .026*x*cheek, -4*cheek-2.3*gaussian(ex, y, 31, 224, 12, 8), -2*cheek
        delta = np.stack(np.broadcast_arrays(dx, dd, -dy), -1)*on_face[:, None]/955
        k = obj.shape_key_add(name=name, from_mix=False)
        k.data.foreach_set("co", (basis+delta).astype(np.float32).ravel())
    data = obj.data.shape_keys.animation_data_create()
    for source in old.animation_data.nla_tracks:
        t = data.nla_tracks.new()
        t.name = source.name
        t.strips.new(t.name, 1, source.strips[0].action)
        t.mute = t.name != "Idle"


def make_ears(rig, sample):
    # Sculpt the outer helix and the bowl around the ear canal in profile space.
    mesh = Mesh()
    for sign in [-1, 1]:
        t, a = np.meshgrid(np.linspace(-1.54, 1.54, 32), np.arange(48)*tau/48, indexing='ij')
        v, u = np.sin(t), np.cos(t)*np.sin(a)
        y = 210+31*v
        d = 782 + 23.5*u - v*5.2
        bulge = np.cos(a)*np.cos(t)
        r = np.sqrt((u+.02)**2 + v**2)
        x = 96 - 6*v + 10*u + 12.8*bulge
        x += (4*np.exp(-((r-.79)/.155)**2) - 5*gaussian(u, v, -.15, -.02, .38, .4)
              + 2.4*gaussian(u, v, .23, -.2, .23, .43))*smooth(0, .45, bulge)
        g = np.stack((sign*x, y, d), -1)
        uv = np.stack(((d+3*(1-bulge)-748)/66, 1-(y-174)/72), -1)
        mesh.rings(g, reverse=sign < 0, uv=np.concatenate([uv, uv[:, :1]], 1))
    sy, sd = np.mgrid[174:246:145j, 748:814:133j]
    dx = np.clip(sd, np.interp(sy, [174, 186, 200, 215, 235, 246], [784, 779, 772, 766, 761, 766]),
                 np.interp(sy, [174, 186, 200, 215, 235, 246], [791, 799, 804, 801, 788, 772]))
    pigment = sample(dx, np.clip(sy, 182, 238))
    fade = smooth(777-.31*(sy-198), 764-.31*(sy-198), sd) + smooth(0, 7, sd-dx)
    fade = np.minimum(1., fade + smooth(0, 5, dx-sd))
    ear = texture('Turnaround.Ear', mix(pigment, srgb('e29b75'), fade[..., None]))
    mesh.object("Head_Ears", material("Ears", image=ear, glow=.27), rig)


def make_head(rig, sample):
    import bpy
    old = bpy.data.objects['Body_Face']
    old.name = "Retired face"
    mesh = Mesh()
    h, w = 132, 176
    ys = np.r_[np.linspace(27, 139, 39, endpoint=False),
               np.linspace(139, 255, 76, endpoint=False), np.linspace(255, 287.4, h-115)]
    yy, u = np.meshgrid(ys, np.arange(w+1)/w, indexing='ij')
    grid = np.stack(face(u[:, :-1], yy[:, :-1])[:3], -1)
    coords = np.stack((u, 1-(yy-27)/260.4), -1)
    mesh.rings(grid, uv=coords)
    face_mat = material("Portrait | chestnut and peach", image=bake(sample), glow=.26, rough=.83)
    ob = mesh.object('Body_Face', face_mat, rig)
    expressions(ob, grid, old.data.shape_keys)
    bpy.data.objects.remove(old, do_unlink=True)
    make_ears(rig, sample)
    return ob
