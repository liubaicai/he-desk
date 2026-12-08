#!/usr/bin/env python3
"""Build runtime raster assets from archived generation sheets and design crops.
Requires Pillow. --check is read-only and checks deterministic content hashes.
Never synthesizes back views by mirroring front views. Samples are fictional.
"""
from __future__ import annotations
import argparse
import hashlib
import io
import json
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[1]
CONFIG = ROOT / 'assets/resources/raster-sources.json'
OUT = ROOT / 'public/assets'
CREAM = '#FFF9F2'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def encoded(image, fmt):
    stream = io.BytesIO()
    if fmt == 'WEBP':
        image.save(stream, fmt, quality=88, method=6, exact=True)
    else:
        image.save(stream, fmt, optimize=True)
    return stream.getvalue()


def clean_alpha(image, threshold=220):
    """Discard faint generated halos and isolated pixels, retain separate components.

    This operates on an existing alpha channel, not white/color-key removal. Native
    opaque garment sheets deliberately become white photo cards instead.
    """
    image = image.convert('RGBA')
    mask = image.getchannel('A').point(lambda a: 255 if a >= threshold else 0)
    w, h = mask.size
    pixels = bytearray(mask.tobytes())
    seen = bytearray(w*h)
    keep = bytearray(w*h)
    min_area = max(80, w*h//700)
    for start, value in enumerate(pixels):
        if not value or seen[start]:
            continue
        component = []
        queue = deque([start])
        seen[start] = 1
        while queue:
            i = queue.popleft()
            component.append(i)
            x = i % w
            neighbors = []
            if x: neighbors.append(i-1)
            if x < w-1: neighbors.append(i+1)
            if i >= w: neighbors.append(i-w)
            if i < w*(h-1): neighbors.append(i+w)
            for j in neighbors:
                if pixels[j] and not seen[j]:
                    seen[j] = 1
                    queue.append(j)
        if len(component) >= min_area:
            for i in component:
                keep[i] = 255
    mask = Image.frombytes('L', (w,h), bytes(keep))
    mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.45))
    assert mask.getbbox(), 'Empty alpha after cleanup'
    image.putalpha(mask)
    return image


