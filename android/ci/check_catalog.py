"""Verify the final APK assets, including any transformations made by AAPT."""
import gzip
import hashlib
import json
import sys
import zipfile
from pathlib import Path


def check(apk):
    root = Path(__file__).resolve().parents[2]
    source = root / 'catalog'
    model = 'assets/models/try-on/atelier-v3/base.glb'
    with zipfile.ZipFile(apk) as package:
        bases = [path for path in package.namelist() if path.endswith('/base.glb')]
        if bases != ['assets/' + model] or package.read(bases[0]) != (root / 'public' / model).read_bytes():
            raise ValueError('APK must contain exactly the public wardrobe base')
        for style in ('bob', 'twins', 'buns'):
            hair = Path(model).with_name(f'hair-{style}.glb')
            if package.read('assets/' + hair.as_posix()) != (root / 'public' / hair).read_bytes():
                raise ValueError(f'APK hairstyle mismatch: {style}')
        raw = package.read('assets/catalog/manifest.json')
        archive = package.read('assets/catalog/books.bin')
    if raw != (source / 'manifest.json').read_bytes() or archive != (source / 'books.json.gz').read_bytes():
        raise ValueError('APK and catalog inputs differ')
    manifest = json.loads(raw)
    data = json.loads(gzip.decompress(archive))
    if not data['books'] or data['schema'] != 1 or data['version'] <= 0 or manifest != {
        'schema': 1, 'version': data['version'], 'size': len(archive), 'count': len(data['books']),
        'sha256': hashlib.sha256(archive).hexdigest(),
    }:
        raise ValueError('APK catalog manifest mismatch')
    print(f"Verified catalog v{data['version']}, {len(data['books'])} entries")


if __name__ == '__main__':
    check(sys.argv[1])
