"""Bake relaxed standing and waving onto the shared Atelier skeleton (Y up)."""
import numpy as np
from scipy.spatial.transform import Rotation as R


def unit(v):
    return v/np.linalg.norm(v)


def frame(direction, outside):
    """An orthonormal frame, with the second axis along the limb."""
    axis = unit(direction)
    cross = unit(np.cross(axis, outside))
    return R.from_matrix(np.stack([cross, axis, np.cross(cross, axis)], axis=1))


def rot(x, y, z):
    return R.from_euler('xyz', [x, y, z], degrees=True)


def ease(t):
    u = np.clip(t, 0., 1.)
    return u*u*(3-2*u)


def blend(a, b, t):
    return a*R.from_rotvec((a.inv()*b).as_rotvec()*t)


def elbow(a, b, c, upper, lower):
    hinge = np.cross(lower, upper)
    arm = frame(upper, hinge)*frame(b-a, [1, 0, 0]).inv()
    fore = frame(lower, hinge)*frame(c-b, [1, 0, 0]).inv()
    return arm, arm.inv()*fore


def leg(hip, ankle, pole, upper, lower):
    # Solve both segments at their measured lengths. Keep the knee on the
    # same side of the hip-to-ankle ray as weight moves between the feet.
    ray = ankle-hip
    length = np.linalg.norm(ray)
    along = (upper**2-lower**2+length**2)/(2*length)
    if along >= upper:
        raise ValueError('Foot beyond leg reach')
    perpendicular = unit(pole-ray*(np.dot(ray, pole)/length**2))
    return hip + along*unit(ray) + np.sqrt(upper**2-along**2)*perpendicular


def pose(bind, t, wave):
    # The breath cycle, glance, change in support and arm follow-through
    # deliberately reach their peaks at different times.
    duration = 4. if wave else 6.
    phase = 2*np.pi*t/duration
    shift = .52*np.sin(phase)+.59*(np.cos(phase)-1)
    breath = np.sin(2*phase)-.24*np.sin(phase)
    lift = ease((t-.12)/1.04)*ease((3.94-t)/1.13) if wave else 0.
    sweep = np.sin((t-1.06)*np.pi*2.27)*lift
    lean = np.sin(phase)*.65+.35*np.sin(2*phase)
    hip_delta = np.array([12.8+10.8*shift-5*lift, -7.6+1.1*breath-1.35*lift, -4+3*lean])
    hips = rot(.35, -3.6-1.2*shift, 1.38+1.35*shift)
    spine = hips*rot(1.6+.25*breath, 2.6+1.8*shift, -2.5-1.65*shift)
    chest = spine*rot(1.2+.72*breath, 3.4+1.6*lean-3.5*lift, .05+.95*lean+2.3*lift)
    neck = chest*rot(-2.1, -.9, .4+lean)
    bones = {'hips': hips, 'spine': spine, 'chest': chest, 'neck': neck,
             'head': rot(.3+1.35*breath-.65*lift, -1.6+4.2*lean+7.5*lift,
                         1.45+1.5*shift+.7*lean-4.8*lift)}
    for s, side in [(1, '.L'), (-1, '.R')]:
        thigh, shin, foot = [bind[k+side] for k in ('thigh', 'shin', 'foot')]
        hip = bind['hips']+hip_delta+hips.apply(thigh-bind['hips'])
        ankle = np.array([75 if s>0 else -82, foot[1], -27 if s>0 else 23])
        knee = leg(hip, ankle, np.array([.25*s, 0, 1.]),
                   np.linalg.norm(shin-thigh), np.linalg.norm(foot-shin))
        forward = [.17*s, 0, 1.]
        bones['thigh'+side] = frame(knee-hip, forward)*frame(shin-thigh, [0, 0, 1]).inv()
        bones['shin'+side] = frame(ankle-knee, forward)*frame(foot-shin, [0, 0, 1]).inv()
        bones['foot'+side] = rot(0, 10 if s>0 else -14, 0)

        # The resting arms differ in elevation and forearm supination.
        # Carry the elbow's flexion plane through the wave so the upper
        # arm rolls at the shoulder instead of twisting at the wrist.
        active = lift if s>0 else 0.
        arc = sweep if s>0 else 0.
        swing = np.sin(phase+s*.84)-np.sin(s*.84)
        lag = np.sin(phase+s*.84-.33)-np.sin(s*.84-.33)
        reach = -shift if s<0 else .22*swing
        collar = rot(0, -s*(3.5+1.6*reach+2*active),
                     -s*(2.1+1.1*s-.75*breath-5.4*active))
        bones['collar'+side] = chest*collar
        a, b, c = [bind[k+side] for k in ('upper_arm', 'forearm', 'hand')]
        upper = unit(np.array([s*(49+s+2.4*swing), -124, 27-s+10*reach]))
        lower = unit(np.array([s*(-6+17*s-10*reach), -68-5*s+36*reach, 96+8*lag]))
        shoulder, flexion = elbow(a, b, c, upper, lower)

        # Relax the palm towards the belly. Follow the lifting forearm
        # with a small delay, then turn the palm out and open the fingers.
        down = unit(np.array([s*(-.42+.125*s-.12*reach), -.79-.12*s+.18*reach, .565-.045*s+.078*lag]))
        normal = [s, .05, .69-.14*s]
        twist = np.deg2rad(28+4*s)
        back = frame([0, -1, 0], [s*np.cos(twist), 0, np.sin(twist)]).inv()
        wrist = (shoulder*flexion).inv()*frame(down, normal)*back
        if active:
            # Interpolate local joint rotations, not opposite palm vectors.
            # The wrist follows the elbow through the arc without flipping.
            raised, bent = elbow(a, b, c, [.94, -.23+.04*arc, .31], [.15+.23*arc, .949, .31])
            flick = np.sin((t-1.155)*np.pi*2.27)
            open_hand = frame([.07+.46*flick, .99, .085], [.34, .12, -1.])*back
            wrist = blend(wrist, (raised*bent).inv()*open_hand, active)
            shoulder = blend(shoulder, raised, active)
            flexion = blend(flexion, bent, active)
        bones['upper_arm'+side] = chest*shoulder
        bones['forearm'+side] = chest*shoulder*flexion
        bones['hand'+side] = bones['forearm'+side]*wrist
        for i, digit in enumerate(('index', 'middle', 'ring', 'little', 'thumb')):
            delay = .12*i
            rest = np.sin(phase*2+s*.5-delay)-np.sin(s*.5-delay)
            curl = (1.0+.36*i)*rest + 2.4*reach - active*(7+1.6*i)
            fan = active*[5, 1., -2., -6., 3][i]
            flex = [np.sin(twist), 0, -s*np.cos(twist)] if i<4 else [.45, .15*s, -.69*s]
            axis = unit(flex)*curl+np.array([-fan, 0, s*.4*fan])
            bones[digit+side] = bones['hand'+side]*R.from_rotvec(np.deg2rad(axis))
    return bones, hip_delta


