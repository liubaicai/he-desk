#!/usr/bin/env python3
"""Build flat backgrounds/textures plus PNG/ICO fallbacks. Needs ImageMagick 7.
SVG remains the preferred source for icons and controls. --check is read-only.
"""
from __future__ import annotations
import argparse
import hashlib
import io
import json
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
HEADER='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">'

def digest(raw): return hashlib.sha256(raw).hexdigest()


def supplements():
    # No fonts/text; decorative compositing layers, never functional UI captures.
    common='<defs><linearGradient id="wall" x2="0" y2="1"><stop stop-color="#FFF9F2"/><stop offset="1" stop-color="#F5E8D8"/></linearGradient></defs><path fill="url(#wall)" d="M0 0h390v693H0z"/>'
    leaf='<g fill="#A6BA8F" opacity=".38"><ellipse cx="365" cy="36" rx="20" ry="8" transform="rotate(-28 365 36)"/><ellipse cx="380" cy="61" rx="20" ry="8" transform="rotate(-45 380 61)"/><path d="M345 58q28-20 45-50" fill="none" stroke="#97A879" stroke-width="3"/></g>'
    floor='<path fill="#E9D3B8" d="M0 603h390v90H0z"/><g stroke="#D5B48D" opacity=".4"><path d="M0 625h390M0 650h390M0 677h390M120 603v22M275 625v25M85 650v27"/></g>'
    specs=[
      ('bg-cream','通用奶油背景','backgrounds',390,693,common,[], 'cover'),
      ('bg-wardrobe','衣柜留白背景','backgrounds',390,693,common+leaf+floor,['M08','M09','M12'],'cover'),
      ('bg-bookshelf','书架留白背景','backgrounds',390,693,common+leaf+floor+'<path d="M0 602h390" stroke="#D5B48D" stroke-width="2"/>',['M03','M20','M25'],'cover'),
      ('bg-growth','成长留白背景','backgrounds',390,693,common+leaf+'<path d="M0 625Q110 570 230 625T390 610V693H0" fill="#E5EBD7"/><path d="M0 662Q180 600 390 653V693H0" fill="#D5E2C3"/>',['M04','M31','M33'],'cover'),
      ('bg-spending','账本留白背景','backgrounds',390,693,common+'<circle cx="370" cy="40" r="95" fill="#F8E4D7" opacity=".4"/><circle cx="15" cy="670" r="100" fill="#E5EEF0" opacity=".4"/>',['M05','M34','M35','M36','M37'],'cover'),
      ('bg-capture','录入留白背景','backgrounds',390,693,'<path fill="#F5F8F8" d="M0 0h390v693H0z"/><circle cx="390" cy="0" r="170" fill="#E7EFF0"/><circle cx="0" cy="693" r="125" fill="#F7E8DE"/>',['M10','M21'],'cover'),
      ('bg-stage','试穿舞台留白背景','backgrounds',390,693,common+'<path d="M145 0h100l100 530H45z" fill="#FFFDF8" opacity=".7"/><ellipse cx="195" cy="575" rx="140" ry="30" fill="#D7C4AD" opacity=".28"/>',['M02','M40','M55'],'cover'),
      ('texture-oak','可平铺橡木纹','textures',256,256,'<defs><pattern id="p" width="256" height="64" patternUnits="userSpaceOnUse"><path fill="#DFC5A4" d="M0 0h256v64H0z"/><g fill="none" stroke="#B58E65" opacity=".19"><path d="M-20 12Q40 3 100 12t176 0M-20 22Q40 13 100 22t176 0M-20 44Q70 34 150 44t126 0M-20 54Q70 44 150 54t126 0"/></g></pattern></defs><path fill="url(#p)" d="M0 0h256v256H0z"/>',[], 'repeat'),
      ('texture-paper','可平铺奶油纸纹','textures',64,64,'<path fill="#FFF9F2" d="M0 0h64v64H0z"/><g fill="#C6BCAA" opacity=".13"><circle cx="7" cy="12" r=".5"/><circle cx="38" cy="5" r=".6"/><circle cx="51" cy="30" r=".5"/><circle cx="19" cy="46" r=".5"/><circle cx="44" cy="56" r=".4"/></g>',[], 'repeat'),
      ('texture-linen','可平铺亚麻纹','textures',32,32,'<path fill="#F4EBDE" d="M0 0h32v32H0z"/><path d="M0 8h32M0 24h32M8 0v32M24 0v32" stroke="#C8BDAA" stroke-width=".6" opacity=".2"/>',[], 'repeat')]
    return [{'id':i,'label':label,'category':cat,'path':f'public/assets/{cat}/{i}.svg','size':{'width':w,'height':h},'pages':pages,'scaleMode':scale,'decorative':True,'usage':'无文字平面背景，按需与家具/内容叠加。' if cat=='backgrounds' else 'SVG平铺纹理；建议原尺寸repeat，避免大幅拉伸。','raw':(HEADER.format(w=w,h=h)+body+'</svg>\n').encode()} for i,label,cat,w,h,body,pages,scale in specs]


