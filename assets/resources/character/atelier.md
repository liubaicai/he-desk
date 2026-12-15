# 衣架试穿女孩 · Atelier

[可编辑的 Blender 工程](atelier-studio.blend) · [360° 旋转视频](atelier-360.mp4) · [带默认服装的 GLB](atelier-dressed.glb) · [设计三视图](turnaround.webp)

从空场景按三视图重新建立骨架、头脸、头发、身体和 11 件换装单品。正面确定比例、五官位置和笑容，侧面约束鼻唇、下颌、后脑和身形深度，背面用于校准分发线、双马尾和衣摆。皮肤和织物的部分颜色与纹理取自设计图。工程打包了贴图，可直接打开。

![导出后重新导入 Blender 的正面、侧面和背面](atelier-views.png)

## 在 Blender 里试穿

打开工程后，选中集合 `00   换装控制` 里的 `00   换装`。展开右侧「物体属性 → 自定义属性」，将鼠标悬停在数值上可以查看可选单品。按表格从上到下调节五个整数。

| 属性 | 0 | 1 | 2 | 3 |
| --- | --- | --- | --- | --- |
| 01 帽子 | 蝴蝶结发夹 | 针织帽 | 雏菊遮阳帽 | — |
| 02 上装 | 打底衫 | 短袖 | 长袖 | 开衫与花边内搭 |
| 03 下装 | 打底短裤 | 百褶裙 | 长裤 | 碎花裙 |
| 04 外套 | 无 | 棉外套 | — | — |
| 05 鞋子 | 袜脚 | 玛丽珍鞋 | 帆布鞋 | — |

设计图穿搭为 `0 3 3 0 1`，冬装为 `1 2 2 1 2`，夏装为 `2 1 1 0 1`。穿外套会遮掉上装，脱掉外套会恢复原选项。帽子和发夹互斥。换长裤、鞋或袖长时，相应的打底层会随之切换。按住鼠标中键拖动可旋转视角，按 F12 渲染当前穿搭。

![冬装、夏装和默认穿搭挥手](atelier-wardrobe.png)

## 头脸与动作

[精修过程回放](atelier-process.mp4) 用各阶段保存的三维网格生成。左右模型同步旋转，左侧保留上轮模型，右侧依次展示眼睑与耳廓、笑容与乳牙、双马尾和刘海的变化。

下图从左到右依次为设计图、精修前和精修后的模型。两版模型均从导出的 GLB 重新载入，用相同的正交镜头和灯光渲染。侧面取骨架的中立姿势，[正面笑容对照](atelier-front.png) 取待机第一帧。

![侧脸对照，重点看鼻唇、下巴与颈部过渡、耳廓和发际线](atelier-profile.png)

![左右斜侧、正面和侧面近景](atelier-portrait.png)

头部包含眼睛、睫毛、耳廓、口腔、舌头和乳牙网格。`Body_Face` 提供 `Blink.L`、`Blink.R`、`GentleSmile` 和 `CheekRaise` 四个形态键。表情轨道同时控制脸、左右眼、左右睫毛、口腔和舌头，旋转时使用同一套几何和贴图。单张侧视图无法确定另一侧和所有斜角的细节，反侧轮廓由对应侧推算。

- 默认时间线播放 `Idle` 的第 1–144 帧。鼠标移到视口按空格即可预览，第 31、113 帧可检查闭眼。
- 在大纲视图中打开 `01  骨架` 下 `Atelier` 的眼睛图标并启用视图叠加，可查看 37 根骨骼。
- `Wave` 覆盖第 1–97 帧。切换动作时，在非线性动画编辑器中同步切换骨架和七个形态键数据块的同名轨道。脚本中可用 [motion.py](../../../scripts/atelier/motion.py) 的 `play('Wave', 42)` 定位到挥手姿势。手动调表情前先静音对应轨道。

## 衣架接入

[分件清单](../../../public/assets/models/try-on/atelier-v3/manifest.json) 定义了底模、五个槽位、默认搭配、隐藏规则和可染色材质。运行时按需加载 `base.glb` 和对应单品。单体文件 `atelier-dressed.glb` 用于独立预览。GLB 采用 Y 向上、正面朝 +Z，示意身高约 1 米。项目采用正交镜头以保持旋转前后的比例。

[模型配置](../../../app/model-spec.mjs) 保留旧版验收记录中的模板标识和颜色，实际加载的网格与绑定全部来自 `atelier-v3`。旧骨架和新骨架的关节与权重不同，新增单品需要绑定到本工程的 `Atelier`。试穿展示搭配效果，未按真人尺寸计算松量或模拟布料碰撞。

## 重建和校验

在仓库根目录运行，使用 Blender 5.3。第一条命令会从三视图重新生成工程、清单和 GLB，覆盖这些生成文件。保留手工编辑时先另存工程。仅需校验时直接使用第二条命令。

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/atelier/build.py -- release
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P scripts/atelier/check.py
blender -b --factory-startup --python-exit-code 1 -P scripts/atelier/review.py
```

- [构建脚本](../../../scripts/atelier/) 输出的 `PIN` 是底模的 SHA-256。导出内容变更时同步更新模型配置的 `baseHash`，并确认历史模板和颜色仍适用于新版。
- `check.py` 重新打开工程，检查蒙皮权重、内嵌贴图、分件绑定矩阵、材质、两段动作及 288 种属性组合的可见性。外套遮挡时部分数值组合显示相同。这项检查不覆盖逐帧穿插。
- `review.py` 从单体 GLB 渲染三视图和头部近景，正面取待机起始姿势，侧背面取中立姿势。换装预览取自 Blender 工程。
- 配置好 Chrome 可执行文件路径 `CHROME_BIN` 后运行 `npm test`，检查应用数据和移动端试穿、旋转、换装与回退流程。

要更新 6 秒环绕视频，可用 Workbench 渲染 144 帧，再用 FFmpeg 编码。镜头环绕模型一周，角色同时播放待机动画。

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 assets/resources/character/atelier-studio.blend -P scripts/atelier/turntable.py
ffmpeg -framerate 24 -start_number 1 -i preview/atelier/orbit/f%03d.png -an -vcodec libx264 -preset fast -crf 15 -pix_fmt yuv420p -movflags +faststart assets/resources/character/atelier-360.mp4
```
