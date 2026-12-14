"""A second head-mounted design for testing a broad brim over the ponytails."""
from math import pi, tau
import numpy as np

from geometry import Mesh, material
from outfit import join


def sunhat(rig):
    hat, ribbon, petals, heart = Mesh(), Mesh(), Mesh(), Mesh()

    def ring(mesh, radius, y, a, reverse=False):
        x, d = radius*np.sin(a), 782-radius*np.cos(a)
        mesh.rings(np.stack([x, np.broadcast_to(y, x.shape), d], -1), cap=False, reverse=reverse)

    a = np.arange(144)*tau/144
    t = np.linspace(.02, pi*.5, 31)[:, None]
    brim = 118-28*np.cos(a)
    r = 137*np.sin(t)*(1-.009*np.cos(6*a))
    y = 2+(brim-2)*(1-np.cos(t))
    hat.rings(np.stack([r*np.sin(a), y, 782-r*np.cos(a)], -1), cap=False)
    # Cover the top pole and sweep the hatband around its sloping base.
    ring(hat, np.array([[.01], [2.9]]), np.array([[2], [2.03]]), a)
    t = np.linspace(0, 1, 12)[:, None]
    r = 137+(t*47)*(1+.045*np.cos(14*a))
    y = brim-2+t*(12-8*np.cos(a)) + t*t*(4*np.cos(5*a-.6)-3*np.sin(2*a))
    ring(hat, r, y, a)
    ring(ribbon, 138.8-2.1*(1-t)**2, brim-19+19.5*t, a)
    b = np.linspace(0, tau, 9)[:, None]
    ring(ribbon, r[-1]+1.6*np.sin(b), y[-1]-1.6*np.cos(b), a)
    # A cluster of raised ivory petals with an ochre center on the wearer's right.
    phi = -.65
    normal = np.array([np.sin(phi), 0, -np.cos(phi)])
    tangent = np.array([np.cos(phi), .14, np.sin(phi)])
    down = np.array([0, 1, 0])
    center = np.array([0, 118-28*np.cos(phi)-10, 782])+normal*141
    b, a = np.meshgrid(np.linspace(-1.53, 1.53, 12), np.arange(16)*tau/16, indexing="ij")
    for i in range(8):
        theta = i*tau/8
        axis = np.cos(theta)*tangent+np.sin(theta)*down
        perp = -np.sin(theta)*tangent+np.cos(theta)*down
        g = (center + (10+8.5*np.sin(b))[..., None]*axis
             + (5*np.sin(a)*np.cos(b))[..., None]*perp
             + (3.2*np.cos(a)*np.cos(b))[..., None]*normal)
        petals.rings(g, reverse=True)
    g = (center + (6.6*np.sin(b))[..., None]*tangent
         + (6.6*np.sin(a)*np.cos(b))[..., None]*down
         + (3.1+4.3*np.cos(a)*np.cos(b))[..., None]*normal)
    heart.rings(g, reverse=True)
    join("daisy-hat", [hat.object('Canopy', material('DAISY_Fabric', 'f1ddbd'), rig),
                       ribbon.object('Band', material('DAISY_Ribbon', '768fa0'), rig),
                       petals.object('Flower', material('DAISY_Petals', 'fff9e8'), rig),
                       heart.object('Pollen', material('DAISY_Heart', 'cd8842'), rig)])
