"""Offline, deterministic builder for the WhaleHouse recommendation catalog."""

import argparse
import csv
import hashlib
import io
import json
import re
import unicodedata
import xml.etree.ElementTree as ET
from pathlib import Path

import zopfli.gzip
from opencc import OpenCC


ROOT = Path(__file__).resolve().parent
SNAPSHOTS = {
    'moe.csv': 'b9a69406c542a57cb0f5f646b9548ff3caead5432c9614c6f5e3f29e72bf2790',
    'nlpi.xml': '5b6b78b9411ecfefb71eb04da5ce7cb2a6993b16a5013e4ba4a79f3f5b95ef0a',
}
SIMPLIFY = OpenCC('t2s')
TAGS = {'语言', '认知', '情绪', '感官', '生活', '艺术', '睡前', '自然', '综合'}
LANGUAGES = {'中文', '英文', '双语', '其他'}
REQUIRED = {'id', 'source', 'name', 'author', 'language', 'tag', 'ageLabel'}
OPTIONAL = {'minMonths', 'maxMonths', 'ranges', 'original', 'topic', 'year',
            'translator', 'publisher', 'isbn', 'tip', 'award'}
MAX_MONTH = 216


def snapshot(name):
    # Verify the exact reviewed bytes before parsing XML or interpreting CSV.
    data = (ROOT / 'sources' / name).read_bytes()
    if hashlib.sha256(data).hexdigest() != SNAPSHOTS[name]:
        raise ValueError(f'Unreviewed snapshot: {name}')
    return data.decode('utf-8-sig')


def clean(text):
    text = unicodedata.normalize('NFC', text)
    text = ''.join(' ' if unicodedata.category(c).startswith('C') else c for c in text)
    return ' '.join(text.split())


def age_fields(label):
    """Convert an inclusive whole-year endpoint to its final month, preserving gaps."""
    parts = []
    for segment in re.split('[,，、]', label.replace('歲', '岁')):
        segment = segment.strip()
        if segment in ('全龄适用', '全年龄', '全齡適用', '全年齡'):
            return {'minMonths': 0, 'maxMonths': MAX_MONTH}
        m = re.fullmatch(r'(\d{1,3})(\.5)?(?:[-~至～](\d{1,3}))?岁(以上)?', segment)
        if not m:
            continue
        first, half, last, plus = m.groups()
        low = int(first) * 12 + (6 if half else 0)
        high = MAX_MONTH if plus else min(MAX_MONTH, int(last or first) * 12 + 11)
        if low <= high and (not last or int(last) * 12 + 11 >= low):
            parts.append((low, high))
    merged = []
    for low, high in sorted(parts):
        if merged and low <= merged[-1][1] + 1:
            merged[-1][1] = max(high, merged[-1][1])
        else:
            merged.append([low, high])
    if not merged:
        return {}
    fields = {'minMonths': merged[0][0], 'maxMonths': merged[0][1]}
    if len(merged) > 1:
        fields['ranges'] = ','.join(f'{low}-{high}' for low, high in merged)
    return fields


# The original subject remains separate from this lighter-weight UI grouping.
TOPICS = {
    '英文': '语言', '數學': '认知', '科技新知': '认知', '自我認同': '情绪',
    '人際關係': '情绪', '藝術與人文': '艺术', '家政教育': '生活', '生活': '生活',
    '健康與體育': '生活', '親子教育': '生活', '社會': '生活', '自然與生活科技': '自然',
    '環境教育': '自然', '環境保育': '自然', '海洋教育': '自然', '氣候行動': '自然',
    '環保教育': '自然',
}
TITLE_HINTS = [
    ('睡前', '晚安|睡觉|睡着|睡不着|睡前|好眠|入睡|做梦|安眠'),
    ('语言', '说话|儿歌|童谣|字母|绕口令|学说|词语|汉字|发音'),
    ('认知', '形状|数数|数字|大小|圆形|正方形|三角形|比较|比一比|几个|数学'),
    ('情绪', '生气|难过|害怕|伤心|烦恼|快乐|高兴|情绪|眼泪|勇敢|心情|嫉妒|孤单|想念'),
    ('感官', '触摸|摸摸|听听|声音|嗅觉|视觉|触觉|味道|闻闻|黑白|味觉'),
    ('生活', '刷牙|洗澡|上厕所|洗手|马桶|尿尿|吃饭|穿衣|起床|幼儿园|上学|午餐|早餐|晚餐'),
    ('艺术', '画画|颜色|彩色|涂鸦|音乐|跳舞|节奏|律动|绘画|美术'),
    ('自然', '种子|开花|花卉|海洋|森林|植物|昆虫|蝴蝶|动物|蔬果|大自然|天气|四季'),
]


