"""Blender 4.3. Run from repository root: blender -b -t 4 --python scripts/build_tryon_girl.py -- [--render]"""
import bpy, sys, math, random
from pathlib import Path
from mathutils import Quaternion, Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
out=Path('public/assets/models/try-on/girl-v1').resolve()
src=Path('assets/resources/character').resolve()
(out/'textures').mkdir(parents=True,exist_ok=True)
src.mkdir(parents=True,exist_ok=True)
def mat(name, code, rough=.8, tex=None):
    def lin(v): return v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4
    c=[lin(int(code[i:i+2],16)/255) for i in (0,2,4)]
    m=bpy.data.materials.new(name); m.use_nodes=True; m.diffuse_color=(*c,1)
    tr=m.node_tree; p=tr.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*c,1); p.inputs['Roughness'].default_value=rough
    if tex:
        n=128; im=bpy.data.images.new(tex,n,n,alpha=False); rnd=random.Random(49); pix=[]
        for y in range(n):
            for x in range(n):
                k=1+.027*math.sin(x*math.tau/4)+.022*math.cos(y*math.tau/4)+rnd.uniform(-.012,.012)
                if tex.startswith('skin'): k=1+.048*math.sin(y*math.tau/n)+.018*math.cos(x*math.tau/n)
                if tex.startswith('dress'): k+=.19*max(0,1-(abs(x%32-16)+abs(y%32-16))/5)
                pix.extend([min(1,t*k) for t in c]+[1])
        im.pixels.foreach_set(pix); im.filepath_raw=str(out/'textures'/f'{tex}.png')
        im.file_format='PNG'; im.save(); im.pack()
        t=tr.nodes.new('ShaderNodeTexImage'); t.image=im
        tr.links.new(t.outputs['Color'],p.inputs['Base Color'])
    return m
skin=mat('Skin | warm peach','f4be9d',tex='skin-basecolor'); cheeks=mat('Blush | apricot','e99b91')
hair=mat('Hair | chestnut','59362d'); lock=mat('Hair | cinnamon','6a4034')
white=mat('Eyes | ivory','fff7ed',.49); iris=mat('Iris | umber','704735',.48)
dark=mat('Pupil | espresso','352720',.55); glint=mat('Eye catchlights','ffffff',.45)
lip=mat('Smile | rosewood','9c5a4f'); tie=mat('Ribbons | rose','df9094')
cot=mat('Blouse | oat cotton','f6e8d3',tex='blouse-basecolor')
den=mat('Dress | mist-blue twill','829bc4',tex='dress-basecolor')
piping=mat('Dress trim','627faf'); emb=mat('Whale embroidery','dce9ea')
gold=mat('Buttons | honey wood','e5b579',.6); shoe=mat('Shoes | apricot','d38977',.64)
sole=mat('Soles | cocoa','957063'); shorts=mat('Base shorts | oatmeal','d7c3a9')
bpy.ops.object.armature_add(enter_editmode=True)
rig=bpy.context.object; rig.name='GirlRig'; rig.data.name='GirlRig_v1'; rig.show_in_front=True
bs=rig.data.edit_bones; bs.remove(bs[0])
def bone(name,h,t,p=None):
    b=bs.new(name); b.head=h; b.tail=t
    if p: b.parent=bs[p]
    return b
bone('root',(0,0,0),(0,0,.10)).use_deform=False
for name,z1,z2,parent in [('hips',.40,.49,'root'),('spine',.49,.56,'hips'),('chest',.56,.625,'spine'),('neck',.625,.68,'chest'),('head',.68,.98,'neck')]:
    bone(name,(0,0,z1),(0,0,z2),parent)
for s,l in [(1,'L'),(-1,'R')]:
    p=lambda n:f'{n}.{l}'
    v=lambda x,y,z:(s*x,y,z)
    bone(p('clavicle'),v(.024,0,.609),v(.111,0,.594),'chest')
    bone(p('upper_arm'),v(.111,0,.594),v(.178,0,.514),p('clavicle'))
    bone(p('forearm'),v(.178,0,.514),v(.216,-.02,.444),p('upper_arm'))
    bone(p('hand'),v(.216,-.02,.444),v(.23,-.029,.41),p('forearm'))
    bone(p('thigh'),v(.056,0,.427),v(.068,0,.241),'hips')
    bone(p('shin'),v(.068,0,.241),v(.074,0,.081),p('thigh'))
    bone(p('foot'),v(.074,0,.081),v(.074,-.072,.038),p('shin'))
