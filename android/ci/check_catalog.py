"""Verify the final APK assets, including any transformations made by AAPT."""
import gzip
import hashlib
import json
import sys
import zipfile
from pathlib import Path


def check(apk):
    source = Path(__file__).resolve().parents[2] / 'catalog'
    with zipfile.ZipFile(apk) as package:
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