def tag_for(name, topic):
    if topic in TOPICS:
        return TOPICS[topic]
    return next((tag for tag, pattern in TITLE_HINTS if re.search(pattern, name)), '综合')


def identity(source, *keys):
    # No row number, age, tag, election year or display transliteration in the ID.
    material = '\0'.join(keys).encode('utf-8')
    return source + '_' + hashlib.sha256(material).hexdigest()[:24]


def entry(source, original, author, age, language, topic='', **extra):
    name = SIMPLIFY.convert(original)
    return {
        'source': source, 'original': original, 'name': name,
        'author': author or '原书目未署名', 'language': language,
        'ageLabel': age, 'tag': tag_for(name, topic),
        **({'topic': topic} if topic else {}), **age_fields(age), **extra,
    }


def moe_credits(credits):
    """Parse unambiguous roles and leave irregular source credits intact."""
    if credits == '#N/A':
        return '', ''
    if credits.startswith('文、圖、譯：'):
        name = credits.split('：', 1)[1].strip()
        return '文、圖：' + name, name
    translator = ''
    translation = re.search(r'(?:^|[；; ])譯者?[：:]\s*(.+)$', credits)
    if translation:
        translator = translation[1].strip(' ；;：:').removesuffix('譯').strip()
        credits = credits[:translation.start()].rstrip(' ；;')
    # The same credits appear in different styles in successive annual lists.
    roles = re.fullmatch(r'(?:作者|文)[：:]\s*(.+?)[ ；;]+(?:繪者|圖)[：:]\s*(.+)', credits)
    if roles:
        writer, artist = roles.groups()
        credits = f'文、圖：{writer}' if writer == artist else f'文：{writer}；圖：{artist}'
    return credits, translator


def moe_books():
    rows = csv.reader(io.StringIO(snapshot('moe.csv'), newline=''), strict=True)
    if next(rows) != ['年度', '書名', '作者；繪者；譯者', '建議適讀年齡']:
        raise ValueError('Unexpected MOE columns')
    latest = {}
    for row in rows:
        roc_year, original, credits, age = map(clean, row)
        year = str(1911 + int(roc_year))
        # Keep illustrators and translators in the identity even for equal titles.
        author, translator = moe_credits(credits)
        key = original, author, translator
        if key in latest and latest[key]['year'] > year:
            continue
        extra = {'translator': translator} if translator else {}
        latest[key] = entry('moe', original, author, age, '中文', year=year,
                            id=identity('moe', *key), **extra)
    return list(latest.values())


def nlpi_books():
    tree = ET.fromstring(snapshot('nlpi.xml'))
    books = []
    for node in tree.findall('./items/item'):
        fields = {c.tag: clean(c.text or '') for c in node}
        original, author = fields['繪本名稱'], fields['作者']
        language = {'正體中文': '中文', '繁體中文': '中文', '英文': '英文'}[fields['語言別']]
        key = identity('nlpi', original, author, language, fields['收錄來源'])
        books.append(entry('nlpi', original, author, fields['適讀年齡'], language,
                           fields['主題'], id=key))
    if not books:
        raise ValueError('Empty NLPI data')
    return books


