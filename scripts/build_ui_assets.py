#!/usr/bin/env python3
"""Rebuild he-desk's owned UI SVG assets using the Python standard library.

Run: python3 scripts/build_ui_assets.py
Verify without writing: python3 scripts/build_ui_assets.py --check
Only the four assigned public directories and ui-manifest.json are written.
SVGs intentionally contain no text, fonts, raster data, scripts or remote links.
"""
from __future__ import annotations

import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
CREAM, WOOD, BLUE, PINK = '#FFF9F2', '#DFC5A4', '#477C94', '#E7B2AC'
INK, RED, PALE, SAGE = '#293640', '#A24742', '#EDF2F3', '#8DA88A'
ASSETS: list[dict] = []
OUTPUTS: dict[str, str] = {}


def path(d, fill='none', stroke=BLUE, width=2.5, extra=''):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width}" {extra}/>'


def rect(x, y, w, h, radius=0, fill='none', stroke=BLUE, width=2, extra=''):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{fill}" stroke="{stroke}" stroke-width="{width}" {extra}/>'


def circle(x, y, r, fill='none', stroke=BLUE, width=2):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"/>'


def group(body, transform):
    return f'<g transform="{transform}">{body}</g>'


def line(x1, y1, x2, y2, stroke=BLUE, width=2, extra=''):
    return f'<path d="M{x1} {y1}L{x2} {y2}" stroke="{stroke}" stroke-width="{width}" fill="none" {extra}/>'


def svg(body, w, h, decorative):
    hidden = ' aria-hidden="true"' if decorative else ''
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" '
            f'viewBox="0 0 {w} {h}" fill="none" stroke-linecap="round" stroke-linejoin="round" '
            f'focusable="false"{hidden}>\n{body}\n</svg>\n')


def add(ident, folder, category, label, body, size=(96, 96), usage='', scale='contain', decorative=False, insets=None, pages=()):
    rel = f'public/assets/{folder}/{ident}.svg'
    content = svg(body, *size, decorative)
    entry = dict(id=ident, path=rel, category=category, label=label,
                 size={'width': size[0], 'height': size[1]}, usage=usage,
                 scaleMode=scale, decorative=decorative, pages=list(pages),
                 sha256=hashlib.sha256(content.encode()).hexdigest())
    if insets:
        entry['sliceInsets'] = dict(zip(['top', 'right', 'bottom', 'left'], insets))
    ASSETS.append(entry)
    OUTPUTS[rel] = content


def shirt(back=False, fill=CREAM):
    outline = path('M32 22L19 29L9 46L25 55L30 46V81H66V46L71 55L87 46L77 29L64 22', fill)
    # Front has a deep collar and asymmetrical chest pocket. Back has a shallow
    # neck, full shoulder-yoke seam and centre pleat: independently authored paths.
    if back:
        detail = path('M32 22Q48 30 64 22') + path('M29 37Q48 43 67 37') + line(48, 41, 48, 69, WOOD)
    else:
        detail = path('M32 22Q34 43 48 43Q62 43 64 22') + path('M53 50H62V60Q57.5 65 53 60Z', PINK, BLUE, 1.5)
    return outline + detail + line(31, 75, 65, 75, WOOD, 1.5)


def book():
    return rect(23, 13, 51, 70, 5, CREAM) + path('M31 13V83M31 74H74', 'none', WOOD) + path('M42 29Q52 19 63 29Q59 43 47 45Q40 40 42 29Z', PINK, BLUE, 1.5) + line(43, 57, 63, 57, WOOD) + line(43, 64, 57, 64, WOOD)


def open_book():
    return path('M48 31Q31 20 12 27V73Q31 66 48 77Q65 66 84 73V27Q65 20 48 31Z', CREAM) + line(48, 32, 48, 76) + path('M21 40Q32 37 40 42M21 50Q32 47 40 52M57 42Q67 37 76 40M57 52Q67 47 76 50', 'none', WOOD, 2)


def sprout():
    return path('M48 80V43M48 55Q21 56 22 28Q48 26 48 55Z', SAGE) + path('M48 45Q48 19 76 18Q78 45 48 45Z', WOOD) + path('M30 80Q48 71 66 80', 'none', WOOD)


def heart():
    return path('M48 78C38 69 16 55 16 35C16 14 42 13 48 29C54 13 80 14 80 35C80 55 58 69 48 78Z', PINK)


