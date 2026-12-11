"""Bake the original M02 face artwork onto the modular character's existing UVs.

Run in the app checkout with numpy, scipy and Pillow. Does not modify the GLB.
"""
import hashlib
import io
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator, RBFInterpolator
from scipy.ndimage import map_coordinates

root = Path.cwd()
folder = root / "public/assets/models/try-on/wardrobe-v1"
source = root / "assets/design/mobile/02-wardrobe-try-on.png"
data = (folder / "base.glb").read_bytes()
if hashlib.sha256(data).hexdigest() != "8490fd77bb1fb70451290d25a9ce87c927d40a1fbe4061ee38bed43566c8b7a1":
    raise ValueError("The UV/landmark bake is bound to wardrobe-v1@8490fd77")
if hashlib.sha256(source.read_bytes()).hexdigest() != "bcbd6ca15eebf3f3f938c9e1f1dec9a92971ad6d0c7d15fc59ac370fc6e4ef37":
    raise ValueError("The projection landmarks are bound to the original M02 design")
size = struct.unpack_from("<I", data, 12)[0]
doc = json.loads(data[20:20 + size])
bin_data = data[28 + size:]

def view(i):
    info = doc["bufferViews"][i]
    start = info.get("byteOffset", 0)
    return bin_data[start:start + info["byteLength"]]

def vectors(index, count):
    a = doc["accessors"][index]
    return np.frombuffer(view(a["bufferView"]), dtype="<f4", count=count*a["count"],
                         offset=a.get("byteOffset", 0)).reshape(-1, count)

node = next(n for n in doc["nodes"] if n.get("name") == "Body_Face")
primitive, = doc["meshes"][node["mesh"]]["primitives"]
positions = vectors(primitive["attributes"]["POSITION"], 3)
uv = vectors(primitive["attributes"]["TEXCOORD_0"], 2)
material = doc["materials"][primitive["material"]]["pbrMetallicRoughness"]
img_id = doc["textures"][material["baseColorTexture"]["index"]]["source"]
atlas = Image.open(io.BytesIO(view(doc["images"][img_id]["bufferView"]))).convert("RGB")

# Keep an original texel margin on all four edges to isolate sampling from adjacent UV tiles.
# These are texel-boundary coordinates in the embedded 2292×2244 atlas.
left, top, right, bottom = (2, 2, 380, 746)
assert atlas.size == (2292, 2244)
width, height = 1536, 1536
grid = np.mgrid[0:height, 0:width].transpose(1, 2, 0)
uvgrid = np.stack(((left+(grid[..., 1]+.5)*(right-left)/width)/atlas.width,
                   (top+(grid[..., 0]+.5)*(bottom-top)/height)/atlas.height), axis=-1)
interp = LinearNDInterpolator(uv, positions)
pts = interp(uvgrid)
missing = np.isnan(pts[..., 0])
if missing.any():
    pts[missing] = NearestNDInterpolator(uv, positions)(uvgrid[missing])

# Landmark coordinates correspond to one fixed front orthographic-like browser
# review camera, and to the actual original design's portrait crop. Using image
# coordinates for the landmark table makes the mapping inspectable without a mesh editor.
eye = np.array([0, .885, .72])
look = np.array([0, .869, 0]) - eye
look /= np.linalg.norm(look)
up = np.cross(np.array([1., 0, 0]), look)
p = pts - eye
distance = p @ look
scale = 345 / (2 * np.tan(np.deg2rad(17))) / distance
sx = 195 + p[..., 0] * scale
sy = 94 + 172.5 - (p @ up) * scale
# temple L/R, eyes L/R, nose, mouth corners and center, chin, center bangs.
a = np.array([[112,271],[274,267],[168,284],[241,278],[200,309],
              [178,345],[235,341],[208,346],[204,379],[200,229],
              [132,322],[266,317],[149,359],[254,354]], dtype=float)
b = np.array([[99,116],[223,114],[143,118],[194,112],[176,137],
              [155,159],[204,152],[180,155],[174,190],[169,78],
              [112,146],[216,142],[134,176],[208,170]], dtype=float)
portrait = np.asarray(Image.open(source).convert("RGB").crop((304,137,643,452)),dtype=float)
warp = RBFInterpolator(a, b, smoothing=2.0, kernel="thin_plate_spline")
coords = warp(np.stack((sx,sy),axis=-1).reshape(-1,2)).reshape(height,width,2)
face = np.stack([map_coordinates(portrait[...,i],(coords[...,1],coords[...,0]),order=1,mode="nearest") for i in range(3)],axis=-1)
old = np.asarray(atlas.crop((left,top,right,bottom)).resize((width,height),Image.Resampling.LANCZOS),dtype=float)
def ease(lo,hi,x):
    t = np.clip((x-lo)/(hi-lo),0,1)
    return t*t*(3-2*t)
circ=(left + (grid[...,1]+.5)*(right-left)/width - 4.5)/(377.5-4.5)
front=ease(.32,.72, np.cos(2*np.pi*circ))
d = ((sx-196)/103)**2+((sy-301)/107)**2
alpha=front*(1-ease(.59,1.0,d))*ease(.038,.081,pts[...,2])
# A soft boundary avoids putting background, clothing, or any second eye on the profile.
output=np.uint8(np.clip(face*alpha[...,None]+old*(1-alpha[...,None]),0,255).round())
Image.fromarray(output).save(folder/"face-concept-m02.jpg",quality=93,optimize=True,subsampling=0)
