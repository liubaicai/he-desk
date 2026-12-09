"""Validate and import the deployed GLB: blender -b --python-exit-code 1 --python scripts/check_tryon_girl.py"""
import bpy
import json
import math
import struct
from pathlib import Path
p=Path('public/assets/models/try-on/girl-v1/girl.glb')
raw=p.read_bytes()
magic,version,length,js,type_=struct.unpack_from('<4sIIII',raw)
assert (magic,version,length,type_)==(b'glTF',2,len(raw),0x4e4f534a)
d=json.loads(raw[20:20+js])
bin_size,bin_type=struct.unpack_from('<II',raw,20+js)
assert bin_type==0x004e4942 and 28+js+bin_size==len(raw)
data=raw[28+js:]
assert all(v.get('byteOffset',0)+v['byteLength']<=len(data) for v in d['bufferViews'])
assert {a['name'] for a in d['animations']}=={'Idle','Wave'}
assert len(d['skins'])==1 and len(d['skins'][0]['joints'])==20
assert {n['extras']['avatarPart'] for n in d['nodes'] if 'avatarPart' in n.get('extras',{})}=={'Body','Face','BaseLayers','Outfit','Shoes'}
images={}
for im in d['images']:
    v=d['bufferViews'][im['bufferView']]; off=v.get('byteOffset',0)
    images[im['name']]=data[off:off+v['byteLength']]
for tex in sorted((p.parent/'textures').glob('reference-basecolor.jpg')):
    assert images[tex.stem]==tex.read_bytes(), tex
assert len(images)==1
triangles=0
for mesh in d['meshes']:
    for prim in mesh['primitives']:
        att=prim['attributes']
        assert {'POSITION','NORMAL','JOINTS_0','WEIGHTS_0'}<=att.keys()
        indices=d['accessors'][prim['indices']]
        assert indices['count']%3==0
        triangles+=indices['count']//3
        j=d['accessors'][att['JOINTS_0']]; w=d['accessors'][att['WEIGHTS_0']]
        assert j['count']==w['count'] and w['componentType']==5126
        def rows(a,fmt):
            v=d['bufferViews'][a['bufferView']]; sz=struct.calcsize(fmt)
            start=v.get('byteOffset',0)+a.get('byteOffset',0)
            return (struct.unpack_from(fmt,data,start+i*v.get('byteStride',sz)) for i in range(a['count']))
        for ji,wi in zip(rows(j,{5121:'<4B',5123:'<4H'}[j['componentType']]), rows(w,'<4f')):
            assert all(x<20 for x in ji)
            assert all(math.isfinite(x) and 0<=x<=1 for x in wi) and abs(sum(wi)-1)<1e-4
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps=30
bpy.ops.import_scene.gltf(filepath=str(p.resolve()))
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
assert len(rig.pose.bones)==20
tracks=rig.animation_data.nla_tracks
def samples(clip,bone):
    rig.animation_data.action=None
    for t in tracks:t.mute=not t.name.startswith(clip)
    scene=bpy.context.scene
    vals=[]
    for f in (1,15,25,35,58):
        scene.frame_set(f)
        bpy.context.view_layer.update()
        vals.append(rig.pose.bones[bone].matrix.to_quaternion().copy())
    return max(a.rotation_difference(b).angle for a in vals for b in vals)
assert samples('Idle','head')>.01, [t.name for t in tracks]
assert samples('Wave','hand.L')>.7, [t.name for t in tracks]
print(f'PASS | Blender re-import: {len(d["meshes"])} meshes, {triangles} triangles, 20 joints, 1 embedded RGB atlas, Idle + Wave pose motion, {len(raw)} bytes')