bpy.ops.object.mode_set(mode='OBJECT')
parts={}
def finish(o,m,j,g):
    o.data.materials.append(m)
    for q in o.data.polygons:q.use_smooth=True
    if isinstance(j,str): o.vertex_groups.new(name=j).add(list(range(len(o.data.vertices))),1,'REPLACE')
    else:
        grp={}
        for v in o.data.vertices:
            for n,w in j(o.matrix_world@v.co).items():
                if w>1e-6:
                    if n not in grp:grp[n]=o.vertex_groups.new(name=n)
                    grp[n].add([v.index],w,'REPLACE')
    parts.setdefault(g,[]).append(o); return o
def ell(n,v,r,m,j,g='Body',tilt=0,res=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=res,ring_count=max(8,res//2),location=v)
    o=bpy.context.object; o.name=n; o.scale=r; o.rotation_euler.y=tilt
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
    return finish(o,m,j,g)
def mesh(n,rows,m,j,g,caps=True):
    nr,nt=len(rows),len(rows[0]); f=[]; uv=[]
    for r in range(nr-1):
        for i in range(nt):
            k=(i+1)%nt
            f.append((r*nt+i,r*nt+k,(r+1)*nt+k,(r+1)*nt+i))
            uv.append(((i/nt,r/(nr-1)),((i+1)/nt,r/(nr-1)),((i+1)/nt,(r+1)/(nr-1)),(i/nt,(r+1)/(nr-1))))
    if caps:
        for r,order in [(0,tuple(reversed(range(nt)))),(nr-1,tuple(range(nt)))]:
            f.append(tuple(r*nt+k for k in order))
            uv.append(tuple((.5+.48*math.cos(k*math.tau/nt),.5+.48*math.sin(k*math.tau/nt)) for k in order))
    d=bpy.data.meshes.new(n); d.from_pydata([v for row in rows for v in row],[],f); d.update()
    layer=d.uv_layers.new(name='UVMap')
    for p,values in zip(d.polygons,uv):
        for idx,value in zip(p.loop_indices,values): layer.data[idx].uv=value
    o=bpy.data.objects.new(n,d); sc.collection.objects.link(o)
    return finish(o,m,j,g)
def loft(n,pro,m,j,g='Body',fold=0):
    aa=[i*math.tau/36 for i in range(36)]
    return mesh(n,[[(x+rx*math.cos(a)*(1+fold*math.cos(9*a)),y+ry*math.sin(a)*(1+fold*math.cos(9*a)),z)
                    for a in aa] for x,y,z,rx,ry in pro],m,j,g)
def line(n,pts,r,m,j,g='Body'):
    c=bpy.data.curves.new(n,'CURVE'); c.dimensions='3D'; c.resolution_u=6
    c.bevel_depth=r; c.bevel_resolution=2; c.use_fill_caps=True
    s=c.splines.new('BEZIER'); s.bezier_points.add(len(pts)-1)
    for p,v in zip(s.bezier_points,pts): p.co=v; p.handle_left_type=p.handle_right_type='AUTO'
    o=bpy.data.objects.new(n,c); sc.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
    bpy.ops.object.convert(target='MESH')
    return finish(bpy.context.object,m,j,g)
def mix(a,b,z,lo,hi):
    t=min(1,max(0,(z-lo)/(hi-lo))); t=t*t*(3-2*t)
    return {a:1-t,b:t}
H='head'
ell('Head',(0,-.003,.791),(.159,.133,.171),skin,H,res=36)
ell('Neck',(0,.004,.647),(.049,.045,.058),skin,'neck')
ell('Torso',(0,.002,.520),(.112,.075,.118),cot,lambda v:mix('spine','chest',v.z,.50,.58),'BaseLayers')
ell('Base shorts',(0,.006,.397),(.103,.069,.062),shorts,'hips','BaseLayers')
for s,l in [(1,'L'),(-1,'R')]:
    p=lambda n:f'{n}.{l}'
    A,F,D,U,S,FT=map(p,('upper_arm','forearm','hand','thigh','shin','foot'))
    ell(p('Ear'),(s*.150,-.001,.754),(.030,.025,.041),skin,H,tilt=s*.15)
    ell(p('Ear center'),(s*.158,-.022,.753),(.014,.008,.023),cheeks,H)
    ell(p('Eye'),(s*.058,-.116,.797),(.038,.027,.042),white,H,tilt=-s*.11)
    ell(p('Iris'),(s*.058,-.137,.795),(.026,.011,.031),iris,H)
    ell(p('Pupil'),(s*.057,-.146,.796),(.014,.005,.022),dark,H)
    ell(p('Glint'),(s*.056-.008,-.152,.807),(.0075,.0038,.0085),glint,H,res=14)
    ell(p('Small glint'),(s*.059+.004,-.150,.785),(.0035,.002,.004),glint,H,res=12)
    line(p('Upper eyelid'),[(s*.025,-.128,.809),(s*.046,-.139,.833),(s*.073,-.135,.835),(s*.097,-.117,.817)],.0031,dark,H)
    line(p('Brow'),[(s*.028,-.118,.855),(s*.053,-.124,.865),(s*.080,-.112,.864)],.0044,hair,H)
    ell(p('Cheek'),(s*.093,-.103,.752),(.026,.009,.014),cheeks,H,tilt=s*.09)
    for i in range(3): ell(p('Freckle')+str(i),(s*(.075+i*.011),-.113+i*.003,.756+(i==1)*.005),(.0025,.002,.0025),lip,H,res=10)
    def arm(v,A=A,F=F,D=D):return mix(D,F,v.z,.430,.462) if v.z<.470 else mix(F,A,v.z,.489,.543)
    loft(p('Arm'),[(s*x,y,z,rx,ry) for x,y,z,rx,ry in [
        (.229,-.03,.397,.009,.010),(.230,-.029,.405,.018,.016),(.229,-.027,.419,.023,.019),
        (.221,-.021,.437,.018,.017),(.213,-.017,.451,.020,.018),(.199,-.011,.475,.023,.022),
        (.181,-.003,.503,.026,.025),(.172,0,.520,.028,.025),(.154,.002,.549,.033,.027),
        (.132,0,.575,.034,.030),(.113,0,.599,.023,.025)]],skin,arm)
    ell(p('Thumb'),(s*.210,-.036,.421),(.010,.010,.016),skin,D,tilt=-s*.39)
    ell(p('Puff sleeve'),(s*.115,0,.579),(.041,.048,.052),cot,A,'BaseLayers',tilt=-s*.34)
    ell(p('Sleeve cuff'),(s*.144,-.001,.548),(.032,.039,.014),cot,A,'BaseLayers',tilt=-s*.55)
    loft(p('Leg'),[(s*x,y,z,rx,ry) for x,y,z,rx,ry in [
      (.074,0,.064,.030,.027),(.074,0,.115,.034,.030),(.071,.004,.175,.040,.036),
      (.069,.002,.224,.039,.038),(.067,0,.249,.041,.040),(.061,0,.313,.045,.043),
      (.054,.003,.370,.051,.051),(.053,.004,.429,.044,.044)]],skin,
      lambda v,U=U,S=S:mix(S,U,v.z,.205,.276))
    loft(p('Sock'),[(s*.074,0,.053,.033,.032),(s*.074,0,.10,.035,.033),
      (s*.074,0,.134,.036,.034),(s*.074,0,.144,.037,.035)],cot,S,'Shoes')
    ell(p('Sole'),(s*.075,-.032,.016),(.053,.080,.015),sole,FT,'Shoes')
    ell(p('Mary Jane'),(s*.075,-.035,.040),(.052,.081,.034),shoe,FT,'Shoes')
    ell(p('Shoe strap'),(s*.075,-.012,.061),(.052,.014,.010),tie,FT,'Shoes')
    ell(p('Shoe button'),(s*.117,-.015,.065),(.009,.008,.007),gold,FT,'Shoes')
    ell(p('Pigtail'),(s*.149,.062,.740),(.060,.055,.092),hair,H,tilt=-s*.29)
    ell(p('Pigtail curl'),(s*.170,.054,.689),(.040,.037,.050),lock,H,tilt=-s*.38)
    ell(p('Bow knot'),(s*.154,.021,.798),(.017,.015,.015),tie,H)
    ell(p('Bow loop outer'),(s*.177,.021,.809),(.027,.013,.014),tie,H,tilt=-s*.55)
    ell(p('Bow loop inner'),(s*.132,.023,.811),(.025,.013,.013),tie,H,tilt=s*.56)
ell('Nose',(0,-.132,.760),(.014,.016,.011),skin,H)
line('Smile',[(-.024,-.121,.731),(-.012,-.127,.725),(0,-.132,.723),(.012,-.127,.725),(.024,-.121,.731)],.004,lip,H)
ell('Lower lip',(0,-.128,.719),(.015,.007,.004),cheeks,H)
rows=[]
for t in range(19,-1,-1):
    row=[]
    for i in range(48):
        a=i*math.tau/48; front=max(0,-math.sin(a))
        b=.005+(1.29+.80*(1-front)**.65+.115*front*math.sin(a*2+.8))*t/19
        k=1+.012*math.cos(a*9)*math.sin(b)
        row.append((.170*math.sin(b)*math.cos(a)*k,.008+.142*math.sin(b)*math.sin(a)*k,.807+.179*math.cos(b)))
    rows.append(row)
mesh('Sculpted hair cap',rows,hair,H,'Body',False)
for i,(x,y,z,rx,ry,rz,t) in enumerate([(-.094,-.093,.896,.072,.037,.037,-.54),
     (-.047,-.114,.914,.076,.032,.034,-.42),(.017,-.121,.926,.081,.028,.029,-.25),
     (.076,-.106,.909,.079,.034,.031,.54),(.117,-.079,.876,.058,.035,.023,.78)]):
    ell(f'Bangs {i}',(x,y,z),(rx,ry,rz),hair if i%2==0 else lock,H,tilt=t)
O='Outfit'
def upper(v):return mix('hips','chest',v.z,.468,.546)
loft('Shaped bodice',[(0,0,.455,.107,.079),(0,-.004,.480,.109,.082),
    (0,.003,.510,.112,.098),(0,.003,.534,.104,.092),(0,.002,.548,.092,.087)],den,upper,O)
loft('Pleated skirt',[(0,.003,.335,.151,.105),(0,.003,.342,.153,.107),(0,.004,.356,.150,.102),
 (0,.004,.384,.139,.096),(0,.004,.413,.122,.084),(0,.004,.454,.106,.078),
 (0,.004,.478,.100,.075)],den,'hips',O,fold=.042)
loft('Hem piping',[(0,.003,.338,.153,.106),(0,.003,.343,.154,.108),(0,.003,.348,.153,.106)],
     piping,'hips',O,fold=.042)
ell('Patch pocket',(0,-.081,.491),(.043,.008,.028),piping,upper,O)
for s in (-1,1):
    line(f'Suspender {s}',[(s*.061,-.066,.525),(s*.065,-.052,.561),(s*.066,-.028,.607),
     (s*.066,.014,.617),(s*.066,.051,.598),(s*.063,.084,.559),(s*.063,.088,.540)],.011,den,'chest',O)
    ell(f'Wooden button {s}',(s*.061,-.080,.537),(.011,.006,.011),gold,'chest',O)
    ell(f'Collar {s}',(s*.027,-.048,.604),(.030,.013,.015),cot,'chest','BaseLayers',tilt=s*.28)
ell('Whale embroidery',(-.006,-.091,.493),(.018,.0038,.009),emb,upper,O)
ell('Fluke 1',(.013,-.091,.500),(.009,.003,.0045),emb,upper,O,tilt=-.6)
ell('Fluke 2',(.021,-.091,.501),(.009,.003,.0045),emb,upper,O,tilt=.6)
ell('Whale eye',(-.014,-.095,.496),(.002,.0016,.002),dark,upper,O,res=10)
for name, group in parts.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in group:o.select_set(True)
    bpy.context.view_layer.objects.active=group[0]; bpy.ops.object.join()
    o=bpy.context.object; o.name='Girl_'+name; o.data.name=o.name+'_Mesh'
    sc.cursor.location=(0,0,0); bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    o.parent=rig; o['avatarPart']=name
    o.modifiers.new('Avatar skin','ARMATURE').object=rig
sc.render.fps=30; sc.frame_start=1; sc.frame_end=60
def clip(name,keys):
    rig.animation_data_create(); action=bpy.data.actions.new(name); rig.animation_data.action=action
    for f,values in keys:
        for b in rig.pose.bones:
            b.rotation_mode='XYZ'; b.rotation_euler=tuple(math.radians(v) for v in values.get(b.name,(0,0,0)))
            b.keyframe_insert(data_path='rotation_euler',frame=f,group=b.name)
    rig.animation_data.action=None
    t=rig.animation_data.nla_tracks.new(); t.name=name; t.strips.new(name,1,action)
    return t
idle=clip('Idle',[(1,{}),(30,{'spine':(-2,0,1),'head':(2,0,-3)}),(60,{})])
def plane_rotation(name,degrees):
    axis=rig.data.bones[name].matrix_local.to_3x3().inverted() @ Vector((0,1,0))
    return tuple(math.degrees(v) for v in Quaternion(axis,math.radians(degrees)).to_euler('XYZ'))
def raise_hand(w):
    return {'upper_arm.L':plane_rotation('upper_arm.L',-103),
            'forearm.L':plane_rotation('forearm.L',-17),
            'hand.L':plane_rotation('hand.L',w),'head':(0,-5,-5)}
wave=clip('Wave',[(1,{}),(16,raise_hand(0)),(26,raise_hand(22)),(36,raise_hand(-18)),(46,raise_hand(17)),(60,{})])
sc.frame_set(1)
bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=str(out/'girl.glb'),export_format='GLB',use_selection=True,
    export_animations=True,export_animation_mode='NLA_TRACKS',export_extras=True)
wave.mute=True
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(src/'girl-v1.blend'),compress=True)
if '--render' in sys.argv:
    sc.render.engine='CYCLES'; sc.cycles.samples=48; sc.cycles.use_denoising=False
    sc.render.resolution_x=400; sc.render.resolution_y=500; sc.render.resolution_percentage=100
    sc.view_settings.view_transform='AgX'
    sc.world=bpy.data.worlds.new('Room'); sc.world.use_nodes=True
    bg=sc.world.node_tree.nodes.get('Background'); bg.inputs[0].default_value=(.67,.74,.84,1); bg.inputs[1].default_value=.38
    def aim(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.083))
    bpy.context.object.data.materials.append(mat('Backdrop','d7e2e9'))
    bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=.28,depth=.084,location=(0,0,-.041))
    o=bpy.context.object; o.data.materials.append(mat('Plinth','e6d0a5'))
    b=o.modifiers.new('Roundover','BEVEL'); b.width=.009; b.segments=4
    o.modifiers.new('Normals','WEIGHTED_NORMAL')
    def lamp(n,loc,energy,size,col):
        bpy.ops.object.light_add(type='AREA',location=loc); o=bpy.context.object
        o.name=n; o.data.energy=energy; o.data.shape='DISK'; o.data.size=size; o.data.color=col; aim(o,(0,0,.53))
    lamp('Key',(-1.8,-2.7,2.8),260,2.5,(1,.88,.77))
    lamp('Fill',(2,-1,1.8),135,2.2,(.75,.87,1))
    lamp('Rim',(0,2,2),180,2,(1,.87,.73))
    bpy.ops.object.camera_add(); cam=bpy.context.object; sc.camera=cam
    cam.data.type='ORTHO'; cam.data.ortho_scale=1.23
    for name,deg,f in [('front',0,1),('three-quarter',38,1),('back',160,1),('wave',18,26)]:
        idle.mute=name=='wave'; wave.mute=name!='wave'; sc.frame_set(f)
        a=math.radians(deg); cam.location=(2.8*math.sin(a),-2.8*math.cos(a),1.04)
        aim(cam,(0,0,.477)); sc.render.filepath=str(src/f'view-{name}.png')
        bpy.ops.render.render(write_still=True)
