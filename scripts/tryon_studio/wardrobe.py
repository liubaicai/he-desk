"""Blender-native switches. Integers and simple drivers work with script execution off."""
import json
import bpy
from mathutils import Quaternion

from geometry import ART, OUT

CONTROL = "00  换装  |  N · Item"
SOURCE = ART / "turnaround-studio.blend"
SLOTS = {
    "hat": ("01 帽子", ["蝴蝶结", "针织帽", "无发饰", "雏菊遮阳帽"]),
    "top": ("02 上装", ["打底", "短袖", "长袖", "开衫和内搭"]),
    "bottom": ("03 下装", ["打底", "A 字裙", "长裤", "碎花裙"]),
    "coat": ("04 外套", ["不穿", "羽绒服"]),
    "shoe": ("05 鞋子", ["袜脚", "玛丽珍鞋", "帆布鞋"]),
}
DEFAULT = (0, 3, 3, 0, 1)
RULES = {
    "Head_Bow": "hat == 0",
    "Base_Top": "top == 0 and coat == 0",
    "Base_UpperArms": "top == 0 and coat == 0",
    "Base_ForeArms": "top < 2 and coat == 0",
    "Body_OriginalCalves": "bottom != 2",
    "Base_Shorts": "bottom != 2",
    "Base_SockedFeet": "shoe == 0",
    "Garment_daisy-hat": "hat == 3",
    "Garment_knit-beanie": "hat == 1",
    "Garment_short-sleeve": "top == 1 and coat == 0",
    "Garment_long-sleeve": "top == 2 and coat == 0",
    "Garment_cardigan": "top == 3 and coat == 0",
    "Garment_puffer": "coat == 1",
    "Garment_skirt": "bottom == 1",
    "Garment_trousers": "bottom == 2",
    "Garment_floral-skirt": "bottom == 3",
    "Garment_mary-jane": "shoe == 1",
    "Garment_canvas-sneaker": "shoe == 2",
}


def select_outfit(preset):
    ctrl = bpy.data.objects[CONTROL]
    for value, (label, choices) in zip(preset, SLOTS.values(), strict=True):
        assert value in range(len(choices))
        ctrl[label] = value
    ctrl.update_tag()
    bpy.context.view_layer.update()


def tracks():
    keys = bpy.data.objects['Body_Face'].data.shape_keys
    return [t for owner in (bpy.data.objects['GirlRig'], keys) for t in owner.animation_data.nla_tracks]


def play(action, frame=1):
    for t in tracks():
        t.mute = t.name != action
    bpy.context.scene.frame_set(frame)
    bpy.context.view_layer.update()


def control():
    ctrl = bpy.data.objects.new(CONTROL, None)
    bpy.context.scene.collection.objects.link(ctrl)
    ctrl.empty_display_size = .001
    ctrl.lock_location = ctrl.lock_rotation = ctrl.lock_scale = (True, True, True)
    helptext = ["TURNAROUND   /   试穿工作室", "", "选中 00 换装，在 N → Item（项目）→ 属性中修改数字。"]
    for (label, choices), val in zip(SLOTS.values(), DEFAULT):
        tip = "     ".join(f"{i}  {name}" for i, name in enumerate(choices))
        ctrl[label] = val
        ctrl.id_properties_ui(label).update(min=0, max=len(choices)-1, default=val, description=tip)
        helptext.append(label + "      " + tip)
    helptext.extend(["", "羽绒服自动遮住上装。袜脚、手臂和裤腿会随选择自动切换。",
                     "开衫内含花边领和碎花内搭。原图组合为 0 / 3 / 3 / 0 / 1。",
                     "在大纲中打开 GirlRig 的眼睛，选择它并进入姿态模式即可调骨骼。",
                     "手动摆姿势前，先在 NLA 中停用 GirlRig 的 Idle 轨道。",
                     "挥手时将 GirlRig 与 Body_Face 形态键的轨道都切换到 Wave。"])
    bpy.data.texts.new("试穿操作.txt").write("\n".join(helptext))
    for key, expr in RULES.items():
        ob = bpy.data.objects[key]
        for path in ('hide_viewport', 'hide_render'):
            driver = ob.driver_add(path).driver
            driver.type = 'SCRIPTED'
            for var, (label, _) in SLOTS.items():
                if var not in expr.split():
                    continue
                v = driver.variables.new()
                v.type, v.name = 'SINGLE_PROP', var
                v.targets[0].id = ctrl
                v.targets[0].data_path = f'["{label}"]'
            driver.expression = "not (" + expr + ")"
    select_outfit(DEFAULT)
    return ctrl


