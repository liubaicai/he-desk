#!/usr/bin/env python3
"""Combine asset manifests, map all mobile pages, build offline preview and validate.
Requires Pillow only for the contact sheet. --check never modifies outputs.
"""
from __future__ import annotations
import argparse
import hashlib
import html
import io
import json
import re
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT=Path(__file__).resolve().parents[1]
RESOURCE=ROOT/'assets/resources'


def dump(value): return (json.dumps(value,ensure_ascii=False,indent=2)+'\n').encode()
def sha(raw): return hashlib.sha256(raw).hexdigest()


def load_catalog():
    manifests=[json.loads((RESOURCE/f'{n}-manifest.json').read_text()) for n in ['icons','ui','raster','variants']]
    records=[]
    for data in manifests:
        records.extend(data['assets'])
    variants=manifests[3]['variants']
    byid={r['id']:r for r in records}
    assert len(byid)==len(records),'Duplicate logical asset IDs'
    for variant in variants:
        byid[variant['assetId']].setdefault('variants',[]).append(variant)
    for row in records:
        row['url']='/'+row['path'].removeprefix('public/')
        primary=ROOT/row['path']; raw=primary.read_bytes()
        if row.get('sha256'): assert sha(raw)==row['sha256'],row['path']
        row['sha256']=sha(raw); row['bytes']=len(raw)
        if not row.get('variants'):
            row['variants']=[]
    return records, manifests


def mapping(records):
    pages=json.loads((ROOT/'docs/mobile-pages.json').read_text())['pages']
    ids={r['id'] for r in records}
    common=['brand-mark-light','ui-button-primary','ui-button-secondary','ui-button-disabled','ui-button-focus','ui-card','ui-input-frame','placeholder-no-image','ui-state-error']
    assert set(common)<=ids
    backgrounds={'M01':'bg-nursery-room','M02':'bg-stage','M03':'bg-bookshelf','M04':'bg-growth','M05':'bg-spending','M06':'bg-login-whale','M07':'bg-login-whale','M08':'bg-wardrobe','M10':'bg-capture','M21':'bg-capture','M40':'bg-stage','M55':'bg-stage'}
    result=[]
    for page in pages:
        pid=page['id']; bg=backgrounds.get(pid,'bg-cream')
        linked=[r['id'] for r in records if pid in r.get('pages',[]) and not r.get('demoOnly')]
        specific=sorted(set([bg,*linked])-set(common))
        result.append({'pageId':pid,'name':page['name'],'routes':page['routes'],'background':bg,
                       'assets':specific,'sharedAssets':common,
                       'demoAssets':[r['id'] for r in records if pid in r.get('pages',[]) and r.get('demoOnly')],
                       'notes':'实时照片、书名、金额、状态、图表和3D模型由业务数据提供；此表不要求一次性加载所有资源。'})
    return result, common


def validate(records, manifests, pages):
    valid_pages={p['pageId'] for p in pages}
    assert len(valid_pages)==55
    filepaths=set()
    for row in records:
        assert not set(row.get('pages',[]))-valid_pages,row['id']
        entries=[{'path':row['path'],'sha256':row['sha256']},*row['variants']]
        for item in entries:
            path=ROOT/item['path'];raw=path.read_bytes()
            assert path.is_file() and sha(raw)==item['sha256'],item['path']
            assert path.resolve().is_relative_to((ROOT/'public/assets').resolve())
            filepaths.add(item['path'])
            if path.suffix=='.svg':
                doc=ET.fromstring(raw)
                assert doc.tag.endswith('svg')
                assert not re.search(rb'<(?:script|foreignObject)\b|\bon\w+\s*=|(?:href|src)\s*=\s*["\'](?:https?:|data:|//)',raw,re.I),str(path)
            else:
                with Image.open(io.BytesIO(raw)) as im:
                    im.load()
                    if item.get('width'): assert im.size==(item['width'],item['height']),item['path']
                    if row.get('alpha') and path.suffix in {'.png','.webp'}:
                        assert im.mode=='RGBA' and im.getchannel('A').getextrema()[0]==0,item['path']
    for source in manifests[2]['sources']:
        raw=(ROOT/source['archivePath']).read_bytes()
        assert sha(raw)==source['sha256'],source['archivePath']
        if source['id'].endswith('-back'):
            assert source['reference'].startswith('public/assets/samples/garments/')
    expected={str(p.relative_to(ROOT)) for p in (ROOT/'public/assets').rglob('*') if p.suffix.lower() in {'.svg','.png','.webp','.ico'}}
    assert filepaths==expected, f'Unlisted images: {expected-filepaths}; missing: {filepaths-expected}'
    fixture=json.loads((RESOURCE/'sample-data.json').read_text())
    assert fixture['demoOnly']
    for book in fixture['books']:
        assert book['isbn'] is None and book['price'] is None
    for p in pages:
        assert set(p['assets']+p['sharedAssets'])<={r['id'] for r in records}
        demo={r['id'] for r in records if r.get('demoOnly')}
        assert not set(p['assets']+p['sharedAssets']) & demo,p['pageId']
        assert set(p['demoAssets'])<=demo and not set(p['demoAssets']) & set(p['assets'])
    return filepaths


