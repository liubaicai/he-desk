"""Recreate the deform skeleton at the wardrobe bind matrices; fill the fitting layers."""
from math import tau
import bpy
import numpy as np

from geometry import Mesh, blend_bones, curve, material, rgb, smooth
from outfit import sleeves


def skeleton():
    rig = bpy.data.objects['GirlRig']
    old = rig.data
    arm = bpy.data.armatures.new("Turnaround | 20 joints")
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    binding = {b.name: (b.head.copy(), b.tail.copy(), b.roll) for b in old.edit_bones}
    bpy.ops.object.mode_set(mode='OBJECT')
    rig.data = arm
    bpy.ops.object.mode_set(mode='EDIT')
    bones = arm.edit_bones
    for b in old.bones:
        joint = bones.new(b.name)
        joint.head, joint.tail, joint.roll = binding[b.name]
        joint.use_deform = b.use_deform
        if b.parent:
            joint.parent = bones[b.parent.name]
            joint.use_connect = (joint.head-joint.parent.tail).length < 1e-6
    bpy.ops.object.mode_set(mode="OBJECT")
    assert len(arm.bones) == len(old.bones) == 20
    collections = {}
    for b in arm.bones:
        error = max(abs(k) for row in b.matrix_local-old.bones[b.name].matrix_local for k in row)
        assert error < 1e-6, (b.name, error)
        label, _, side = b.name.partition(".")
        if side:
            name = ("Arm" if label in {"clavicle", "upper_arm", "forearm", "hand"} else "Leg") + "." + side
            b.color.palette = 'THEME04' if side == 'L' else 'THEME02'
        else:
            name = 'Head' if b.name in ('head', 'neck') else 'Spine'
            b.color.palette = 'THEME03'
        if name not in collections:
            collections[name] = arm.collections.new(name)
        collections[name].assign(b)
        rig.pose.bones[b.name].rotation_mode = 'XYZ'
    # The drawn front portrait looks a little to her left. Keep this on the
    # animation, leaving the bind pose square for symmetrical hat and collar fitting.
    for track in rig.animation_data.nla_tracks:
        action = track.strips[0].action
        for bag in action.layers[0].strips[0].channelbags:
            for channel in bag.fcurves:
                if channel.data_path != 'pose.bones["head"].rotation_euler':
                    continue
                for point in channel.keyframe_points:
                    amount = (1. if track.name == 'Idle' else min(1., abs(point.co.x-36)/30))
                    point.co.y += (.003, .11, .051)[channel.array_index] * amount
                channel.update()
    arm.display_type = 'OCTAHEDRAL'
    rig.show_in_front = True
    bpy.context.scene.frame_set(1)
    return rig


def ellipse(mesh, sections, samples=36, sides=48, shade=None):
    # y, center, radius, front, back. Optional skin pigment sampled per ring.
    y = np.linspace(sections[0][0], sections[-1][0], samples)[:, None]
    x0, r, f, b = np.moveaxis(curve(sections, y), -1, 0)
    angle = np.arange(sides)*tau/sides
    x = x0 + r*np.sin(angle)
    d = (b+f)*.5 - (b-f)*.5*np.cos(angle)
    yy = np.broadcast_to(y, x.shape)
    color = shade(x, yy, d, angle) if shade else None
    mesh.rings(np.stack((x, yy, d), -1), colors=color)


def hands(rig, skin):
    hand = Mesh()
    for sign in [-1, 1]:
        # Palm stays inside the cuffs and overlaps the bare forearm on a tee.
        mid = sign
        ellipse(hand, [(552, 187*mid, 16, 756, 795), (564, 193*mid, 21, 751, 799),
                       (578, 200*mid, 23, 746, 802), (594, 205*mid, 25, 744, 806),
                       (605, 208*mid, 21, 745, 804), (612, 209*mid, 15, 749, 801),
                       (617, 210*mid, 5, 754, 794)], 20, 32)
        for j, (thick, z) in enumerate([(8.5, 642), (8.7, 647), (8.4, 644), (7.1, 636)]):
            base = 753+14.4*j
            delta = (j-1.5)*1.1
            p = curve([(0, 210, 594, base, thick), (.24, 218+j, 610, base+delta, thick),
                       (.54, 215+j, z-15, base+delta, thick*.95), (.8, 205+j, z-7, base+delta, thick*.85),
                       (.93, 200+j, z-5, base+delta, thick*.61), (1, 198+j, z-4, base+delta, .6)],
                      np.linspace(0, 1, 16))
            p[:, 0] *= sign
            hand.tube(p, flat=.93, n=12)
        p = curve([(0, 194, 579, 767, 14), (.35, 186, 589, 755, 12.5),
                   (.64, 184, 605, 752, 9.3), (.84, 183, 616, 753, 7.4),
                   (.96, 182, 621, 754, 4), (1, 182, 622, 754, .55)], np.linspace(0, 1, 16))
        p[:, 0] *= sign
        hand.tube(p, n=14)

    def weight(x, y, d):
        side = '.L' if x > 0 else '.R'
        return blend_bones('forearm'+side, 'hand'+side, y, 551, 597)
    hand.object('Body_Hands', skin, rig, weight)


