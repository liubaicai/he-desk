# 小鲸成长屋 · 试穿女孩（按效果图重制）

[原设计与新版渲染对比](preview.jpg) · [下载 GLB](../../../public/assets/models/try-on/girl-v1/girl.glb) · [Blender 源文件](girl-v1.blend) · [UV 底色贴图](../../../public/assets/models/try-on/girl-v1/textures/reference-basecolor.jpg)

角色以[手机版试穿效果图](../../design/mobile/02-wardrobe-try-on.png)为正面基准。桌面图中的衣服细节不同，因此不混用两个正面版本。新版按手机图重建幼儿的头身比例、笑脸、斜刘海、低双马尾、奶油色发夹，以及蓝色针织开衫、蕾丝领碎花裙和浅色玛丽珍鞋。开衫与裙子的背面来自仓库原有衣物背面素材；参考图看不到的后脑和侧脸为推定外形。五官和针织细节以贴图为主，保留头脸、身体和衣物的有厚度网格，不是始终朝向镜头的图片平面。

## 接入

- 保留原路径 `/assets/models/try-on/girl-v1/girl.glb`。GLB 内嵌 UV 底色贴图和材质，无需 Draco 或外部文件。Blender 源文件同样已打包贴图。
- Y-up，角色面朝 +Z，脚底近 Y=0，角色约 1 m 高。
- 四个蒙皮网格：`Girl_Body`、`Girl_BaseLayers`、`Girl_Outfit`、`Girl_Shoes`。同一套 20 节点骨架，含约 2 秒的 `Idle` 与 `Wave`。针织开衫和裙摆属于当前示例搭配，不是自动生成的贴合资产。
- 设计图里的房间、台座和界面没有打包进 GLB。模型尚未接入产品页面；不提供表情骨骼或实际量体试穿。

## 重建与检查

从仓库根目录运行，需要 Python 3、Pillow、NumPy，以及 Blender 4.3：

```sh
python3 scripts/bake_tryon_reference.py
blender -b -t 6 --python-exit-code 1 --python scripts/build_tryon_girl.py
blender -b -t 4 --python-exit-code 1 --python scripts/check_tryon_girl.py
```

构建命令加 `-- --render` 可输出正面、侧转、背面和挥手的透明 PNG。校验包含 GLB 内嵌贴图字节、归一蒙皮权重、骨架和两个动画的重新导入测试。
