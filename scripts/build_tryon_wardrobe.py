"""Build five rig-compatible clothing templates in Blender 4.3+, from the canonical girl rig.

From repo root:
blender -b -t 6 --python-exit-code 1 --python scripts/build_tryon_wardrobe.py -- --render
"""
from pathlib import Path
import sys, math
import bpy, bmesh
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
from tryon_girl_shape import P,at
from tryon_wardrobe_accessories import accessories
root=Path.cwd()
asset=root/'public/assets/models/try-on/wardrobe-v1'
art=root/'assets/resources/wardrobe'
for p in (asset,art):p.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(root/'assets/resources/character/girl-v1.blend'))
sc=bpy.context.scene
rig=next(o for o in sc.objects if o.type=='ARMATURE')
sc.frame_set(1); bpy.context.view_layer.update()
base={o.name:o for o in sc.objects if o.type=='MESH'}
for key in ('Girl_Outfit','Girl_BaseLayers'):
    bpy.data.objects.remove(base.pop(key),do_unlink=True)
body=base['Girl_Body']; shoes=base['Girl_Shoes']
avatar_face=base['Girl_Face']; avatar_face.name='Body_Face'; avatar_face['avatarPart']='Body_Face'

# Split the old character mesh by its existing skin weights; preserve all original UVs.
def subset(source,name,predicate):
    ob=source.copy();ob.data=source.data.copy();bpy.context.collection.objects.link(ob)
    ob.name=name;ob.data.name=name
    m=ob.data; state=[predicate({ob.vertex_groups[g.group].name for g in v.groups},v.co) for v in m.vertices]
    bm=bmesh.new();bm.from_mesh(m);bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not state[v.index]],context='VERTS')
    bm.to_mesh(m);bm.free()
    ob['avatarPart']=name
    return ob
isleg=lambda n,co:any(k.startswith(('thigh.','shin.')) for k in n)
core=subset(body,'Body_Core',lambda n,co:not isleg(n,co) and (not any(k.startswith(('forearm.','hand.')) for k in n) or 982-co.z*955>=575))
legs=subset(body,'Body_OriginalCalves',isleg)
bpy.data.objects.remove(body,do_unlink=True)

