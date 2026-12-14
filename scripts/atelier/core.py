"""Reconstruction space is measured on the 1536 by 1024 turnaround, in pixels."""
from pathlib import Path
import bpy, math, sys
import numpy as np
from mathutils import Vector, Quaternion, Euler, Matrix
from math import sin, cos, pi, tau, sqrt, exp, atan2, radians

ROOT=Path(__file__).resolve().parents[2]
ART=ROOT/'assets/resources/character'
OUT=ROOT/'public/assets/models/try-on/atelier-v3'
WORK=ROOT/'preview/atelier'
WORK.mkdir(parents=True,exist_ok=True)
U=1/956
def pos(p):return (U*p[0],U*(p[1]-774),U*(984-p[2]))
def group(name):
    c=bpy.data.collections.get(name)
    if not c:
        c=bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(c)
    return c
def add(name,data,g):
    o=bpy.data.objects.new(name,data)
    group(g).objects.link(o)
    return o
def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    sc=bpy.context.scene
    sc.view_settings.view_transform='Standard'
    sc.render.fps=24
    sc.frame_end=144
    sc.unit_settings.system='METRIC'
    return sc
def side(s):return '.L' if s>0 else '.R'
def skeleton():
    r=add('Atelier',bpy.data.armatures.new('Atelier | 1 m'),'01  骨架')
    bpy.context.view_layer.objects.active=r
    r.select_set(True)
    r.show_in_front=True
    bpy.ops.object.mode_set(mode='EDIT')
    bones=r.data.edit_bones
    def bone(n,a,b,p=None):
        e=bones.new(n)
        e.head,e.tail=pos(a),pos(b)
        if p:e.parent=bones[p]
        return e
    bone('root',(0,774,981),(0,774,905))
    bone('hips',(0,774,595),(0,774,501),'root')
    bone('spine',(0,774,501),(0,776,411),'hips')
    bone('chest',(0,776,411),(0,776,315),'spine')
    bone('neck',(0,776,315),(0,778,278),'chest')
    bone('head',(0,778,278),(0,783,53),'neck')
    bone('jaw',(0,779,218),(0,677,270),'head')
    for s in (1,-1):
        k=side(s)
        bone('eye'+k,(s*35,695,169),(s*35,674,169),'head')
        bone('curl'+k,(s*95,857,197),(s*153,869,256),'head')
        bone('collar'+k,(0,776,332),(s*100,777,351),'chest')
        bone('upper_arm'+k,(s*100,777,351),(s*155,780,467),'collar'+k)
        bone('forearm'+k,(s*155,780,467),(s*201,766,570),'upper_arm'+k)
        bone('hand'+k,(s*201,766,570),(s*212,758,611),'forearm'+k)
        for i in range(5):
            d=737+i*14
            bone(('thumb','index','middle','ring','little')[i]+k,(s*(193 if not i else 213),d,591 if not i else 609),(s*(191 if not i else 202),d,621 if not i else 650-abs(i-2)*4),'hand'+k)
        bone('thigh'+k,(s*53,774,573),(s*60,758,764),'hips')
        bone('shin'+k,(s*60,758,764),(s*66,782,902),'thigh'+k)
        bone('foot'+k,(s*66,782,902),(s*66,713,953),'shin'+k)
        bone('toe'+k,(s*66,713,953),(s*66,671,958),'foot'+k)
    bpy.ops.object.mode_set(mode='OBJECT')
    r.select_set(False)
    return r
def ref():
    o=add('turnaround.webp',None,'00   原图标定')
    o.empty_display_type='IMAGE'
    o.data=bpy.data.images.load(str(ART/'turnaround.webp'))
    o.empty_display_size=1536*U
    o.location=(0,.4,472*U)
    o.rotation_euler=(pi/2,0,0)
    o.color[3]=.64
    o.use_empty_image_alpha=True
    o.hide_select=True
    return o
