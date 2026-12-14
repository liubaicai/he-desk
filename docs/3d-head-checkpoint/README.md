# 试穿女孩 3D 头部 · 暂停存档

这是未验收的研发快照。此目录不会被应用加载，不是默认试穿模型，也没有修改 `app/stage.mjs`、原骨架、衣服资产或 M55 启用版本。

| 文件 | 用途与状态 |
| --- | --- |
| [head-92b.glb](head-92b.glb) | 保留的 92B 候选，可直接在 Blender 或 glTF 工具里打开。正侧面仍偏玩偶感，未通过外观验收。 |
| `head-92b.blend.part-00` 至 `part-04` | 92B 完整 Blender 工程（含打包材质），按原始字节拆分。 |
| [head-122a.blend](head-122a.blend) | 更新的原创网格实验，眼球独立、眼口边界已检查；没有表情控制和换装验证，不是替代成品。 |
| [model-preview.jpg](model-preview.jpg) | 两个模型的正面、侧面和背面渲染，均为研发候选，不是设计达标预览。 |
| [head-skin.mjs](head-skin.mjs)、[preview-stage.patch](preview-stage.patch) | 历史 92B 隔离试穿接入的绑头逻辑和补丁。当前分支不自动应用。 |
| [92B WebGL](92b-webgl-proof.json)、[96A WebGL](96a-webgl-proof.json)、[122A 拓扑](122a-topology-proof.json) | 原有验证输出：92B 为候选基线，96A 是同一 GLB 上的表情混合试验；122A 仅做网格验证。 |

## 恢复编辑

将五个分片放在本目录，再执行 `python docs/3d-head-checkpoint/rebuild-blend.py`，脚本会核对 SHA-256，写出 `head-92b.blend`，不会覆盖已有文件。122A 工程不需重组。

如以后要复现 92B 的仓库试穿，在独立本地分支或副本里，把 `head-92b.glb` 和 `head-skin.mjs` 分别复制为 `public/assets/models/try-on/wardrobe-v1/head-candidate-preview.glb`、`public/assets/models/try-on/wardrobe-v1/head-skin.mjs`，先用 `git apply --check docs/3d-head-checkpoint/preview-stage.patch` 检查补丁与当时的渲染器是否匹配，再本地应用。浏览器里显式启用 `sessionStorage.setItem('heHeadPrototype', 'on')` 后重新打开试穿；取消时移除该设置并还原独立副本。不要作为生产启用或替换底模的步骤。

## 已验证和未验证

- 92B：在以 `18b5546`（M37）为基线的隔离版通过 17 项 API、浏览器试穿、鞋帽外套、挥手与衣物回退，整套 92.315 秒。验证不是当前主分支与新角色的集成验收，也没有真机结论。
- 96A：本地 WebGL 验证轻笑叠加全眨眼及单眼眨眼。将轻笑权重乘 0.17 作为半睑下限，并在闭眼过渡中逐渐让位给原眨眼。这个规则仅用于试验，未写入默认运行路径。
- 122A：39,216 个面部顶点、38,620 个面，两个独立眼球；只验证网格开口与多角度渲染。因整体外观不如 92B，未接入应用。

## 来源

92B 头部改自 [Grab3D Baby Character，rigged 版](https://grab3d.com/models/characters/baby-character/)。[上游 CC0 1.0 说明](GRAB3D-LICENSE.txt)含 Meshy 辅助生成和后续 Blender 清理的披露。原项目骨架和衣服保持其在本仓库中的既有来源；122A 为独立几何试验，不使用照片投影。未归档或使用无分发授权的商用候选。