def color(hex):
    a=[int(hex[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4 for v in a)
def mat(name,hex,rough=.78,metal=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*color(hex),1)
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=m.diffuse_color
    p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    return m
cotton=mat('TEE_Fabric','B9898C'); rose=mat('TEE_Rib','A9767E')
blue=mat('LONG_Fabric','718CA7'); navy=mat('LONG_Rib','5C7895')
gold=mat('SKIRT_Fabric','CE9C64'); ochre=mat('SKIRT_Belt','B98651')
denim=mat('PANTS_Fabric','647D89'); denrim=mat('PANTS_Binding','516875')
puff=mat('PUFFER_Fabric','72978E',.64); puffrib=mat('PUFFER_Binding','4D766D',.72)
zipper=mat('PUFFER_Zipper','D9BE8B',.34,.30)
skin=mat('Base warm skin','EAAE86')
p=skin.node_tree.nodes.get('Principled BSDF')
p.inputs['Emission Color'].default_value=(*color('E6AA83'),1);p.inputs['Emission Strength'].default_value=.21
cream=mat('Base ivory jersey','ECE2D1')
safe=mat('Base cover shorts','D6BA9C')
white=mat('TEE_Embroidery','F4E1D4')
def blend(a,b,y,lo,hi):
    t=max(0,min(1,(y-lo)/(hi-lo)));t=t*t*(3-2*t)
    return {a:1-t,b:t}
def armw(s,y):
    if y<391:return blend('chest','upper_arm.'+s,y,322,392)
    if y>529:return blend('forearm.'+s,'hand.'+s,y,551,597)
    return blend('upper_arm.'+s,'forearm.'+s,y,416,514)
def bodyw(y):
    if y<490:return blend('chest','spine',y,407,514)
    return blend('spine','hips',y,526,612)
def lowerw(s,y):
    if y<697:return blend('hips','thigh.'+s,y,601,695)
    return blend('thigh.'+s,'shin.'+s,y,727,792)
def pos(x,y,d):return ((x-283)/955,(d-776)/955,(982-y)/955)

groups={}
def bind(ob,matl,w,group):
    ob.data.materials.append(matl)
    st={}
    for v in ob.data.vertices:
        for b,k in w(982-v.co.z*955).items():
            if k>1e-6:
                if b not in st:st[b]=ob.vertex_groups.new(name=b)
                st[b].add([v.index],k,'REPLACE')
    groups.setdefault(group,[]).append(ob);return ob

# y, left/right and front/back (same coordinate system as the turnaround).
# A row is a full elliptical ring with the loop UV seam on the back.
def loft(n,rows,matl,w,group,around=48,step=8,detail=None,cap=True):
    y0,y1=rows[0][0],rows[-1][0]
    ys=sorted(set([y0+(y1-y0)*j/max(2,round((y1-y0)/step)) for j in range(max(2,round((y1-y0)/step))+1)]+[r[0] for r in rows]))
    verts=[];faces=[];fuv=[]
    for y in ys:
        l,r,f,b=at(rows,y)
        for i in range(around):
            a=(i/around+.5)*math.tau; q=detail(a,y) if detail else 1
            x=(l+r)*.5+(r-l)*.5*math.sin(a)*q
            d=(f+b)*.5-(b-f)*.5*math.cos(a)*q
            verts.append(pos(x,y,d))
    for j,(a,b) in enumerate(zip(ys,ys[1:])):
        v0=1-(a-y0)/(y1-y0);v1=1-(b-y0)/(y1-y0)
        for i in range(around):
            k=j*around+i;z=j*around+(i+1)%around
            faces.append((k,k+around,z+around,z))
            fuv.append(((i/around,v0),(i/around,v1),((i+1)/around,v1),((i+1)/around,v0)))
    if cap:
        faces.extend([tuple(range(around)),tuple((len(ys)-1)*around+i for i in reversed(range(around)))])
        fuv.extend([tuple((.5+.48*math.sin(i*math.tau/around),.5+.48*math.cos(i*math.tau/around)) for i in order)
                    for order in (range(around),reversed(range(around)))])
    m=bpy.data.meshes.new(n);m.from_pydata(verts,[],faces);m.update()
    uv=m.uv_layers.new(name='UVMap')
    for p,uvs in zip(m.polygons,fuv):
        p.use_smooth=len(p.vertices)==4
        for li,value in zip(p.loop_indices,uvs):uv.data[li].uv=value
    ob=bpy.data.objects.new(n,m);sc.collection.objects.link(ob);return bind(ob,matl,w,group)
def line(n,points,r,matl,w,g):
    cr=bpy.data.curves.new(n,'CURVE');cr.dimensions='3D';cr.resolution_u=5;cr.bevel_depth=r/955;cr.bevel_resolution=2;cr.use_fill_caps=True
    sp=cr.splines.new('BEZIER');sp.bezier_points.add(len(points)-1)
    for bp,co in zip(sp.bezier_points,points):bp.co=pos(*co);bp.handle_left_type=bp.handle_right_type='AUTO'
    o=bpy.data.objects.new(n,cr);sc.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    bpy.ops.object.convert(target='MESH')
    return bind(bpy.context.object,matl,w,g)

vest=[(308,234,335,723,819),(319,217,352,712,824),(341,186,380,691,840),
 (370,175,390,682,842),(430,172,392,677,849),(488,171,395,666,854),
 (535,166,400,664,863),(552,169,398,665,862),(569,175,392,669,858)]
basevest=[(y,l+9,r-9,f+9,b-9) for y,l,r,f,b in vest]
loft('Opaque fitted base jersey',basevest,cream,bodyw,'Base_Top')
loft('Hip cover',[(553,177,390,682,847),(579,168,402,669,863),(620,168,403,665,873),
 (656,173,396,672,868),(682,185,387,687,854)],safe,lambda y:{'hips':1},'Base_Shorts')

# Source reference arm centers ensure the modeled sleeves meet the original hands.
arms={}
for s in ('R','L'):
    p=P['sleeve'+s][2]
    h=P['hand'+s][2]
    arm=[(y,l,r,f,b) for y,l,r,f,b in p if 324<=y<=544]
    if arm[0][0]>324:arm.insert(0,(324,*at(p,324)))
    arm+= [(558,*at(p,558)),(569,*at(h,569)),(580,*at(h,580)),(592,*at(h,592))]
    arms[s]=arm
def armsize(s,y,kind):
    l,r,f,b=at(arms[s],y)
    x=(l+r)*.5;d=(f+b)*.5
    width=(r-l)*.5; dep=(b-f)*.5
    slope=max(0,min(1,(y-489)/90))
    if kind=='skin':
        width=width*.72+1;dep=dep*.72+1
        t=max(0,min(1,(y-551)/33))
        width=width*(1-t)+((r-l)*.5*.94)*t;dep=dep*(1-t)+((b-f)*.5*.90)*t
    else:
        width=max(21,width);dep=max(23,dep)
        gain={'short':1.02,'long':.96,'puff':1.21}[kind]
        width=width*gain;dep=dep*gain
        if kind=='puff':width+=8*(1-slope);dep+=11*(1-slope)
        if y<360:
            # Closed armhole overlaps the body shell near the shoulder pivot.
            x+=(11 if s=='R' else -11)*(1-(y-324)/36)
    return x-width,x+width,d-dep,d+dep
for s in ('L','R'):
    w=lambda y,s=s:armw(s,y)
    for label,y0,y1 in [('Upper',324,446),('Fore',443,595)]:
        loft(f'Body {label} arm {s}',[(y,*armsize(s,y,'skin')) for y in (*range(y0,y1,8),y1)],
             skin,w,'Base_'+label+'Arms',around=36)

def rib(a,y):return 1+.015*math.cos(44*a)
def pleats(a,y):return 1+.072*max(0,min(1,(y-590)/139))*math.cos(a*14+.4)+.015*max(0,min(1,(y-590)/139))*math.cos(a*7)
def quilting(a,y):
    crease=min(abs(y-k) for k in [373,429,486,539,584])
    return 1-.065*math.exp(-(crease/6.2)**2)
for g,name,col,edge,kind in [('short-sleeve','Short sleeve',cotton,rose,'short'),
                             ('long-sleeve','Long sleeve',blue,navy,'long'),
                             ('puffer','Puffer',puff,puffrib,'puff')]:
    if kind=='puff':
        torso=[(302,225,343,716,827),(316,191,373,697,843),(341,160,408,667,860),
              (372,151,420,655,876),(425,150,418,649,880),(486,146,422,644,891),
              (540,141,429,641,902),(584,137,432,636,906),(611,143,426,639,900),(628,148,422,646,892)]
        loft(name+' quilted body',torso,col,bodyw,g,around=64,step=4,detail=quilting)
        for y in (373,429,486,539,584):
            l,r,f,b=at(torso,y)
            pts=[((l+r)/2+(r-l)*.47*math.sin(a),y,(f+b)/2-(b-f)*.47*math.cos(a))
                    for a in [i*math.tau/20 for i in range(21)]]
            line('Quilt stitch',pts,1.2,edge,bodyw,g)
        collar=[(287,229,338,723,825),(296,225,343,717,829),(310,220,346,713,830),(326,215,352,707,837)]
        loft('Padded stand collar',collar,edge,bodyw,g,around=54,cap=False)
        coords=[(285,y,at(torso,y)[2]-2.3) for y in (318,346,393,443,512,576,623)]
        line('Zip tape',coords,4.4,edge,bodyw,g)
        line('Zip track',[(x,y,d-3) for x,y,d in coords],1.6,zipper,bodyw,g)
        line('Zip pull',[(285,341,666),(288,354,665),(286,359,669)],2.7,zipper,bodyw,g)
        for s in (-1,1):
            line('Slanted pocket',[(284+s*67,535,655),(284+s*82,551,668),(284+s*96,581,679)],
                 3.2,edge,bodyw,g)
    else:
        torso=vest if kind=='short' else [(y,l-2,r+2,f-1,b+1) for y,l,r,f,b in vest]
        loft(name+' cotton body',torso,col,bodyw,g,around=64)
        neck=[(304,236,333,726,817),(309,233,336,722,820),(318,225,345,717,824),
              (322,222,347,713,827)]
        loft('Crewneck rib',neck,edge,bodyw,g,cap=False,detail=rib)
        hem=[(y,*at(torso,y)) for y in (544,551,556)]
        hem=[(y,l-2,r+2,f-2,b+2) for y,l,r,f,b in hem]
        loft('Hem binding',hem,edge,bodyw,g,cap=False)
        if kind=='short':
            line('Small embroidered wave',[(242,376,688),(249,373,685),(255,377,684),
                                           (262,379,683),(271,374,682)],2.2,white,bodyw,g)
    for s in ('R','L'):
        w=lambda y,s=s:armw(s,y)
        y1={'short':429,'long':576,'puff':574}[kind]
        prof=[(y,*armsize(s,y,kind)) for y in (*range(324,y1,7),y1)]
        lof=quilting if kind=='puff' else None
        loft(name+' sleeve '+s,prof,col,w,g,step=4 if lof else 7,detail=lof,cap=False)
        cuff=[(y,*armsize(s,y,kind)) for y in (y1-13,y1-4,y1,y1+2)]
        cuff=[(y,l-2,r+2,f-2,b+2) for y,l,r,f,b in cuff]
        loft(name+' cuff '+s,cuff,edge,w,g,cap=False,detail=rib)
# Wide flared skirt with distinct waistband and stitch seam.
sk=[(570,164,407,657,872),(589,157,412,651,880),(616,144,423,645,887),
    (659,119,447,628,902),(699,95,469,611,916),(738,86,482,599,927)]
lw=lambda y:{'hips':1}
loft('A-line pleated skirt',sk,gold,lw,'skirt',around=112,step=4,detail=pleats,cap=False)
loft('Skirt elastic',[(563,160,410,652,873),(568,156,414,650,876),
    (584,154,415,648,883),(591,154,414,648,883)],ochre,lw,'skirt',around=72,cap=False,detail=rib)

# A hip ring branches into two legs. The shared crotch edge is a single seam,
# rather than a flat waist shell placed on top of cylinders.
hiprows=[(556,169,400,659,872),(563,165,405,656,876),(587,160,409,651,880),
 (611,158,411,648,883),(629,159,410,649,880)]
loft('Trouser high waist',hiprows,denim,lw,'trousers',around=64,cap=False)
loft('Pants elastic waist',[(554,168,402,657,874),(562,164,407,653,878),
    (578,159,411,648,882),(583,160,409,650,880)],denrim,lw,'trousers',around=64,cap=False,detail=rib)
for s,side in [('L',1),('R',-1)]:
    b=P['leg'+s][2]
    def legrow(y):
        l,r,f,a=at(b,y)
        cx=(l+r)*.5+side*2
        rx=56 if y<738 else 54-(y-738)*.055
        center=(f+a)*.5
        dz=60 if y<738 else 54-(y-738)*.025
        return cx,rx,center,dz
    n=64;ny=38
    verts=[];faces=[];uv=[]
    _,l,r,f,bk=hiprows[-1];hc=(l+r)/2;hd=(f+bk)/2
    for j in range(ny+1):
        t=j/ny
        for i in range(n):
            a=i/n*math.tau
            if i<=n//2:
                x=hc+side*(r-l)/2*math.sin(a); y=629; d=hd-(bk-f)/2*math.cos(a)
            else:
                x=hc; y=629+49*(-math.sin(a))**.7; d=hd-(bk-f)/2*math.cos(a)
            if t<=.34:
                v=t/.34
                # Introduce fabric under the seat without a hard horizontal ledge.
                cx,rx,dc,dz=legrow(722)
                x1=cx+side*rx*math.sin(a); d1=dc-dz*math.cos(a)
                x=x*(1-v)+x1*v; d=d*(1-v)+d1*v; y=y*(1-v)+722*v
            else:
                y=722+(894-722)*(t-.34)/.66
                cx,rx,dc,dz=legrow(y);x=cx+side*rx*math.sin(a);d=dc-dz*math.cos(a)
            verts.append(pos(x,y,d))
    for j in range(ny):
        for i in range(n):
            k=j*n+i; z=j*n+(i+1)%n
            face=(k,k+n,z+n,z); coords=((i/n,1-j/ny),(i/n,1-(j+1)/ny),((i+1)/n,1-(j+1)/ny),((i+1)/n,1-j/ny))
            faces.append(face if side==1 else tuple(reversed(face)))
            uv.append(coords if side==1 else tuple(reversed(coords)))
    mesh=bpy.data.meshes.new('Split trouser leg '+s);mesh.from_pydata(verts,[],faces);mesh.update()
    lay=mesh.uv_layers.new(name='UVMap')
    for poly,uvs in zip(mesh.polygons,uv):
        poly.use_smooth=True
        for k,xy in zip(poly.loop_indices,uvs):lay.data[k].uv=xy
    ob=bpy.data.objects.new(mesh.name,mesh);sc.collection.objects.link(ob)
    w=lambda y,s=s:lowerw(s,y)
    bind(ob,denim,w,'trousers')
    cx,rx,dc,dz=legrow(892)
    l,r,f,b=cx-rx,cx+rx,dc-dz,dc+dz
    loft('Rolled cuff '+s,[(878,l-2,r+2,f-1,b+1),(884,l-3,r+3,f-2,b+2),
        (895,l-3,r+3,f-2,b+2),(899,l-1,r+1,f,b)],denrim,w,'trousers',around=56,cap=False)

socks,mary=accessories(shoes,mat,color,loft,line,bind,pos,asset,sc)

# Join each independent asset into one named skin, retaining material slots and UVs.
built={}
for name,items in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in items:o.select_set(True)
    bpy.context.view_layer.objects.active=items[0];bpy.ops.object.join()
    o=bpy.context.object;o.name=name if name.startswith('Base_') else 'Garment_'+name
    o.data.name=o.name
    if name=='trousers':
        bm=bmesh.new();bm.from_mesh(o.data)
        bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.000002)
        bm.to_mesh(o.data);bm.free()
    o.parent=rig;o.modifiers.new('Shared GirlRig skin','ARMATURE').object=rig
    o['wardrobePart']=name
    built[name]=o
# Keep the wardrobe geometry generated from its original design. Bring in
# only the reviewed head components and facial shape-key animation.
from sync_tryon_wardrobe_face import sync_head
avatar_face=sync_head(root/'assets/resources/character/girl-facefit.blend',rig,avatar_face,core)
baseobjs=[core,legs,socks,avatar_face,*[o for n,o in built.items() if n.startswith('Base_')]]
garments={n:o for n,o in built.items() if not n.startswith('Base_')}
garments['mary-jane']=mary
assert len(garments)==8
sc.frame_set(1)
tracks=[t for owner in (rig,avatar_face.data.shape_keys) for t in owner.animation_data.nla_tracks]
for t in tracks:t.mute=t.name!='Idle'
def export(path,objects,anim):
    bpy.ops.object.select_all(action='DESELECT')
    for o in [rig,*objects]:o.select_set(True)
    bpy.context.view_layer.objects.active=rig
    if anim:
        for t in tracks:t.mute=False
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,
        export_animations=anim,export_animation_mode='NLA_TRACKS',export_extras=True)
    for t in tracks:t.mute=t.name!='Idle'
