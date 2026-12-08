"""Build the preview/contact sheet from actual Blender renders."""
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
p=Path('assets/resources/wardrobe')
im=Image.new('RGB',(1440,1018),'#f6efe6')
d=ImageDraw.Draw(im)
font='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
zh=Path(font).exists()
if not zh:font='DejaVuSans.ttf'
title=ImageFont.truetype(font,40)
label=ImageFont.truetype(font,23)
minor=ImageFont.truetype(font,17)
d.text((30,15),'小鲸成长屋  /  服装模板' if zh else 'Wardrobe / Five templates',font=title,fill='#294353')
d.text((30,70),'同一角色骨架 · 独立服装网格 · Blender 实际渲染' if zh else 'One rig · Separate garments · Blender renders',font=minor,fill='#5d6b73')
cards=[
 ('tee-skirt','短袖 + 裙子','01  /  SHORT SLEEVE + SKIRT'),
 ('long-trousers','长袖 + 长裤','02  /  LONG SLEEVE + TROUSERS'),
 ('puffer-front','厚外套 + 长裤','03  /  PUFFER + TROUSERS'),
 ('floral-swatch','同一条裙子 · 只换贴图','04  /  SAME SKIRT, NEW TEXTURE'),
 ('puffer-wave','厚外套 · 挥手','05  /  PUFFER, WAVE'),
 ('puffer-back','厚外套 · 背面','06  /  PUFFER, BACK'),
]
for i,(nm,cn,en) in enumerate(cards):
    x=28+i%3*470;y=110+i//3*450
    d.rounded_rectangle((x,y,x+441,y+418),radius=17,fill='#eae0d3')
    item=Image.open(p/f'view-{nm}.png').convert('RGBA')
    cut=item.getchannel('A').getbbox()
    if cut:item=item.crop(cut)
    item.thumbnail((410,340),Image.Resampling.LANCZOS)
    im.paste(item,(x+(441-item.width)//2,y+354-item.height),item)
    d.text((x+220,y+372),cn if zh else en,font=label,anchor='mt',fill='#294353')
im.save(p/'preview.jpg',quality=92,subsampling=0,optimize=True)
