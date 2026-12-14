"""Separate combed locks, elastics and removable grosgrain bow."""
from math import pi, tau
import numpy as np

from geometry import Mesh, curve, material, rgb, smooth


def pigtails(rig):
    hair, ties = Mesh(), Mesh()
    rng = np.random.default_rng(3235)
    # A tapered outward curl. Both ends turn away from the cheeks.
    path = [(0, 76, 197, 839, 8), (.11, 96, 201, 856, 9),
            (.26, 121, 209, 868, 15), (.44, 140, 232, 870, 19.5),
            (.59, 139, 252, 865, 17), (.73, 127, 265, 854, 13),
            (.88, 108, 261, 842, 6.6), (1, 99, 245, 839, .45)]
    for s in [-1, 1]:
        for i in range(31):
            core = i < 1
            thick = i < 9
            fine = i >= 18
            t = np.linspace(0, 1 if core else rng.uniform(.81, 1.07), 32 if thick else 23)
            x, y, d, r = curve(path, np.minimum(t, 1)).T
            if not core:
                angle = (i-1)*2.39996 + (t-.5)*rng.uniform(.9, 2.4)
                opening = rng.uniform(1.03, 1.37) if fine else (.72 if thick else 1.04)
                dist = opening*r
                dx = np.gradient(x)
                dy = np.gradient(y)
                angle2 = np.unwrap(np.arctan2(dy, dx)) - pi*.5
                radial = dist*np.sin(angle)
                x += radial*np.cos(angle2)
                y += radial*np.sin(angle2)
                d += dist*np.cos(angle)*1.30
                fade = smooth(.45, 1, t)
                x += fade*rng.uniform(-10, 12)
                y += fade*rng.uniform(-16, 13)
                d += fade*rng.uniform(-12, 11)
                r = r*(.47 if thick else (.051 if fine else .19))
                if fine:
                    r *= rng.uniform(.44, .93)
                r *= 1-smooth(.76*t[-1], t[-1], t)*.99
            r = np.maximum(r, .042)
            x *= s
            y -= s*2*t
            p = np.stack([x, y, d, r], -1)
            base = np.array(rgb(rng.choice(['53311f', '613d29', '482918', '583522', '744933'])))
            light = (.82+1.05*np.exp(-((t-.37)/.11)**2)+.94*np.exp(-((t-.77)/.10)**2))
            hair.tube(p, n=14 if thick else 6, color=base*light[:, None], flat=1.18, seed=i*1.2)
        # Upward flick and individual strands above the tie.
        for j in range(7):
            pts = [(0, 92, 201, 850, 1.7), (.43, 127, 204-j*.7, 854+j, 5 if j == 0 else .65),
                   (.72, 150-j*1.9, 195+j*1.9, 866+2*j, 2.4 if j == 0 else .48),
                   (1, 148+j*1.8, 180+j*4, 863+j*3, .06)]
            p = curve(pts, np.linspace(0, 1, 15))
            p[:, 0] *= s
            hair.tube(p, n=7, color=rgb("86573a"), seed=j)
        for j in range(3):
            t = np.linspace(.083+j*.011, .097+j*.011, 5)
            c = curve(path, t)
            c[:, 0] *= s
            c[:, 3] = 11.9 + np.array([-.2, 1, 1.3, 1, -.2])
            ties.tube(c, n=24, flat=1.19)
    hair.object("Head_Curls", material("Chestnut | locks", vertex=True, glow=0, rough=.58), rig)
    ties.object("Head_Ties", material("Wheat | elastic", 'd9ac7a', rough=.69), rig)


def clip(rig):
    clip = Mesh()
    cream = np.array(rgb('ffe6c7'))

    def section(u, v, depth):
        x = -82 + .78*u + .62*v
        y = 91 - .62*u + .78*v
        d = 696 - .90*(x+82) - .45*(y-91) + .007*u*u + depth
        return np.stack((x, y, d), -1)

    for s in [-1, 1]:
        t, a = np.meshgrid(np.linspace(0, 1, 37), np.arange(54)*tau/54, indexing='ij')
        u = s*(3+38*t)
        rad = np.interp(t, [0, .10, .36, .63, .79, .88, .95, .99, 1],
                        [4, 8, 14, 16, 15.4, 13.7, 9, 4, .3])
        v = rad*np.sin(a) - s*t*1.4
        pleat = np.sin(9*a+.45*t)*1.45*((1-t)**1.8)
        depth = -(rad*.5+pleat)*np.cos(a)-5.2*np.sin(t*pi)
        power = .95+.06*np.cos(66*pi*t)+.06*np.cos(16*a)-.2*(1-t)**3
        # Long axis, crosswise span and thickness are all editable.
        clip.rings(section(u, v, depth), colors=power[..., None]*cream, reverse=s > 0)
    u, a = np.meshgrid(np.linspace(-7.6, 7.6, 21), np.arange(32)*tau/32, indexing='ij')
    r = 9.4 + .44*np.cos(u*2.44) - 2*(u/8)**6
    g = section(u, r*np.sin(a), -3.5-1.14*r*np.cos(a))
    clip.rings(g, reverse=True, colors=(.94+.09*np.cos(u*2.44))[..., None]*cream)
    clip.object("Head_Bow", material("Grosgrain | ivory", vertex=True, glow=0), rig)
