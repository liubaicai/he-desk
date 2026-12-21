"""Read one garment from stdin. All photo processing stays in memory."""
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent
VENV = ROOT / '.venv'
if __name__ == '__main__' and Path(sys.prefix) != VENV and (VENV / 'bin/python').exists():
    executable = VENV / 'bin/python'
    os.execv(executable, [str(executable), __file__])

import numpy as np
from PIL import Image, ImageFilter, ImageOps

MODEL = ROOT / 'u2netp.onnx'
SHA256 = '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8'
CLASSIFIER = ROOT / 'mobilenetv2-12-int8.onnx'
CLASSIFIER_SHA256 = 'cc028fe6cae7bc11a4ff53cfc9b79c920e8be65ce33a904ec3e2a8f66d77f95f'


def load_session(path, checksum):
    try:
        model = path.read_bytes()
        if hashlib.sha256(model).hexdigest() != checksum:
            return None
        import onnxruntime as ort
        options = ort.SessionOptions()
        options.intra_op_num_threads = 2
        return ort.InferenceSession(model, options, providers=['CPUExecutionProvider'])
    except Exception:  # Includes ONNX Runtime's native session errors.
        return None


def predict_mask(image, session):
    rgb = np.asarray(image.resize((320, 320), Image.Resampling.LANCZOS), dtype=np.float32)
    rgb /= max(float(rgb.max()), 1)
    rgb -= [0.485, 0.456, 0.406]
    rgb /= [0.229, 0.224, 0.225]
    tensor = rgb.transpose(2, 0, 1)[None]
    output = session.run([session.get_outputs()[0].name], {session.get_inputs()[0].name: tensor})
    mask = output[0][0, 0]
    return Image.fromarray(np.clip((mask - .1) * (255 / .8), 0, 255).astype('uint8')).resize(image.size)


def border_mask(image):
    rgb = np.asarray(image, dtype=np.float32)
    edge = np.concatenate((rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]))
    delta = np.max(np.abs(rgb - np.median(edge, axis=0)), axis=2)
    mask = np.clip((delta - 12) * 12, 0, 255).astype('uint8')
    return Image.fromarray(mask).filter(ImageFilter.MedianFilter(3))


def cutout(encoded, session, warnings, side):
    data = base64.b64decode(encoded, validate=True)
    with Image.open(io.BytesIO(data), formats=['PNG', 'JPEG', 'WEBP']) as source:
        if source.width * source.height > 25_000_000 or min(source.size) < 2:
            raise ValueError('图片尺寸无效')
        source.thumbnail((1020, 1020), Image.Resampling.LANCZOS)
        rgba = ImageOps.exif_transpose(source).convert('RGBA')
    image = rgba.convert('RGB')
    alpha = rgba.getchannel('A')
    bounds = alpha.getbbox()
    if not bounds:
        raise ValueError('图片完全透明')
    separated = True
    # A rectangular photo with transparent padding still needs segmentation.
    if np.mean(np.asarray(alpha.crop(bounds)) == 0) < .005:
        image = image.crop(bounds)
        alpha = alpha.crop(bounds)
        mask = None
        if session is not None:
            try:
                mask = predict_mask(image, session)
            except Exception:
                # ONNX Runtime exposes several backend-specific exception classes.
                warnings.append(side + '推理失败')
        if mask is None or not .005 < np.mean(np.asarray(mask) > 127) < .99:
            mask = border_mask(image)
            warnings.append(side + '使用边缘背景色抠图，请检查轮廓')
        if .005 < np.mean(np.asarray(mask) > 127) < .99:
            alpha = mask
        else:
            separated = False
            warnings.append(side + '无法分离背景，保留原图内容')
    box = alpha.point(lambda x: 255 if x > 48 else 0).getbbox()
    if not box:
        raise ValueError('图片过于透明')
    image.putalpha(alpha)
    image.paste((0, 0, 0, 0), mask=alpha.point(lambda x: 255 if x == 0 else 0))
    return image.crop(box), separated


def encode(image):
    while True:
        out = io.BytesIO()
        ImageOps.expand(image, border=2, fill=(0, 0, 0, 0)).save(out, format='PNG')
        if out.tell() <= 750_000:
            return base64.b64encode(out.getvalue()).decode('ascii')
        image.thumbnail(tuple(max(1, int(n * .8)) for n in image.size), Image.Resampling.LANCZOS)


