"""Offline checks for the portable Blender project and all its exported skins."""
import sys,json,itertools,struct
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from release import *

def binding(path):
    data=path.read_bytes()
    magic,version,length,n,kind=struct.unpack_from('<4sIIII',data)
    assert magic==b'glTF' and version==2 and length==len(data)
    doc=json.loads(data[20:20+n])
    skin,=doc['skins']
    assert len(skin['joints'])==37
    assert all('bufferView' in image for image in doc.get('images',[]))
    acc=doc['accessors'][skin['inverseBindMatrices']]
    view=doc['bufferViews'][acc['bufferView']]
    off=28+n+view.get('byteOffset',0)+acc.get('byteOffset',0)
    inverse=np.frombuffer(data,'<f4',37*16,off).reshape(37,16)
    names=[doc['nodes'][j]['name'] for j in skin['joints']]
    return doc,dict(zip(names,inverse))
def glbs():
    doc,rest=binding(OUT/'base.glb')
    info=json.loads((OUT/'manifest.json').read_text(encoding='utf8'))
    assert not any('garmentId' in n.get('extras',{}) for n in doc['nodes'])
    for name,item in info['templates'].items():
        g,joints=binding(OUT/item['file'])
        assert set(joints)==set(rest)
        assert all(np.allclose(joints[k],rest[k],atol=1e-6) for k in rest)
        assert {item['fabric'],*item.get('fabricParts',[])}<={p['name'] for p in g['materials']}
        assert len(g['meshes'])==1
        assert len(g.get('animations',[]))==0
    for g,expected in [(doc,{'Body_Face','V4_Brows_Lashes'}),
                       (binding(ART/'atelier-dressed.glb')[0],{'Body_Face','Eye.L','Eye.R','Lash.L','Lash.R','Smile','Tongue'})]:
        assert {a['name'] for a in g['animations']}=={'Idle','Wave'}
        for a in g['animations']:
            driven={g['nodes'][c['target']['node']]['name'] for c in a['channels'] if c['target']['path']=='weights'}
            assert driven==expected
    print('Verified',len(info['templates']),'independent outfits on',len(rest),'joints.')
def scene():
    bpy.ops.wm.open_mainfile(filepath=str(ART/'atelier-studio.blend'))
    sc=bpy.context.scene
    rig=bpy.data.objects['Atelier']
    for o in sc.objects:
        if o.type=='MESH':
            assert o.parent==rig and o.find_armature()==rig
            assert all(abs(sum(g.weight for g in p.groups)-1)<.0001 for p in o.data.vertices),o.name
    assert all(i.packed_file for i in bpy.data.images if i.source=='FILE' and i.users)
    count=0
    for nums in itertools.product(*(range(len(ids)) for _,ids in PICKS.values())):
        select_preset(nums)
        hat,shirt,pants,coat,shoe=[entry[1][i] for i,entry in zip(nums,PICKS.values())]
        visible={o.name for o in sc.objects if o.type=='MESH' and o.visible_get()}
        assert {o.name for o in sc.objects if o.type=='MESH' and not o.hide_render}==visible
        assert {n[5:] for n in visible if n.startswith('Wear_')}=={hat,coat or shirt,pants,shoe}-{None},nums
        assert ('Head_Bow' in visible)==(not hat)
        assert ('Base_SockedFeet' in visible)==(not shoe)
        assert ('Base_Shorts' in visible)==('Body_OriginalCalves' in visible)==(pants!='trousers')
        assert ('Base_ForeArms' in visible)==(not coat and shirt in [None,'short-sleeve'])
        count+=1
    select_preset(START)
    play('Idle',31)
    for obj in ('Body_Face','Eye.L','Eye.R','Lash.L','Lash.R'):
        keys=bpy.data.objects[obj].data.shape_keys.key_blocks
        assert all(k.value>.99 for k in keys if k.name.startswith('Blink'))
    play('Wave',40)
    assert rig.pose.bones['hand.L'].head.z>rig.pose.bones['upper_arm.L'].head.z
    print('Verified weights, embedded textures,',count,'switch combinations, blink and wave.')
glbs()
scene()
