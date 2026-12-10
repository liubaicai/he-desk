"""Export the reviewed editable, self-contained standalone facefit scene.

Run from the repository root:
  blender -b --python-exit-code 1 -P scripts/export_tryon_facefit.py
"""
from pathlib import Path
import bpy

root = Path.cwd()
source = root / "assets/resources/character/girl-facefit.blend"
out = root / "public/assets/models/try-on/girl-v1"
bpy.ops.wm.open_mainfile(filepath=str(source))
scene = bpy.context.scene
atlas = bpy.data.images["reference-basecolor"]
assert atlas.packed_file, "The fixed UV atlas must be packed in the source scene."
texture = out / "textures/reference-basecolor.jpg"
texture.parent.mkdir(parents=True, exist_ok=True)
texture.write_bytes(atlas.packed_file.data)
bpy.ops.object.select_all(action="DESELECT")
for obj in scene.objects:
    obj.select_set(obj.type in {"MESH", "ARMATURE"})
    animated = [obj.animation_data]
    if obj.type == "MESH" and obj.data.shape_keys:
        animated.append(obj.data.shape_keys.animation_data)
    for data in filter(None, animated):
        for track in data.nla_tracks:
            track.mute = False
bpy.ops.export_scene.gltf(filepath=str(out / "girl.glb"), export_format="GLB",
    use_selection=True, export_animations=True, export_animation_mode="NLA_TRACKS",
    export_extras=True)