def dominant(images):
    samples = []
    for image in images:
        small = ImageOps.contain(image, (160, 160))
        pixels = np.asarray(small)
        samples.append(pixels[pixels[:, :, 3] > 127, :3])
    colors = np.concatenate(samples)
    if not len(colors):
        raise ValueError('没有可用的衣物像素')
    bins = (colors // 32) @ np.array([64, 8, 1])
    main = colors[bins == np.bincount(bins).argmax()]
    return '#%02x%02x%02x' % tuple(np.median(main, axis=0).astype(int))


# Name hints and silhouette rules refer to the bundled template IDs.
STYLES = [
    ('连体衣', 'long-dress', '长袖.*连衣裙|连衣裙.*长袖|long.sleeve.*dress'),
    ('连体衣', 'dress', '连衣裙|公主裙|dress'), ('下装', 'shorts', '短裤|五分裤|shorts'),
    ('袜子', 'knee-socks', '长袜|长筒袜|中筒袜|及膝袜|过膝袜|knee.*sock'),
    ('袜子', 'ankle-socks', '袜子|短袜|船袜|短筒袜|socks?'),
    ('上装', 'cardigan', '开衫|cardigan'), ('上装', 'long-sleeve', '长袖|毛衣|针织衫|卫衣|sweater'),
    ('上装', 'short-sleeve', '短袖|t恤|t-shirt'), ('下装', 'trousers', '裤|pants|trousers'),
    ('下装', 'floral-skirt', '花裙|碎花.*裙'), ('下装', 'skirt', '裙|skirt|dress'),
    ('外套', 'puffer', '外套|夹克|羽绒|大衣|雨衣|jacket|coat'),
    ('鞋袜', 'canvas-sneaker', '帆布|运动鞋|球鞋|sneaker'), ('鞋袜', 'mary-jane', '玛丽珍|鞋'),
    ('帽子', 'daisy-hat', '遮阳帽|渔夫帽|草帽'), ('帽子', 'knit-beanie', '帽|beanie'),
]


# Zero-based ImageNet-1K classes. Ignore unrelated objects and weak votes.
IMAGENET_STYLES = {
    ('上装', 'cardigan'): [474], ('上装', 'short-sleeve'): [610], ('上装', 'long-sleeve'): [841],
    ('下装', 'skirt'): [578, 601, 655, 689], ('下装', 'trousers'): [608, 842],
    ('外套', 'puffer'): [501, 568, 617, 735, 869],
    ('鞋袜', 'mary-jane'): [502, 514, 630, 774], ('鞋袜', 'canvas-sneaker'): [770],
    ('袜子', 'ankle-socks'): [806],
    ('帽子', 'knit-beanie'): [433, 452, 793], ('帽子', 'daisy-hat'): [515, 808],
}


def image_vote(images, warnings):
    classifier = load_session(CLASSIFIER, CLASSIFIER_SHA256)
    if classifier is None:
        warnings.append('分类模型不可用，使用名称和轮廓判断')
        return None
    views = []
    for image in images:
        background = Image.new('RGB', image.size, 'white')
        background.paste(image, mask=image.getchannel('A'))
        views.append(ImageOps.pad(background, (224, 224), color='white'))
    batch = np.asarray(views, dtype=np.float32) / 255
    batch -= [.485, .456, .406]
    batch /= [.229, .224, .225]
    try:
        logits = classifier.run(None, {'input': batch.transpose(0, 3, 1, 2)})[0]
    except Exception:
        warnings.append('分类推理失败，使用名称和轮廓判断')
        return None
    probs = np.exp(logits - logits.max(axis=1, keepdims=True))
    scores = (probs / probs.sum(axis=1, keepdims=True)).mean(axis=0)
    votes = {style: scores[ids].sum() for style, ids in IMAGENET_STYLES.items()}
    winner = max(votes, key=votes.get)
    return winner if votes[winner] >= .3 else None


def classify(front, name, category, templates, warnings, vote):
    mask = np.asarray(front.getchannel('A').resize((64, 64))) > 127
    split = mask[40:58, 28:36].mean() < .25 and mask[40:58].mean() > .28
    flared = mask[48:58].mean() > 1.35 * mask[8:18].mean()
    if vote:
        predicted, style = vote
    elif split and front.height > front.width:
        predicted, style = '下装', 'trousers'
    elif flared:
        predicted, style = '下装', 'skirt'
    else:
        predicted = category or '上装'
        style = 'short-sleeve' if mask[40:52].mean() < .72 else 'long-sleeve'
    for group, key, pattern in STYLES:
        if re.search(pattern, name, re.I):
            predicted, style = group, key
            break
    if category and predicted != category:
        warnings.append('预测类别与录入类别不同，请确认衣物类别')
    choices = [t for t in templates if t['category'] == (category or predicted)]
    if not choices:
        warnings.append('没有匹配类别的模板')
        choices = [t for t in templates if t['category'] == predicted] or templates
    def score(t):
        return (t['id'] == style, bool(t.get('label') and t['label'] in name))
    return predicted, max(choices, key=score)['id'] if choices else ''


def process(request):
    warnings = []
    session = load_session(MODEL, SHA256)
    if session is None:
        warnings.append('本地分割模型不可用')
    images, separated = zip(*(cutout(request[key], session, warnings, side)
                              for key, side in [('front', '正面'), ('back', '背面')]))
    vote = image_vote(images, warnings)
    category, template = classify(images[0], request.get('name') or '', request.get('category'),
                                  request['templates'], warnings, vote)
    # Relative visual proportions, not physical measurements.
    aspect = sum(im.width / im.height for im in images) / 2
    reference = {'trousers': .6, 'skirt': 1.25, 'floral-skirt': 1.25,
                 'long-sleeve': 1.35, 'short-sleeve': 1.15, 'cardigan': 1.35}.get(template, 1)
    offset = round(max(-.1, min(.1, (aspect / reference - 1) * .25)), 3)
    return {'category': category, 'template': template, 'color': dominant(images),
            'safeToEnhance': all(separated),
            'fit': {'width': round(1 + offset, 3), 'length': round(1 - offset, 3)},
            'front': encode(images[0]), 'back': encode(images[1]), 'warnings': warnings}


if __name__ == '__main__':
    try:
        json.dump(process(json.load(sys.stdin)), sys.stdout, ensure_ascii=False)
    except (KeyError, TypeError, ValueError, OSError, Image.DecompressionBombError):
        sys.exit('请检查衣物照片和模板数据')