def organize(rig, ctrl):
    scene = bpy.context.scene
    scene.name = "Turnaround  |  试穿工作室"
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.length_unit = 'CENTIMETERS'
    lights = scene.collection.children['90   Studio']
    scene.collection.children.unlink(lights)
    groups = ['01   骨架  |  Rig', '02   头部  |  Head', '03   身体  |  Base', '04   上装  |  Tops',
              '05   下装  |  Bottoms', '06   鞋  |  Shoes', '07   帽子  |  Hat']
    cols = []
    for i, name in enumerate(groups):
        c = bpy.data.collections.new(name)
        c.color_tag = 'COLOR_0'+str([4, 3, 2, 5, 5, 1, 1][i])
        scene.collection.children.link(c)
        cols.append(c)
    scene.collection.children.link(lights)
    for ob in list(scene.objects):
        if ob.type not in ('ARMATURE', 'MESH'):
            continue
        if ob == rig:
            target = 0
        elif ob.name.startswith("Head_") or ob.name == 'Body_Face':
            target = 1
        elif ob.name.startswith("Garment_"):
            slot = ob.name.split("_")[1]
            target = (6 if slot in ("knit-beanie", "daisy-hat") else 5 if slot in ['mary-jane', 'canvas-sneaker']
                      else 4 if slot in ['skirt', 'floral-skirt', 'trousers'] else 3)
        else:
            target = 2
        cols[target].objects.link(ob)
        for c in list(ob.users_collection):
            if c != cols[target]:
                c.objects.unlink(ob)
    bpy.ops.object.select_all(action='DESELECT')
    rig.hide_set(True)
    ctrl.select_set(True)
    bpy.context.view_layer.objects.active = ctrl
    # Show textures and vertex colors even without a GPU render session.
    for area in bpy.context.screen.areas:
        space = area.spaces.active
        if area.type == 'VIEW_3D':
            space.region_3d.view_perspective = 'ORTHO'
            space.region_3d.view_rotation = Quaternion((1, 0, 0), 1.57079632679)
            space.region_3d.view_location = (.037, 0, .538)
            space.region_3d.view_distance = 1.445
            space.overlay.show_overlays = True
            space.overlay.show_floor = False
            space.overlay.show_ortho_grid = False
            space.overlay.show_axis_x = space.overlay.show_axis_y = space.overlay.show_axis_z = False
            space.overlay.show_cursor = False
            space.overlay.show_relationship_lines = False
            space.show_region_ui = True
            space.shading.type = 'SOLID'
            space.shading.light = 'STUDIO'
            space.shading.studio_light = 'paint.sl'
            space.shading.show_specular_highlight = False
            space.shading.show_object_outline = False
            space.shading.color_type = 'TEXTURE'
            space.shading.background_type = 'VIEWPORT'
            space.shading.background_color = (.87, .84, .8)
        if area.type == 'PROPERTIES':
            space.context = 'OBJECT'
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    for im in bpy.data.images:
        if im.source == 'FILE':
            if not im.packed_file:
                im.pack()
            filename = im.name if im.name.endswith('.jpg') else im.name + ('.jpg' if im.file_format == 'JPEG' else '.png')
            im.filepath_raw = '//textures/' + filename
            for packed in im.packed_files:
                packed.filepath = im.filepath_raw


def manifest():
    directory = OUT.parent / 'wardrobe-v1'
    m = json.loads((directory/'manifest.json').read_text(encoding="utf-8"))
    for spec in m["templates"].values():
        spec["file"] = '../wardrobe-v1/' + spec['file']
    m['textureExample'] = '../wardrobe-v1/' + m['textureExample']
    m["templates"]["knit-beanie"]["hideBase"] = ["Head_Bow"]
    m["templates"]["cardigan"] = dict(name="麻花开衫和花边内搭", slot="top", file="cardigan.glb",
        fabric="CARDIGAN_Fabric", fabricParts=["CARDIGAN_Sleeves"],
        hideBase=["Base_Top", "Base_UpperArms", "Base_ForeArms"])
    m["templates"]["floral-skirt"] = dict(name="碎花裙", slot="bottom", file="floral-skirt.glb",
        fabric="FLORAL_Fabric", hideBase=[])
    m["templates"]["daisy-hat"] = dict(name="雏菊遮阳帽", slot="headwear", file="daisy-hat.glb",
        fabric="DAISY_Fabric", hideBase=["Head_Bow"])
    m["defaultOutfit"].update(top="cardigan", bottom="floral-skirt")
    (OUT/'manifest.json').write_text(json.dumps(m, ensure_ascii=False, indent=2)+'\n', encoding="utf-8")


def export(rig):
    OUT.mkdir(exist_ok=True, parents=True)
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for ob in [rig, *meshes]:
        for attr in list(ob.keys()):
            if attr.startswith(('avatarPart.', 'wardrobePart.')):
                del ob[attr]
        ob.hide_set(False)
        ob.hide_render = ob.hide_viewport = False
    base = [o for o in meshes if not o.name.startswith('Garment_')]
    def write(path, parts, animate):
        bpy.ops.object.select_all(action='DESELECT')
        for ob in [rig, *parts]:
            ob.select_set(True)
        bpy.context.view_layer.objects.active = rig
        for t in tracks():
            t.mute = not animate and t.name != "Idle"
        bpy.context.scene.frame_set(1)
        result = bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True,
            export_animations=animate, export_animation_mode='NLA_TRACKS', export_extras=True,
            export_morph_normal=False, export_image_format='AUTO')
        assert result == {'FINISHED'}
    write(OUT/'base.glb', base, True)
    for garment in ['cardigan', 'floral-skirt', 'daisy-hat']:
        write(OUT/(garment+'.glb'), [bpy.data.objects['Garment_'+garment]], False)
    hidden = {'Base_Top', 'Base_UpperArms', 'Base_ForeArms', 'Base_SockedFeet'}
    original = [o for o in base if o.name not in hidden]
    original.extend(bpy.data.objects['Garment_'+k] for k in ['cardigan', 'floral-skirt', 'mary-jane'])
    write(ART/'turnaround-dressed.glb', original, True)
    play("Idle")
    manifest()