def cloud():
    return path('M24 71C3 71 3 43 23 41C24 16 59 13 67 36C89 31 98 64 77 71Z', CREAM) + path('M25 81H40M53 81H72', 'none', WOOD)


def star():
    return path('M48 10L59 35L87 38L66 56L72 84L48 70L24 84L30 56L9 38L37 35Z', WOOD)


def whale():
    return path('M15 42C21 19 63 18 70 46Q81 47 87 32Q93 54 75 65C49 87 10 78 15 42Z', BLUE, BLUE) + path('M22 60Q38 70 61 65', 'none', CREAM) + circle(29, 43, 2, INK, INK, 0) + path('M47 17Q38 9 34 16M47 17Q50 3 57 10', 'none', BLUE, 3) + path('M49 54Q62 52 56 65Z', PINK, PINK)


def bubble():
    return path('M20 20H76Q86 20 86 30V59Q86 69 76 69H44L26 82L29 69H20Q10 69 10 59V30Q10 20 20 20Z', CREAM) + circle(30, 44, 3, WOOD, WOOD, 0) + circle(48, 44, 3, WOOD, WOOD, 0) + circle(66, 44, 3, WOOD, WOOD, 0)


def footprints():
    return '<ellipse cx="34" cy="57" rx="12" ry="20" fill="'+PINK+'" stroke="'+BLUE+'" stroke-width="2" transform="rotate(-20 34 57)"/>' + '<ellipse cx="65" cy="39" rx="11" ry="18" fill="'+WOOD+'" stroke="'+BLUE+'" stroke-width="2" transform="rotate(17 65 39)"/>' + ''.join(circle(x,y,r,PINK,BLUE,1.4) for x,y,r in [(21,33,4),(30,28,4),(40,29,3),(52,15,3),(61,12,4),(71,15,4)])


def face(x=48, y=35, r=17):
    return circle(x,y,r,CREAM) + path(f'M{x-r} {y-3}Q{x-4} {y-22} {x+6} {y-12}Q{x+12} {y-15} {x+r} {y-3}', WOOD, BLUE, 1.8)


def bust():
    return face() + path('M20 83Q20 57 48 57Q76 57 76 83Z', PALE)


def camera():
    return path('M13 31H30L35 22H61L66 31H83V76H13Z', CREAM) + circle(48,53,15,PALE) + circle(48,53,8,'none',WOOD) + circle(73,39,2,BLUE,BLUE,0)


def cube():
    return path('M48 13L78 30V65L48 83L18 65V30Z', CREAM) + path('M18 30L48 48L78 30M48 48V83', 'none', BLUE) + path('M33 22L63 40M33 39L63 22', 'none', WOOD, 1.5)


def hanger():
    return path('M41 27C41 15 58 15 58 26C58 33 48 33 48 42L16 61Q11 66 19 68H77Q85 66 80 61L48 42', 'none', BLUE, 3)


def wallet():
    return rect(12,27,71,52,9,CREAM) + path('M20 27V20L69 12V27',WOOD) + rect(57,44,30,21,6,PINK) + circle(67,54,2,BLUE,BLUE,0)


def magnifier():
    return circle(40,39,25,CREAM) + line(58,57,83,82,BLUE,7) + path('M25 37Q26 25 38 24','none',WOOD,3)


def build_buttons():
    variants = [
        ('primary','主按钮',BLUE,BLUE,16), ('secondary','次按钮',CREAM,BLUE,16),
        ('danger','危险按钮',RED,RED,16), ('disabled','禁用按钮','#E4E2DE','#B8BBB9',16),
        ('pressed','主按钮按下','#365F73','#365F73',16),
        ('focus','键盘焦点叠层','none',BLUE,20),
        ('icon-button','图标按钮',CREAM,WOOD,22),
        ('icon-button-selected','图标按钮选中',PALE,BLUE,22),
        ('tab-pill','分段标签未选',CREAM,WOOD,18),
        ('tab-pill-active','分段标签选中',BLUE,BLUE,18),
        ('chip','筛选筹码',CREAM,WOOD,10),
        ('chip-selected','筛选筹码选中',PALE,BLUE,10),
        ('fab','浮动主操作底图',BLUE,BLUE,18),
        ('danger-outline','危险操作次按钮',CREAM,RED,16),
    ]
    for name,label,fill,stroke,r in variants:
        square=name in {'icon-button','icon-button-selected','fab'}
        w,h=(56,56) if square else (160,56)
        body=rect(4,4,w-8,h-8,r,fill,stroke,2)
        if name=='pressed': body+=path('M19 8H141','none','#294C5C',3)
        if name=='focus': body=rect(2,2,w-4,h-4,20,'none',BLUE,3)
        if name=='chip-selected': body+=line(18,45,142,45,BLUE,2)
        add('ui-button-'+name,'ui','button',label,body,(w,h),
            'CSS优先：真实<button>承载文案/图标、disabled与focus-visible语义；此无文字底图仅用于兼容主题。焦点图叠加于按钮外，不代替主底图。' if name=='focus' else 'CSS优先；无文字兼容底图，不是交互组件。文案、图标和ARIA状态由应用提供，触控区域至少44px。',
            'contain' if square else 'nine-slice',True,
            None if square else (22,24,22,24))


