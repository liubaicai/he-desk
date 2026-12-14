"""Modular version of the illustrated outfit. Units use the original drawing."""
from math import pi, tau
import numpy as np
import bpy
from geometry import Mesh, blend_bones, curve, material, mix, srgb, smooth, texture


def torso(x, y, d):
    if y < 490:
        return blend_bones('chest', 'spine', y, 407, 514)
    return blend_bones('spine', 'hips', y, 526, 612)


def sleeves(x, y, d):
    side = '.L' if x > 0 else '.R'
    if y < 391:
        return blend_bones('chest', 'upper_arm'+side, y, 322, 392)
    if y > 529:
        return blend_bones('forearm'+side, 'hand'+side, y, 551, 597)
    return blend_bones('upper_arm'+side, 'forearm'+side, y, 416, 514)


def jacket(u, t):
    # Model the split hem with two distinct edges, including a thicker placket.
    y = 295 + 324*t
    r, front, back = np.moveaxis(curve([
        (295, 47, 727, 817), (303, 73, 715, 830), (321, 115, 700, 846),
        (341, 131, 688, 849), (382, 136, 673, 854), (432, 140, 662, 859),
        (484, 140, 654, 870), (532, 145, 647, 878), (571, 149, 640, 883),
        (599, 147, 637, 881), (619, 145, 639, 879)], y), -1, 0)
    left = np.interp(y, [295, 375, 407, 433, 487, 550, 619], [6, 14, 16, 12, -2, -17, -28])
    right = left + np.interp(y, [295, 402, 426, 490, 551, 619], [0, 0, 4, 39, 73, 97])
    a = mix(np.arcsin(right/r), tau+np.arcsin(left/r), u)
    sn, co = np.sin(a), np.cos(a)
    x = r*sn
    hem = smooth(573, 619, y)
    yy = y - (12*(1-np.maximum(0, co)) + 6*sn**2)*hem
    yy += (2+21*np.maximum(0, co)**2)*smooth(351, 295, y)
    d = .5*(front+back) - .5*(back-front)*co
    trim = smooth(.93, .995, abs(u-.5)*2)
    d -= 4.8*trim + 2.4*np.cos(32*a)*hem
    d -= 3.2*smooth(115, 78, np.abs(x))*smooth(513, 552, y)*smooth(.45, 1, co)
    return x, yy, d, co


def sweater_texture(sample):
    t, u = np.mgrid[0:1:584j, 0:1:1408j]
    x, y, d, co = jacket(u, t)
    fx = 283 + .993*x
    fy = np.clip(y, 342, np.interp(fx, [125, 150, 190, 256, 344, 403, 434],
                                [589, 604, 611, 615, 614, 611, 594]))
    # Avoid baking collar and buttons into the knit directly beneath the modeled pieces.
    fy = np.where(y < 342, 342+.55*(342-y), fy)
    for bx, by in [(301, 364), (319, 438), (342, 525)]:
        hole = np.hypot(fx-bx, fy-by)
        fy = mix(fy, by-19+(fy-by)*.21, smooth(16, 12, hole))
    fore = sample(fx, fy)
    bad = (fore[..., 1] > fore[..., 2]) | (fore[..., 2] > .72)
    fore[bad] = sample(1254+x[bad]*.45, np.clip(fy[bad], 331, 598))
    rear = sample(np.clip(1253-x*.944, 1125, 1383), np.where(y<332, 664-y, np.minimum(y, 601)))
    side = sample(1253+(d-779)*.72, np.where(y<332, 664-y, np.minimum(y, 599)))
    return texture('Turnaround.Knit', mix(mix(side, fore, smooth(.16, .59, co)[..., None]),
                                         rear, smooth(.17, .64, -co)[..., None]))


def sleeve(u, t, s):
    # A rounded sleeve cap, relaxed wrist, and a slanted fitted cuff.
    y = 318+255*t
    c, r, f, b = np.moveaxis(curve([
        (318, 97, 6, 779, 797), (325, 101, 22, 763, 812),
        (344, 112, 29, 744, 831), (380, 129, 35, 734, 834),
        (417, 144, 38, 728, 835), (465, 164, 39, 727, 836),
        (488, 175, 41, 725, 838), (513, 183, 41, 727, 835),
        (527, 184, 39, 733, 827), (532, 185, 34, 738, 821),
        (538, 186, 33, 738, 821), (556, 193, 33, 740, 815),
        (569, 196, 33, 742, 813), (573, 197, 31, 744, 811)], y), -1, 0)
    a = pi + tau*u
    co, sn = np.cos(a), np.sin(a)
    rib = 1+.017*np.cos(a*30)*smooth(531, 536, y)
    x = s*c + r*sn*rib
    d = (f+b)*.5 - (b-f)*.5*co*rib
    y = y - s*sn*smooth(457, 570, y)*12
    return x, y, d, co


