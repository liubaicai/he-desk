"""Fit the archived V3 chestnut hair to the V4.3 portrait (NumPy + Pillow)."""
from io import BytesIO
import json
from pathlib import Path
import struct

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / 'public/assets/models/try-on/atelier-v3'
PI = np.pi
sin, cos = np.sin, np.cos


def unit(a):
    return a / np.maximum(1e-10, np.linalg.norm(a, axis=-1, keepdims=True))


def smooth(x):
    t = np.clip(x, 0, 1)
    return t*t*(3-2*t)


class Model:
    """Read tightly packed Blender buffers from the two checked-in portraits."""
    def __init__(self, path):
        b = path.read_bytes()
        n = struct.unpack_from('<I', b, 12)[0]
        self.doc = json.loads(b[20:20+n])
        self.data = memoryview(b)[28+n:]
        self.parts = {o['name']: self.doc['meshes'][o['mesh']]['primitives'][0]
                      for o in self.doc['nodes'] if 'mesh' in o}

    def view(self, i):
        v = self.doc['bufferViews'][i]
        assert not v.get('byteStride')
        start = v.get('byteOffset', 0)
        return self.data[start:start+v['byteLength']]

    def values(self, i):
        a = self.doc['accessors'][i]
        kind = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']]
        return np.frombuffer(self.view(a['bufferView']), kind, offset=a.get('byteOffset', 0)).reshape(a['count'], -1)

    def attr(self, part, key):
        return self.values(self.parts[part]['attributes'][key]).astype(float)

    def image(self, part):
        material = self.doc['materials'][self.parts[part]['material']]
        tx = material['pbrMetallicRoughness']['baseColorTexture']['index']
        image = self.doc['images'][self.doc['textures'][tx]['source']]
        return Image.open(BytesIO(self.view(image['bufferView']))).convert('RGB')


class Scalp:
    # Use ellipsoid coordinates to fit the actual head, including the flat brow
    # and the narrowing nape. Ignore the ears when sampling the sideburns.
    center = np.array([0, 878, -10])
    axes = np.array([106, 133, 131])

    def __init__(self, base):
        p = base.attr('Body_Face', 'POSITION')*1000
        x, y, z = p.T
        p = p[(y > 737) & ~((abs(x) > 97) & (y < 858) & (z > -43))]
        a, b, radius = self.coords(p)
        # Smooth periodic, bilinearly splatted radial corrections in millimetres.
        w, h = 128, 56
        self.scale = np.array([w/(2*PI), h/PI])
        u, v = self.scale[:, None]*[a+PI, b]
        field = np.zeros((2, h+1, w))
        for du in (0, 1):
            for dv in (0, 1):
                col, row = u.astype(int)+du, v.astype(int)+dv
                weight = (1-abs(u-col))*(1-abs(v-row))
                np.add.at(field[0], (row, col%w), weight*radius)
                np.add.at(field[1], (row, col%w), weight)
        for axis in (1, 2, 1, 2):
            lo, hi = np.roll(field, 1, axis), np.roll(field, -1, axis)
            if axis == 1:
                lo[:, 0] = field[:, 0]
                hi[:, -1] = field[:, -1]
            field = (lo+2*field+hi)/4
        size, weight = field
        self.rad = np.divide(size, weight, out=np.ones_like(size), where=weight>0)
        self.rad[0] = 1
        self.rad = np.concatenate([self.rad, self.rad[:, :1]], axis=1)

    def coords(self, p):
        q = (p-self.center)/self.axes
        x, y, z = np.moveaxis(q, -1, 0)
        return np.arctan2(x, z), np.arctan2(np.hypot(x, z), y), np.linalg.norm(q, axis=-1)

    def at(self, a, b, lift):
        u = (a+PI) % (2*PI)*self.scale[0]
        v = b*self.scale[1]
        i, j = u.astype(int), v.astype(int)
        r = self.rad
        rad = ((1-v+j)*((1-u+i)*r[j,i]+(u-i)*r[j,i+1]) +
               (v-j)*((1-u+i)*r[j+1,i]+(u-i)*r[j+1,i+1]))
        d = np.stack([sin(b)*sin(a), cos(b), sin(b)*cos(a)], -1)
        return self.center+d*(self.axes*rad[...,None]+np.asarray(lift)[...,None])


