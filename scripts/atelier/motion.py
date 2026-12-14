"""Two named NLA stacks. Bone rotations are defined in rest coordinates."""
from core import *
import studio

def pose_rig(r,wave,turn,sway):
    def rotate(name,x,y,z):
        b=r.pose.bones[name]
        q=b.bone.matrix_local.to_quaternion()
        b.rotation_quaternion=q.inverted()@Euler(tuple(radians(v) for v in (x,y,z)),'XYZ').to_quaternion()@q
    rotate('head',-.7+sway,8*wave-3.55+sway,8.2+turn-12*wave)
    rotate('chest',sway*.65,-1.8*wave,.65*sway)
    rotate('collar.L',0,-6*wave,1*wave)
    rotate('upper_arm.L',-8*wave,-43*wave,-3*wave)
    rotate('forearm.L',-3*wave,(-80+turn*3.8)*wave,18*wave)
    rotate('hand.L',-6*wave,(-15+turn*4)*wave,14*wave)
    rotate('jaw',sway*.65,0,0)
    for s in (-1,1):
        rotate('curl'+side(s),.7*turn,1.9*turn*s,0)
        rotate('eye'+side(s),sway*.18,0,-turn*.094)
def set_face(blink,grin):
    for keys in bpy.data.shape_keys:
        for k in keys.key_blocks:
            if k.name.startswith('Blink'):k.value=blink
            if k.name=='GentleSmile':k.value=grin
            if k.name=='CheekRaise':k.value=.6*blink+.2*grin
def tracks():
    for data in [*bpy.data.armatures,*bpy.data.objects,*bpy.data.shape_keys]:
        if data.animation_data:
            yield from data.animation_data.nla_tracks
def play(name=None,frame=1):
    for tr in tracks():tr.mute=tr.name!=name
    for r in bpy.data.objects:
        if r.type=='ARMATURE':
            for p in r.pose.bones:p.matrix_basis=Matrix.Identity(4)
    set_face(0,0)
    bpy.context.scene.frame_set(frame)
    bpy.context.view_layer.update()
def animate(r):
    for name in ('Idle','Wave'):
        play()
        wave=name=='Wave'
        sequence=([(1,0,0,0),(13,.24,-1,.25),(25,.91,1,.51),(33,1,2,-.2),(43,1,-2,.24),
                   (54,1,2,.28),(65,.95,-2,-.2),(77,.59,.02,.25),(90,.1,-1,.23),(97,0,0,0)] if wave else
                  [(1,0,0,0),(25,0,1,.68),(55,0,-.68,-.48),(85,0,-1.5,.82),(112,0,-.68,-.35),(145,0,0,0)])
        for t,a,b,c in sequence:
            pose_rig(r,a,b,c)
            for p in r.pose.bones:
                if p.name.startswith(('head','jaw','eye','chest','curl','collar','hand','upper_arm','forearm')):
                    p.keyframe_insert('rotation_quaternion',frame=t)
        events=([(1,0,0),(12,0,.32),(16,1,.36),(20,0,.1),(53,0,.02),(76,0,.36),(97,0,0)] if wave else
                [(1,0,0),(28,0,.22),(31,1,.24),(35,0,.23),(60,0,.11),(99,0,.42),(110,0,.33),(113,1,.32),(118,0,.22),(145,0,0)])
        for t,a,b in events:
            set_face(a,b)
            for keys in bpy.data.shape_keys:
                for k in keys.key_blocks[1:]:k.keyframe_insert('value',frame=t)
        for target in [r,*bpy.data.shape_keys]:
            data=target.animation_data
            if not data or not data.action:continue
            act=data.action
            act.name=name+' | '+target.name
            data.action=None
            tr=data.nla_tracks.new()
            tr.name=name
            strip=tr.strips.new(name,1,act)
            strip.extrapolation='NOTHING'
            tr.mute=True
    play('Idle')