def sleeve_texture(sample):
    t, u = np.mgrid[0:1:436j, 0:1:480j]
    panels = []
    for s in [-1, 1]:
        x,y,d,co = sleeve(u, t, s)
        fx = 283+x-s*6
        fy = np.where(y<333, 666-y, y-2)
        fore = sample(fx, fy)
        rear = sample(1253-x+s*6, fy-1)
        side = sample(np.clip(d, np.interp(y, [318, 380, 490, 545, 580], [760, 746, 737, 745, 748]),
                             np.interp(y, [318, 380, 490, 545, 580], [819, 834, 831, 806, 796])),
                      np.clip(345+(y-318)*.83+.16*np.maximum(0, y-427), 345, 560))
        # Outside the original sleeve border only the corresponding knit panel is valid.
        for p in [fore, rear, side]:
            r,g,b = np.moveaxis(p, -1, 0)
            bad = (r>b) | (g>b) | (b>.74)
            p[bad] = sample(1253+(d[bad]-780)*.9, np.clip(fy[bad], 339, 582))
        panel = mix(mix(side, fore, smooth(.26, .74, co)[..., None]), rear, smooth(.26, .74, -co)[..., None])
        panels.append(panel)
    return texture("Turnaround.Sleeves", np.concatenate(panels, 1))


def flowers(sample):
    # Complete the hidden lining with unoccluded swatches of the same dress.
    sy, sx = np.mgrid[639:695:112j, 168:391:448j]
    return texture('Turnaround.Cotton', sample(sx, sy))


def jacket_extras(rig, sample):
    trim = []
    # Ivory undershirt ends inside the waistband, independent of the selected bottom.
    t, u = np.mgrid[0:1:36j, 0:1:73j]
    a, y = (u-.5)*tau, 310+275*t
    r, f, b = np.moveaxis(curve([(310, 58, 717, 822), (347, 98, 697, 836),
                                 (410, 112, 678, 844), (486, 114, 669, 851),
                                 (552, 119, 661, 863), (585, 120, 659, 865)], y), -1, 0)
    mesh = Mesh()
    g = np.stack([r*np.sin(a), y, (b+f)*.5-(b-f)*.5*np.cos(a)], -1)
    mesh.rings(g[:, :-1], uv=np.stack((u*3, 1-np.abs(((t*5)%2)-1)), -1))
    trim.append(mesh.object('Lining', material('Cotton | lining', image=flowers(sample)), rig, torso))

    # Three raised four-hole milk buttons, each edged with a tiny turned lip.
    mesh = Mesh()
    for cx, cy in [(18, 364), (36, 438), (59, 525)]:
        p = np.linspace(0, .15, 240)
        xx, _, dep, _ = jacket(p, np.full_like(p, (cy-295)/324))
        depth = dep[np.argmin(abs(xx-cx))]
        theta = np.arange(40)*tau/40
        radius = np.array([10, 12, 13.5, 13.8, 12.8, 11.8, 10, 6, 2])[:, None]
        prof = np.array([2, 0, -1.4, -4.8, -6.4, -6.8, -5.8, -5.45, -5.4])[:, None]
        x, y = radius*np.cos(theta), radius*np.sin(theta)
        d = depth + prof + x*(cx/184)
        uv = np.stack([.5+x/30, .5-y/30], -1)
        mesh.rings(np.stack([cx+x, cy+y, d], -1), uv=np.concatenate([uv, uv[:, :1]], 1))
    by,bx = np.mgrid[-15:15:96j, -15:15:96j]
    base = np.full_like(bx, 1.) - .12*np.exp(-((np.hypot(bx, by)-10.7)/.85)**2)
    for i in [-1, 1]:
        for j in [-1, 1]:
            base *= .07+.93*smooth(1.0, 1.62, np.hypot(bx-i*2.9, by-j*2.9))
    btn = texture('Turnaround.Button', base[..., None] * srgb('ffe1be'))
    trim.append(mesh.object("Buttons", material("Milk buttons", image=btn, rough=.49), rig, torso))
    # A scalloped embroidered Peter Pan collar. The scallops are modeled in silhouette.
    t, u = np.mgrid[0:1:12j, 0:1:257j]
    a = u*tau
    co, sn = np.cos(a), np.sin(a)
    scallop = (.5-.5*np.cos(22*a))**.55
    dip = smooth(.82, .998, co)
    radius = 44+t*(47+6*scallop-4*dip)
    x = sn*radius
    y = 285+30*np.maximum(0, co)**2 + t*(14+7*co*co+6*scallop+11*np.maximum(0, -co))
    y -= 10*np.exp(-((np.minimum(a, tau-a))/.135)**2)*t
    d = 769 - (46+t*(39+2*scallop-2*(1-co)))*co
    mesh = Mesh()
    lace_ring = np.stack([x, y, d], -1)
    edge = lace_ring[-1].copy()
    edge[:, 0] *= .90
    edge[:, 1] += 3.4
    edge[:, 2] += 12*co[-1]
    mesh.rings(np.vstack((lace_ring, [edge]))[:, :-1],
               uv=np.stack((np.vstack([u*22, u[-1]*22]), np.vstack([1-t, .04*t[-1]])), -1), cap=False)
    cy, cx = np.mgrid[0:1:120j, 0:1:144j]
    lace = np.ones_like(cx)*.99
    for k in range(6):
        lace -= .58*np.exp(-((cx-(k+.5)/6)/.033)**2-((cy-.83)/.035)**2)
    lace -= .11*np.cos(31*cx*2*pi)**6*np.exp(-((cy-.94)/.024)**2)
    color = lace[..., None]*srgb('ffe8cd')
    for k in range(5):
        phi = k*tau/5
        petal = ((cx-.5-.133*np.sin(phi))/.045)**2+((cy-.48-.143*np.cos(phi))/.062)**2
        color = mix(color, srgb('8094a0'), smooth(1.65, .35, petal)[..., None])
    fabric = texture('Turnaround.Lace', color)
    trim.append(mesh.object("Lace", material("Broderie anglaise", image=fabric), rig, torso))
    return trim