export(asset/'base.glb',baseobjs,True)
for n,o in garments.items():export(asset/(n+'.glb'),[o],False)

def look(top,bottom,outer=None,shoes='mary-jane',hat=None):
    for n,o in garments.items():
        o.hide_render=n not in {bottom,outer if outer else top,shoes,hat};o.hide_set(o.hide_render)
    layers={'Base_Top':bool(top or outer),'Base_UpperArms':bool(top or outer),
            'Base_ForeArms':bool(outer or top=='long-sleeve'),'Base_Shorts':bottom=='trousers','Base_SockedFeet':bool(shoes)}
    for n,h in layers.items():built[n].hide_render=h;built[n].hide_set(h)
    legs.hide_render=bottom=='trousers';legs.hide_set(legs.hide_render)
look('short-sleeve','skirt')
bpy.ops.object.select_all(action='DESELECT')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(art/'wardrobe-v1.blend'),compress=True)

if '--render' in sys.argv:
    sc.render.engine='CYCLES';sc.cycles.samples=20;sc.cycles.use_denoising=False
    sc.render.resolution_x=335;sc.render.resolution_y=540;sc.render.resolution_percentage=100
    sc.render.image_settings.color_mode='RGBA';sc.render.film_transparent=True
    sc.view_settings.view_transform='Standard'
    sc.world=bpy.data.worlds.new('Wardrobe light');sc.world.use_nodes=True
    bg=sc.world.node_tree.nodes.get('Background');bg.inputs[0].default_value=(.87,.81,.75,1);bg.inputs[1].default_value=.64
    def aim(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
    for loc,en,size,tint in [((-1.6,-2.7,2.35),110,3,(1,.96,.89)),((1.8,-1.6,1.7),55,2.7,(.93,.96,1)),((-1,2,1.5),70,2.4,(1,.91,.84))]:
        bpy.ops.object.light_add(type='AREA',location=loc);l=bpy.context.object
        l.data.energy=en;l.data.size=size;l.data.color=tint;aim(l,(0,0,.52))
    bpy.ops.object.camera_add();c=bpy.context.object;sc.camera=c;c.data.type='ORTHO';c.data.ortho_scale=1.10
    looks=[('tee-skirt','short-sleeve','skirt',None,8,1),('tee-trousers','short-sleeve','trousers',None,12,1),
        ('long-skirt','long-sleeve','skirt',None,-14,1),('long-trousers','long-sleeve','trousers',None,18,1),
        ('puffer-front','long-sleeve','trousers','puffer',18,1),('puffer-wave','short-sleeve','trousers','puffer',25,26),
        ('puffer-back','long-sleeve','trousers','puffer',170,1),('tee-wave','short-sleeve','skirt',None,-18,26),
        ('long-wave','long-sleeve','trousers',None,18,26),('floral-swatch','short-sleeve','skirt',None,-13,1),
        ('hat-front','long-sleeve','trousers','puffer',0,1,'canvas-sneaker','knit-beanie'),
        ('hat-profile','long-sleeve','trousers','puffer',90,1,'canvas-sneaker','knit-beanie'),
        ('hat-back','long-sleeve','trousers','puffer',180,1,'canvas-sneaker','knit-beanie'),
        ('hat-wave','short-sleeve','skirt',None,17,26,'canvas-sneaker','knit-beanie'),
        ('shoe-mary','short-sleeve','skirt',None,35,1,'mary-jane',None),
        ('shoe-canvas','short-sleeve','skirt',None,35,1,'canvas-sneaker',None),
        ('shoe-socks','short-sleeve','skirt',None,35,1,None,None)]
    for nm,top,bottom,outer,az,fr,*extras in looks:
        look(top,bottom,outer,*extras)
        # Same skirt mesh; change only its fabric channel in the last preview.
        if nm=='floral-swatch':
            nt=gold.node_tree
            tx=nt.nodes.new('ShaderNodeTexImage')
            tx.image=bpy.data.images.load(str(asset/'swatch-floral.png'))
            nt.links.new(tx.outputs['Color'],nt.nodes.get('Principled BSDF').inputs['Base Color'])
        for t in tracks:t.mute=t.name!=('Idle' if fr==1 else 'Wave')
        sc.frame_set(fr)
        ang=math.radians(az)
        c.location=(2.8*math.sin(ang),-2.8*math.cos(ang),.63);aim(c,(0,0,.51))
        c.data.ortho_scale=1.21 if fr!=1 else 1.10
        c.data.shift_x=.06 if fr!=1 else 0
        if nm in ('hat-front','hat-profile','hat-back'):
            c.location.z=.947;aim(c,(0,0,.947));c.data.ortho_scale=.45
            sc.render.resolution_x=460;sc.render.resolution_y=475
        elif nm.startswith('shoe-'):
            c.location.z=.115;aim(c,(0,0,.115));c.data.ortho_scale=.36
            sc.render.resolution_x=460;sc.render.resolution_y=365
        else:sc.render.resolution_x=335;sc.render.resolution_y=540
        sc.render.filepath=str(art/f'view-{nm}.png');bpy.ops.render.render(write_still=True)