def show(tag,title,h=.50,d=1.55,yaw=0,mode='soft'):
    sc=bpy.context.scene
    sc.name=title
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK/(tag+'.blend')),compress=False,copy=True)
    (WORK/'stage.txt').write_text(f'{tag} {h} {d} {yaw} {mode}',encoding='utf8')
    print('STAGE',tag,title,flush=True)

def clamp(a):return min(1.,max(0.,a))
def sm(x,a,b):
    t=clamp((x-a)/(b-a))
    return t*t*(3-2*t)
def ga(x,a):return exp(-(x/a)**2)
def sgn(x,n):return math.copysign(abs(x)**n,x)
def grad(table,t):
    if t<=table[0][0]:return table[0][1:]
    if t>=table[-1][0]:return table[-1][1:]
    k=next(i for i,a in enumerate(table) if a[0]>=t)
    a,b=table[k-1],table[k]
    l,r=table[max(0,k-2)],table[min(len(table)-1,k+1)]
    d=b[0]-a[0]
    f=(t-a[0])/d
    return [(1-f*f*(3-2*f))*a[j]+f*f*(3-2*f)*b[j]+d*f*(1-f)*(
        (1-f)*(b[j]-l[j])/(b[0]-l[0])-f*(r[j]-a[j])/(r[0]-a[0])) for j in range(1,len(a))]
def between(a,b,f):
    f=clamp(f)
    return {a:1-f,b:f}
def rgb(c):
    x=np.array(list(bytes.fromhex(c)))/255
    return tuple(np.where(x<.04045,x/12.92,((x+.055)/1.055)**2.4))
def mat(name,c='fffafa',tex=None,light=.10,rough=.72):
    if name in bpy.data.materials:return bpy.data.materials[name]
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*rgb(c),1)
    m.use_nodes=True
    nt=m.node_tree
    p=nt.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*rgb(c),1)
    p.inputs['Roughness'].default_value=rough
    p.inputs['Specular IOR Level'].default_value=.16
    p.inputs['Emission Color'].default_value=(*rgb(c),1)
    p.inputs['Emission Strength'].default_value=light
    if tex:
        t=nt.nodes.new('ShaderNodeTexImage')
        t.image=tex
        t.location=(-380,280)
        for key in ['Base Color','Emission Color']:nt.links.new(t.outputs['Color'],p.inputs[key])
        nt.nodes.active=t
    return m
