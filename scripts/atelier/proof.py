import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from studio import *
from motion import play
sc=bpy.context.scene
r=next(o for o in sc.objects if o.type=='ARMATURE')
rig_light()
for i in sys.argv[sys.argv.index('--')+1:]:
    t,s=i.split(':')
    angle=int(s)
    if t=='blink':play('Idle',31)
    elif t=='wave':play('Wave',42)
    elif angle==0:play('Idle',1)
    else:play()
    if t in ['head','blink']:camera(angle,.854,.416,620,550)
    else:camera(angle,.503,1.07,540,950)
    shoot(WORK/(t+s+'.png'),6)
