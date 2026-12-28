"""Build the rigged Blender deliverable and the on-demand GLB wardrobe."""
from core import *
import json
from tailor import SLOTS,TEMPLATES
from motion import animate,play
from studio import rig_light
DEFAULT=dict(top='cardigan',bottom='floral-skirt',outer=None,shoes='mary-jane',headwear=None)
PICKS={
 'hat':('01 帽子',[None,'knit-beanie','daisy-hat']),
 'shirt':('02 上装',[None,'short-sleeve','long-sleeve','cardigan']),
 'bottom':('03 下装',[None,'skirt','trousers','floral-skirt']),
 'coat':('04 外套',[None,'puffer']),
 'shoe':('05 鞋子',[None,'mary-jane','canvas-sneaker'])}
START=(0,3,3,0,1)
RULES={'Head_Bow':'hat==0','Base_Top':'shirt==0 and coat==0',
       'Base_UpperArms':'shirt==0 and coat==0','Base_ForeArms':'shirt<2 and coat==0',
       'Base_Shorts':'bottom!=2','Body_OriginalCalves':'bottom!=2','Base_SockedFeet':'shoe==0'}
for k,(prop,ids) in PICKS.items():
    for i,item in enumerate(ids[1:],1):
        RULES['Wear_'+item]=k+'=='+str(i)+(' and coat==0' if k=='shirt' else '')
def export(r,path,objects,animated):
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=r
    r.select_set(True)
    for o in objects:o.select_set(True)
    opts=dict(filepath=str(path),export_format='GLB',use_selection=True,export_yup=True,
      export_animations=animated,export_animation_mode='NLA_TRACKS',export_merge_animation='NLA_TRACK',
      export_anim_slide_to_zero=True,export_morph=True,export_morph_normal=False,
      export_extras=True,export_skins=True,export_image_format='AUTO',export_texcoords=True,
      export_force_sampling=True,export_leaf_bone=False,export_def_bones=False,
      export_optimize_animation_size=True)
    assert bpy.ops.export_scene.gltf(**opts)=={'FINISHED'}
    print('Saved',path.name,path.stat().st_size,flush=True)
def select_preset(seq):
    ctrl=bpy.data.objects['00   换装']
    for (prop,ids),i in zip(PICKS.values(),seq):ctrl[prop]=i
    ctrl.update_tag()
    bpy.context.view_layer.update()
def controls(r):
    c=add('00   换装',None,'00   换装控制')
    c.empty_display_size=.035
    c.location=(.32,0,.53)
    for (var,(prop,ids)),i in zip(PICKS.items(),START):
        c[prop]=i
        s='   '.join(f'{k}  '+(TEMPLATES[item]['name'] if item else '默认') for k,item in enumerate(ids))
        c.id_properties_ui(prop).update(min=0,max=len(ids)-1,description=s,default=i)
    for name,rule in RULES.items():
        ob=bpy.data.objects[name]
        for path in ('hide_viewport','hide_render'):
            dr=ob.driver_add(path).driver
            dr.type='SCRIPTED'
            for var,(prop,_) in PICKS.items():
                if var not in rule:continue
                v=dr.variables.new()
                v.type='SINGLE_PROP'
                v.name=var
                v.targets[0].id=c
                v.targets[0].data_path='["'+prop+'"]'
            dr.expression='not ('+rule+')'
    bpy.ops.object.select_all(action='DESELECT')
    r.hide_set(True)
    c.select_set(True)
    bpy.context.view_layer.objects.active=c
    select_preset(START)
    return c
def workspace():
    sc=bpy.context.scene
    sc.name='Atelier   ·   三视图女孩'
    sc.frame_start=1
    sc.frame_end=144
    for screen in bpy.data.screens:
        for a in screen.areas:
            if a.type=='VIEW_3D':
                sp=a.spaces.active
                sp.overlay.show_overlays=False
                sp.shading.type='SOLID'
                sp.shading.color_type='TEXTURE'
                sp.shading.light='STUDIO'
                sp.shading.studio_light='paint.sl'
                sp.shading.show_object_outline=False
                sp.shading.background_type='VIEWPORT'
                sp.shading.background_color=(.16,.175,.19)
                v=sp.region_3d
                v.view_perspective='ORTHO'
                v.view_rotation=Quaternion((1,0,0),pi/2)
                v.view_location=(0,0,.502)
                v.view_distance=1.5
            if a.type=='PROPERTIES':
                try:a.spaces.active.context='OBJECT'
                except TypeError:pass
    txt=bpy.data.texts.new('先读我 · Atelier')
    txt.write('选中 00   换装，在物体属性的自定义属性中修改 5 个数字。悬停查看选项。\n原图  0 3 3 0 1     冬装  1 2 2 1 2     夏装  2 1 1 0 1\n播放时间线可查看待机和眨眼，F12 渲染。\n')
def finish(r):
    sc=bpy.context.scene
    OUT.mkdir(parents=True,exist_ok=True)
    base=[o for o in sc.objects if o.type=='MESH' and 'garmentId' not in o]
    clothes={o['garmentId']:o for o in sc.objects if 'garmentId' in o}
    assert set(clothes)==set(TEMPLATES)
    for o in [r,*base,*clothes.values()]:
        o.hide_set(False)
        o.hide_render=False
    play()
    for item,o in clothes.items():
        export(r,OUT/(item+'.glb'),[o],False)
    animate(r)
    play('Idle')
    # The stock rig is input to attach_v4.py. Keep the published avatar intact.
    stock=ART/'atelier-v3/base.glb'
    stock.parent.mkdir(parents=True,exist_ok=True)
    export(r,stock,base,True)
    hide={p for i in DEFAULT.values() if i for p in TEMPLATES[i]['hideBase']}
    dressed=[o for o in base if o.name not in hide]+[clothes[i] for i in DEFAULT.values() if i]
    play('Idle')
    export(r,ART/'atelier-dressed.glb',dressed,True)
    manifest=dict(schemaVersion=1,base='base.glb',rig=r.name,jointCount=len(r.data.bones),
                  clips=['Idle','Wave'],defaultOutfit=DEFAULT,slots=SLOTS,templates=TEMPLATES)
    (OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print('Rebuild the public avatar with attach_v4.py after rig changes.')
    play('Idle',1)
    controls(r)
    rig_light()
    workspace()
    sc.cycles.samples=28
    bpy.ops.wm.save_as_mainfile(filepath=str(ART/'atelier-studio.blend'),compress=True)
