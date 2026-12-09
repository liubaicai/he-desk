"""Assemble the same-scale Blender face and wardrobe pose renders."""
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import sys
a=Path('assets/resources/character');b=Path('assets/resources/wardrobe')
font='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
zh=Path(font).exists()
if not zh:font='DejaVuSans.ttf'
def f(n):return ImageFont.truetype(font,n)
o=Image.new('RGB',(1488,1122),'#f5eee7');d=ImageDraw.Draw(o)
d.text((32,15),'小鲸成长屋 / 头型与五官重建' if zh else 'Character / Head and facial revision',font=f(40),fill='#294453')
d.text((33,76),'同一角色 · 正交相机 · 以下均为实际模型渲染' if zh else 'Same character / Orthographic renders of actual model',font=f(19),fill='#60707b')
cards=[
 (a,'face-front','正面','Front'),(a,'face-45','侧转 45°','Turn 45°'),(a,'face-profile','侧面 90°','Profile 90°'),
 (a,'face-other','反向 45°','Opposite 45°'),(a,'face-blink','待机 · 眨眼','Idle / Blink'),(a,'face-back','后脑与发束','Back')]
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

# Optional historical input. Previous build used a .39 m orthographic crop;
# match the current .43 m scale about the frame center before comparison.
if len(sys.argv)>1:
    before=Path(sys.argv[1]); w,h=480,420
    sheet=Image.new('RGB',(1496,1010),'#f5eee7');draw=ImageDraw.Draw(sheet)
    draw.text((28,16),'修复前后 · 同角度同尺寸' if zh else 'Before / After · Same angle and scale',font=f(38),fill='#294453')
    for row,(path,label) in enumerate(((before,'上一版' if zh else 'Before'),(a,'重建版' if zh else 'After'))):
        yy=120+row*(h+25)
        draw.text((25,yy-33),label,font=f(23),fill='#294453')
        for col,(view,title) in enumerate((('front','正面' if zh else 'Front'),('45','45°'),('profile','90°'))):
            im=Image.open(path/f'view-face-{view}.png').convert('RGBA')
            if row==0:
                old=im; im=Image.new('RGBA',old.size)
                small=old.resize(tuple(round(k*.39/.43) for k in old.size),Image.Resampling.LANCZOS)
                im.paste(small,((old.width-small.width)//2,(old.height-small.height)//2))
            im.thumbnail((w,h-26),Image.Resampling.LANCZOS)
            xx=24+col*486
            draw.rounded_rectangle((xx,yy,xx+w,yy+h),radius=13,fill='#e8ddd3')
            sheet.paste(im,(xx+(w-im.width)//2,yy),im)
            draw.text((xx+w//2,yy+h-17),title,font=f(18),anchor='mm',fill='#294453')
    sheet.save(a/'head-shape-before-after.jpg',quality=93,subsampling=0,optimize=True)
