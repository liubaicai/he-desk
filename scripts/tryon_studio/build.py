"""blender -b --factory-startup --python-exit-code 1 -P scripts/tryon_studio/build.py"""
import sys
from pathlib import Path
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import body
import hair
import head
import outfit
import studio
import sunhat
import wardrobe
from geometry import ART, WORK, reference


def main():
    WORK.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(ART.parent / "wardrobe/wardrobe-v1.blend"), load_ui=False)
    bpy.context.preferences.filepaths.save_version = 0
    rig = body.skeleton()
    sample = reference()
    head.make_head(rig, sample)
    hair.clip(rig)
    hair.pigtails(rig)
    body.body(rig)
    outfit.clothes(rig, sample)
    sunhat.sunhat(rig)
    wardrobe.export(rig)
    studio.studio()
    ctrl = wardrobe.control()
    wardrobe.organize(rig, ctrl)
    wardrobe.play("Idle")
    bpy.ops.wm.save_as_mainfile(filepath=str(wardrobe.SOURCE), compress=True, relative_remap=False)


if __name__ == '__main__':
    main()
