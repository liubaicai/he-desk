"""Read paginated GitHub releases from stdin and emit a GitHub Actions output."""
import json
import re
import sys


def next_patch(pages, run_id):
    latest = 0
    marker = f'<!-- whale-android-run:{run_id} -->'
    for page in pages:
        for release in page:
            if release['draft'] or release['prerelease']:
                continue
            tag = re.fullmatch(r'android-v1\.0\.(0|[1-9][0-9]*)', release['tag_name'])
            if not tag:
                continue
            if marker in (release.get('body') or ''):
                return None
            latest = max(latest, int(tag[1]))
    if latest >= 2_099_999_999:
        raise ValueError('Android versionCode exhausted')
    return latest + 1


if __name__ == '__main__':
    patch = next_patch(json.load(sys.stdin), sys.argv[1])
    if patch is not None:
        print(f'patch={patch}')