def arms(rig, skin):
    # Both exposed layers follow the sleeve weight function at the elbow.
    upper, lower = Mesh(), Mesh()
    for s in [-1, 1]:
        cap = [(326, 83, 4, 776, 786), (333, 91, 22, 753, 811),
               (354, 111, 30, 748, 816), (375, 124, 29, 748, 815),
               (396, 136, 28, 747, 815), (420, 146, 26, 747, 813),
               (436, 153, 25, 747, 813), (449, 156, 21, 749, 811)]
        arm = [(400, 138, 22, 750, 812), (419, 146, 25.5, 748, 813),
               (436, 153, 25.3, 747, 813), (465, 165, 26, 747, 813),
               (499, 179, 28.5, 744, 812), (530, 186, 27.5, 744, 807),
               (556, 191, 25, 746, 803), (576, 198, 24.8, 746, 804),
               (594, 205, 19.3, 748, 800)]
        for mesh, rows in [(upper, cap), (lower, arm)]:
            ellipse(mesh, [(y, s*c, r, f, b) for y,c,r,f,b in rows], 23, 32)
    upper.object('Base_UpperArms', skin, rig, sleeves)
    lower.object('Base_ForeArms', skin, rig, sleeves)


def socks(rig):
    cuff, foot = Mesh(), Mesh()
    for s in [-1, 1]:
        y = np.linspace(851, 919, 34)[:, None]
        a = np.arange(96)*tau/96
        knots = .5+.5*np.cos(18*a)
        r, f, b = np.moveaxis(curve([(851, 37, 748, 818), (856, 43, 739, 827),
                                     (863, 42, 740, 826), (868, 38, 743, 823),
                                     (882, 36, 745, 820), (892, 35, 743, 819),
                                     (897, 37, 740, 820), (906, 34, 739, 817),
                                     (919, 32, 737, 815)], y), -1, 0)
        ruffle = smooth(871, 857, y)
        rib = .99+.026*knots+.025*ruffle*knots+.012*np.sin((y-851)*.48+2*np.sin(a))
        x = s*66-3 + r*np.sin(a)*rib
        d = .5*(b+f)-.5*(b-f)*np.cos(a)*rib
        yy = y+ruffle*(3-3.5*knots)
        cuff.rings(np.stack([x, yy, d], -1))
        rows = [(905, 32, 744, 814), (918, 33, 723, 819), (934, 36, 711, 821),
                (946, 38, 695, 822), (958, 40, 673, 822), (966, 40, 667, 821),
                (974, 39, 668, 818), (980, 34, 676, 812), (982, 26, 692, 805)]
        ellipse(foot, [(y, s*66-3, r, f, b) for y,r,f,b in rows], 22, 44)

    def ankle(x, y, d):
        side = '.L' if x > 0 else '.R'
        return blend_bones('shin'+side, 'foot'+side, y, 863, 915)

    yarn = material('Ivory | gathered cotton', 'f8e7cf', glow=.19)
    cuff.object('Body_Socks', yarn, rig, ankle)
    foot.object('Base_SockedFeet', yarn, rig, ankle)


def body(rig):
    for name in ['Body_Core', 'Body_OriginalCalves', 'Base_UpperArms', 'Base_ForeArms',
                 'Body_Socks', 'Base_SockedFeet']:
        bpy.data.objects.remove(bpy.data.objects[name], do_unlink=True)
    skin = material('Skin | peach', 'f3b48e', glow=.24)
    arms(rig, skin)
    socks(rig)
    neck = Mesh()
    ellipse(neck, [(239, 0, 37, 724, 804), (269, 0, 48, 723, 818),
                   (290, 0, 46, 725, 813), (308, 0, 50, 720, 818),
                   (321, 0, 55, 719, 818), (336, 0, 57, 716, 822)], 24)
    neck.object('Body_Core', material('Skin | neck', 'e9aa83', glow=.17), rig,
                lambda x,y,d: blend_bones('head', 'neck', y, 260, 314))
    hands(rig, skin)
    leg = Mesh()
    for s in [-1, 1]:
        rows = [(621, 55, 44, 707, 834), (653, 55, 54, 703, 836),
                (690, 55, 53, 704, 832), (729, 56, 48.7, 714, 824),
                (755, 58, 45, 722, 818), (777, 63, 41, 731, 820),
                (803, 66, 44, 737, 827), (825, 66, 44.5, 739, 830),
                (849, 66, 40, 743, 823), (861, 66, 35, 747, 815),
                (879, 66, 32, 749, 811)]
        def flush(x, y, d, angle):
            blush = np.exp(-((y-751)/27)**2)*np.maximum(0, np.cos(angle))
            color = np.array(rgb('edb38c')) * (1-.13*blush[..., None]*[0, 1, 1])
            return color*(1.07+.21*np.cos(angle-.8))[None, :, None]
        ellipse(leg, [(y, s*c-3, r, f, b) for y,c,r,f,b in rows], 39, shade=flush)

    def lower(x, y, d):
        side = '.L' if x > 0 else '.R'
        if y < 699:
            return blend_bones('hips', 'thigh'+side, y, 625, 695)
        return blend_bones('thigh'+side, 'shin'+side, y, 727, 792)
    leg.object('Body_OriginalCalves', material('Skin | knees', vertex=True, glow=0), rig, lower)