def stance(doc, floats, accessor):
    # Only author local TRS channels. Shared inverse binds and all 37
    # joint names remain identical across the base and garment GLBs.
    skin, nodes = doc['skins'][0], doc['nodes']
    bind = np.linalg.inv(floats(skin['inverseBindMatrices'], 16).reshape(-1, 4, 4).transpose(0, 2, 1))
    entries = [(i, nodes[i]['name']) for i in skin['joints']]
    pos = {name: w[:3, 3]*1000 for (_, name), w in zip(entries, bind)}
    rest = {name: R.from_matrix(w[:3, :3]) for (_, name), w in zip(entries, bind)}
    parent = {j: name for i, name in entries for j in nodes[i].get('children', [])}
    scale = {'root': 1.024, 'head': .90, 'foot.L': .955, 'foot.R': .955}
    neutral, offset = pose(pos, 0., False)
    local = {}
    for i, name in entries:
        node = nodes[i]
        if name in scale:
            node['scale'] = (np.array(node.get('scale', [1.]*3))*scale[name]).tolist()
        if name in neutral:
            p = parent[i]
            local[name] = (p, rest[p].inv(), rest[name])
            node['rotation'] = (rest[p].inv()*neutral.get(p, R.identity()).inv()*neutral[name]*rest[name]).as_quat().tolist()
        if name=='hips':
            original = np.array(node['translation'])
            node['translation'] = (original+offset/1000).tolist()

    def data(values, kind):
        result = accessor(values, kind)
        # Animation data must not have an ARRAY_BUFFER target.
        doc['bufferViews'][-1].pop('target')
        return result

    for clip in doc['animations']:
        # Use the original 24 Hz timeline so eyelids and gaze stay in sync.
        clock = max((s['input'] for s in clip['samplers']), key=lambda k: doc['accessors'][k]['count'])
        sample = [pose(pos, float(t), clip['name']=='Wave') for t in floats(clock, 1).ravel()]
        rotations = {k: R.from_quat([p[k].as_quat() for p, _ in sample]) for k in neutral}
        rotations['root'] = R.identity()
        for ch in clip['channels']:
            target = ch['target']
            name = nodes[target['node']]['name']
            sampler = clip['samplers'][ch['sampler']]
            path = target['path']
            if path=='scale' and name in scale:
                sampler['output'] = data(floats(sampler['output'], 3)*scale[name], 'VEC3')
                continue
            if path=='rotation' and name in local:
                p, inv, bone = local[name]
                q = (inv*rotations[p].inv()*rotations[name]*bone).as_quat()
                # Keep adjacent keys on the same quaternion hemisphere.
                sign = np.where((q[:-1]*q[1:]).sum(1)<0, -1., 1.)
                q[1:] *= np.cumprod(sign)[:, None]
                output = data(q, 'VEC4')
            elif path=='translation' and name=='hips':
                output = data(original + np.array([d for _, d in sample])/1000, 'VEC3')
            else:
                continue
            sampler.update(input=clock, output=output, interpolation='LINEAR')
