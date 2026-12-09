"""Build the rigged concept-matched character. Run the atlas baker first.
blender -b -t 6 --python-exit-code 1 --python scripts/build_tryon_girl.py -- --render
"""
import bpy, sys, math
from pathlib import Path
from mathutils import Quaternion, Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
from tryon_girl_shape import P,surface,tile,AW,AH,DEPTH_CENTER
from tryon_face_detail import morph_delta
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
out=Path('public/assets/models/try-on/girl-v1').resolve()
src=Path('assets/resources/character').resolve()
src.mkdir(parents=True,exist_ok=True)
im=bpy.data.images.load(str(out/'textures'/'reference-basecolor.jpg')); im.name='reference-basecolor'; im.pack()
m=bpy.data.materials.new('Try-on | projected concept RGB, rough satin'); m.use_nodes=True
tr=m.node_tree;p=tr.nodes.get('Principled BSDF')
p.inputs['Roughness'].default_value=.88
p.inputs['Specular IOR Level'].default_value=.22
t=tr.nodes.new('ShaderNodeTexImage');t.image=im
tr.links.new(t.outputs['Color'],p.inputs['Base Color'])
tr.links.new(t.outputs['Color'],p.inputs['Emission Color'])
p.inputs['Emission Strength'].default_value=.24
unit=1/955
def pos(x,y,d=DEPTH_CENTER):return ((x-283)*unit,(d-DEPTH_CENTER)*unit,(982-y)*unit)
def bonepos(x,y,d=0):return pos(283+(x-175)*1.52,y*1.51,d*1.50+DEPTH_CENTER)
bpy.ops.object.armature_add(enter_editmode=True)
rig=bpy.context.object;rig.name='GirlRig';rig.data.name='GirlRig_Concept';rig.show_in_front=True
bs=rig.data.edit_bones;bs.remove(bs[0])
def bone(n,h,t,p=None):
    b=bs.new(n);b.head=bonepos(*h);b.tail=bonepos(*t)
    if p:b.parent=bs[p]
    return b
bone('root',(175,651),(175,591)).use_deform=False
bone('hips',(175,444),(175,401),'root')
bone('spine',(175,401),(175,317),'hips')
bone('chest',(175,317),(175,234),'spine')
bone('neck',(175,234),(175,190),'chest')
bone('head',(175,190),(166,51),'neck')
for s,should,elbow,wrist,fingers,hip,knee,ank in [
 ('R',(112,239),(77,310),(45,382),(37,416),(133,438),(128,497),(116,582)),
 ('L',(242,240),(278,310),(318,389),(322,420),(214,438),(211,502),(211,582))]:
    n=lambda b:f'{b}.{s}'
    bone(n('clavicle'),(175,238),should,'chest')
    bone(n('upper_arm'),should,elbow,n('clavicle'))
    bone(n('forearm'),elbow,wrist,n('upper_arm'))
    bone(n('hand'),wrist,fingers,n('forearm'))
    bone(n('thigh'),hip,knee,'hips')
    bone(n('shin'),knee,ank,n('thigh'))
    bone(n('foot'),ank,(*ank[:1],632,-36),n('shin'))
bpy.ops.object.mode_set(mode='OBJECT')
def mix(a,b,v,lo,hi):
    t=max(0,min(1,(v-lo)/(hi-lo))); t=t*t*(3-2*t)
    return {a:1-t,b:t}
def weights(n,y,x):
    side=n[-1];p=lambda b:f'{b}.{side}'
    if n=='head' or n.startswith('tail'):return {'head':1}
    if n=='neck':return mix('head','neck',y,270,316)
    if n.startswith('sleeve'):
        if y<391:return mix('chest',p('upper_arm'),y,323,391)
        if y>526:return mix(p('forearm'),p('hand'),y,551,590)
        return mix(p('upper_arm'),p('forearm'),y,416,512)
    if n.startswith('hand'):return mix(p('forearm'),p('hand'),y,553,597)
    if n.startswith('leg'):return mix(p('thigh'),p('shin'),y,727,792)
    if n.startswith('sock'):return mix(p('shin'),p('foot'),y,863,915)
    if n.startswith('shoe'):return {p('foot'):1}
    if n=='skirt':return mix('spine','hips',y,485,617)
    if y<493:return mix('chest','spine',y,407,514)
    return mix('spine','hips',y,526,612)
