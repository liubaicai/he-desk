"""Advance the catalog version for changed source data only."""
import json
import sys
from pathlib import Path

if __package__:
    from . import build
else:
    import build


def release(books, current, previous):
    version = max(1, current.get('version', 0), previous.get('version', 0))
    archive, manifest = build.encode(books, version)
    # A manually submitted pair must not overwrite a previously published version.
    if any(m.get('version') == version and m != json.loads(manifest) for m in (current, previous)):
        archive, manifest = build.encode(books, version + 1)
    return archive, manifest


if __name__ == '__main__':
    path = build.ROOT / 'manifest.json'
    current = json.loads(path.read_bytes()) if path.exists() else {}
    previous = json.loads(Path(sys.argv[1]).read_bytes()) if len(sys.argv) > 1 else {}
    archive, manifest = release(build.collect(), current, previous)
    (build.ROOT / 'books.json.gz').write_bytes(archive)
    path.write_bytes(manifest)
    print(manifest.decode().strip())
