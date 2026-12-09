"""Verify facial targets and evaluated motion on both standalone and modular GLBs."""
from pathlib import Path
import bpy, struct, json
P=Path('public/assets/models/try-on')
names={'Blink_R','Blink_L','SoftSmile','CheekLift'}
def info(path):
    data=path.read_bytes()
    size=struct.unpack_from('<I',data,12)[0]
    return json.loads(data[20:20+size]),data[28+size:]
def getmats(d,b):
    s=d['skins'][0];a=d['accessors'][s['inverseBindMatrices']]
    v=d['bufferViews'][a['bufferView']];start=a.get('byteOffset',0)+v.get('byteOffset',0)
    return {d['nodes'][n]['name']: struct.unpack_from('<16f',b,start+i*64) for i,n in enumerate(s['joints'])}
reference=None
for name in ('girl-v1/girl.glb','wardrobe-v1/base.glb'):
    p=P/name;d,b=info(p)
    mats=getmats(d,b)
    assert len(mats)==20,p
    if reference:
        assert mats==reference,'base and standalone rig matrices differ'
    reference=mats
    mi=next(i for i,m in enumerate(d['meshes']) if set(m.get('extras',{}).get('targetNames',[]))==names)
    node=next(i for i,n in enumerate(d['nodes']) if n.get('mesh')==mi)
    target=d['meshes'][mi]['primitives'][0]['targets']
    assert len(target)==4 and all('POSITION' in a for a in target)
    for clip in ('Idle','Wave'):
        a=next(a for a in d['animations'] if a['name']==clip)
        assert any(c['target']=={'node':node,'path':'weights'} for c in a['channels']),name
        assert any(c['target']['path']=='rotation' for c in a['channels'])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc=bpy.context.scene;sc.render.fps=30
    bpy.ops.import_scene.gltf(filepath=str(p.resolve()))
    face=next(o for o in sc.objects if o.type=='MESH' and o.data.shape_keys)
    ks=face.data.shape_keys
    assert names<={k.name for k in ks.key_blocks}
    rig=next(o for o in sc.objects if o.type=='ARMATURE')
    for ob in (ks,rig):
        ob.animation_data.action=None
        for t in ob.animation_data.nla_tracks:t.mute=not t.name.startswith('Idle')
    def sample(f):
        sc.frame_set(f);bpy.context.view_layer.update()
        return {k:ks.key_blocks[k].value for k in names}
    assert sample(1)['Blink_L']<.06
    peak=sample(15);assert peak['Blink_L']>.75 and peak['Blink_R']>.75,peak
    evaluated=face.evaluated_get(bpy.context.evaluated_depsgraph_get());blink=[v.co.copy() for v in evaluated.data.vertices]
    assert sample(19)['Blink_R']<.12
    evaluated=face.evaluated_get(bpy.context.evaluated_depsgraph_get());open_eye=[v.co.copy() for v in evaluated.data.vertices]
    assert max((a-b).length for a,b in zip(blink,open_eye))>.003
    for ob in (ks,rig):
        for t in ob.animation_data.nla_tracks:t.mute=not t.name.startswith('Wave')
    assert sample(26)['CheekLift']>.5
    assert sample(59)['SoftSmile']>.3
    print(f'PASS {name}: four controls, two animated weight channels, re-imported blink/smile motion, 20 unchanged joints.')
