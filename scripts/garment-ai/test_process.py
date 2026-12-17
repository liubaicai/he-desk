"""Run scripts/garment-ai/.venv/bin/python scripts/garment-ai/test_process.py after setup."""
import base64
import io
import json
import subprocess
import unittest
from unittest.mock import patch

import numpy as np
from PIL import Image, ImageDraw

import process


def picture(image):
    out = io.BytesIO()
    image.save(out, 'PNG')
    return base64.b64encode(out.getvalue()).decode()


class GarmentTests(unittest.TestCase):
    def setUp(self):
        self.request = dict(name='蓝色开衫', category='上装', templates=[
            dict(id='short-sleeve', category='上装', label='短袖'),
            dict(id='cardigan', category='上装', label='开衫'),
            dict(id='trousers', category='下装', label='长裤')])

    def check_image(self, encoded):
        self.assertLessEqual(len(encoded), 1_000_000)
        im = Image.open(io.BytesIO(base64.b64decode(encoded, validate=True)))
        self.assertEqual((im.format, im.mode), ('PNG', 'RGBA'))
        self.assertLessEqual(max(im.size), 1024)
        self.assertEqual(im.getpixel((0, 0))[3], 0)
        self.assertIsNotNone(im.getbbox())
        return im

    def test_model_cli(self):
        self.request.update(name='', category='')  # No text hints for the classifier.
        samples = process.ROOT.parents[1] / 'public/assets/samples/garments'
        for key, suffix in [('front', ''), ('back', '-back')]:
            path = samples / f'sample-garment-cardigan-blue{suffix}.png'
            self.request[key] = base64.b64encode(path.read_bytes()).decode()
        output = subprocess.check_output(['python3', process.__file__], timeout=30,
                                         input=json.dumps(self.request).encode())
        result = json.loads(output)
        self.assertEqual(result['warnings'], [])
        self.assertIs(result['safeToEnhance'], True)
        self.assertEqual(result['template'], 'cardigan')
        self.assertEqual(result['category'], '上装')
        self.assertRegex(result['color'], '^#[0-9a-f]{6}$')
        self.assertNotEqual(result['front'], result['back'])
        for side in ['front', 'back']:
            im = self.check_image(result[side])
            self.assertLess(max(im.size), 384)
            self.assertGreater(im.getchannel('A').histogram()[0], im.width * im.height * .1)
        for axis in ['length', 'width']:
            self.assertTrue(.9 <= result['fit'][axis] <= 1.1)

    def test_missing_model_and_category_conflict(self):
        im = Image.new('RGB', (200, 200), 'white')
        draw = ImageDraw.Draw(im)
        draw.rectangle((50, 20, 150, 80), '#305070')
        for x in [50, 110]:
            draw.rectangle((x, 80, x + 40, 180), '#305070')
        self.request.update(name='', front=picture(im), back=picture(im))
        missing = process.ROOT / 'nonexistent.onnx'
        with patch.multiple(process, MODEL=missing, CLASSIFIER=missing):
            result = process.process(self.request)
        self.assertTrue(result['warnings'])
        self.assertIs(result['safeToEnhance'], True)
        self.assertEqual(result['color'], '#305070')
        self.assertEqual(result['category'], '下装')
        self.assertEqual(result['template'], 'short-sleeve')
        self.assertLess(self.check_image(result['front']).width, 120)

    def test_unseparated_side_blocks_enhancement(self):
        plain = Image.new('RGB', (120, 120), 'white')
        subject = plain.copy()
        ImageDraw.Draw(subject).ellipse((20, 10, 90, 105), 'blue')
        for bad_side in ['front', 'back']:
            with self.subTest(bad_side=bad_side), patch.object(process, 'load_session', return_value=None):
                self.request.update(front=picture(subject), back=picture(subject))
                padded = Image.new('RGBA', (128, 128))
                padded.paste(plain, (4, 4))
                self.request[bad_side] = picture(plain if bad_side == 'front' else padded)
                result = process.process(self.request)
                self.assertIs(result['safeToEnhance'], False)
                self.assertTrue(any('保留原图' in w for w in result['warnings']))

    def test_model_conflict_keeps_compatible_template(self):
        warnings = []
        category, template = process.classify(Image.new('RGBA', (60, 60)), '', '上装',
                                              self.request['templates'], warnings, ('下装', 'trousers'))
        self.assertEqual(category, '下装')
        self.assertEqual(template, 'short-sleeve')
        self.assertTrue(warnings)

    def test_size_limit(self):
        noise = np.random.default_rng(42).integers(256, size=(1020, 1020, 4), dtype=np.uint8)
        self.check_image(process.encode(Image.fromarray(noise)))

    def test_invalid_photo(self):
        with self.assertRaises(ValueError):
            process.cutout('%%%', None, [], '正面')


if __name__ == '__main__':
    unittest.main()
