# 三视图女孩 · Blender 试穿工程

这是第二版的历史说明。手机版现使用[重新建模的第三版](atelier.md)。后文的手机版接入说明对应第二版发布时的状态。

[打开工程](turnaround-studio.blend) · [原图穿搭 GLB](turnaround-dressed.glb) · [分件清单](../../../public/assets/models/try-on/turnaround-v2/manifest.json) · [原图](turnaround.webp)

![原图穿搭 GLB 在 Blender 中重新导入后的正面、侧面和背面](turnaround-views.png)

## 在 Blender 里换装

使用 Blender 5.3.1 打开工程。点选大纲中的 **00 换装**，在 3D 视图按 `N` 打开侧栏，展开「项目 → 属性」。修改数字即可预览，悬停能看到选项说明。控件使用 Blender 原生驱动，材质图片均已打包。

| 控件 | 0 | 1 | 2 | 3 |
| --- | --- | --- | --- | --- |
| 01 帽子 | 蝴蝶结 | 针织帽 | 无发饰 | 雏菊遮阳帽 |
| 02 上装 | 打底 | 短袖 | 长袖 | 蓝开衫与花边内搭 |
| 03 下装 | 打底 | A 字裙 | 长裤 | 碎花裙 |
| 04 外套 | 不穿 | 羽绒服 | — | — |
| 05 鞋子 | 袜脚 | 玛丽珍鞋 | 帆布鞋 | — |

按表格从上到下，**0 / 3 / 3 / 0 / 1** 恢复原图穿搭，**1 / 2 / 2 / 1 / 2** 切到冬装。羽绒服会遮住上装，将外套调回 0 即恢复。戴帽会隐藏蝴蝶结。换鞋时保留袜口，脱鞋后显示完整袜脚。按 `F12` 渲染当前穿搭。

![针织帽与冬装、遮阳帽与短袖、长袖与袜脚](turnaround-fittings.png)

## 骨架与头部

- 在「01 骨架」中点亮 `GirlRig` 右侧的眼睛，选择骨架并用 `Ctrl+Tab` 进入姿态模式。手动摆姿势前，在非线性动画编辑器中停用相应的动作轨道。
- `Idle` 和 `Wave` 各有骨架及面部轨道。切换动作时同时切换 `GirlRig` 和 `Body_Face` 形态键的同名轨道。面部有左右眨眼、收笑与抬颊四个形态键。
- 静置骨架保持朝正前方，待机动作带原稿的轻微转头和侧倾。预览三视图正面取待机首帧，侧、背取静置姿态。工程高约 1 米，比例来自画稿。
- `Body_Face` 的头壳、鼻梁、眼窝、面颊、唇形和下颌都可编辑。耳廓、低双马尾、发绳和蝴蝶结独立成件。眼睛、牙齿和刘海细节主要来自固定 UV，未制作独立眼球或口腔。原稿只有一个侧面，另一侧结合对称轮廓推定。

![头部多角度与帽子实渲](turnaround-head.png)

## 项目接入

[原图穿搭 GLB](turnaround-dressed.glb) 可单独查看。需要切换衣物时加载 [base.glb](../../../public/assets/models/try-on/turnaround-v2/base.glb)，并按 [manifest.json](../../../public/assets/models/try-on/turnaround-v2/manifest.json) 组装。底模含需要按穿搭隐藏的打底层，完整换装逻辑见 [衣柜适配器](../../../public/assets/models/try-on/wardrobe-v1/wardrobe.mjs)。所有路径相对于新版清单目录解析。

本版新做开衫与内搭、碎花裙、雏菊遮阳帽，另引用旧衣柜的 8 件分件。原版开衫与花边内搭合为一件上装，碎花裙独立。新衣服应以静置姿态制作，并沿用同一套 20 关节的名称及逆绑定矩阵。两款帽子绑定到 `head`，鞋分别绑定到 `foot.L` 和 `foot.R`。

手机版试穿、宝宝形象和衣物验收加载这套底模和内嵌头部贴图。旧版 `face-concept-m02.jpg` 的裁切参数只适用于旧版 UV。已验收的 `wardrobe-v1@8490fd77` 衣物继续保留原始版本记录，在新骨架上展示。链接显式指定已停用的宝宝版本时，试穿页会提示切换到当前形象。

模型适合款式和配色预览，未进行面料物理模拟、尺码或松量预测。大幅度自定义动作需复查袖口、领口和裙摆。

## 复建与检查

从仓库根目录使用 Blender 5.3.1。构建读取旧衣柜源文件与三视图，会覆盖本页所列的新版工程和导出文件。若手动精修过新版工程，应先另存。

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/tryon_studio/build.py
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P scripts/tryon_studio/check.py
blender -b --factory-startup --python-exit-code 1 -P scripts/tryon_studio/review.py
blender -b --factory-startup --python-exit-code 1 -P scripts/tryon_studio/review.py -- --fits
blender -b --factory-startup --python-exit-code 1 -P scripts/tryon_studio/review.py -- --face
```

重新导出后，若 `base.glb` 的 SHA-256 改变，须同步更新 [model-spec.mjs](../../../app/model-spec.mjs) 的 `baseHash`。确认旧衣物的骨架绑定仍一致后，再将上一版加入 `supportsGarmentBase`。运行 `npm test` 检查手机版加载和版本兼容性。

Blender 检查涵盖 384 组开关输入的视口和渲染可见性、蒙皮权重、关节绑定、内嵌图片、动作轨道、帽子与鞋子跟随。图中展示的是选定组合的实渲，未逐帧做全部组合的碰撞测试。
