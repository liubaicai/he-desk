"""Assemble actual orthographic hat renders and matching shoe close-ups."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
art=Path('assets/resources/wardrobe')
font='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
zh=Path(font).exists()
if not zh:font='DejaVuSans.ttf'
f=lambda n:ImageFont.truetype(font,n)
out=Image.new('RGB',(1440,1006),'#f5eee6')
d=ImageDraw.Draw(out)
d.text((32,13),'小鲸成长屋  /  帽子与鞋' if zh else 'Wardrobe / Hat and shoes',font=f(39),fill='#263d47')
d.text((33,68),'同一女孩 · 同一骨架 · Blender 实际渲染' if zh else 'Same character and rig · Blender renders',font=f(18),fill='#67747a')
cards=[('hat-front','针织帽 · 正面 0°','Beanie · Front 0°'),('hat-profile','针织帽 · 侧面 90°','Beanie · Profile 90°'),
 ('hat-back','针织帽 · 背面 180°','Beanie · Back 180°'),('shoe-mary','玛丽珍鞋','Mary Janes'),
 ('shoe-canvas','帆布鞋','Canvas sneakers'),('shoe-socks','脱鞋 · 保留袜子','Shoes off · Socks remain')]
for i,(name,cn,en) in enumerate(cards):
    x=29+(i%3)*470;y=111+(i//3)*433
    d.rounded_rectangle((x,y,x+441,y+411),radius=18,fill='#e8ded2')
    im=Image.open(art/f'view-{name}.png').convert('RGBA')
    im.thumbnail((425,355),Image.Resampling.LANCZOS)
    out.paste(im,(x+(441-im.width)//2,y+10),im)
    d.text((x+220,y+376),cn if zh else en,font=f(23),anchor='mt',fill='#263d47')
out.save(art/'accessories-preview.jpg',quality=92,subsampling=0,optimize=True)