def join(name, parts):
    bpy.ops.object.select_all(action='DESELECT')
    for ob in parts:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    ob = bpy.context.object
    ob.name = ob.data.name = 'Garment_'+name
    ob['wardrobePart'] = name
    if 'avatarPart' in ob:
        del ob['avatarPart']


def skirt(rig, sample):
    def surface(t, u):
        a = (u-.5)*tau
        co, sn = np.cos(a), np.sin(a)
        y = 553+174*t
        r, f, b = np.moveaxis(curve([(553, 118, 659, 864), (559, 121, 655, 866),
                                     (577, 126, 652, 871), (608, 133, 649, 873),
                                     (643, 148, 641, 886), (688, 166, 627, 898),
                                     (727, 182, 619, 907)], y), -1, 0)
        waves = np.cos(15*a+.38)+.51*np.cos(8*a+.72)+.28*np.cos(29*a)
        q = 1 + (.002+.039*smooth(566, 704, y))*waves
        y -= (29*sn**4+2.1*waves)*smooth(586, 727, y)
        return r*sn*q, y, .5*(f+b)-.5*(b-f)*co*q, co

    t, u = np.mgrid[0:1:300j, 0:1:1440j]
    x, y, d, co = surface(t, u)
    sy = np.maximum(y-2, 623 + (623-y)*.83)
    sy = np.minimum(sy, 715-25*(x/178)**4)
    sx = np.clip(x, -1.05*sy+521, 1.05*sy-521)
    fore = sample(283+sx*.97, sy)
    rear = sample(1253-sx*.97, sy)
    # Keep sprigs continuous where the hand occludes the side of the dress.
    sd = 765 + (d-765)*.90
    sy_side = np.where(sy < 655, 1310-sy, sy-1)
    sy_side = np.minimum(sy_side, 715-26*((sd-766)/131)**4)
    side = sample(np.clip(sd, 646, 879), sy_side)
    color = mix(mix(side, fore, smooth(.35, .68, co)[..., None]), rear, smooth(.35, .68, -co)[..., None])
    invalid = color[..., 0] < color[..., 1] - .08
    color[invalid] = sample(285+x[invalid]*.6, 663+(y[invalid]-665)*.27)
    cloth = texture('Turnaround.Floral', color)
    mesh = Mesh()
    t, u = np.mgrid[0:1:42j, 0:1:161j]
    g = np.stack(surface(t, u)[:3], -1)
    mesh.rings(g[:, :-1], cap=False)
    obj = mesh.object("Floral", material("FLORAL_Fabric", image=cloth, glow=.14), rig, torso)
    join('floral-skirt', [obj])


def clothes(rig, sample):
    mesh = Mesh()
    t, u = np.mgrid[0:1:78j, 0:1:153j]
    g = np.stack(jacket(u, t)[:3], -1)
    mesh.rings(g, wrap=False, cap=False)
    coat = mesh.object('Knit', material('CARDIGAN_Fabric', image=sweater_texture(sample)), rig, torso)
    arms = Mesh()
    t, u = np.mgrid[0:1:49j, 0:1:65j]
    for i,s in enumerate([-1, 1]):
        g = np.stack(sleeve(u, t, s)[:3], -1)
        arms.rings(g[:, :-1], uv=np.stack(((u+i)*.5, 1-t), -1))
    sleeve_obj = arms.object("Cable sleeves", material("CARDIGAN_Sleeves", image=sleeve_texture(sample)),
                             rig, sleeves)
    join('cardigan', [coat, sleeve_obj] + jacket_extras(rig, sample))
    skirt(rig, sample)