class Net:
    def __init__(self):
        self.points=[]
        self.uv=[]
        self.weights=[]
        self.faces=[]
        self.morphs={}
    def point(self,p,w,uv=(0,0)):
        k=len(self.points)
        self.points.append(pos(p))
        self.uv.append(uv)
        self.weights.append({w:1.} if isinstance(w,str) else w)
        return k
    def join(self,a,b,flip=False):
        for i in range(len(a)-1):
            f=(a[i],b[i],b[i+1],a[i+1])
            self.faces.append(f[::-1] if flip else f)
    def grid(self,n,m,fn,w,flip=False,caps=False):
        rows=[]
        for j in range(m+1):
            row=[]
            for i in range(n+1):
                u,v=i/n,j/m
                p=fn(u,v)
                row.append(self.point(p,w(p) if callable(w) else w,(u,1-v)))
            if j:self.join(rows[-1],row,flip)
            rows.append(row)
        if caps:
            for loop,rv in ((rows[0],flip),(rows[-1],not flip)):
                self.faces.append(tuple(loop[::-1] if rv else loop))
        return rows
    def ball(self,c,r,w,n=20,m=12,spin=0,expo=1,uv=None):
        def sphere(u,v):
            f=(v-.5)*pi*.999
            a,b=sgn(cos(f),expo),sgn(sin(f),expo)
            x,z=r[0]*sgn(sin(u*tau),expo)*a,r[2]*b
            return (c[0]+x*cos(spin)-z*sin(spin),c[1]-r[1]*sgn(cos(u*tau),expo)*a,c[2]+x*sin(spin)+z*cos(spin))
        rows=self.grid(n,m,sphere,w,caps=True)
        if uv:
            for row in rows:
                for i in row:self.uv[i]=uv(self.points[i])
    def path(self,points,w,n=8,steps=24,up=(0,1,0),aspect=1):
        table=[(i,*p) for i,p in enumerate(points)]
        path=[grad(table,(len(points)-1)*i/steps) for i in range(steps+1)]
        rows=[]
        axis=Vector(up)
        for i,p in enumerate(path):
            center=Vector(p[:3])
            v=(Vector(path[min(i+1,steps)][:3])-Vector(path[max(i-1,0)][:3])).normalized()
            normal=axis.cross(v)
            if normal.length<1e-6:normal=v.orthogonal()
            normal.normalize()
            axis=v.cross(normal).normalized()
            row=[]
            for a in range(n+1):
                angle=tau*a/n
                q=center+max(.018,p[3])*(normal*cos(angle)+axis*(aspect*sin(angle)))
                row.append(self.point(q,w(q) if callable(w) else w,(a/n,i/steps)))
            if rows:self.join(rows[-1],row)
            rows.append(row)
        self.faces.extend([tuple(rows[0]),tuple(rows[-1][::-1])])
    def out(self,name,g,material,rig=None,part=True):
        if not self.points:return
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(self.points,[],self.faces)
        mesh.update()
        mesh.polygons.foreach_set('use_smooth',np.ones(len(mesh.polygons),dtype=bool))
        layer=mesh.uv_layers.new(name='UVMap')
        vi=np.empty(len(mesh.loops),np.int32)
        mesh.loops.foreach_get('vertex_index',vi)
        layer.data.foreach_set('uv',np.asarray(self.uv,dtype='f')[vi].ravel())
        o=add(name,mesh,g)
        mesh.materials.append(material)
        if part:o['avatarPart']=name
        if rig:
            o.parent=rig
            mod=o.modifiers.new('Atelier','ARMATURE')
            mod.object=rig
            by={}
            for i,row in enumerate(self.weights):
                for k,w in row.items():
                    if w>0:by.setdefault(k,{}).setdefault(round(w,5),[]).append(i)
            for k,chunks in by.items():
                vgroup=o.vertex_groups.new(name=k)
                for w,ii in chunks.items():vgroup.add(ii,w,'REPLACE')
        if self.morphs:
            o.shape_key_add(name='Basis')
            for label,val in self.morphs.items():
                key=o.shape_key_add(name=label,from_mix=False)
                key.value=0
                for j,p in val.items():key.data[j].co=pos(p)
        return o

def fields(w,h):
    return np.meshgrid((np.arange(w,dtype='f')+.5)/w,(np.arange(h,dtype='f')+.5)/h)
def color(s):return np.array(list(bytes.fromhex(s)),dtype='f')
def soft(x,a,b):
    f=np.clip((x-a)/(b-a),0.,1.)
    return f*f*(3.-2.*f)
def bell(x,k):return np.exp(-(x/k)**2)
def tint(a,b,f):return a+(b-a)*np.asarray(f)[...,None]
def tex(name,col):
    height,width,_=col.shape
    im=bpy.data.images.new(name,width=width,height=height,alpha=False)
    data=np.ones((height,width,4),dtype='f')
    data[:,:,:3]=np.clip(col[::-1]/255.,0,1)
    im.pixels.foreach_set(data.ravel())
    im.update()
    im.filepath_raw='//'+name+'.png'
    im.pack()
    return im
_pixels=None
def source(u,v):
    global _pixels
    if _pixels is None:
        im=bpy.data.images.load(str(ART/'turnaround.webp'))
        buf=np.empty((1024,1536,4),dtype='f')
        im.pixels.foreach_get(buf.ravel())
        _pixels=buf[::-1,:,:3]*255.
        bpy.data.images.remove(im)
    u,v=np.clip(u,0,1534.9),np.clip(v,0,1022.9)
    i,j=np.int32(u),np.int32(v)
    return tint(tint(_pixels[j,i],_pixels[j,i+1],u-i),tint(_pixels[j+1,i],_pixels[j+1,i+1],u-i),v-j)
def pix(v):
    return (v[0]/U,v[1]/U+774,984-v[2]/U)