def render(job):
    path,raw,w,h=job
    result=subprocess.run(['magick','-background','none','-density','192','svg:-','-resize',f'{w}x{h}!','-strip','PNG:-'],input=raw,capture_output=True,check=True)
    im=Image.open(io.BytesIO(result.stdout))
    assert im.size==(w,h),path
    return path,result.stdout


def build(check):
    output={}; records=supplements()
    for row in records:
        output[row['path']]=row.pop('raw')
        row['sha256']=digest(output[row['path']])
    vectors=[]
    for name in ['icons-manifest','ui-manifest']:
        vectors+=json.loads((ROOT/f'assets/resources/{name}.json').read_text())['assets']
    vectors+=records
    jobs=[]; variants=[]
    for row in vectors:
        path=row['path']
        raw=output.get(path) or (ROOT/path).read_bytes()
        if row.get('fontDependent'):
            continue  # Do not silently replace CJK glyphs when no font is bundled.
        if path.startswith('public/assets/icons/'):
            # External SVG img does not inherit host currentColor. Fixed-color PNG
            # fallbacks explicitly use ink; selected navigation uses mist blue.
            color='#477C94' if row['id'].endswith('-active') else '#293640'
            raw=raw.replace(b'currentColor',color.encode())
            sizes=[(48,48),(96,96)]
        elif row['id']=='brand-app-icon-maskable':
            sizes=[(192,192),(512,512)]
        elif row['category']=='brand':
            sizes=[(96,96),(256,256)]
        else:
            size=row.get('size')
            if size: w,h=size['width'],size['height']
            else:
                box=row['viewBox'].split();w,h=int(float(box[2])),int(float(box[3]))
            factor=min(2,1400/max(w,h));sizes=[(round(w*factor),round(h*factor))]
        for w,h in sizes:
            base=str(Path(path).with_suffix(''))
            dest=f'{base}-{w}x{h}.png'
            jobs.append((dest,raw,w,h))
            variant={'assetId':row['id'],'path':dest,'width':w,'height':h,'format':'png','fixedColor':row.get('currentColor',False)}
            if row.get('sliceInsets'):
                original=row['size']
                variant['sliceInsets']={side:round(value*(h/original['height'] if side in {'top','bottom'} else w/original['width'])) for side,value in row['sliceInsets'].items()}
                variant['cssBorderImageWidth']=row['sliceInsets']
            variants.append(variant)
    with ThreadPoolExecutor(max_workers=6) as pool:
        for name,raw in pool.map(render,jobs):
            output[name]=raw
    # Explicit standard application icons, all derived from the same brand mark.
    app_svg=(ROOT/'public/assets/brand/app-icon-maskable.svg').read_bytes()
    for name,w,h in [('app-icon-192',192,192),('app-icon-512',512,512),('apple-touch-icon',180,180)]:
        path=f'public/assets/brand/{name}.png'
        _,raw=render((path,app_svg,w,h));output[path]=raw
        variants.append({'assetId':'brand-app-icon-maskable','path':path,'width':w,'height':h,'format':'png'})
    favicon=(ROOT/'public/assets/brand/favicon.svg').read_bytes()
    _,raw=render(('favicon',favicon,64,64));icon=Image.open(io.BytesIO(raw)).convert('RGBA')
    stream=io.BytesIO();icon.save(stream,'ICO',sizes=[(16,16),(32,32),(48,48),(64,64)])
    output['public/assets/brand/favicon.ico']=stream.getvalue()
    variants.append({'assetId':'brand-favicon','path':'public/assets/brand/favicon.ico','width':64,'height':64,'format':'ico'})
    for row in variants:
        raw=output[row['path']];row['bytes']=len(raw);row['sha256']=digest(raw)
    manifest={'version':'1.0','generator':'scripts/build_asset_variants.py','renderer':'ImageMagick 7 / SVG input, PNG stripped metadata','assets':records,'variants':variants}
    output['assets/resources/variants-manifest.json']=(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n').encode()
    for name,raw in output.items():
        p=ROOT/name
        if check:
            assert p.is_file() and p.read_bytes()==raw,f'Stale: {name}'
        else:
            p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(raw)
    print(f'{"PASS" if check else "BUILT"}: {len(records)} backgrounds/textures, {len(variants)} PNG/ICO variants')


if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--check',action='store_true')
    build(p.parse_args().check)