def validate(books):
    seen = set()
    if not 1 <= len(books) <= 20000:
        raise ValueError('Book count outside app limit')
    for b in books:
        if not isinstance(b, dict) or not REQUIRED <= b.keys() <= REQUIRED | OPTIONAL:
            raise ValueError(f'Unexpected fields: {b!r}')
        for key, value in b.items():
            if key in ('minMonths', 'maxMonths'):
                if type(value) is not int or not 0 <= value <= MAX_MONTH:
                    raise ValueError(f'Invalid {key}: {value!r}')
            elif (not isinstance(value, str) or not value or len(value) > 320
                  or value != clean(value) or re.search(r'[<>]|https?://|\ufffd', value, re.I)):
                raise ValueError(f'Invalid {key}: {value!r}')
        key = b['id']
        if (not re.fullmatch('(moe|nlpi|cn)_[a-z0-9_-]+', key) or len(key) > 48 or b['source'] not in ('moe', 'nlpi', 'cn')
                or not key.startswith(b['source'] + '_') or key in seen):
            raise ValueError(f'Invalid or duplicate ID: {key}')
        seen.add(key)
        if len(b['name']) > 160 or len(b['author']) > 160:
            raise ValueError(f'Name or author exceeds wishlist limit: {key}')
        if 'isbn' in b:
            code = b['isbn']
            if (not re.fullmatch(r'(978[0-9]|979[1-9])[0-9]{9}', code)
                    or sum(int(d) * (1 if i % 2 == 0 else 3) for i, d in enumerate(code)) % 10):
                raise ValueError(f'Invalid ISBN-13: {key}')
        if b['language'] not in LANGUAGES or b['tag'] not in TAGS:
            raise ValueError(f'Invalid language or topic: {key}')
        if b.get('minMonths', 0) > b.get('maxMonths', MAX_MONTH):
            raise ValueError(f'Invalid month range: {key}')
        if 'ranges' in b:
            ranges = b['ranges'].split(',')
            if len(ranges) < 2 or ranges[0] != f"{b.get('minMonths')}-{b.get('maxMonths')}":
                raise ValueError(f'Invalid first range: {key}')
            end = -2
            for span in ranges:
                if not re.fullmatch('(0|[1-9][0-9]{0,2})-(0|[1-9][0-9]{0,2})', span):
                    raise ValueError(f'Invalid range: {key}')
                low, high = map(int, span.split('-'))
                if not end + 1 < low <= high <= MAX_MONTH:
                    raise ValueError(f'Invalid range bounds: {key}')
                end = high


def collect(allow_missing=False):
    classics = ROOT / 'classics.json'
    cn = []
    if classics.is_file() or not allow_missing:
        cn = json.loads(classics.read_text(encoding='utf-8'))
        if (not isinstance(cn, list) or not cn
                or any(not isinstance(b, dict) or b.get('source') != 'cn' for b in cn)):
            raise ValueError('Expected a nonempty array of cn books')
        if any(not b.get('isbn') or b['id'] != 'cn_' + b['isbn'] for b in cn):
            raise ValueError('Expected verified ISBN and stable id for each simplified edition')
    books = cn + moe_books() + nlpi_books()
    validate(books)
    return books


def encode(books, version):
    if type(version) is not int or not 1 <= version <= 2**31 - 1:
        raise ValueError('Expected a positive 32-bit catalog version')
    header = {'schema': 1, 'version': version}
    raw = json.dumps({**header, 'books': books}, ensure_ascii=False, sort_keys=True,
                     separators=(',', ':')).encode('utf-8')
    # Zopfli always uses a zero timestamp. Host zlib and zlib-ng differ in deflation.
    archive = zopfli.gzip.compress(raw, numiterations=3)
    if len(raw) > 12 * 1024**2 or len(archive) > 4 * 1024**2:
        raise ValueError('Catalog exceeds app download or decompression limit')
    manifest = {**header, 'sha256': hashlib.sha256(archive).hexdigest(),
                'size': len(archive), 'count': len(books)}
    return archive, (json.dumps(manifest, separators=(',', ':')) + '\n').encode()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--version', type=int, default=1)
    parser.add_argument('--allow-missing-classics', action='store_true', help='Preview only')
    parser.add_argument('--check', action='store_true', help='Compare without writing')
    args = parser.parse_args()
    books = collect(args.allow_missing_classics)
    archive, manifest = encode(books, args.version)
    for path, data in [(ROOT / 'books.json.gz', archive), (ROOT / 'manifest.json', manifest)]:
        if args.check:
            if path.read_bytes() != data:
                raise SystemExit(f'Outdated output: {path.name}')
        else:
            path.write_bytes(data)
    print(manifest.decode().strip())


if __name__ == '__main__':
    main()