def build_surfaces():
    rows=[
        ('card','基础卡片',rect(4,4,312,152,20,CREAM,WOOD), (320,160), (24,24,24,24)),
        ('card-raised','浮起卡片',rect(6,9,308,146,20,WOOD,'none')+rect(4,3,308,146,20,CREAM,WOOD),(320,160),(28,28,28,28)),
        ('surface-inset','内凹分组',rect(4,4,312,152,16,PALE,WOOD)+path('M22 10H298','none','#D6E1E3',3),(320,160),(22,22,22,22)),
        ('nav-base','底部导航背景',path('M1 79V23Q1 1 23 1H337Q359 1 359 23V79Z',CREAM,WOOD,1.5),(360,80),(26,26,4,26)),
        ('upload-frame','上传照片框',rect(5,5,190,230,18,'none',BLUE,2,extra='stroke-dasharray="6 7"'),(200,240),(24,24,24,24)),
        ('upload-selected','已选上传框',rect(4,4,192,232,18,PALE,BLUE,3),(200,240),(24,24,24,24)),
        ('bottom-sheet','底部面板',path('M1 199V28Q1 1 28 1H332Q359 1 359 28V199Z',CREAM,WOOD,1.5),(360,200),(30,30,4,30)),
        ('input-frame','输入框',rect(2,2,316,52,12,CREAM,BLUE,1.5),(320,56),(16,16,16,16)),
        ('notice-frame','提示框',rect(3,3,314,90,14,CREAM,WOOD)+path('M9 19V77','none',BLUE,4),(320,96),(20,20,20,20)),
    ]
    for name,label,body,size,insets in rows:
        add('ui-'+name,'ui','surface',label,body,size,'CSS优先；中间区域留给真实内容；9-slice保持圆角与描边，禁止直接非等比缩放轮廓。nav/sheet底部留白和安全区由CSS处理；上传虚线需CSS时可改用border: dashed。','nine-slice',True,insets)


def build_placeholders():
    examples=[
        ('garment-front','衣物正面',shirt(),['M10','M11','M12']),
        ('garment-back','衣物背面',shirt(True),['M10','M11','M12']),
        ('book-cover','书封',book(),['M03','M20','M24']),
        ('avatar','宝宝头像',bust(),['M07','M39']),
        ('family','家庭头像',group(bust(),'translate(-3 6) scale(.65)')+group(bust(),'translate(37 6) scale(.65)')+group(bust(),'translate(24 38) scale(.5)'),['M38','M41']),
        ('photo','照片',camera(),['M32','M46']),
        ('model-3d','三维模型',cube(),['M02','M40','M55']),
        ('no-image','无图片',rect(13,17,70,62,7,CREAM)+circle(34,35,6,WOOD,WOOD,0)+path('M15 67L34 48L48 61L62 46L81 67')+line(15,84,83,12,PINK,5),['M09','M20','M46']),
        ('receipt','购买凭据',path('M24 12H72V84L64 79L56 84L48 79L40 84L32 79L24 84Z',CREAM)+path('M34 29H62M34 40H53M34 52H62M34 65H47','none',WOOD),['M35','M36']),
        ('outfit','搭配预览',group(shirt(),'translate(1 2) scale(.62)')+path('M59 50H83L87 85H74L71 64L68 85H55Z',WOOD),['M14','M16']),
        ('book-set','套装封面',rect(15,18,53,68,4,WOOD)+rect(22,12,53,68,4,PINK)+group(book(),'translate(8 -4) scale(.9)'),['M25']),
        ('measurement','身体测量',bust()+rect(78,15,10,68,3,WOOD)+path('M79 26H84M79 37H86M79 48H84M79 59H86M79 70H84','none',BLUE,1.5),['M39']),
    ]
    for name,label,body,pages in examples:
        add('placeholder-'+name,'placeholders','placeholder',label,body,usage='仅在缺失对应素材时显示；不是识别结果或真实家庭数据。应用提供本地化alt；旁边已有等价说明时alt为空。',scale='contain',pages=pages)


