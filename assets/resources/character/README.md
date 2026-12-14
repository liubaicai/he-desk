# 小鲸成长屋 · 试穿女孩三视图重建

**当前可换装工程**　[打开 Blender 工程](atelier-studio.blend) · [三视图实渲](atelier-views.png) · [头部细节](atelier-portrait.png) · [换装效果](atelier-wardrobe.png) · [换装说明与分件导出](atelier.md)

手机版使用的 `atelier-v3` 从空场景按 [turnaround.webp](turnaround.webp) 建立骨架、身体、头脸、发型和全部服装。上一代 [turnaround-v2](turnaround-studio.md) 仅供历史对照。

## 早期单体版本

[头型修复前后对照](head-shape-before-after.jpg) · [重建后模型多角度预览](face-motion-preview.jpg) · [生成的正 / 侧 / 背三视图](turnaround.webp) · [早期三视图探索](preview.jpg) · [GLB](../../../public/assets/models/try-on/girl-v1/girl.glb) · [当前 Blender 源文件](girl-facefit.blend) · [面部精修实渲](facefit-comparison.jpg)

以[手机版试穿效果图](../../design/mobile/02-wardrobe-try-on.png)为参考，先用内置生图生成同一姿态的 0°、90°、180° 三视图。再用正视测宽、侧视测厚，并按正面、侧面和背面分别投射 UV 底色，重做脸部纵深、后脑与低双马尾、开衫背部、裙褶和鞋跟。预览上方是生图参考，下方是同角度真实 3D 渲染，另补一张反侧 270°。三视图中的侧面和背面是依据原设计生成的新参考，不是原稿或实物扫描；反侧没有独立参考。脸部新增局部表情网格，独立眼球视线、唇形口型、量体合身和布料仿真不在本版范围。

### 面部精修

- 同一骨架下调整侧面鼻唇至下颌的深度，让微笑的侧面轮廓更接近参考；补耳轮的形体，保留脸颊圆度和眼睛位置。
- 修正眼下、鼻梁和脸颊的亮度，压淡斜侧耳前的灰影。耳部细节以侧面参考为主，避免把正面参考里的耳轮再混到斜侧脸颊。
- [面部对照图](facefit-comparison.jpg)中的设计图是参考，模型行是导出 GLB 后重新导入 Blender 的真实渲染。GLB 没有按相机方向换图，也没有将参考图叠在渲染上。眼、口仍使用贴图配合面部形变，不是独立眼球或完整口腔。
- 这是独立角色资产，不可直接替换模块化底模。新版头部也已同步到[模块化换装版](../wardrobe/README.md)，原服装、鞋帽 GLB 保留；未做产品端或手机端验收。

## 接入

- 保留 `/assets/models/try-on/girl-v1/girl.glb`。GLB 内嵌 UV 底色贴图和材质，无需 Draco 或外部图片。Blender 源文件含可编辑网格、骨架、权重、动画，内嵌贴图。
- Y-up，面向 +Z，脚底近 Y=0，示意身高约 1 m。
- 五个蒙皮网格：`Girl_Body`、`Girl_Face`、`Girl_BaseLayers`、`Girl_Outfit`、`Girl_Shoes`。20 节点骨架，含 `Idle` 和 `Wave`，两段都含骨骼和表情权重轨道。开衫、袖子和裙摆仍归在同一个 `Outfit` 网格，不是独立换装单品。
- 未接入产品页面，也未做实际手机性能测试。

## 重建

当前独立角色源场景含已打包的 UV 贴图。可从仓库根目录用 Blender 4.3 重新导出并验证：

```sh
blender -b -t 6 --python-exit-code 1 -P scripts/export_tryon_facefit.py
blender -b -t 4 --python-exit-code 1 -P scripts/check_tryon_girl.py -P scripts/check_tryon_face.py
```

`girl-v1.blend` 和早期三视图生成脚本保留作为历史建模起点。不要用早期生成脚本覆盖当前贴图或独立角色导出路径。

## 生图提示词

以原试穿图中的同一个女孩为参考，在统一光线和尺度下生成横排正交全身正面、真 90° 侧面（朝左）、真 180° 背面；同一自然 A 姿态，同一脚底线。不画地面、阴影、文字或界面，使用纯薄荷绿背景。保留圆脸笑容与小牙、栗色斜刘海和耳边低双马尾、单侧奶油色发夹、蓝色麻花针织开衫和三个浅色扣子、蕾丝领与奶油色蓝碎花裙、奶油袜和玛丽珍鞋。侧面明确鼻尖、嘴唇、耳朵和后脑轮廓；背面表现发旋到两边发绳的发束走向、后衣摆罗纹、碎花裙后幅和鞋跟。使用内置生图。


## 头型和脸部修订

- 头壳、颧颊和下颌不再直接跟随参考图的外轮廓。重建居中的头壳截面，五官凸凹仅影响脸的正面；投影前校正双眼倾斜和鼻口中线，分离参考图的耳朵、头发与脸颊轮廓。发夹、双马尾及原服装保留。
- `Girl_Face` 的可调表情为 `Blink_R`、`Blink_L`、`SoftSmile`、`CheekLift`（0–1）。待机含眨眼，挥手含抬颊、眨眼及收笑。表情使用网格形变，不切换表情图；眼睛与口腔仍沿用参考质感贴图。
- 保持 20 个关节名和用于绑定的矩阵不变；挥手新增锁骨起势、胸颈跟随、肘腕弯曲与缓收，以连续权重降低肩肘处硬折。换装底模和配件沿用独立的模块化构建，当前面部精修不替换该构建。
- 此处是角色单体，换装请使用[模块化版本](../wardrobe/README.md)。从项目根目录运行 `blender -b -t 4 --python-exit-code 1 --python scripts/check_tryon_face.py`，可同时验证两个 GLB 里的真实表情变形与动画权重。
