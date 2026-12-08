# 试穿舞台 · 小鲸女孩 v1

通用绘本风角色，不基于真人脸或照片。可作为 M02 试穿舞台的资产原型，不是已经接入产品的试穿功能。

- [运行版 girl.glb](../../../public/assets/models/try-on/girl-v1/girl.glb)：glTF 2.0，网格、骨架、动画和贴图嵌入一个文件，不依赖外部图片或 Draco 解码器。浏览器运行时路径：`/assets/models/try-on/girl-v1/girl.glb`。
- [Blender 源文件](girl-v1.blend)：Blender 4.3，贴图已打包，可编辑骨架、权重、网格、动画、材质。
- [贴图目录](../../../public/assets/models/try-on/girl-v1/textures)：暖桃肤色、上衣棉布和雾蓝背带裙的 128×128 sRGB UV 底色贴图；其他部件使用 Principled/glTF PBR 常量底色和粗糙度。眼睛、腮红、发带和鲸鱼刺绣是几何与独立材质，不是拍扁的立绘。
- [四视图](preview.jpg)：正面、四分之三侧面、背面和挥手姿势。台座仅用于本图，不在 GLB 内。

## 接入约定

- GLB 为 Y-up、正脸朝 +Z、脚底近 Y=0，角色约 0.99 m 高；尺寸是示意比例，不用于估算童装合身度。
- 共有 20 个骨骼，主干 `root → hips → spine → chest → neck → head`，两侧有锁骨、上臂、前臂、手、大腿、小腿及脚。骨骼名 `.L` / `.R` 以角色自身方向为准。
- `Girl_Body`、`Girl_BaseLayers`、`Girl_Outfit`、`Girl_Shoes` 是独立蒙皮部件，共用骨架。`Girl_Outfit` 为示例背带裙；切换时保留基础上衣和内搭。同骨架的替换衣物仍需单独制作和验收。
- `Idle` 和 `Wave` 为约 2 秒的演示动作。加载时建议停在静止姿势，用户触发再播放；可用相机围绕角色原点上方约 0.48 m 旋转。
- 不包含照片生成衣物、布料模拟、精确试穿、五指骨或当前仓库尚未实现的应用界面。

## 复现和校验

从仓库根目录执行：

```sh
blender -b -t 4 --python-exit-code 1 --python scripts/build_tryon_girl.py
blender -b -t 2 --python-exit-code 1 --python scripts/check_tryon_girl.py
```

加 `-- --render` 可额外渲染预览。校验脚本检查 GLB 结构、内嵌贴图与 PNG 一致性、蒙皮权重、骨骼数量，并在 Blender 重新导入后验证两个动画确实驱动骨骼。