def build_decorations():
    flower=''.join(group('<ellipse cx="48" cy="28" rx="12" ry="18" fill="'+PINK+'" stroke="'+BLUE+'" stroke-width="1.5"/>',f'rotate({a} 48 48)') for a in [0,72,144,216,288])+circle(48,48,12,WOOD)
    leaf=path('M20 77C12 37 38 14 79 17C80 57 58 85 20 77Z',SAGE)+path('M24 72L67 29M43 53L40 33M43 53L64 55','none',CREAM,2)
    decos=[
        ('leaf','叶片',leaf), ('branch','叶枝',group(leaf,'translate(24 3) scale(.6)')+group(leaf,'translate(68 44) rotate(78) scale(.47)')+path('M24 86Q50 61 58 23','none',BLUE,3)),
        ('flower','小花',flower),('star','小星星',star()),('cloud','小云彩',cloud()),
        ('tape','纸胶带',path('M11 29L16 22L21 29L26 22L31 29L36 22L41 29L46 22L51 29L56 22L61 29L66 22L71 29L76 22L85 29V68L79 73L74 67L69 73L64 67L59 73L54 67L49 73L44 67L39 73L34 67L29 73L24 67L19 73L11 68Z',WOOD,'none')+path('M20 40H77M20 54H77','none',CREAM,2)),
        ('sticker','翘角贴纸',path('M18 14H78V62L57 83H18Z',CREAM)+path('M57 83V62H78',PINK)),
        ('little-book','小书',open_book()),('footprints','小脚印',footprints()),('whale','小鲸',whale()),('bubble','气泡',bubble()),('heart','爱心',heart()),
        ('sun','小太阳',circle(48,48,21,WOOD)+''.join(group(line(48,9,48,18),f'rotate({a} 48 48)') for a in range(0,360,45))),
        ('moon','月亮',path('M68 13C18 8 9 76 56 84Q75 84 86 67C42 80 28 33 68 13Z',WOOD)),
        ('sprout','幼芽',sprout()),
        ('sparkle','闪光',path('M48 12Q51 44 80 48Q51 52 48 84Q45 52 16 48Q45 44 48 12Z',PINK)+circle(77,18,4,WOOD,WOOD,0)),
        ('rainbow','小彩虹',path('M13 77V52A35 35 0 0 1 83 52V77','none',WOOD,9)+path('M25 77V52A23 23 0 0 1 71 52V77','none',PINK,8)+path('M37 77V52A11 11 0 0 1 59 52V77','none',BLUE,7)),
        ('ribbon','书签丝带',path('M28 12H68V85L48 70L28 85Z',PINK)+line(35,23,61,23,CREAM,2)),
    ]
    for name,label,body in decos:
        add('decoration-'+name,'decorations','decoration',label,body,usage='轻量静态装饰；aria-hidden=true或img alt=""，不承载状态、计数或唯一操作含义。',decorative=True)
    growth=[('language','语言交流',bubble()),('cognition','认知探索',magnifier()),('social','情绪与社交',heart()),('sensory','感官与动作',footprints()),('habits','生活习惯',path('M18 44L48 17L78 44V81H18Z',CREAM)+rect(38,53,20,28,4,PINK)+path('M25 41H71','none',WOOD)),('arts','艺术与节奏',path('M37 69V28L73 19V60M37 39L73 30','none',BLUE,4)+ '<ellipse cx="26" cy="71" rx="12" ry="9" fill="'+PINK+'" stroke="'+BLUE+'" stroke-width="2"/>'+ '<ellipse cx="62" cy="62" rx="12" ry="9" fill="'+WOOD+'" stroke="'+BLUE+'" stroke-width="2"/>')]
    for name,label,body in growth:
        add('decoration-growth-'+name,'decorations','growth-node',label,circle(48,48,44,CREAM,WOOD,1.5)+group(body,'translate(13 13) scale(.73)'),usage='成长树主题节点图；主题名称、接触/观察状态和计数由应用提供；不表示能力达标。作为按钮子图时alt为空，由按钮提供名称。',pages=['M04','M31'])