def contact_sheet(records):
    ids=['brand-mark-light','bg-nursery-room','bg-login-whale','furniture-bookshelf','furniture-wardrobe','illustration-growth-tree',
         'prop-whale-plush','prop-bunny-plush','prop-house-lamp','prop-pothos','prop-rainbow','prop-wood-pedestal',
         'sample-garment-cardigan-blue','sample-garment-cardigan-blue-back','sample-garment-dress-floral','sample-garment-dress-floral-back','sample-garment-bodysuit-striped','sample-garment-shoes-mary-jane',
         'sample-book-animal-friends','sample-book-moon-boat','sample-book-ocean-whale','sample-book-fruit-shapes','sample-book-rainy-walk','sample-book-four-seasons',
         'nav-today-active','nav-wardrobe-active','nav-bookshelf-active','nav-growth-active','nav-spending-active','ui-state-empty-wardrobe',
         'guide-front','guide-back','placeholder-garment-front','placeholder-book-cover','ui-button-primary','ui-button-secondary']
    byid={r['id']:r for r in records}
    canvas=Image.new('RGB',(1440,1530),'#FFF9F2');draw=ImageDraw.Draw(canvas)
    font_path='/usr/share/fonts/google-noto-sans-cjk-vf-fonts/NotoSansCJK-VF.ttc'
    font=ImageFont.truetype(font_path,18) if Path(font_path).is_file() else ImageFont.load_default()
    title=ImageFont.truetype(font_path,34) if Path(font_path).is_file() else font
    for face in (font,title):
        if hasattr(face,'set_variation_by_name'):
            try: face.set_variation_by_name('Regular')
            except (ValueError,OSError): pass
    draw.text((32,20),'小鲸成长屋 · 开发图片资源',fill='#293640',font=title)
    draw.text((34,70),'品牌 / 场景 / 空家具 / 装饰 / 示例物品 / 图标 / 拍摄指南',fill='#477C94',font=font)
    for i,ident in enumerate(ids):
        row=byid[ident];x=24+(i%6)*236;y=118+(i//6)*230
        draw.rounded_rectangle((x,y,x+224,y+215),radius=18,fill='#F1E9DD')
        # Dark brand requires the proper background; all selected assets here use light.
        path=row['path']
        if path.endswith('.svg'):
            path=next(v['path'] for v in row['variants'] if v['path'].endswith('.png'))
        image=Image.open(ROOT/path).convert('RGBA')
        cap=176 if not ident.startswith('nav-') else 76
        fitted=ImageOps.contain(image,(206,cap),Image.Resampling.LANCZOS)
        canvas.paste(fitted,(x+(224-fitted.width)//2,y+10+(176-fitted.height)//2),fitted)
        label=row['label']
        while draw.textlength(label,font=font)>202:
            label=label[:-2]+'…'
        draw.text((x+10,y+187),label,fill='#293640',font=font)
    result=io.BytesIO();canvas.save(result,'PNG',optimize=True);return result.getvalue()


def gallery(records,pages,counts):
    e=html.escape
    categories=sorted({r['category'] for r in records})
    cards=[]
    for row in records:
        href='../../'+row['path'];image=href
        if row.get('currentColor'):
            image='../../'+row['variants'][0]['path']
        variants=' '.join(f'<a href="../../{e(v["path"])}">{e(v.get("role",v.get("format","png")))} {v.get("width","")}×{v.get("height","")}</a>' for v in row['variants'])
        search=e(' '.join([row['id'],row['label'],row['category'],*row.get('pages',[])]),quote=True)
        cards.append(f'<article data-search="{search}" data-cat="{e(row["category"])}"><a class="preview" href="{e(href)}"><img loading="lazy" src="{e(image)}" alt="{e(row["label"])}"></a><h3>{e(row["label"])}</h3><code>{e(row["id"])}</code><p>{e(row.get("usage",""))}</p><p class="variants"><a href="{e(href)}">原文件</a> {variants}</p>{"<b>仅演示</b>" if row.get("demoOnly") else ""}</article>')
    options=''.join(f'<option>{e(c)}</option>' for c in categories)
    page_table=''.join(f'<tr><td>{p["pageId"]} {e(p["name"])}</td><td><code>{p["background"]}</code></td><td>{len(p["assets"])} 专属/关联资源</td></tr>' for p in pages)
    return f'''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>小鲸成长屋 · 图片资源库</title>
<style>*{{box-sizing:border-box}}body{{margin:0;background:#fff9f2;color:#293640;font:16px system-ui,sans-serif}}header,main{{max-width:1500px;margin:auto;padding:24px}}header{{position:sticky;top:0;background:#fff9f2f5;z-index:2;border-bottom:1px solid #dfc5a4}}h1{{font-size:26px;margin:0 0 8px}}a{{color:#32677f}}input,select{{padding:12px;border:1px solid #b8c9cd;border-radius:12px;font:inherit;max-width:100%}}input{{width:360px}}#grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:18px}}article{{padding:14px;background:white;border:1px solid #eddfce;border-radius:18px;min-width:0}}article[hidden]{{display:none}}.preview{{height:190px;display:flex;align-items:center;justify-content:center;background-color:#eee9e0;background-image:linear-gradient(45deg,#e5ded2 25%,transparent 25%),linear-gradient(-45deg,#e5ded2 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e5ded2 75%),linear-gradient(-45deg,transparent 75%,#e5ded2 75%);background-size:20px 20px;background-position:0 0,0 10px,10px -10px,-10px 0;border-radius:12px;overflow:hidden}}img{{max-height:100%;max-width:100%;object-fit:contain}}code{{font-size:12px;overflow-wrap:anywhere}}h3{{font-size:16px;margin:12px 0 4px}}p{{font-size:13px;line-height:1.6}}.variants a{{display:inline-block;margin:3px}}b{{color:#9b5c37;font-size:12px}}table{{border-collapse:collapse;width:100%}}td{{padding:8px;border-bottom:1px solid #dfc5a4}}body.dark .preview{{background:#293640}}button{{padding:10px;border-radius:12px;cursor:pointer}}#empty{{display:none}}</style>
<header><h1>小鲸成长屋 · 图片资源库</h1><p>{len(records)} 个独立资源 · {counts['imageFiles']} 个格式/尺寸文件 · 55页映射 · 示例图片均为虚构</p><input id="search" aria-label="搜索资源" placeholder="搜索名称、ID、页面编号…"><select id="category" aria-label="资源类别"><option value="">所有类别</option>{options}</select> <button id="theme" type="button">切换深色预览底</button><p id="counter" aria-live="polite"></p><a href="../../docs/07-image-assets.md">使用规范</a> · <a href="asset-manifest.json">完整机器清单</a> · <a href="page-assets.json">逐页映射</a> · <a href="asset-contact-sheet.png">总览图</a></header>
<main><div id="empty">没有匹配的资源，请清空筛选。</div><section id="grid">{''.join(cards)}</section><details><summary>55个页面的背景与资源映射</summary><table>{page_table}</table></details></main>
<script>const search=document.querySelector('#search'),category=document.querySelector('#category'),cards=[...document.querySelectorAll('article')];function filter(){{let n=0;const q=search.value.toLocaleLowerCase().trim();for(const c of cards){{const visible=c.dataset.search.toLocaleLowerCase().includes(q)&&(!category.value||c.dataset.cat===category.value);c.hidden=!visible;n+=visible}}document.querySelector('#counter').textContent=`显示 ${{n}} / ${{cards.length}}`;document.querySelector('#empty').style.display=n?'none':'block'}}search.addEventListener('input',filter);category.addEventListener('change',filter);document.querySelector('#theme').addEventListener('click',()=>document.body.classList.toggle('dark'));filter();</script></html>'''.encode()


def build(check):
    records,manifests=load_catalog();pages,common=mapping(records)
    files=validate(records,manifests,pages)
    counts={'logicalAssets':len(records),'imageFiles':len(files),'sourceSheets':len(manifests[2]['sources']),'pages':len(pages),'categories':dict(sorted(Counter(r['category'] for r in records).items()))}
    data={'schemaVersion':'1.0','date':'2026-12-08','sourceDesignVersion':'1.1','status':'2d-runtime-assets-not-app-implementation',
          'counts':counts,'urlRule':'public/assets/foo -> /assets/foo','sharedAssets':common,'assets':records}
    out={
      'assets/resources/asset-manifest.json':dump(data),
      'assets/resources/page-assets.json':dump({'sharedAssets':common,'pages':pages}),
      'assets/resources/asset-gallery.html':gallery(records,pages,counts),
      'assets/resources/asset-contact-sheet.png':contact_sheet(records),
      'public/assets/tokens.css':b':root{--asset-cream:#fff9f2;--asset-oak:#dfc5a4;--asset-blue:#477c94;--asset-peach:#e7b2ac;--asset-ink:#293640;--asset-bg-cream:url("./backgrounds/bg-cream.svg");--asset-texture-oak:url("./textures/texture-oak.svg");}\n'
    }
    for name,raw in out.items():
        p=ROOT/name
        if check: assert p.is_file() and p.read_bytes()==raw,f'Stale: {name}'
        else: p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(raw)
    print(('PASS' if check else 'BUILT')+': '+json.dumps(counts,ensure_ascii=False))

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--check',action='store_true');build(p.parse_args().check)
