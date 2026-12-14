"""Render the exported geometry from several viewpoints without editing the images."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from studio import *
from motion import play
from release import select_preset,START

def freeze(label):
    models=bpy.data.collections.new(label)
    deps=bpy.context.evaluated_depsgraph_get()
    for o in bpy.context.scene.objects:
        # The GLB importer creates a helper mesh for bone display.
        if o.type!='MESH' or o.hide_render or not o.data.materials or not o.find_armature():continue
        e=o.evaluated_get(deps)
        m=bpy.data.meshes.new_from_object(e,depsgraph=deps)
        obj=bpy.data.objects.new(o.name,m)
        obj.matrix_world=o.matrix_world
        models.objects.link(obj)
    assert len(models.objects)>=20
    return models

def frame(name,items,pitch,width,height,center,span,samples=12):
    window=bpy.context.window
    prev=window.scene
    if '95  灯光与镜头' in bpy.data.collections:
        bpy.data.collections['95  灯光与镜头'].name=prev.name+' Lighting'
    window.scene=bpy.data.scenes.new(name)
    rig_light()
    for j,(objects,angle) in enumerate(items):
        inst=add('View '+str(j),None,'Views '+name)
        inst.instance_type='COLLECTION'
        inst.instance_collection=objects
        inst.rotation_euler.z=radians(-angle)
        inst.location.x=pitch*(j-(len(items)-1)*.5)
    camera(0,center,span,width,height)
    shoot(ART/('atelier-'+name+'.png'),samples)
    window.scene=prev

def model():
    sc=fresh()
    bpy.ops.import_scene.gltf(filepath=str(ART/'atelier-dressed.glb'))
    sc.frame_set(0)
    first=freeze('Reference')
    for o in [*sc.objects,*bpy.data.shape_keys]:
        if o.animation_data:o.animation_data_clear()
    play()
    neutral=freeze('Neutral')
    frame('views',[(first,0),(neutral,90),(neutral,180)],.548,1836,1224,.505,1.64)
    frame('portrait',[(neutral,-51),(first,0),(neutral,48),(neutral,90)],.418,2240,482,.84,1.67,16)
def looks():
    bpy.ops.wm.open_mainfile(filepath=str(ART/'atelier-studio.blend'))
    rows=[]
    for j,(preset,clip,key,a) in enumerate([
            ((1,2,2,1,2),'Idle',1,-19),((2,1,1,0,1),'Idle',46,26),(START,'Wave',42,-4)]):
        select_preset(preset)
        play(clip,key)
        rows.append((freeze('Outfit '+str(j)),a))
    frame('wardrobe',rows,.599,2000,1170,.531,1.965)
if __name__=='__main__':
    if '--outfits' not in sys.argv:model()
    if '--character' not in sys.argv:looks()