def build_guides():
    corners=path('M18 54V18H54M146 18H182V54M182 186V222H146M54 222H18V186','none',BLUE,3)
    motifs={
        'front':(shirt(),'衣物正面：深领口与前胸口袋','M10'),
        'back':(shirt(True),'衣物背面：浅后领、后肩缝与中褶；独立绘制非镜像','M10'),
        'label':(path('M26 12H70V82L48 72L26 82Z',CREAM)+circle(48,23,4,'none',WOOD)+path('M35 39H61M35 50H61M35 61H52','none',WOOD),'尺码/洗护标签','M10'),
        'book-cover':(book(),'整本书封及书脊轮廓','M21'),
        'barcode':(rect(10,22,76,54,5,CREAM)+''.join(rect(x,31,w,36,0,BLUE,'none',0) for x,w in [(19,2),(24,4),(31,1),(35,3),(41,2),(48,4),(55,1),(59,2),(65,4),(73,2)])+line(14,49,82,49,PINK,2),'ISBN条码定位示意，不可扫描的虚构条纹','M21'),
    }
    for name,(body,label,page) in motifs.items():
        add('guide-'+name,'guides','capture-guide',label,corners+group(body,'translate(28 48) scale(1.5)'),(200,240),'相机叠加参考；轮廓与四角留出拍摄余量，应用提供当前步骤、重拍及补拍说明。图形不是识别结论或强制裁切边界。保持纵横比，不镜像。',pages=[page])


def build_states():
    cabinet=rect(19,12,58,70,5,CREAM,WOOD)+line(22,27,74,27,WOOD)+group(hanger(),'translate(16 20) scale(.67)')+line(29,82,29,89,WOOD,3)+line(67,82,67,89,WOOD,3)
    shelf=path('M14 12V83H83V12M14 47H83M14 78H83','none',WOOD,4)+group(book(),'translate(0 2) scale(.56)')+group(book(),'translate(35 8) scale(.48)')
    offline=path('M13 35Q48 4 83 35M25 49Q48 28 71 49M38 63Q48 54 58 63','none',BLUE,5)+circle(48,78,4,BLUE,BLUE,0)+line(15,12,83,85,PINK,6)
    error=path('M48 14L86 79H10Z',CREAM,RED,3)+line(48,36,48,55,RED,4)+circle(48,67,2,RED,RED,0)
    lock=rect(23,42,50,40,8,CREAM)+path('M33 42V29Q33 10 48 10Q63 10 63 29V42','none',BLUE,4)+circle(48,58,4,WOOD)+line(48,62,48,69)
    success=circle(48,48,34,PALE,BLUE,3)+path('M30 49L43 62L68 35','none',BLUE,5)
    tasks=rect(22,15,55,70,7,CREAM)+rect(36,9,26,13,5,WOOD)+path('M32 40L36 44L43 35M50 40H66M32 59L36 63L43 54M50 59H66','none',BLUE,2.5)
    archive=rect(17,37,63,46,5,CREAM)+rect(12,25,73,15,4,WOOD)+rect(36,49,25,9,3,PINK)
    rows=[('empty-wardrobe','空衣柜',cabinet,['M08','M09']),('empty-books','空书架',shelf,['M03','M20']),('empty-search','无搜索结果',magnifier(),['M09','M20','M26']),('empty-reading','暂无共读',open_book(),['M29']),('empty-spending','暂无花费',wallet(),['M05','M34']),('empty-growth','成长待探索',sprout(),['M04','M31']),('offline','网络离线',offline,['M51']),('error','操作出错',error,['M13','M51']),('forbidden','无访问权限',lock,['M51']),('success','操作成功',success,['M11','M23']),('empty-tasks','暂无任务',tasks,['M47']),('empty-archive','暂无归档',archive,['M48'])]
    for name,label,body,pages in rows:
        scene='<ellipse cx="120" cy="151" rx="71" ry="9" fill="'+WOOD+'" opacity=".22"/>' + group(body,'translate(58 20) scale(1.3)')
        scene+=circle(36,53,5,PINK,PINK,0)+circle(202,111,4,WOOD,WOOD,0)+path('M193 35V47M187 41H199','none',WOOD,2)
        add('ui-state-'+name,'ui','empty-state',label,scene,(240,180),'状态插画；应用另行提供真实标题、说明和操作按钮，不含动态文案。若相邻文案已说明状态，img alt为空；否则提供准确alt。仅用success表示已确认成功。',pages=pages)