parts={}
for idx,(n,(_,group,profile,_,gap)) in enumerate(P.items()):
    if n=='head':group='Face'
    na=144 if n=='head' else (96 if n in ('skirt','jacket') else 48)
    ny=round((profile[-1][0]-profile[0][0])/(3.0 if n=='head' else 7.0))+6
    # Include each measured cross-section exactly, even across cuff or hem transitions.
    length=profile[-1][0]-profile[0][0]
    vs=sorted(set([i/ny for i in range(ny+1)]+[(k[0]-profile[0][0])/length for k in profile]))
    # Filter very close parameter duplicates to avoid degenerate rings.
    vs=[v for j,v in enumerate(vs) if j==0 or v-vs[j-1]>.0005]
    if vs[-1]<.99999:vs[-1]=1
    verts=[];uv=[];faces=[];tx,ty,tw,th=tile(idx)
    for v in vs:
        for i in range(na+1):
            u=i/na
            x,y,d,a,c=surface(n,u,v)
            if n.startswith('leg'):
                # Keep the lower calf hidden inside the sock without changing UVs.
                cuff=min(1,max(0,(y-851)/11))
                x=c+(x-c)*(1-.20*cuff)
                # Lower calf's cross-section center is near zero depth.
                d=DEPTH_CENTER+(d-DEPTH_CENTER)*(1-.26*cuff)
            verts.append(pos(x,y,d))
            uv.append(((tx+.5+(tw-1)*u)/AW,1-(ty+.5+(th-1)*v)/AH))
    for j in range(len(vs)-1):
        for i in range(na):
            k=j*(na+1)+i;faces.append((k,k+na+1,k+na+2,k+1))
    # Cap the hidden or flat ends. The jacket stays open at the center front.
    faces.append(tuple(range(na)))
    if not gap:faces.append(tuple((len(vs)-1)*(na+1)+i for i in reversed(range(na))))
    data=bpy.data.meshes.new(n);data.from_pydata(verts,[],faces);data.update()
    o=bpy.data.objects.new(n,data);sc.collection.objects.link(o);o.data.materials.append(m)
    lm=data.uv_layers.new(name='ConceptAtlas')
    for f in data.polygons:
        f.use_smooth=len(f.vertices)==4
        for li in f.loop_indices:lm.data[li].uv=uv[data.loops[li].vertex_index]
    # Merge the UV seam on closed shells for continuous normals, retaining loop UVs.
    # Open edges only merge where they coincide above the jacket slit.
    import bmesh
    bm=bmesh.new();bm.from_mesh(data)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0000005)
    bm.to_mesh(data);bm.free()
    groups={}
    for v in data.vertices:
        for bn,w in weights(n,982-v.co.z/unit,283+v.co.x/unit).items():
            if w<1e-7:continue
            if bn not in groups:groups[bn]=o.vertex_groups.new(name=bn)
            groups[bn].add([v.index],w,'REPLACE')
    parts.setdefault(group,[]).append(o)
for name, group in parts.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in group:o.select_set(True)
    bpy.context.view_layer.objects.active=group[0]; bpy.ops.object.join()
    o=bpy.context.object; o.name='Girl_'+name; o.data.name=o.name+'_Mesh'
    sc.cursor.location=(0,0,0); bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    o.parent=rig; o['avatarPart']=name
    o.modifiers.new('Avatar skin','ARMATURE').object=rig
face=bpy.data.objects['Girl_Face']
basis=face.shape_key_add(name='Basis',from_mix=False)
features=('Blink_R','Blink_L','SoftSmile','CheekLift')
for feature in features:
    k=face.shape_key_add(name=feature,from_mix=False)
    for i,v in enumerate(basis.data):
        x=283+v.co.x/unit;y=982-v.co.z/unit;d=DEPTH_CENTER+v.co.y/unit
        dx,dy,dd=morph_delta(feature,x,y,d)
        k.data[i].co=v.co+Vector((dx*unit,dd*unit,-dy*unit))
    k.slider_min=0;k.slider_max=1
face['expressionControls']='Blink_R, Blink_L, SoftSmile, CheekLift'
sc.render.fps=30; sc.frame_start=1; sc.frame_end=72
def clip(name,keys):
    rig.animation_data_create(); action=bpy.data.actions.new(name); rig.animation_data.action=action
    for f,values in keys:
        for b in rig.pose.bones:
            b.rotation_mode='XYZ'; b.rotation_euler=tuple(math.radians(v) for v in values.get(b.name,(0,0,0)))
            b.keyframe_insert(data_path='rotation_euler',frame=f,group=b.name)
    rig.animation_data.action=None
    t=rig.animation_data.nla_tracks.new(); t.name=name; t.strips.new(name,1,action)
    return t
idle=clip('Idle',[(1,{}),(18,{'chest':(-.6,0,.5),'neck':(.7,-.5,.4)}),
    (36,{'spine':(-1.1,1.3,1),'chest':(-.9,-.4,.5),'head':(1.6,2.8,-2.2)}),
    (53,{'chest':(-.35,.2,-.4),'neck':(.5,.2,-.3)}),(72,{})])
def axis_quat(name,axis,degrees):
    axis=rig.data.bones[name].matrix_local.to_3x3().inverted() @ Vector(axis)
    return Quaternion(axis,math.radians(degrees))
def oriented(name,lift,twist=0):
    q=axis_quat(name,(0,1,0),lift)
    q=q @ Quaternion((0,1,0),math.radians(twist))
    return tuple(math.degrees(v) for v in q.to_euler('XYZ'))
