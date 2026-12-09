# 小鲸成长屋 · 试穿女孩三视图重建

[头型修复前后对照](head-shape-before-after.jpg) · [重建后模型多角度预览](face-motion-preview.jpg) · [生成的正 / 侧 / 背三视图](turnaround.webp) · [早期三视图探索](preview.jpg) · [GLB](../../../public/assets/models/try-on/girl-v1/girl.glb) · [Blender 源文件](girl-v1.blend)

以[手机版试穿效果图](../../design/mobile/02-wardrobe-try-on.png)为参考，先用内置生图生成同一姿态的 0°、90°、180° 三视图。再用正视测宽、侧视测厚，并按正面、侧面和背面分别投射 UV 底色，重做脸部纵深、后脑与低双马尾、开衫背部、裙褶和鞋跟。预览上方是生图参考，下方是同角度真实 3D 渲染，另补一张反侧 270°。三视图中的侧面和背面是依据原设计生成的新参考，不是原稿或实物扫描；反侧没有独立参考。脸部新增局部表情网格，独立眼球视线、唇形口型、量体合身和布料仿真不在本版范围。

## 接入

- 保留 `/assets/models/try-on/girl-v1/girl.glb`。GLB 内嵌 UV 底色贴图和材质，无需 Draco 或外部图片。Blender 源文件含可编辑网格、骨架、权重、动画，内嵌贴图。
- Y-up，面向 +Z，脚底近 Y=0，示意身高约 1 m。
- 五个蒙皮网格：`Girl_Body`、`Girl_Face`、`Girl_BaseLayers`、`Girl_Outfit`、`Girl_Shoes`。20 节点骨架，含 `Idle` 和 `Wave`，两段都含骨骼和表情权重轨道。开衫、袖子和裙摆仍归在同一个 `Outfit` 网格，不是独立换装单品。
- 未接入产品页面，也未做实际手机性能测试。

## 重建

从仓库根目录运行，需要 Python 3、Pillow、NumPy、SciPy 和 Blender 4.3：

```sh
python3 scripts/bake_tryon_turnaround.py --preview-inputs
blender -b -t 6 --python-exit-code 1 --python scripts/build_tryon_girl.py -- --render
blender -b -t 4 --python-exit-code 1 --python scripts/check_tryon_girl.py
python3 scripts/preview_tryon_face.py  # 换装渲染完成后运行
```

不需要重新生图，流程使用仓库里的无损三视图。构建会输出多角度透明 PNG；检查脚本验证贴图字节、蒙皮权重等，并通过 Blender 再导入检查待机和挥手的骨骼运动。

## 生图提示词

以原试穿图中的同一个女孩为参考，在统一光线和尺度下生成横排正交全身正面、真 90° 侧面（朝左）、真 180° 背面；同一自然 A 姿态，同一脚底线。不画地面、阴影、文字或界面，使用纯薄荷绿背景。保留圆脸笑容与小牙、栗色斜刘海和耳边低双马尾、单侧奶油色发夹、蓝色麻花针织开衫和三个浅色扣子、蕾丝领与奶油色蓝碎花裙、奶油袜和玛丽珍鞋。侧面明确鼻尖、嘴唇、耳朵和后脑轮廓；背面表现发旋到两边发绳的发束走向、后衣摆罗纹、碎花裙后幅和鞋跟。使用内置生图。


## 头型和脸部修订

- 头壳、颧颊和下颌不再直接跟随参考图的外轮廓。重建居中的头壳截面，五官凸凹仅影响脸的正面；投影前校正双眼倾斜和鼻口中线，分离参考图的耳朵、头发与脸颊轮廓。发夹、双马尾及原服装保留。
- `Girl_Face` 的可调表情为 `Blink_R`、`Blink_L`、`SoftSmile`、`CheekLift`（0–1）。待机含眨眼，挥手含抬颊、眨眼及收笑。表情使用网格形变，不切换表情图；眼睛与口腔仍沿用参考质感贴图。
- 保持 20 个关节名和用于绑定的矩阵不变；挥手新增锁骨起势、胸颈跟随、肘腕弯曲与缓收，以连续权重降低肩肘处硬折。两版新 GLB 和八套服装/配饰均通过 Blender 重导测试。
- 此处是角色单体，换装请使用[模块化版本](../wardrobe/README.md)。从项目根目录运行 `blender -b -t 4 --python-exit-code 1 --python scripts/check_tryon_face.py`，可同时验证两个 GLB 里的真实表情变形与动画权重。