def validate(content, entry):
    root = ET.fromstring(content)
    assert root.tag == '{http://www.w3.org/2000/svg}svg', entry['id']
    size=entry['size']
    assert root.get('viewBox') == f'0 0 {size["width"]} {size["height"]}'
    allowed={'svg','g','path','rect','circle','ellipse'}
    for node in root.iter():
        assert node.tag.split('}')[-1] in allowed, (entry['id'],node.tag)
        assert not (node.text or '').strip(), entry['id']
        for key,value in node.attrib.items():
            assert not key.lower().startswith('on') and 'href' not in key.lower()
            assert 'url(' not in value and 'data:' not in value and 'http' not in value
    assert entry['path'].startswith(('public/assets/ui/ui-','public/assets/placeholders/placeholder-','public/assets/decorations/decoration-','public/assets/guides/guide-'))
    assert entry['scaleMode'] in {'contain','nine-slice'}
    if entry['scaleMode']=='nine-slice':
        ins=entry['sliceInsets']
        assert ins['left']+ins['right'] < size['width'] and ins['top']+ins['bottom'] < size['height']


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check',action='store_true',help='validate XML, manifest and exact reproducibility without writing')
    args=parser.parse_args()
    for build in [build_buttons,build_surfaces,build_placeholders,build_decorations,build_guides,build_states]: build()
    pages={p['id'] for p in json.loads((ROOT/'docs/mobile-pages.json').read_text())['pages']}
    assert len(ASSETS)==76 and len({r['id'] for r in ASSETS})==76
    assert len({r['sha256'] for r in ASSETS})==76, 'Accidental duplicate SVGs'
    for entry in ASSETS:
        validate(OUTPUTS[entry['path']],entry)
        assert set(entry['pages']) <= pages
    counts=dict(sorted(Counter(e['category'] for e in ASSETS).items()))
    manifest={
        'version':'1.0','sourceDesignVersion':'1.1','generator':'scripts/build_ui_assets.py',
        'palette':{'cream':CREAM,'wood':WOOD,'blue':BLUE,'pink':PINK,'ink':INK,'danger':RED,'sage':SAGE},
        'pathBase':'repository-root','publicUrlRule':'Remove the leading public/ and prepend /; e.g. /assets/ui/ui-button-primary.svg',
        'total':len(ASSETS),'counts':counts,
        'usageNotes':[
            '全部为自绘透明矢量，无文字、emoji、外部图片、字体、动态脚本；画布不铺不透明背景。',
            '按钮/表面优先CSS；资源为兼容底图，不含标签、触控处理或ARIA语义。实际控件至少44px，禁用与焦点仍由HTML/CSS表达。',
            'nine-slice使用sliceInsets作为源viewBox像素；CSS示例border-image-source:url(...); border-image-slice:22 24 22 24 fill; border-image-width:22px 24px 22px 24px; border-style:solid。目标至少保留两侧切片总尺寸，内容留白另设padding。复杂虚线优先CSS border。',
            'contain资源保持viewBox比例，禁止用cover裁掉衣物轮廓、指南四角或状态符号。装饰可等比缩放但不承担唯一状态信息。',
            'decorative=true表示装饰性底图/装饰；img使用alt=""，inline使用aria-hidden=true。decorative=false须由应用根据上下文提供本地化alt或所在按钮名称，邻接同义文案时可用空alt。',
            '指南front/back独立绘制：前领深且有胸袋，后领浅且有后肩缝/中褶；不是翻转图片。条码仅几何定位示意，不应当作可扫描的ISBN。',
            '所有label及usage为开发元数据，不烘焙进SVG；文案、金额、进度和成长状态由应用提供。',
        ],
        'assets':ASSETS,
    }
    OUTPUTS['assets/resources/ui-manifest.json']=json.dumps(manifest,ensure_ascii=False,indent=2)+'\n'
    errors=[]
    for rel,content in OUTPUTS.items():
        dest=ROOT/rel
        if args.check:
            if not dest.is_file() or dest.read_text()!=content: errors.append(rel)
        else:
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_text(content)
    if errors: raise SystemExit('Missing or stale outputs: '+', '.join(errors))
    print(('PASS' if args.check else 'GENERATED')+f': {len(ASSETS)} unique SVGs; XML and page references validated; {counts}')
    print('Manifest: assets/resources/ui-manifest.json; all paths repository-relative')


if __name__=='__main__': main()