def wave_pose(rise,wrist,turn):
    return {'clavicle.L':oriented('clavicle.L',-7*rise),
            'upper_arm.L':oriented('upper_arm.L',-59*rise,-8*rise),
            'forearm.L':oriented('forearm.L',-49*rise,13*rise),
            'hand.L':oriented('hand.L',-wrist,-7*rise),
            'spine':(-.5*rise,1.1*rise,-1.1*rise),'chest':(-1.3*rise,1.1*rise,-1.3*rise),
            'neck':(.5*rise,-1.1*rise,.5*rise),'head':(1.2*rise,turn,-4.0*rise)}
wave=clip('Wave',[(1,{}),(8,wave_pose(.27,2,1)),(17,wave_pose(1,-9,-2)),
    (25,wave_pose(1,16,-4)),(34,wave_pose(.98,-16,-3)),(43,wave_pose(.93,11,-3)),
    (51,wave_pose(.78,-4,-2)),(61,wave_pose(.32,1,-.7)),(72,{})])
def face_take(name,keys):
    key=face.data.shape_keys;key.animation_data_create()
    act=bpy.data.actions.new(name+'_Facial');key.animation_data.action=act
    for f,vals in keys:
        for feature in features:
            k=key.key_blocks[feature];k.value=vals.get(feature,0.)
            k.keyframe_insert('value',frame=f)
    key.animation_data.action=None
    t=key.animation_data.nla_tracks.new();t.name=name;t.strips.new(name,1,act)
    return t
fi=face_take('Idle',[(1,{}),(13,{}),(15,{'Blink_R':1,'Blink_L':1}),
    (18,{}),(35,{'SoftSmile':.19,'CheekLift':.28}),(53,{'CheekLift':.11}),(72,{})])
fw=face_take('Wave',[(1,{}),(13,{'CheekLift':.20}),(21,{'CheekLift':.70}),
    (27,{'CheekLift':.75}),(29,{'CheekLift':.75,'Blink_R':1,'Blink_L':1}),
    (32,{'CheekLift':.76}),(44,{'CheekLift':.44}),(59,{'SoftSmile':.46}),(72,{})])
sc.frame_set(1)
bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=str(out/'girl.glb'),export_format='GLB',use_selection=True,
    export_animations=True,export_animation_mode='NLA_TRACKS',export_extras=True)
wave.mute=True;fw.mute=True
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(src/'girl-v1.blend'),compress=True)
if '--render' in sys.argv:
    sc.render.engine='CYCLES';sc.cycles.samples=22;sc.cycles.use_denoising=False
    sc.render.resolution_x=420;sc.render.resolution_y=680;sc.render.resolution_percentage=100
    sc.view_settings.view_transform='Standard'
    sc.world=bpy.data.worlds.new('Studio');sc.world.use_nodes=True
    bg=sc.world.node_tree.nodes.get('Background')
    bg.inputs[0].default_value=(.86,.77,.68,1);bg.inputs[1].default_value=.59
    sc.render.film_transparent=True
    def aim(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
    def lamp(loc,energy,size,color):
        bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object
        o.data.energy=energy;o.data.size=size;o.data.color=color;aim(o,(0,0,.55))
    lamp((-1.7,-2.8,2.35),95,3,(1,.95,.88))
    lamp((1.9,-1.8,1.7),38,2.8,(.94,.96,1))
    lamp((-1.1,2.2,1.6),65,2.4,(1,.9,.81))
    bpy.ops.object.camera_add();cam=bpy.context.object;sc.camera=cam
    cam.data.type='ORTHO';cam.data.ortho_scale=1.10
    views=[('front',0,1),('profile',90,1),('back',180,1),('opposite',270,1),
           ('three-quarter',40,1),('wave',18,26),
           ('face-front',0,1),('face-45',45,1),('face-profile',90,1),
           ('face-other',-45,1),('face-blink',0,15),('face-soft-smile',12,59),('face-back',180,1)]
    if '--face-only' in sys.argv: views=[t for t in views if t[0].startswith('face-')]
    for n,deg,f in views:
        wav=n in ('wave','face-soft-smile')
        idle.mute=fi.mute=wav;wave.mute=fw.mute=not wav;sc.frame_set(f)
        close=n.startswith('face-')
        sc.render.resolution_x=480 if close else 420;sc.render.resolution_y=520 if close else 680
        z=.874 if close else .502
        cam.data.ortho_scale=.43 if close else (1.19 if n=='wave' else 1.10)
        cam.data.shift_x=.06 if n=='wave' else 0
        a=math.radians(deg);cam.location=(3*math.sin(a),-3*math.cos(a),z)
        aim(cam,(0,0,z));sc.render.filepath=str(src/f'view-{n}.png')
        bpy.ops.render.render(write_still=True)
