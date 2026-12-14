"""Build a completely new fitted character with Blender 5.3 from turnaround.webp."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from core import *
sc=fresh()
r=skeleton()
args=sys.argv[sys.argv.index('--')+1:]
tag=args[0]
if tag=='joints':
    ref()
    for dx in (-486,0,484):
        a=r if dx==0 else add('Proportions',r.data,'01  骨架')
        a.location.x=dx*U
        a.rotation_euler.z=0 if dx<0 else (-pi if dx>0 else -pi/2)
        a.show_in_front=True
    show(tag,'02  肩胯与关节定位',.494,1.48,0,'rig')
    sys.exit(0)

r.show_in_front=False

import portrait
if tag=='clay':
    portrait.make(r)
    show(tag,'03  头骨轮廓与面部起伏',.859,.475,25,'clay')
    sys.exit(0)
portrait.assemble(r)
if tag.startswith('face'):
    show(tag,'04  笑容  ·  眼睑  耳廓  乳牙',.847,.426,0,'paint')
    sys.exit(0)

import locks
locks.run(r)
if tag.startswith('hair'):
    show(tag,'05  栗色发丝  ·  双马尾与蝴蝶结',.86,.51,-21,'paint')
    sys.exit(0)

import figure
figure.run(r)
if tag.startswith('body'):
    show(tag,'06  全身  ·  关节蒙皮与打底层',.502,1.43,18,'soft')
    sys.exit(0)

import tailor
tailor.skirt(r)
tailor.cardigan(r)
def fit(outfit):
    hidden={p for k in outfit for p in tailor.TEMPLATES[k]['hideBase']}
    for o in sc.objects:
        if o.type=='MESH':
            off=o.get('garmentId') not in outfit if 'garmentId' in o else o.name in hidden
            o.hide_set(off)
            o.hide_render=off
if tag.startswith('coat'):
    fit(['cardigan','floral-skirt'])
    show(tag,'07  蓝色开衫  ·  花边内搭与碎花裙',.501,1.42,-9,'paint')
    sys.exit(0)

tailor.shoes(r,True)
tailor.hats(r,True)
if tag.startswith('fit'):
    fit(['cardigan','floral-skirt','mary-jane']+(['daisy-hat'] if tag.endswith('hat') else []))
    show(tag,'08  试穿  ·  鞋带与帽檐间隙',.506,1.46,-10,'paint')
    sys.exit(0)

import motion
tailor.optional(r)
if tag.startswith('winter') or tag=='session':
    fit(['long-sleeve','trousers','canvas-sneaker','knit-beanie'])
    motion.pose_rig(r,0,0,0)
    show('winter','09  替换测试  ·  针织帽与帆布鞋',.534,1.55,-19,'paint')
    if tag!='session':sys.exit(0)
if tag.startswith('summer') or tag=='session':
    fit(['short-sleeve','skirt','mary-jane','daisy-hat'])
    motion.pose_rig(r,0,0,0)
    if tag=='session':
        import time
        time.sleep(12)
    show('summer','10  替换测试  ·  遮阳帽与短袖',.514,1.48,28,'paint')
    if tag!='session':sys.exit(0)
if tag.startswith('look') or tag=='session':
    fit(['cardigan','floral-skirt','mary-jane'])
    motion.animate(r)
    motion.play('Idle',1)
    if tag=='session':time.sleep(12)
    show('look','11  微笑与眨眼  ·  正视校对',.50,1.42,0,'paint')
    sys.exit(0)

if tag=='release':
    import release
    release.finish(r)
