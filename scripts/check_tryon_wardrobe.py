"""Check the exported skins and bind them to one shared rig after actual GLB import."""
import json, math, struct
from pathlib import Path
import bpy
from mathutils import Quaternion, Vector
base=Path('public/assets/models/try-on/wardrobe-v1')
man=json.loads((base/'manifest.json').read_text())
def read(p):
    r=p.read_bytes()
    magic,ver,length,jlen,kind=struct.unpack_from('<4sIIII',r)
    assert (magic,ver,length,kind)==(b'glTF',2,len(r),0x4e4f534a),p
    j=json.loads(r[20:20+jlen]); n,kind=struct.unpack_from('<II',r,20+jlen)
    assert len(r)==28+jlen+n and kind==0x004e4942,p
    return j,r[28+jlen:]
def values(j,b,ai,fmt):
    a=j['accessors'][ai];v=j['bufferViews'][a['bufferView']]
    sz=struct.calcsize(fmt); start=v.get('byteOffset',0)+a.get('byteOffset',0)
    return [struct.unpack_from(fmt,b,start+i*v.get('byteStride',sz)) for i in range(a['count'])]
def validate(path,template=None):
    j,b=read(path)
    assert j['skins'] and len(j['skins'])==1, path
    skin=j['skins'][0]; n=len(skin['joints'])
    assert n==man['jointCount']
    names=[j['nodes'][i]['name'] for i in skin['joints']]
    assert len(set(names))==n
    mats=values(j,b,skin['inverseBindMatrices'],'<16f')
    assert len(mats)==n
    tris=0
    for mesh in j['meshes']:
        for pr in mesh['primitives']:
            a=pr['attributes'];tris+=j['accessors'][pr['indices']]['count']//3
            assert {'POSITION','TEXCOORD_0','JOINTS_0','WEIGHTS_0'}<=a.keys(),path
            inds=values(j,b,a['JOINTS_0'],{5121:'<4B',5123:'<4H'}[j['accessors'][a['JOINTS_0']]['componentType']])
            weights=values(j,b,a['WEIGHTS_0'],'<4f')
            assert len(inds)==len(weights)
            for ii,ww in zip(inds,weights):
                assert all(i<n for i in ii) and abs(sum(ww)-1)<1e-4 and all(math.isfinite(x) and 0<=x<=1 for x in ww), path
                used={names[i] for i,w in zip(ii,ww) if w>.0001}
                if path.stem=='knit-beanie':assert used=={'head'},used
                if path.stem in {'mary-jane','canvas-sneaker'}:
                    assert len(used)==1 and used<={'foot.L','foot.R'},used
    if template:
        assert len(j['meshes'])==1 and not j.get('animations'),path
        assert template['fabric'] in {m['name'] for m in j['materials']},path
    else:
        assert {a['name'] for a in j['animations']}==set(man['clips'])
        parts={n['name'] for n in j['nodes'] if 'mesh' in n}
        assert {'Body_Core','Body_OriginalCalves','Body_Socks','Base_SockedFeet','Body_Face','Base_Top','Base_UpperArms','Base_ForeArms','Base_Shorts'}==parts
    return dict(zip(names,mats)),tris
canonical,_=validate(base/'base.glb')
for id,t in man['templates'].items():
    matrices,tris=validate(base/t['file'],t)
    assert set(matrices)==set(canonical)
    for bone,m in matrices.items():
        assert max(abs(a-b) for a,b in zip(m,canonical[bone]))<1e-5,(id,bone)
    print(f'{id}: {tris} triangles, matching skin')

bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene;sc.render.fps=30
bpy.ops.import_scene.gltf(filepath=str((base/'base.glb').resolve()))
rig=next(o for o in sc.objects if o.type=='ARMATURE')
attached={}
rest={b.name:b.matrix_local.copy() for b in rig.data.bones}
for id,t in man['templates'].items():
    before=set(sc.objects)
    bpy.ops.import_scene.gltf(filepath=str((base/t['file']).resolve()))
    new=set(sc.objects)-before
    src=next(o for o in new if o.type=='ARMATURE')
    assert set(rest)=={b.name for b in src.data.bones}
    clothes=[o for o in new if o.type=='MESH' and any(m.type=='ARMATURE' for m in o.modifiers)];assert len(clothes)==1,len(clothes)
    # Rebind every garment to the existing girl's rig, then remove the costume's own armature.
    for o in clothes:
        m=o.matrix_world.copy();o.parent=rig;o.matrix_world=m
        mods=[x for x in o.modifiers if x.type=='ARMATURE'];assert len(mods)==1
        mods[0].object=rig
        assert {g.name for g in o.vertex_groups}<=set(rest)
    bpy.data.objects.remove(src,do_unlink=True);attached[id]=clothes
assert len([o for o in sc.objects if o.type=='ARMATURE'])==1
rig.animation_data.action=None
print([(t.name,[(s.frame_start,s.frame_end) for s in t.strips]) for t in rig.animation_data.nla_tracks])
for t in rig.animation_data.nla_tracks:t.mute=not t.name.startswith('Wave')
def snapshot(f):
    sc.frame_set(f);bpy.context.view_layer.update()
    deps=bpy.context.evaluated_depsgraph_get()
    return {k:[(o.matrix_world @ v.co).copy() for ob in arr for o in [ob.evaluated_get(deps)] for v in o.data.vertices]
        for k,arr in attached.items()}
a=snapshot(1);b=snapshot(26)
for name in ['short-sleeve','long-sleeve','puffer']:
    delta=max((u-v).length for u,v in zip(a[name],b[name]))
    assert delta>.10,(name,delta)
assert all(math.isfinite(float(c)) for aa in b.values() for v in aa for c in v)
assert max((u-v).length for u,v in zip(a['knit-beanie'],b['knit-beanie']))>.008
# Idle/Wave intentionally do not move the feet. Pose each foot separately and
# check that both shoe designs follow it and the other foot stays put.
for track in rig.animation_data.nla_tracks:track.mute=True
sc.frame_set(1)
before=snapshot(1)
for side,sign in [('L',1),('R',-1)]:
    foot=rig.pose.bones['foot.'+side]
    foot.rotation_mode='QUATERNION'
    foot.rotation_quaternion=Quaternion((1,0,0),.43)
    bpy.context.view_layer.update()
    changed=snapshot(1)
    for id in ('mary-jane','canvas-sneaker'):
        for want in (True,False):
            deltas=[(u-v).length for u,v in zip(before[id],changed[id]) if (u.x*sign>0)==want]
            assert deltas and ((max(deltas)>.025) if want else (max(deltas)<.0001)),(side,id,want,max(deltas))
    foot.rotation_quaternion=Quaternion((1,0,0,0))
print('PASS: eight skins re-bound to the same rig; Wave moves sleeves and hat; both independent foot poses drive each matching shoe only.')
