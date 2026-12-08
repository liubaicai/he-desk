"""Create the repeatable sample pattern used in template previews."""
from pathlib import Path
from PIL import Image,ImageDraw
from math import cos,sin,tau
n=256
im=Image.new('RGB',(n,n),'#eddbc0')
d=ImageDraw.Draw(im)
for row in range(4):
    for col in range(4):
        x=col*64+12+((row%2)*32);y=row*64+16
        seeds=[(x+i*n,y+j*n) for i in (-1,0,1) for j in (-1,0,1)]
        for a,b in seeds:
            for k in range(5):
                m=a+4.5*cos(k*tau/5);o=b+4.5*sin(k*tau/5)
                d.ellipse((m-2.7,o-2.7,m+2.7,o+2.7),fill='#7e98a1')
            d.ellipse((a-1.9,b-1.9,a+1.9,b+1.9),fill='#bd8c5d')
            d.line((a+14,b+7,a+19,b+10),fill='#91a498',width=2)
out=Path('public/assets/models/try-on/wardrobe-v1/swatch-floral.png')
out.parent.mkdir(parents=True,exist_ok=True)
sheet=Image.new("RGB",(n*4,n))
for i in range(4):sheet.paste(im,(i*n,0))
sheet.save(out,optimize=True)
