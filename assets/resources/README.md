# 小鲸成长屋开发图片资源

资源基于[手机版设计](../../docs/05-mobile-pages.md)制作，共280项独立资源、755个运行时图片文件，覆盖55页使用映射。

- [资源图册](asset-gallery.html)：本地直接打开，支持名称/ID/页面/类别筛选及深色预览底。
- [使用规范](../../docs/07-image-assets.md)：开发接入、尺寸、按钮切片、透明图、示例数据和3D边界。
- [资源总览](asset-contact-sheet.png)。
- [统一机器清单](asset-manifest.json)和[逐页映射](page-assets.json)。
- [示例数据](sample-data.json)：全部虚构，默认不进入真实家庭库存。

运行时只取[public/assets](../../public/assets/)里需要的文件，去掉public前缀即部署URL。此目录的源图、开发预览和记录不应全部发布为产品公开资源。

分模块记录：[图标品牌](icons-manifest.json)、[UI占位与指南](ui-manifest.json)、[生成/裁切图片](raster-manifest.json)、[尺寸变体](variants-manifest.json)、[AI源图配置](raster-sources.json)。原始生成图位于[sources](sources/)，便于按裁切框、alpha处理和导出配置重建。

生产脚本依次为[品牌图标](../../scripts/build_vector_icons.py)、[UI资源](../../scripts/build_ui_assets.py)、[栅格资源](../../scripts/build_raster_assets.py)、[格式变体](../../scripts/build_asset_variants.py)、[目录与校验](../../scripts/build_asset_catalog.py)，每个脚本支持只读`--check`。

这些是二维图片资源，不包括实际三维宝宝/衣物模型、真实照片、真实书目或应用实现。中文/英文字标保留字体依赖，其余品牌符号和图标不依赖字体；上线前可使用纯符号加界面文字。