class Style:
    def __init__(self, name, scalp, v3):
        self.style, self.scalp, self.v3 = name, scalp, v3
        self.rng = np.random.default_rng(43)
        self.points, self.faces, self.tex, self.tint, self.normals = [], [], [], [], []
        self.count = 0
        # Keep alpha in the texture so gltfio and Three.js both apply it
        # to the final colour, including specular highlights along the edge.
        self.atlas = Image.new('RGBA', (1792, 1024), 'white')
        hair = v3.image('Head_Hair')
        t = np.linspace(0,1,768)[:,None]**(1/1.55)
        a = np.linspace(-PI,PI,1792)[None,:]
        alpha = (.93-.06*cos(a))*(1-smooth((t-.71)/.29))
        hair.putalpha(Image.fromarray(np.round(alpha*255).astype('uint8')))
        self.atlas.paste(hair)
        fade = np.linspace(0,1,224)[:,None]*np.ones((1,224))
        swatch = Image.new('RGB',(224,224),'white')
        swatch.putalpha(Image.fromarray(np.round(fade*255).astype('uint8')))
        self.atlas.paste(swatch,(1552,784))

    def add(self, p, faces, normals, uv, colour):
        self.faces.append(faces.astype(np.int64).ravel()+self.count)
        self.points.append(p)
        self.normals.append(normals)
        self.tex.append(uv/[1792, 1024])
        self.tint.append(np.broadcast_to(colour, (len(p), 4)))
        self.count += len(p)

    def surface(self, p, uv, rgba):
        rows, cols = p.shape[:2]
        i = np.arange(rows*cols).reshape(rows, cols)[:-1,:-1].ravel()
        f = i[:,None]+[0,cols,1, 1,cols,cols+1]
        dy, dx = np.gradient(p, axis=(0,1))
        self.add(p.reshape(-1,3), f, unit(np.cross(dy,dx)).reshape(-1,3),
                 np.broadcast_to(uv, (rows,cols,2)).reshape(-1,2),
                 np.broadcast_to(rgba, (rows,cols,4)).reshape(-1,4))

    def edge(self, a):
        # Angles from the crown. The part is just to the right of centre.
        x = np.abs(np.arctan2(sin(a), cos(a)))
        b = np.interp(x, [0,.38,.70,.99,1.26,1.44,1.63,1.82,2.12,2.44,PI],
                      [1.18,1.20,1.28,1.45,1.82,1.72,1.71,1.87,2.17,2.33,2.37])
        if self.style == 'twins':
            b += .17*np.exp(-((x-2.14)/.30)**2)
        part = .04 if self.style == 'bob' else .12
        return b-part*np.exp(-((a-.22)/.21)**2)+.018*sin(13*a)+.009*sin(29*a)

    def cap(self):
        t, u = np.mgrid[0:1:51j, 0:1:193j]
        a = (u-.5)*2*PI
        b = .0001+t*self.edge(a)
        lift = 1.8+4.4*sin(t*PI)**.83+1.6*sin(3*a+2*t)*sin(t*PI)
        lift -= 1.8*np.exp(-((a-.22)/.15)**2)*sin(t*PI)
        p = self.scalp.at(a,b,lift)
        sweep = .07 if self.style == 'bob' else .2
        # Bend the front texture away from the part. Keep both ends of the
        # atlas fixed so the colour stays continuous across the back seam.
        flow = sweep*sin(PI*t)*np.exp(-((a-.15)/.84)**2)
        uv = np.stack([(u+flow/(2*PI))*1790+1, 766*t**1.55+1], -1)
        self.surface(p,uv,[1,1,1,1])

    def fringe(self):
        # Fine, individually tapered ribbons follow the forehead, with room
        # between locks for skin to show through. Use the V3 side part on curls.
        locks = [(.19,-.65,1.41),(.23,-.49,1.35),(.26,-.35,1.36),(.27,-.16,1.28),
                 (.29,-.01,1.22),(.32,.58,1.30),(.36,.79,1.42),(-.31,-.86,1.48)]
        if self.style == 'bob':
            locks = [(a*.83+.13, a, 1.32+.065*a*a+.037*sin(15*a)) for a in np.linspace(-.78,.78,11)]
        if self.style == 'buns':
            locks = [(s*.12,s*a,b) for s in (-1,1) for a,b in [(.34,1.20),(.52,1.26),(.71,1.32),(.84,1.4)]]
        ts = np.linspace(0,1,16)
        for start,end,limit in locks:
            for j in range(13):
                t = ts
                a = start+(end-start)*t**1.77+(j-6)*.012+.015*sin(t*5+j*.4)
                b = .42+(limit+self.rng.normal(0,.044)-.42)*t
                self.wisp(a,b,t,3.1 if j in (3,7,10) else self.rng.uniform(.28,1.1))
        for j in range(264):
            angle = 2*PI*((j+self.rng.random())/264-.5)
            if abs(angle)<.73:
                continue
            t = ts
            a = angle-.22*np.sign(angle)*(1-t)+.035*sin(5*t+j)
            b = .58+(self.edge(angle)+self.rng.uniform(-.07,.12)-.58)*t
            if self.style == 'twins' and abs(angle)>1.54:
                gather = smooth((t-.26)/.74)*np.exp(-((abs(angle)-2.13)/.8)**2)
                a += (np.sign(angle)*2.09-a)*gather
                b += (1.97-b)*gather
            self.wisp(a,b,t,self.rng.uniform(.26,1.42))

    def wisp(self,a,b,t,width):
        lift = 1.4+6.2*sin(PI*t)**.75+self.rng.uniform(-.8,1.1)
        q = self.scalp.at(a,b,lift)
        normal = unit(q-self.scalp.center)
        side = unit(np.cross(normal,np.gradient(q,axis=0)))
        w = width*(.012+sin(PI*t)**.85)*(.98-.45*t)
        p = q[:,None,:]+w[:,None,None]*side[:,None,:]*np.array([-1,1])[None,:,None]
        tint = np.array([.26,.108,.053])*self.rng.uniform(.48,1.35)
        alpha = (.47 if width>1.6 else .64)*sin(PI*t)**.42
        uv = np.stack([np.full_like(t,1664),785+alpha*222],-1)
        self.surface(p,uv[:,None,:],[*tint,1])

    def gather(self):
        # Fan a few loose strands out over the scalp where each V3 tie sits.
        t = np.linspace(0,1,16)
        for s in (-1,1):
            for j in range(56):
                phi = self.rng.uniform(-2.62,.5)
                a = s*(2.09+(.52-.48*t)*cos(phi)+.075*sin(t*PI))
                b = 1.95+(.48-.45*t)*sin(phi)-.16*(1-t)
                q = self.scalp.at(a,b,1.7+11*t**2)
                side = unit(np.cross(q-self.scalp.center,np.gradient(q,axis=0)))
                w = (1.3+.8*sin(j*4))*(.02+sin(PI*t)**.6)
                p = q[:,None,:]+(w[:,None]*side)[:,None,:]*np.array([-1,1])[None,:,None]
                self.surface(p, [1664,889], [.15,.061,.032,1])

    def original(self, name, slot):
        # Fit the original curled tips, ties and bow. Atlas packing keeps a
        # single skinned primitive for both Filament and Three.js.
        pos = self.v3.attr(name, 'POSITION')*1000
        normal = self.v3.attr(name, 'NORMAL')
        uv = self.v3.attr(name, 'TEXCOORD_0')
        x, y, z = pos.T
        if name == 'Head_Bow':
            center = np.array([-81,940,85])
            a,b,_ = self.scalp.coords(center)
            pos = (pos-center)*.72+self.scalp.at(a,b,10)
        else:
            x[:] = np.sign(x)*(93+.76*(abs(x)-100))
            y[:] = 825+.74*(y-821)
            z[:] = -76+.76*(z+86)
        offset = np.array([slot*256,768])
        self.atlas.paste(self.v3.image(name).resize((256,256),Image.Resampling.LANCZOS),tuple(offset))
        self.add(pos,self.v3.values(self.v3.parts[name]['indices']),normal,
                 offset+2+uv*252, [1,1,1,1])

    def buns(self):
        t,u = np.mgrid[0:1:17j,0:1:9j]
        for s in (-1,1):
            for j in range(14):
                phase = j*2.4+3.8*t
                r = (14+6*sin(j*3.24))*sin(PI*t)**.66
                x = s*(68+14*t+r*cos(phase))
                y = 964+57*t-5*cos(phase)*sin(PI*t)
                z = -45+r*sin(phase)
                q = np.stack([x,y,z],-1)
                tangent = unit(np.gradient(q,axis=0))
                side = unit(np.cross(tangent,[0,0,1]))
                axis = np.cross(side,tangent)
                radius = (5.9+1.9*cos(j))*(.01+sin(t*PI)**.51)
                p = q+radius[...,None]*(side*cos(u*2*PI)[...,None]+axis*sin(u*2*PI)[...,None])
                uv = np.stack([68+121*u+42*sin(j),70+355*t],-1)
                self.surface(p,uv,[1,.95,.89,1])

    def save(self):
        template = Model(DIR/'cardigan.glb')
        doc = template.doc
        skin, = doc['skins']
        bind = template.values(skin['inverseBindMatrices'])
        head = next(i for i,j in enumerate(skin['joints']) if doc['nodes'][j]['name']=='head')
        node, = [o for o in doc['nodes'] if 'mesh' in o]
        node.pop('extras',None)
        node['name'] = 'Hair_'+self.style
        data = bytearray()
        views, accessors = [], []

        def block(raw):
            views.append(dict(buffer=0,byteOffset=len(data),byteLength=len(raw)))
            data.extend(raw)
            data.extend(bytes(-len(data)%4))
            return len(views)-1

        def attr(values,kind='VEC3',dtype='<f4',**options):
            v = np.array(values,dtype=dtype)
            component = {'<f4':5126,'<u2':5123,'u1':5121}[dtype]
            accessors.append(dict(bufferView=block(v.tobytes()),componentType=component,count=len(v),type=kind,**options))
            return len(accessors)-1

        skin['inverseBindMatrices'] = attr(bind,'MAT4')
        pos = (np.vstack(self.points)*.001).astype('<f4')
        normals = np.vstack(self.normals)
        assert len(pos)<65536 and np.isfinite(pos).all()
        assert np.allclose(np.linalg.norm(normals,axis=1),1,atol=.001)
        colours = np.vstack(self.tint)
        assert np.all((0 <= colours) & (colours <= 1))
        attrs = dict(POSITION=attr(pos,min=pos.min(0).tolist(),max=pos.max(0).tolist()),
                     NORMAL=attr(normals),TEXCOORD_0=attr(np.vstack(self.tex),'VEC2'),
                     JOINTS_0=attr([[head,0,0,0]]*len(pos),'VEC4','u1'),
                     WEIGHTS_0=attr([[1,0,0,0]]*len(pos),'VEC4'),
                     COLOR_0=attr(np.round(colours*255),'VEC4','u1',normalized=True))
        prim = dict(attributes=attrs,indices=attr(np.concatenate(self.faces),'SCALAR','<u2'),material=0)
        buf = BytesIO()
        # The avatar takes up only part of a phone screen. Keep the strand
        # geometry at full resolution and downsample the shared colour map.
        self.atlas.resize((1024, 576), Image.Resampling.LANCZOS).save(buf, 'PNG')
        image = dict(bufferView=block(buf.getvalue()),mimeType='image/png')
        mat = dict(name='Chestnut',alphaMode='BLEND',doubleSided=True,
                   pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=0,roughnessFactor=.85))
        out = {k:doc[k] for k in ['nodes','scene','scenes','skins']}
        out.update(asset=dict(version='2.0',generator='Atelier hair'),materials=[mat],textures=[dict(source=0)],images=[image],
                   meshes=[dict(name=node['name'],primitives=[prim])],buffers=[dict(byteLength=len(data))],bufferViews=views,accessors=accessors)
        meta = json.dumps(out,separators=(',',':')).encode()
        meta += b' ' * (-len(meta)%4)
        header = struct.pack('<4sIII4s',b'glTF',2,28+len(data)+len(meta),len(meta),b'JSON')
        (DIR/f'hair-{self.style}.glb').write_bytes(header+meta+struct.pack('<I4s',len(data),b'BIN\0')+data)
        print(self.style,len(pos),'vertices',len(data),'bytes')


if __name__ == '__main__':
    scalp = Scalp(Model(DIR/'base.glb'))
    original = Model(ROOT/'assets/resources/character/atelier-v3/base.glb')
    for name in ['bob','twins','buns']:
        hair = Style(name,scalp,original)
        hair.cap()
        hair.fringe()
        if name == 'twins':
            hair.gather()
            for i,part in enumerate(['Curl_0','Curl_1','Curl_2','Curl_3','Elastics','Head_Bow']):
                hair.original(part,i)
        if name == 'buns':
            hair.buns()
        hair.save()
