"""Bake the circumferential atlas from generated front, 90°, and rear art.
Requires NumPy and SciPy. Usage: python3 scripts/bake_tryon_turnaround.py
"""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import binary_erosion,distance_transform_edt,gaussian_filter
from tryon_girl_shape import P,surface,tile,AW,AH

root=Path('assets/resources/character')
orig=np.asarray(Image.open(root/'turnaround.webp').convert('RGB'),dtype=np.float32)
assert orig.shape==(1024,1536,3)
atlas=np.zeros((AH,AW,3),dtype=np.uint8)
panels=[(0,528),(565,985),(1000,1510)]
def green(a):
    r,g,b=np.moveaxis(a,-1,0)
    return (g-r>19)&(g-b>9)
def prep(l,r):
    a=orig[:,l:r].copy()
    mask=~green(a)
    inside=binary_erosion(mask,iterations=2)
    _,near=distance_transform_edt(~inside,return_indices=True)
    a[~inside]=a[near[0][~inside],near[1][~inside]]
    return a,mask,l
views=[prep(l,r) for l,r in panels]
def interp(a,x,y):
    h,w=a.shape[:2];x=np.clip(x,0,w-1.001);y=np.clip(y,0,h-1.001)
    xi=np.floor(x).astype(np.int32);yi=np.floor(y).astype(np.int32)
    u=(x-xi)[...,None];v=(y-yi)[...,None]
    return (1-v)*((1-u)*a[yi,xi]+u*a[yi,xi+1])+v*((1-u)*a[yi+1,xi]+u*a[yi+1,xi+1])
def projection(k,x,y):return interp(views[k][0],x-views[k][2],y)
def smooth(lo,hi,x):
    t=np.clip((x-lo)/(hi-lo),0,1);return t*t*(3-2*t)
def section(profile,y,j):
    return np.interp(y,[r[0] for r in profile],[r[j] for r in profile])
def tone(c,warm=0):
    return c*np.array([1+warm,1+warm*.2,1-warm*.5])
def average(a,b,t):
    if isinstance(t,np.ndarray):t=t[...,None]
    return a*(1-t)+b*t
