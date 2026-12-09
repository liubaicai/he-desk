"""Assemble the same-scale Blender face and wardrobe pose renders."""
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
a=Path('assets/resources/character');b=Path('assets/resources/wardrobe')
font='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
zh=Path(font).exists()
if not zh:font='DejaVuSans.ttf'
def f(n):return ImageFont.truetype(font,n)
o=Image.new('RGB',(1488,1122),'#f5eee7');d=ImageDraw.Draw(o)
d.text((32,15),'小鲸成长屋 / 脸部与骨骼动作精修' if zh else 'Character / Facial and rig refinement',font=f(40),fill='#294453')
d.text((33,76),'同一角色 · Blender 渲染 · 表情和挥手来自实际动画帧' if zh else 'Same character / Blender frames from the animation',font=f(19),fill='#60707b')
cards=[
 (a,'face-front','正面','Front'),(a,'face-45','侧转 45°','Turn 45°'),(a,'face-profile','侧面 90°','Profile 90°'),
 (a,'face-other','反向侧转','Opposite 3/4'),(a,'face-blink','待机 · 眨眼','Idle / Blink'),(a,'face-soft-smile','挥手收尾 · 收笑','Wave / Softer smile')]
for i,(folder,view,cn,en) in enumerate(cards):
    x=24+(i%3)*482;y=121+(i//3)*353
    d.rounded_rectangle((x,y,x+460,y+329),radius=15,fill='#eadfd4')
    im=Image.open(folder/f'view-{view}.png').convert('RGBA');im.thumbnail((440,271),Image.Resampling.LANCZOS)
    o.paste(im,(x+(460-im.width)//2,y+9),im)
    d.text((x+230,y+288),cn if zh else en,font=f(24),anchor='mt',fill='#294453')
for i,(view,cn,en) in enumerate([('tee-wave','短袖挥手','Tee'),('long-wave','长袖挥手','Long sleeve'),
        ('puffer-wave','厚外套挥手','Puffer'),('hat-wave','戴帽挥手','With hat')]):
    x=25+i*365;y=832
    d.rounded_rectangle((x,y,x+341,y+266),radius=14,fill='#eadfd4')
    im=Image.open(b/f'view-{view}.png').convert('RGBA')
    im.thumbnail((312,216),Image.Resampling.LANCZOS)
    o.paste(im,(x+(341-im.width)//2,y+6),im)
    d.text((x+170,y+228),cn if zh else en,font=f(21),anchor='mt',fill='#294453')
o.save(a/'face-motion-preview.jpg',quality=92,subsampling=0,optimize=True)