def contain(image, size, margin=.055):
    if image.mode == 'RGBA' and image.getchannel('A').getbbox():
        image = image.crop(image.getchannel('A').getbbox())
    inner = (int(size[0]*(1-2*margin)), int(size[1]*(1-2*margin)))
    fitted = ImageOps.contain(image, inner, Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', size)
    canvas.alpha_composite(fitted.convert('RGBA'), ((size[0]-fitted.width)//2, (size[1]-fitted.height)//2))
    return canvas


def build(check=False):
    config = json.loads(CONFIG.read_text())
    sources = {}
    provenance = []
    for row in config['sources']:
        archive = ROOT / row['archivePath']
        if not archive.exists() and not check:
            archive.parent.mkdir(parents=True, exist_ok=True)
            archive.write_bytes((ROOT/row['generatedPath']).read_bytes())
        assert archive.is_file(), f'Missing source {archive}'
        raw = archive.read_bytes()
        sources[row['id']] = Image.open(io.BytesIO(raw)).copy()
        provenance.append({**row, 'sha256': digest(raw), 'nativeSize': list(sources[row['id']].size)})
    output = {}
    records = []

    def add(ident, label, category, image, pages, usage, source, rect=None, demo=False, layout=None):
        image = image.copy()
        folder = category
        path = f'public/assets/{folder}/{ident}.png'
        variants = []
        choices = [('png',image,'master'), ('webp',image,'optimized')]
        thumb = ImageOps.contain(image,(160,160),Image.Resampling.LANCZOS)
        choices.append(('webp',thumb,'thumbnail'))
        if category in {'backgrounds','furniture','illustrations'}:
            choices.append(('webp',ImageOps.contain(image,(480,854),Image.Resampling.LANCZOS),'mobile'))
        for ext, im, role in choices:
            suffix = '-thumb' if role=='thumbnail' else '-mobile' if role=='mobile' else ''
            dest = f'public/assets/{folder}/{ident}{suffix}.{ext}'
            raw = encoded(im,'PNG' if ext=='png' else 'WEBP')
            output[dest] = raw
            variants.append({'path':dest,'role':role,'width':im.width,'height':im.height,'bytes':len(raw),'sha256':digest(raw)})
        records.append({'id':ident,'label':label,'category':category,'path':path,
                        'size':{'width':image.width,'height':image.height},'pages':pages,
                        'usage':usage,'scaleMode':'contain' if category!='backgrounds' else 'cover',
                        'decorative':category in {'backgrounds','furniture','decorations'},
                        'demoOnly':demo,'alpha':image.mode=='RGBA' and image.getchannel('A').getextrema()[0]<255,
                        'source':source,'cropRect':rect,'variants':variants,
                        **({'layout':layout} if layout else {})})

    add('bg-nursery-room','小屋空场景','backgrounds',sources['nursery-room'],['M01','M02','M07'],
        '无人物房间；主体内容由应用叠加。手机端宜使用mobile版并居中裁切，家具可能移出视口。', 'nursery-room')
    add('bg-login-whale','鲸鱼留白背景','backgrounds',sources['login-background'],['M06','M07','M38','M50'],
        '表单背景，中心留白；装饰在底部，长页面不要纵向拉伸。','login-background')

    shelf = sources['empty-bookshelf'].crop((166,90,1366,936)).convert('RGBA')
    # Exact inner crop excludes the generator's off-object color smear. Rounded
    # mask is a deliberate furnishing silhouette, not a claim of layered output.
    mask = Image.new('L',shelf.size)
    ImageDraw.Draw(mask).rounded_rectangle((0,0,shelf.width-1,shelf.height-1),radius=40,fill=255)
    shelf.putalpha(mask)
    add('furniture-bookshelf','空三层书架','furniture',contain(shelf,(1200,880)),['M03','M20','M25'],
        '书封叠加到槽位；槽位为0..1归一化坐标。图片不承载真实册数；可访问列表作为等价入口。','empty-bookshelf',[166,90,1366,936],
        layout={'slots':[[.09,.12,.91,.355],[.09,.405,.91,.625],[.09,.68,.91,.90]],'coordinates':'normalized x1,y1,x2,y2 on output canvas'})
    wardrobe = clean_alpha(sources['empty-wardrobe'],235)
    add('furniture-wardrobe','空衣柜','furniture',contain(wardrobe,(1100,1100)),['M08','M09'],
        '左侧挂衣，右侧叠放；抽屉作为装饰，交互热区由HTML实现。','empty-wardrobe',
        layout={'hanging':[.12,.22,.58,.66],'cubbies':[[.64,.15,.87,.29],[.64,.35,.87,.47],[.64,.53,.87,.66]],'coordinates':'normalized x1,y1,x2,y2 on output canvas'})
    tree = contain(clean_alpha(sources['growth-tree'],215),(1200,1100))
    add('illustration-growth-tree','成长树无节点底图','illustrations',tree,['M04','M31'],
        '只作树形背景；六主题节点、状态、统计与点击区域由应用叠加，不按叶片数量计算成长。','growth-tree',
        layout={'nodeAnchors':{'language':[.28,.29],'cognition':[.72,.29],'emotion':[.24,.48],'sensory':[.76,.48],'life':[.28,.67],'art':[.72,.67]}})

    # Grid boundaries are based on source native dimensions, never assumed 1024.
    clothes=[('cardigan-blue','雾蓝针织开衫'),('dress-floral','奶油碎花裙'),('tights-cream','奶油连裤袜'),('shoes-mary-jane','米白搭扣鞋'),
             ('tshirt-peach','杏桃短袖'),('trousers-sage','鼠尾草绿长裤'),('bodysuit-striped','蓝白条纹连体衣'),('raincoat-yellow','鹅黄雨衣'),
             ('sweater-oat','燕麦毛衣'),('leggings-pink','杏粉打底裤'),('socks-cream','奶油袜子'),('hat-blue','浅蓝遮阳帽'),
             ('jacket-beige','米色外套'),('overalls-denim','牛仔背带裤'),('mittens-coral','珊瑚手套'),('bib-whale','小鲸围兜')]
    sheet=sources['garment-sheet']
    # The generated grid is approximate: explicit safe crops prevent the overalls'
    # straps in row four from leaking into the leggings cell above.
    garment_boxes=[(35,55,342,303),(350,42,629,307),(685,40,879,310),(937,76,1212,300),
                   (43,345,333,609),(371,330,608,615),(635,329,931,615),(934,317,1222,619),
                   (26,636,344,901),(394,628,598,904),(655,658,895,891),(920,651,1221,891),
                   (30,919,349,1206),(372,904,611,1221),(632,951,897,1181),(946,929,1214,1212)]
    for i,(name,label) in enumerate(clothes):
        box=garment_boxes[i]
        crop=sheet.crop(box).convert('RGBA')
        white=Image.new('RGBA',crop.size,'white');white.alpha_composite(crop)
        sample=ImageOps.contain(white.convert('RGB'),(384,384),Image.Resampling.LANCZOS)
        card=Image.new('RGB',(384,384),'white');card.paste(sample,((384-sample.width)//2,(384-sample.height)//2))
        add('sample-garment-'+name,label,'samples/garments',card,['M01','M08','M09','M12','M15'],
            '虚构衣物正面示例；白底产品卡，非透明抠图。无真实尺码、价格或库存，不用正面翻转冒充背面。','garment-sheet',list(box),True)

    for name,label in [('cardigan-blue','雾蓝开衫背面'),('dress-floral','奶油碎花裙背面')]:
        image=ImageOps.contain(sources[name+'-back'].convert('RGB'),(384,384),Image.Resampling.LANCZOS)
        add('sample-garment-'+name+'-back',label,'samples/garments',image,['M10','M11','M12','M55'],
            '独立生成的同款背面示例；由AI推测，不是实拍背面，不作为真实商品识别或3D还原依据。',''+name+'-back',demo=True)

    books=[('animal-friends','动物朋友'),('moon-boat','月亮小船'),('color-kitten','颜色小猫'),('touch-sheep','绵羊花园'),
           ('feelings','我的心情'),('rainy-walk','雨天散步'),('ocean-whale','海洋小鲸'),('family-bedtime','晚安小屋'),
           ('fruit-shapes','水果形状'),('forest-music','森林音乐'),('bunny-brushing','兔兔刷牙'),('flower-garden','花园蝴蝶'),
           ('train-adventure','小火车旅行'),('snow-bear','雪地小熊'),('puppy-sharing','小狗分享'),('four-seasons','四季大树')]
    columns=[(61,299),(367,596),(667,898),(967,1199)]
    rows=[(53,302),(355,603),(657,902),(958,1201)]
    for i,(name,label) in enumerate(books):
        left,right=columns[i%4];top,bottom=rows[i//4]
        box=(left,top,right,bottom)
        crop=sources['book-sheet'].crop(box).convert('RGB')
        cover=ImageOps.fit(crop,(300,320),Image.Resampling.LANCZOS)
        add('sample-book-'+name,label,'samples/books',cover,['M03','M20','M24','M25','M28','M30','M53','M54'],
            '原创虚构绘本示例，无烘焙标题；显示名称由示例JSON提供。无ISBN、作者、出版社或在售价格，不接真实查重/推荐目录。','book-sheet',list(box),True)

    props=[('whale-plush','蓝鲸玩偶'),('pothos','绿萝盆栽'),('house-lamp','小屋夜灯'),('bunny-plush','兔子玩偶'),('woven-basket','编织收纳篮'),('rainbow','编织彩虹'),('oak-plank','橡木层板'),('crochet-rug','编织地毯'),('wood-pedestal','木质圆台')]
    sheet=sources['prop-sheet']
    for i,(name,label) in enumerate(props):
        c,r=i%3,i//3
        box=(round(c*sheet.width/3),round(r*sheet.height/3),round((c+1)*sheet.width/3),round((r+1)*sheet.height/3))
        image=contain(clean_alpha(sheet.crop(box),235),(512,512),.07)
        add('prop-'+name,label,'decorations',image,['M01','M03','M04','M08','M38'],
            '独立装饰物，透明边缘已去淡色晕染并留安全边距；不作为唯一操作或状态指示。','prop-sheet',list(box))

    # Genuine crops from the approved rendering, kept explicitly demo-only.
    today=Image.open(ROOT/'assets/design/mobile/01-today.png')
    box=(0,279,941,865)
    add('sample-hero-toddler','原效果图小屋与宝宝','samples/scenes',today.crop(box),['M01'],
        '从效果图裁切的演示小屋场景，含通用生成宝宝；不是3D、不是实际家庭照片，不应作为真实用户资料。','assets/design/mobile/01-today.png',list(box),True)
    box=(367,286,643,554)
    face=ImageOps.fit(today.crop(box).convert('RGBA'),(256,256),Image.Resampling.LANCZOS)
    mask=Image.new('L',face.size);ImageDraw.Draw(mask).ellipse((1,1,254,254),fill=255);face.putalpha(mask)
    add('sample-avatar-toddler','原效果图宝宝头像','samples/avatars',face,['M01','M38','M39'],
        '原效果图通用宝宝头像，仅用于演示；正式无头像时使用placeholder-avatar。','assets/design/mobile/01-today.png',list(box),True)
    growth=Image.open(ROOT/'assets/design/mobile/04-growth-tree.png')
    box=(71,1080,225,1233)
    add('sample-growth-kitten','原效果图小猫主题','samples/scenes',growth.crop(box),['M31','M33'],
        '原效果图小猫插画裁切，仅为演示主题缩略图，不携带成长状态。','assets/design/mobile/04-growth-tree.png',list(box),True)
    # Sample data has no real-world ISBN, prices or family records.
    fixture={'demoOnly':True,'books':[{'id':'demo-book-'+n,'displayTitle':l,'coverAsset':'sample-book-'+n,'isbn':None,'price':None} for n,l in books],
             'garments':[{'id':'demo-garment-'+n,'displayName':l,'frontAsset':'sample-garment-'+n,'backAsset':('sample-garment-'+n+'-back') if n in {'cardigan-blue','dress-floral'} else None,'size':None,'price':None} for n,l in clothes]}
    output['assets/resources/sample-data.json']=(json.dumps(fixture,ensure_ascii=False,indent=2)+'\n').encode()
    manifest={'version':'1.0','generator':'scripts/build_raster_assets.py','sources':provenance,'assets':records}
    output['assets/resources/raster-manifest.json']=(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n').encode()
    for name,raw in output.items():
        path=ROOT/name
        if check:
            assert path.is_file() and path.read_bytes()==raw,f'Stale or missing: {name}'
        else:
            path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(raw)
    print(f'{"PASS" if check else "BUILT"}: {len(records)} raster assets, {sum(len(r["variants"]) for r in records)} image variants, {len(provenance)} archived sources')


if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--check',action='store_true')
    build(ap.parse_args().check)
