"""Create a matched-scale concept/render QA sheet. Requires Pillow."""
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
p=Path('assets/resources/character')
f='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
if not Path(f).exists():f='DejaVuSans.ttf'
font=ImageFont.truetype(f,25)
out=Image.new('RGB',(1524,817),'#f3eee8')
d=ImageDraw.Draw(out)
d.text((23,14),'TURNAROUND / VIEW CHECK',font=font,fill='#253748')
d.text((1501,19),'Top: generated guide   /   Bottom: rendered mesh',font=ImageFont.truetype(f,20),anchor='rt',fill='#45525b')
for i,(a,b) in enumerate([
 ('front','front'),('profile','profile'),('back','back'),(None,'opposite')]):
    x=18+i*377
    d.rounded_rectangle((x,61,x+360,766),radius=14,fill='#e5d6c8')
    for j,n in enumerate([a,b]):
        if n is None:
            d.text((x+180,224),'No separate reference',font=font,anchor='mm',fill='#786b60')
            continue
        path=p/(f'turnaround-{n}.png' if j==0 else f'view-{n}.png')
        im=Image.open(path).convert('RGBA')
        box=im.getchannel('A').getbbox()
        if box:im=im.crop(box)
        im.thumbnail((350,325),Image.Resampling.LANCZOS)
        out.paste(im,(x+(360-im.width)//2,79+j*342+(325-im.height)//2),im)
    label=('Front (0°)','Profile (90°)','Back (180°)','Opposite (270°)')[i]
    d.text((x+180,778),label,font=font,anchor='mt',fill='#253748')
out.save(p/'preview.jpg',quality=91,subsampling=0,optimize=True)
