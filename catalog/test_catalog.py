import csv
import gzip
import hashlib
import io
import json
import unittest
from collections import Counter
from unittest.mock import patch

if __package__:
    from . import build, publish
else:
    import build
    import publish


class Ages(unittest.TestCase):
    def test_full_years_and_open_end(self):
        for label, low, high in [('0至3歲', 0, 47), ('1.5-4歲', 18, 59), ('3~15歲', 36, 191),
                                 ('10歲以上', 120, 216), ('7-16歲以上', 84, 216),
                                 ('全齡適用', 0, 216), ('6-18歲', 72, 216)]:
            with self.subTest(label=label):
                self.assertEqual(build.age_fields(label), {'minMonths': low, 'maxMonths': high})

    def test_invalid_or_outside_supported_ages(self):
        for label in ['', '待确认', '4-2歲', '19歲以上', '100歲以上']:
            self.assertEqual(build.age_fields(label), {})
        self.assertEqual(build.age_fields('10-12歲,13-15歲,100歲以上'),
                         {'minMonths': 120, 'maxMonths': 191})

    def test_preserve_gaps_and_merge_adjacent_ranges(self):
        self.assertEqual(build.age_fields('7-9歲,0-6歲,7-9歲,10-12歲'),
                         {'minMonths': 0, 'maxMonths': 155})
        self.assertEqual(build.age_fields('0-6歲,10-12歲'),
                         {'minMonths': 0, 'maxMonths': 83, 'ranges': '0-83,120-155'})


class Sources(unittest.TestCase):
    def test_credits_and_version_independent_ids(self):
        header = '年度,書名,作者；繪者；譯者,建議適讀年齡\n'
        first = '110,書,文、圖：甲；譯：乙,3-5歲\n'
        newer = '113,書,作者：甲；繪者：甲；譯者：乙,2-3歲\n'
        other = '112,書,文、圖：甲；譯：丙,3-5歲\n'
        with patch.object(build, 'snapshot', return_value=header + first):
            previous = build.moe_books()[0]
        with patch.object(build, 'snapshot', return_value=header + newer + first + other):
            latest, separate = build.moe_books()
        self.assertEqual(latest['id'], previous['id'])
        self.assertNotEqual(latest['id'], separate['id'])
        self.assertEqual((latest['year'], latest['minMonths'], latest['maxMonths']), ('2024', 24, 47))
        self.assertEqual((latest['original'], latest['name'], latest['translator']), ('書', '书', '乙'))

    def test_unknown_credits_and_controls(self):
        self.assertEqual(build.clean(' 書\t\u202e名\n\x00一 '), '書 名 一')
        self.assertEqual(build.moe_credits('#N/A'), ('', ''))
        self.assertEqual(build.moe_credits('文、圖、譯：甲'), ('文、圖：甲', '甲'))
        self.assertEqual(build.moe_credits('文：甲； 圖：乙 譯：丙'), ('文：甲；圖：乙', '丙'))

    def test_pinned_sources(self):
        original = csv.reader(io.StringIO(build.snapshot('moe.csv'), newline=''))
        self.assertEqual(len(list(original)) - 1, 1032)
        books = build.moe_books() + build.nlpi_books()
        build.validate(books)
        self.assertEqual(Counter(b['source'] for b in books), {'moe': 780, 'nlpi': 1486})
        self.assertEqual(sum('ranges' in b for b in books), 5)
        self.assertTrue(all('minMonths' in b and 'maxMonths' in b for b in books))
        sample = next(b for b in books if b['original'] == '我的狐狸老師')
        self.assertEqual((sample['name'], sample['author'], sample['topic'], sample['tag']),
                         ('我的狐狸老师', '陳厚伸', '環境教育', '自然'))
        self.assertEqual((sample['ageLabel'], sample['maxMonths']), ('0-6歲,7-9歲', 119))
        self.assertFalse(any('isbn' in b or 'award' in b or 'publisher' in b for b in books))

    def test_modified_snapshot_rejected_before_parse(self):
        with patch.object(build.Path, 'read_bytes', return_value=b'<!DOCTYPE bad>'):
            with self.assertRaisesRegex(ValueError, 'Unreviewed'):
                build.nlpi_books()


class Package(unittest.TestCase):
    def test_publish_preserves_version_until_data_change(self):
        def version(rows, current, previous):
            return json.loads(publish.release(rows, current, previous)[1])
        first = version([{'name': 'a'}], {}, {})
        self.assertEqual(first['version'], 1)
        self.assertEqual(version([{'name': 'a'}], first, {}), first)
        second = version([{'name': 'b'}], first, first)
        self.assertEqual(second['version'], 2)
        self.assertEqual(version([{'name': 'b'}], second, first), second)
        self.assertEqual(version([{'name': 'a'}], first, second)['version'], 3)
        self.assertEqual(version([{'name': 'b'}], version([{'name': 'b'}], {}, {}), first), second)

    def test_data_contract(self):
        book = dict(source='cn', id='cn_book', name='书', author='甲', language='中文',
                    tag='综合', ageLabel='编辑建议', minMonths=0, maxMonths=47)
        build.validate([book])
        for changes in [dict(id='moe_book'), dict(id='cn_../id'), dict(id='cn_' + 'x' * 46),
                        dict(language='test'), dict(tag='test'), dict(name='\u200b书'),
                        dict(tip='x' * 321), dict(extra='https://example.com'), dict(name='<a>'),
                        dict(maxMonths=217), dict(minMonths=-1), dict(minMonths=48),
                        dict(isbn='9787533258631'), dict(author='甲'*161), dict(ranges='0-47,050-62'),
                        dict(minMonths=True), dict(ranges='0-47,46-60'), dict(ranges='0-47,50-217')]:
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                build.validate([{**book, **changes}])
        with self.assertRaises(ValueError):
            build.validate([book, book])

    def test_rebuild_and_validate_manifest(self):
        books = build.collect(allow_missing=True)
        payload, raw_manifest = build.encode(books, 17)
        self.assertEqual((payload, raw_manifest), build.encode(books, 17))
        self.assertEqual(payload[4:8], bytes(4))
        self.assertEqual(json.loads(gzip.decompress(payload)),
                         {'schema': 1, 'version': 17, 'books': books})
        self.assertEqual(json.loads(raw_manifest), {
            'schema': 1, 'version': 17, 'count': len(books), 'size': len(payload),
            'sha256': hashlib.sha256(payload).hexdigest(),
        })
        for invalid in (0, -1, 2**31, True):
            with self.assertRaises(ValueError):
                build.encode(books, invalid)


if __name__ == '__main__':
    unittest.main()
