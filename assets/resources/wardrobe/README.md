# 小鲸成长屋 · 3D 换装模板与配饰

手机版使用[三视图换装工程](../character/turnaround-studio.md)的 `turnaround-v2` 底模，并继续加载本目录对应的 8 件模板。以下为 `wardrobe-v1` 的制作记录和共用的换装规则。

[服装组合预览](preview.jpg) · [新版脸部与换装实渲](facefit-wardrobe-preview.jpg) · [旧鞋帽效果](accessories-preview.jpg) · [戴帽设计三视图](hat-turnaround.webp) · [可编辑 Blender 工程](wardrobe-v1.blend) · [运行时文件目录](../../../public/assets/models/try-on/wardrobe-v1/)

模块化底模已同步 [独立试穿女孩](../character/README.md) 的新版脸、双马尾和颈部。保留同一套 20 骨骼、四个面部表情控制以及 Idle/Wave；原手、各服装底层和八个独立衣服/鞋帽资产未改。穿鞋前后袜脚仍按槽位显示。不要把独立试穿 GLB 用作模块化底模。

| 文件 | 槽位 | 哪些部位可换色/贴图 |
| --- | --- | --- |
| `short-sleeve.glb` 短袖 | 上装 | `TEE_Fabric` |
| `long-sleeve.glb` 长袖 | 上装 | `LONG_Fabric` |
| `skirt.glb` A 字裙 | 下装 | `SKIRT_Fabric` |
| `trousers.glb` 长裤 | 下装 | `PANTS_Fabric` |
| `puffer.glb` 厚外套 | 外装 | `PUFFER_Fabric` |
| `mary-jane.glb` 玛丽珍鞋 | 鞋 | `MARY_Fabric` |
| `canvas-sneaker.glb` 帆布鞋 | 鞋 | `SNEAKER_Fabric` |
| `knit-beanie.glb` 麻花针织帽 | 帽 | `BEANIE_Fabric` |

各版型的主体与领口、袖口、腰头、拉链等辅料分材质。主体有 UV，可换底色或应用裁好的重复布纹；图集中的裙子两种外观使用同一份网格。直接上传一张完整衣服照片并不会自动生成正确 UV，第一版应使用纯色或裁好的局部纹理。

## 组合规则

- 一次只显示一件上装和一件下装。厚外套是拉链闭合款，穿上时隐藏被包住的上装；脱外套后使用原先选择的上装。
- 短袖隐藏上臂底层，保留前臂；长袖和厚外套隐藏上下臂底层，但保留手。长裤隐藏被遮住的短裤和腿部，裙子保留打底短裤。鞋和帽各有独立槽位。左右鞋分别蒙皮到 `foot.L` / `foot.R`；帽子跟随现有 `head`，不新增骨骼。穿鞋时只隐藏袜子脚掌底层，袜口一直保留；选 `shoes: null` 时显示完整袜脚。帽子可独立戴上或取下。
- 这是衣柜搭配预览资产，不是布料模拟、量体合身或任意多层叠穿系统。未接入产品页面，也未做手机性能测试。

## 运行时接入示例

以现有 `GLTFLoader` 和 Three.js 场景为例。加载后将服装和配饰各自的蒙皮重绑到底模骨架；不要把额外文件里的骨架保留在最终场景。适配器会检查底模是否包含必需的遮挡部件，并拒绝关节或逆绑定矩阵不匹配的服装。

```js
const dir = '/assets/models/try-on/wardrobe-v1/';
const { createWardrobe } = await import(dir + 'wardrobe.mjs');
const manifest = await fetch(dir + 'manifest.json').then(r => r.json());
const avatar = await loader.loadAsync(dir + manifest.base);
const wardrobe = createWardrobe(avatar.scene, manifest);
for (const [id, item] of Object.entries(manifest.templates)) {
  wardrobe.add(id, (await loader.loadAsync(dir + item.file)).scene);
}
wardrobe.setOutfit(manifest.defaultOutfit);
scene.add(avatar.scene);

// 换成秋衣、长裤和厚外套；脱外套时只把 outer 改回 null。
wardrobe.setOutfit({top: 'long-sleeve', bottom: 'trousers', outer: 'puffer',
  shoes: 'canvas-sneaker', headwear: 'knit-beanie'});

// 或者给同一条裙子换贴图。THREE 来自项目自己的 Three.js 版本。
const swatch = await new THREE.TextureLoader().loadAsync(dir + manifest.textureExample);
swatch.flipY = false;
swatch.colorSpace = THREE.SRGBColorSpace;
wardrobe.setFabric('skirt', {color: '#ffffff', map: swatch});
// 动画只播放 avatar.animations 中的 Idle / Wave，由同一套骨架带动服装。
```

也可在 Blender 中打开 `wardrobe-v1.blend`，默认显示短袖配裙子和玛丽珍鞋；各模板对象以 `Garment_` 命名，基底以 `Base_` 或 `Body_` 命名。手动显示/隐藏时同样遵循上面的槽位遮挡规则。

## 从独立源同步头部

提交中附带的 `wardrobe-v1.blend` 已同步。之后若再次修订 `girl-facefit.blend`，可在仓库根目录执行下面的命令，仅更新头部和模块化底模，不改导出的服装、鞋帽文件。

```sh
blender -b -t 6 --python-exit-code 1 -P scripts/sync_tryon_wardrobe_face.py
```

## 重建与验证

从仓库根目录运行，使用 Blender 4.3、Python 3/Pillow/NumPy 和 Node.js。

```sh
python3 scripts/wardrobe_swatch.py
python3 scripts/bake_wardrobe_accessories.py
blender -b -t 6 --python-exit-code 1 --python scripts/build_tryon_wardrobe.py -- --render
python3 scripts/preview_tryon_wardrobe.py
python3 scripts/preview_wardrobe_accessories.py
blender -b -t 4 --python-exit-code 1 --python scripts/check_tryon_wardrobe.py
blender -b -t 4 --python-exit-code 1 --python scripts/check_tryon_face.py
python3 scripts/preview_tryon_face.py
node scripts/check_tryon_wardrobe.mjs
blender -b -t 6 --python-exit-code 1 -P scripts/preview_synced_wardrobe.py
```

验证覆盖导出 UV、权重归一、20 骨骼及逆绑定矩阵，八个服装与配饰网格重新导入后由同一套骨架驱动。另测试了帽子随 Wave 的头部转动以及左右脚独立转动时两款鞋的绑定。组合测试覆盖两件上装 × 两件下装 × 穿/脱外套，以及贴图替换。已从导出的新底模和原配件回读渲染默认短袖装、厚外套及戴帽挥手、无鞋袜脚，并分别复核帽子的正、侧、背。三维遮挡规则在 JS 层测试，浏览器端集成尚未验收。

## 帽子造型来源

先用女孩原三视图作为参考，生成 [戴帽三视图](hat-turnaround.webp)，再按图重建帽冠、翻边和奶油色毛球。帽子材质从设计图中的针织区域取样；帽冠和翻边是具有厚度和轮廓的网格。帽子继承女孩现有骨架；头型修订后复查了戴帽效果。 [完整生图提示词](hat-prompt.txt)。


模块底模的 `Body_Face` 保留四个表情变形。播放底模的 Idle/Wave 即同时驱动骨骼与表情。[脸部和换装动作渲染](../character/face-motion-preview.jpg)有短袖、长袖、厚外套和戴帽案例。脸部、服装和配饰应使用同一次提交中的资源，避免混用缓存。
