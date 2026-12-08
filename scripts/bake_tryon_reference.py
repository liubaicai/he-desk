"""Bake an RGB UV atlas from the tracked mockup. Python 3 + Pillow + NumPy.
This uses the actual front reference and reconstructs unseen areas."""
from pathlib import Path
from PIL import Image
import numpy as np
from tryon_girl_shape import P,surface,tile
from functools import lru_cache
import sys
input_path=Path(sys.argv[1]) if len(sys.argv)>1 else Path('assets/design/mobile/02-wardrobe-try-on.png')
im=Image.open(input_path).convert('RGB')
if im.size!=(350,670):im=im.crop((295,145,645,815))
src=np.asarray(im,dtype=np.float32)
def garment(name):
    p=Path('public/assets/samples/garments')/f'sample-garment-{name}.webp'
    if not p.exists():p=input_path.parent/f'{name}.webp'
    return np.asarray(Image.open(p).convert('RGB'),dtype=np.float32)
sweater=garment('cardigan-blue-back')
dress=garment('dress-floral-back')
atlas=np.zeros((1848,1920,3),dtype=np.uint8)
def sample(a,x,y):
    h,w,_=a.shape
    x=np.clip(x,0,w-1.001); y=np.clip(y,0,h-1.001)
    x0=x.astype(int); y0=y.astype(int)
    dx=(x-x0)[...,None];dy=(y-y0)[...,None]
    return (1-dy)*((1-dx)*a[y0,x0]+dx*a[y0,x0+1])+dy*((1-dx)*a[y0+1,x0]+dx*a[y0+1,x0+1])
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def zig(t):
    return 1-abs(t%2-1)
for i,(name,(sty,_,p,patch,gap)) in enumerate(P.items()):
    x0,y0,w,h=tile(i)
    # Geometry curves are sampled coarsely then interpolated to atlas resolution.
    v,u=np.mgrid[0:1:complex(0,h),0:1:complex(0,w)]
    small=np.asarray([[surface(name,a,b) for a in np.linspace(0,1,121)] for b in np.linspace(0,1,127)],dtype=np.float32)
    x,y,d,a,c=sample(small,u*119.999,v*125.999).transpose(2,0,1)
    f=np.cos(a)
    # Stay inside the silhouette at grazing angles and avoid the concept background.
    x=c+(x-c)*(.985-.065*(1-smooth(0,.65,f)))
    if name=='jacket':
        # Eliminate dress bleed at asymmetric front openings.
        x+=np.where(np.sin(a)>0,1.8,-1.8)*smooth(227,256,y)*smooth(.45,.9,f)
    front=sample(src,x,np.clip(y,p[0][0]+2,p[-1][0]-2))
    light=.98+.043*np.sin(a-.8)
    if patch:
        x1,y1,x2,y2=patch
        factor={'blue':1.1,'ivory':.85,'floral':.88,'sock':1.1,'shoe':.75}[sty]
        xx=x1+(x2-x1)*zig((u*(294 if sty=='blue' and name=='jacket' else 158)+i*12)*factor/(x2-x1))
        yy=y1+(y2-y1)*zig((y+i*5)*factor/(y2-y1))
        back=sample(src,xx,yy)*light[...,None]
    elif sty in ('head','hair'):
        strands=np.sin(790*u+18*v+1.4*np.sin(9*u+6*v))
        locks=np.sin(58*u+18*v+.7*np.sin(5*v))
        root=53+17*strands+10*locks+15*np.sin(7*u-2*v)**2
        back=np.stack([root+18,root+1,.8*root-5],axis=-1)
        if sty=='head':
            # Sides are skin only below the hairline and just ahead of the ear.
            skin=(smooth(99,120,y)*(1-smooth(174,197,y))*smooth(-.30,.24,f))[...,None]
            back=back*(1-skin)+np.array([217,160,118])*skin
    else:
        base={'neck':[226,171,128],'handR':[235,170,125],'handL':[229,160,115],
             'legR':[229,166,120],'legL':[223,162,118]}.get(name,[225,164,120])
        back=np.array(base)*light[...,None]
    # The repository supplies rear garment art, so use it over the rear shell.
    if name=='jacket':
        yy=89+np.clip((y-207)/215,0,1)*209
        width=np.interp(yy,[89,130,184,254,297],[44,66,79,87,84])
        back=sample(sweater,192-np.sin(a)*width,yy)
        cream=sample(src,158+28*np.sin(a),212+9*v)
        collar=1-smooth(206,222,y)
        back=back*(1-collar[...,None])+cream*collar[...,None]
    if name.startswith('sleeve'):
        sy=103+v*153
        center=103-54*v if name.endswith('L') else 280+55*v
        rx=np.interp(v[:,0],[0,.15,.80,1],[9,14,16,11])[:,None]
        back=sample(sweater,center+np.sin(a)*rx,sy)
    if name=='skirt':
        yy=170+v*153
        width=67+v*61
        xx=192-np.sin(a)*width*(1-.10*smooth(.85,1,v))
        toe=np.clip(yy-(12*smooth(.80,1,v)*abs(np.sin(a))**2),170,325)
        back=sample(dress,xx,toe)
    m=smooth(.10,.54,f)
    if sty=='head':m=smooth(.02,.37,f)
    if sty=='hair':m=smooth(.10,.47,f)
    if name=='neck':m*=smooth(192,198,y)
    if name=='dress-top':m*=smooth(283,310,y)*smooth(0,.8,f)
    if name=='jacket':
        # Sculpted hem is thin; avoid sampling bare skirt below its photographed edge.
        hem=np.interp(x,[75,85,112,145,157,245,268,280],[394,404,410,416,414,416,408,400])
        repaired=sample(src,x,np.minimum(y,hem))
        front=np.where((y>397)[...,None],repaired,front)
    if name=='skirt':
        # The cardigan covers the upper skirt in the front image; don't bake it in.
        m*=smooth(405,426,y)
    out=np.clip(front*m[...,None]+back*(1-m[...,None]),0,255).astype(np.uint8)
    atlas[y0-2:y0+h+2,x0-2:x0+w+2]=np.pad(out,((2,2),(2,2),(0,0)),mode='edge')
outpath=Path('public/assets/models/try-on/girl-v1/textures/reference-basecolor.jpg')
outpath.parent.mkdir(parents=True,exist_ok=True)
Image.fromarray(atlas).save(outpath,quality=87,subsampling=0,optimize=True)