for i,(name,(sty,_,p,rear,gap)) in enumerate(P.items()):
    tx,ty,w,h=tile(i)
    xy=np.asarray([[surface(name,a,b) for a in np.linspace(0,1,145)] for b in np.linspace(0,1,145)],dtype=np.float32)
    v,u=np.mgrid[0:1:complex(0,h),0:1:complex(0,w)]
    x,y,d,a,c=interp(xy,u*143.999,v*143.999).transpose(2,0,1)
    co=np.cos(a); sn=np.sin(a)
    l,r=(section(p,y,j) for j in (1,2))
    sx=c+(x-c)*(.977-.036*(1-abs(co)))
    fy=np.clip(y,p[0][0]+2,p[-1][0]-2)
    if name=='jacket':
        # Slightly inset the cutaway so the undershirt never burns onto the placket.
        sx+=np.where(sn>=0,2,-2)*smooth(410,465,y)*smooth(.30,.80,co)
        hem=np.interp(sx,[138,156,195,234,256,358,393,423,432],
                          [591,606,613,616,610,616,615,601,587])
        fy=np.minimum(fy,hem)
    front=projection(0,sx,fy)

    # The profile is physical mesh depth. Only inset near the edge of the source.
    mid=(section(p,y,3)+section(p,y,4))*.5
    dx=mid+(d-mid)*.974
    sy=fy
    if name.startswith('sleeve'):
        dx=np.clip(dx,np.interp(y,[324,365,455,520,565,580],[749,743,739,739,748,754]),
                      np.interp(y,[324,365,455,520,565,580],[822,831,825,824,809,799]))
        sy=np.minimum(sy,571)
    if name.startswith('hand'):sy=np.clip(sy,569,641)
    if name.startswith('sock'):sy=np.clip(sy,857,906)
    if name.startswith('shoe'):sy=np.clip(sy,902,979)
    if name=='skirt':
        sy=np.clip(sy,621,716)
        # Hand covers part of the skirt in the profile reference; redirect only the occluded pixels.
        dx=np.where((sy<648)&(dx>719)&(dx<814), np.where(dx<776,dx-91,dx+66),dx)
        dx=np.clip(dx,634,893)
    side=projection(1,dx,sy)

    if rear:
        a1=section(rear,y,1); b1=section(rear,y,2)
        rx=(a1+b1)/2 - sn*(b1-a1)*.48
        ry=np.clip(fy,rear[0][0]+2,rear[-1][0]-2)
        if name=='jacket':ry=np.clip(ry,295,602)
        if name=='skirt':ry=np.clip(ry,613,718)
        if name.startswith('sock'):ry=np.clip(ry,858,910)
        if name.startswith('shoe'):ry=np.clip(ry,910,979)
        if name.startswith('hand'):ry=np.clip(ry,576,641)
        back=projection(2,rx,ry)
    else:
        back=projection(0,307+(x-c)*.18,np.clip(y,514,563))
    
    if name=='head':
        # Preserve the nose and teeth straight-on, then switch to the actual photo of
        # the profile around the cheek. Rear texture includes hair growth and nape.
        # Keep the central face and lashes in one view. Feather only broad cheek
        # tones when transitioning to the true side, so features aren't doubled.
        face=smooth(137,162,y)*(1-smooth(263,283,y))
        fw=smooth(.28,.78,co)*(1-face)+smooth(.58,.92,co)*face
        bw=smooth(.39,.88,-co)
        # Cheek transition spans skin only. Ear stays from the profile and the
        # mouth and eyelids come from one dominant projection, not a double image.
        cheek=smooth(688,709,dx)*(1-smooth(756,782,dx))*smooth(174,191,y)*(1-smooth(248,269,y))
        mixed=smooth(.16,.44,co)*(1-smooth(.73,.94,co))
        def even_skin(c):
            # Smooth low-resolution color patches in the inter-view seam, not lashes or lips.
            return gaussian_filter(c,(23,15,0))
        side=average(side,even_skin(side),cheek*.84)
        front=average(front,even_skin(front),cheek*mixed*.87)
        # Neutralize the local warm strip caused by differing baked lights in the views.
        region=cheek*mixed
        sl=even_skin(side);fl=even_skin(front)
        tint=np.clip(sl-fl,-16,16)
        front=np.clip(front+region[...,None]*tint*.62,0,255)
        no_twice=(sn>.65)&(y<112)&(side[...,0]>170)&(side[...,1]>130)
        side=np.where(no_twice[...,None],side*np.array([.69,.62,.49]),side)
    else:
        fw=smooth(.32,.83,co)
        bw=smooth(.32,.83,-co)
    if name=='jacket':
        # Rebuild the side of the body under the arm from the profile's side/back knit.
        yy=np.clip(sy,331,601)
        # The side photo already contains the exposed front and rear edges of the
        # torso. Where the reference sleeve occludes it, fill with rear-body knit.
        direct=projection(1,np.clip(dx,650,873),yy)
        rd=1177+np.clip((dx-739)/89,0,1)*148
        hidden=projection(2,rd,np.clip(yy,326,599))
        cover=smooth(722,755,dx)*(1-smooth(814,846,dx))*(1-smooth(540,567,yy))
        # Hands obscure a small middle strip below the cuff.
        cover=np.maximum(cover,smooth(728,748,dx)*(1-smooth(799,818,dx))*smooth(549,571,yy))
        backing=average(direct,hidden,cover)
        lace=projection(1,np.clip(dx,703,836),np.clip(sy,292,331))
        side=average(backing,lace,1-smooth(310,334,sy))
    if name=='dress-top':
        front=projection(0,np.clip(sx,290,311),np.clip(fy,476,591))
        side=back=front
    if name=='skirt':
        skirt_inset=projection(0,np.clip(sx,132,432),np.clip(fy,627,704))
        front=average(skirt_inset,front,smooth(608,633,y))
    if name.startswith('tail'):
        # At the root, all three cameras may see the ear in front of the tie.
        # Pull from neighboring chestnut strands rather than baking skin onto the bridge.
        rootmix=1-smooth(189,209,y)
        left=name.endswith('L')
        rootfront=projection(0,np.clip(x,404,435) if left else np.clip(x,123,153),np.clip(y+15,209,228))
        rootprofile=projection(1,np.clip(dx,845,881),np.clip(y+14,203,224))
        rootrear=projection(2,np.clip(rx,1097,1146) if left else np.clip(rx,1365,1405),np.clip(y+14,206,229))
        front=average(front,rootfront,rootmix)
        side=average(side,rootprofile,rootmix)
        back=average(back,rootrear,rootmix)
    if name=='neck':
        # Useful only on the small strip between head and lace.
        front=projection(0,284+(x-c)*.54,np.clip(fy,280,314))
        back=projection(2,1254-(x-c)*.55,np.clip(fy,266,288))
        side=projection(1,np.clip(dx,735,810),np.clip(fy,274,305))
    out=average(average(side,front,fw),back,bw)
    # Quantize only after all directional blending.
    out=np.minimum(255,np.maximum(0,out)).astype(np.uint8)
    atlas[ty-2:ty+h+2,tx-2:tx+w+2]=np.pad(out,((2,2),(2,2),(0,0)),mode='edge')

out=Path('public/assets/models/try-on/girl-v1/textures/reference-basecolor.jpg')
out.parent.mkdir(parents=True,exist_ok=True)
Image.fromarray(atlas).save(out,quality=91,subsampling=0,optimize=True)

if '--preview-inputs' in __import__('sys').argv:
    for (x0,x1),n,(_,mask,_) in zip(panels,('front','profile','back'),views):
        rgb=orig[:,x0:x1].astype(np.uint8)
        Image.fromarray(np.dstack([rgb,(mask*255).astype(np.uint8)])).save(root/f'turnaround-{n}.png')
