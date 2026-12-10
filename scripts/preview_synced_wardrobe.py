"""Render selection states from the actual modular GLBs after rebinding, in Blender."""
from pathlib import Path
import bpy, math
from mathutils import Vector
# Run the shared GLB import/attachment and regression checks first.
from runpy import run_path
checked = run_path('scripts/check_tryon_wardrobe.py')
man, rig, attached = (checked[key] for key in ('man', 'rig', 'attached'))
render_root = Path('wardrobe-sync-render')
render_root.mkdir(exist_ok=True)
s = bpy.context.scene
s.render.engine='CYCLES'; s.cycles.samples=22; s.cycles.use_denoising=False
s.render.film_transparent=True
s.render.image_settings.color_mode='RGBA'; s.view_settings.view_transform='Standard'
s.world=bpy.data.worlds.new('Soft studio'); s.world.use_nodes=True
s.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.55
def aim(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()
for label,loc,power,size in [('Key',(-1.45,-2.8,2.4),86,3.4),('Fill',(2.2,-1.7,1.5),52,3.2),('Rear',(-1,2.75,1.9),67,3.4)]:
    d=bpy.data.lights.new(label,'AREA'); ob=bpy.data.objects.new(label,d); s.collection.objects.link(ob)
    ob.location=loc; d.energy=power; d.size=size; aim(ob,(0,0,.53))
d=bpy.data.cameras.new('Wardrobe check'); cam=bpy.data.objects.new('Wardrobe check',d); s.collection.objects.link(cam)
s.camera=cam; d.type='ORTHO'
face=next(o for o in s.objects if o.type=='MESH' and o.data.shape_keys)
assert face.name=='Body_Face' or face.get('avatarPart')=='Body_Face' or face.name.startswith('Body_Face'), face.name
parts={}
for o in s.objects:
    if o.type=='MESH':
        k=o.get('avatarPart') or o.get('wardrobePart') or (o.parent.get('avatarPart') if o.parent else None) or o.name
        if k and o not in [x for v in attached.values() for x in v]:
            parts.setdefault(k,[]).append(o)
def outfit(visible):
    hide={v for n in visible for v in man['templates'][n]['hideBase']}
    assert hide <= set(parts), (hide,set(parts))
    for k,arr in attached.items():
        for o in arr:o.hide_render=k not in visible
    for k,arr in parts.items():
        for o in arr:o.hide_render=k in hide
    assert all(o.hide_render==(k not in visible) for k,arr in attached.items() for o in arr)
    assert all(o.hide_render==(k in hide) for k,arr in parts.items() for o in arr)
def take(tag,vis,deg=12,frame=1,close=False,feet=False):
    outfit(set(vis))
    for obj in (rig,face.data.shape_keys):
        obj.animation_data.action=None
        for tr in obj.animation_data.nla_tracks:tr.mute=not tr.name.startswith('Wave' if frame!=1 else 'Idle')
    s.frame_set(frame);bpy.context.view_layer.update()
    y=.93 if close else (.16 if feet else .52)
    a=math.radians(deg);cam.location=(3.6*math.sin(a),-3.6*math.cos(a),y)
    aim(cam,(0,0,y));d.ortho_scale=.49 if close else (.38 if feet else 1.16)
    s.render.resolution_x=500 if close or feet else 370
    s.render.resolution_y=450 if close or feet else 550
    s.render.filepath=str(render_root/f'{tag}.png');bpy.ops.render.render(write_still=True)
take('default', ['short-sleeve','skirt','mary-jane'])
take('coat-hat-wave', ['puffer','trousers','canvas-sneaker','knit-beanie'],25,26)
take('hat-front', ['short-sleeve','skirt','mary-jane','knit-beanie'],0,1,True)
take('hat-side', ['short-sleeve','skirt','mary-jane','knit-beanie'],90,1,True)
take('hat-back', ['short-sleeve','skirt','mary-jane','knit-beanie'],180,1,True)
take('socks', ['long-sleeve','trousers'],26,1,False,True)
take('long-sleeve-socks', ['long-sleeve','trousers'],17,1)
print('PASS: actual GLBs rendered in short sleeve, coat + hat + sneakers, and long sleeve + socks configurations.')
