"""Bake two accessory atlases from the tracked design art. Requires Pillow and NumPy."""
from pathlib import Path
from PIL import Image
import numpy as np
from tryon_girl_shape import P,tile
base=Path('public/assets/models/try-on')
out=base/'wardrobe-v1'/'textures'
out.mkdir(parents=True,exist_ok=True)
orig=Image.open(base/'girl-v1'/'textures'/'reference-basecolor.jpg').convert('RGB')
s=Image.new('RGB',(768,748),'#f2deba')
for i,key in enumerate(('shoeR','shoeL')):
    x,y,w,h=tile(list(P).index(key))
    s.paste(orig.crop((x-5,y-4,x+w+5,y+h+4)),(384*i,0))
s.save(out/'mary-jane-color.jpg',quality=93,subsampling=0,optimize=True)

design=Image.open('assets/resources/wardrobe/hat-turnaround.webp').convert('RGB')
assert design.size==(2172,724),design.size
def patch(box,w,h):
    a=np.asarray(design.crop(box).resize((w,h),Image.Resampling.LANCZOS),dtype=np.float32).copy()
    bad=(a[:,:,1]-a[:,:,0]>20)&(a[:,:,1]-a[:,:,2]>6)
    assert (~bad).mean()>.90,box
    a[bad]=np.median(a[~bad],axis=0)
    return a
def clamp(v):return np.clip(v,0,1)
def compose(boxes,w,h):
    # UV seam at rear. Views progress rear, side, front, side, rear.
    sources=[patch(b,w//4,h) for b in boxes]
    blocks=[sources[2],sources[1],sources[0],sources[1][:,::-1],sources[2]]
    result=np.zeros((h,w,3),dtype=np.float32)
    for x in range(w):
        t=x/(w-1)*4
        lo=min(3,int(t)); f=t-lo; mix=np.clip((f-.20)/.60,0,1)
        j=int(f*(w//4-1))
        # Gradually flow between crop centers. No background/skin is in these source swatches.
        result[:,x]=(1-mix)*blocks[lo][:,j]+mix*blocks[lo+1][:,j]
    return Image.fromarray(np.clip(result,0,255).astype(np.uint8))
# Crown and ribbed band have independent UV regions, for different azimuths.
atlas=Image.new('RGB',(768,512),'#668094')
crown=compose([(304,119,422,171),(1070,161,1221,238),(1720,165,1890,289)],768,308)
band=compose([(249,196,479,242),(1043,290,1114,337),(1690,378,1914,441)],768,194)
atlas.paste(crown,(0,2));atlas.paste(band,(0,316))
atlas.save(out/'beanie-color.jpg',quality=94,subsampling=0,optimize=True)
