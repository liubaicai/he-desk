# 手机版逐页验收地图

用实际设备和同一状态对照设计。以下列出规范中的操作，不是已通过的清单。逐项截图与实测见[视觉和交互台账](mobile-visual-review.md)，方案和当前限制见[手机版进度](mobile-v1-progress.md)。

## 怎么验收

1. 同一条合成记录、同一状态，与设计稿比较标题、图片、按钮位置及比例。默认态、空态、异常态与大字分别核对，不拿不同样本的数据差异当视觉结论。
2. 从入口实点到结果再返回原位置，核对筛选、记录范围和是否发生预期写入。未接通的条件应显示真实原因和手动方式，不展示虚假的成功。
3. 运行现有 `npm test`，目标完整过程低于 3 分钟；布局检查和截图是可选验收材料，不添加推送门禁。手机相册、镜头、返回键与系统行为仍需按[真机核对指南](mobile-phone-review.md)独立核对。

## 当前证据边界

- [正常字号首屏基线](https://github.com/liubaicai/he-desk/commit/4d7c6271610503b8fed339237ee4cb3b87636db4)：55 页首屏均在 320、360、390 CSS 像素下完成合成状态检查，无横向溢出；含首屏截图和本机读字的回归共 127 秒。常规烟雾测试覆盖主要流程，不代替每页的视觉和交互终验。
- [大字首屏基线](https://github.com/liubaicai/he-desk/commit/30c8617e21b13ee7a006d334a4fb056503d63034)：用同一合成浏览器路径在 320／360／390 CSS 像素检查全部 55 页首屏，无横向溢出。查到的触区问题是 M55 返回与宝宝版本入口不足 44×44 像素；此类布局检查不等于逐页与原稿对齐或真机验收。
- [430 宽补查基线](https://github.com/liubaicai/he-desk/commit/e28280b605400c18eb440006fb3d7e3735b02c01)：用该版本做一次额外的合成 Chromium 大字首屏检查，55 页均在 320、390、430 CSS 像素完成；同时检查请求宽度和实际视口，未发现宽度被内容撑大、横向溢出或首屏可见的触区异常候选。额外检查与回归合计 109 秒，未加进默认测试，也不代表真机、软键盘或逐页原稿终验。
- [430 宽标准字号补查](https://github.com/liubaicai/he-desk/commit/8f76120f6318fadc88bef53020db3f9b17f7daea)：另用该版本检查标准字号的 55 个合成首屏，320、390、430 的实际视口均未被撑大，也未见视口横向溢出或首屏内的紧凑操作候选。附加检查与完整回归共 109 秒，同样不加入默认测试。
- 真机上的相机／相册、正式邮箱投递和由部署方选择的天气、目录服务，不能用模拟样本标记为已通过。多宝宝切换、真实跨宝宝转交保持未开放；3D 现沿用使用者选定底模，不把新建模或换模列入当前轮。
- 多宝宝隔离预演（另跑 `node test/child-authenticated-media-session.mjs`）：用合成账号和真实会话解析，验证同一小屋两个设备分开选择，书架和账目仍共享，隔离衣物及照片，切换后的旧视图与撤销设备不再读取。同一登录在只读／可编辑角色变更后，会按最新角色重算当前孩子的可见证据；撤回编辑权限后，不再显示家长观察、草稿和账目。只覆盖内存数据库与独立预演模块，未接入线上页面或写入真实家庭。
- 当前阶段先把已开放功能的录入、筛选、详情、返回和错误状态对清楚；之后按实际设备、实际功能范围做最终验收，不用 66 条地址或未横向溢出推算完成率。

以 [88f934e 版本](https://github.com/liubaicai/he-desk/commit/88f934efce6ae0ae8733f50db2da660c303a706b) 重做可选首屏抽查：55 页在 320／390／430 CSS 像素下未见横向溢出；390 宽均留有合成首屏截图。购买与退款、购买详情、补充价格不是权限占位页。发现购买详情中的删除入口只有 31 像素高，后续已按[视觉与交互台账](mobile-visual-review.md)修正并实点复核。这不是全状态或真机验收。

## 首页与通用

| 页面 | 原设计 | 需核对的交互 |
| --- | --- | --- |
| M01 今日小屋 | [设计图](../assets/design/mobile/01-today.png) | 日常搭配默认使用二维单品方案，可换件、收藏 M15/M16、记录 M17；3D预览另进 M02；天气 M18；提醒 M19；设置 M38；任务 M47 与草稿 M52 待办按关联草稿去重。 |
| M06 家长登录 | [设计图](../assets/design/mobile/pages/m06-login.png) | 已加入家庭返回目标页；新用户进入 M07；邀请用户验证后回到 M42。 |
| M07 首次建立小屋 | [设计图](../assets/design/mobile/pages/m07-onboarding.png) | 保存向导草稿；完成后进入 M01；已持有邀请链接可转 M42。 |
| M13 生成与处理任务详情 | [设计图](../assets/design/mobile/pages/m13-task-detail.png) | 任务完成按类型跳回 M11/M22/M55/M40/M45/M46；全部任务进入 M47。 |
| M18 天气与出行条件 | [设计图](../assets/design/mobile/pages/m18-weather.png) | 推荐在本页显示二维方案，可换件、收藏 M15、记录 M17；可选3D预览 M02，不要求先生成模型；设置保存到家庭统一城市配置。 |
| M19 提醒中心 | [设计图](../assets/design/mobile/pages/m19-reminders.png) | 按提醒进入 M09 的待洗/待复核筛选并批量处理；阈值 M43；衣物 M12；更新后按同一库存统计重算。 |
| M42 接受家庭邀请 | [设计图](../assets/design/mobile/pages/m42-invite.png) | 未登录先 M06 并恢复邀请上下文；接受后 M01。 |
| M47 后台任务中心 | [设计图](../assets/design/mobile/pages/m47-tasks.png) | 任务详情 M13；失败重试不新建重复物品；没有任务时返回录入。 |
| M51 不可访问与异常页 | [设计图](../assets/design/mobile/pages/m51-unavailable.png) | 404回 M01；403联系家庭管理员或换账号 M06；offline保留原路径与草稿后重试。 |
| M52 录入草稿箱 | [设计图](../assets/design/mobile/pages/m52-drafts.png) | 衣物回 M10/M11；图书回 M21/M22/M23；识别中进入 M13。 |

## 衣柜与试穿

| 页面 | 原设计 | 需核对的交互 |
| --- | --- | --- |
| M02 3D 试穿舞台 | [设计图](../assets/design/mobile/02-wardrobe-try-on.png) | 今天穿这套进入 M17 新建记录；换一件在选衣底部面板完成；形象设置进入 M40。 |
| M08 实体感衣柜 | [设计图](../assets/design/mobile/pages/m08-wardrobe.png) | 点衣服进入 M12；列表进入 M09；拍照进入 M10；试穿进入 M02。 |
| M09 衣物管理列表 | [设计图](../assets/design/mobile/pages/m09-garment-list.png) | 点击进入 M12；批量操作底部工具栏；归档条目在 M48 管理。 |
| M10 衣服拍照录入 | [设计图](../assets/design/mobile/pages/m10-garment-capture.png) | 识别任务进入 M13；完成后跳转 M11 确认；手动录入直接进入 M11。 |
| M11 衣物识别确认与编辑 | [设计图](../assets/design/mobile/pages/m11-garment-editor.png) | 确认保存进入 M12；保存后可去 M55 配置3D生成；编辑时继承原购买记录而非新建一笔。 |
| M12 衣物详情 | [设计图](../assets/design/mobile/pages/m12-garment-detail.png) | 编辑 M11；生成或验收3D进入 M55；试穿 M02；搭配 M15；购买 M36；记录 M17。 |
| M14 搭配收藏列表 | [设计图](../assets/design/mobile/pages/m14-outfits.png) | 新增 M15；详情 M16；试穿 M02；收藏/取消收藏在页内完成。 |
| M15 搭配编辑器 | [设计图](../assets/design/mobile/pages/m15-outfit-editor.png) | 选衣使用可搜索底部面板；保存进入 M16；试穿草稿需先保存再进入 M02。 |
| M16 搭配详情 | [设计图](../assets/design/mobile/pages/m16-outfit-detail.png) | 试穿 M02；记录今天穿了 M17；单品 M12；编辑 M15。 |
| M17 穿着记录与反馈 | [设计图](../assets/design/mobile/pages/m17-wear-log.png) | 列表点击展开对应记录详情并切换记录ID；编辑需显式保存；只有本次明确勾选的洗护变更才更新衣物状态。 |
| M55 3D衣物生成与版本验收 | [设计图](../assets/design/mobile/pages/m55-garment-model.png) | 开始生成进入 M13；任务完成回本页验收；启用后进入 M02；宝宝版本设置 M40。 |

## 书架与阅读

| 页面 | 原设计 | 需核对的交互 |
| --- | --- | --- |
| M03 宝贝书架 | [设计图](../assets/design/mobile/03-bookshelf.png) | 点书 M24；管理 M20；录入 M21；先从已有书选择共读 M30；发现新书 M28；想读 M53。 |
| M20 图书管理列表 | [设计图](../assets/design/mobile/pages/m20-book-list.png) | 详情 M24；新增 M21；借出/归还在详情面板登记借阅备注；归档 M48。 |
| M21 图书拍照与扫码录入 | [设计图](../assets/design/mobile/pages/m21-book-capture.png) | 短识别在本页显示进度，长任务可查看 M13；多候选 M22，唯一候选直接预填 M23 待家长确认；手工录入直接 M23。 |
| M22 书目候选与版本确认 | [设计图](../assets/design/mobile/pages/m22-book-matches.png) | 选择后进入 M23；都不是则手动录入；重复证据进入 M26 并保留草稿上下文。 |
| M23 图书确认与编辑 | [设计图](../assets/design/mobile/pages/m23-book-editor.png) | 套装册目保存在同一草稿；只有歧义进 M22、重复风险进 M26；确认后一次提交主记录、册目关系及可选购买行，单册到 M24，套装到 M25。 补录以前读过进入 M30，明确当前孩子和补录来源。 |
| M24 图书详情 | [设计图](../assets/design/mobile/pages/m24-book-detail.png) | 记阅读 M30；阅读历史 M29；编辑 M23；套装 M25；比较 M27；购买 M36。 |
| M25 套装详情与册目管理 | [设计图](../assets/design/mobile/pages/m25-book-set.png) | 已绑定持有副本点册进入 M24；仅有书目时在页内查看简介，P1可进入 M54；补册目用搜索面板；主购买 M36。 |
| M26 买前查重与重复结果 | [设计图](../assets/design/mobile/pages/m26-duplicate-check.png) | 已有藏书 M24；内容比较 M27；确认继续回 M23；可收藏至 M53。 |
| M27 图书内容比较 | [设计图](../assets/design/mobile/pages/m27-book-compare.png) | 查看本地藏书 M24 或外部书目 M54；收藏 M53；返回查重 M26。 |
| M28 图书推荐 | [设计图](../assets/design/mobile/pages/m28-book-recommendations.png) | 家中轮读按版本聚合并保留可用副本，详情 M24、共读 M30；发现新书详情 M54；比较 M27；偏好 M43；想读 M53。 |
| M29 共读记录列表 | [设计图](../assets/design/mobile/pages/m29-reading-history.png) | 新建/详情 M30；有有效持有副本点封面 M24，无副本进入 M30 查看书目快照，P1可查看 M54；成长入口 M31 按阶段开放。 |
| M30 共读记录详情与编辑 | [设计图](../assets/design/mobile/pages/m30-reading-entry.png) | 保存返回 M29 或来源 M24；查看节点 M31；删除确认说明会重算点亮来源。 |
| M53 想读与待购清单 | [设计图](../assets/design/mobile/pages/m53-wishlist.png) | 外部书目 M54；买前查重 M26；已买录入 M21/M23；移除收藏页内确认。 |
| M54 候选书目详情 | [设计图](../assets/design/mobile/pages/m54-catalog-book.png) | 加入想读 M53；买前查重 M26；购买录入 M23；比较 M27；记录借阅/图书馆共读进入 M30 并明确来源。 |

## 成长记录

| 页面 | 原设计 | 需核对的交互 |
| --- | --- | --- |
| M04 成长树 | [设计图](../assets/design/mobile/04-growth-tree.png) | 节点进入 M31；添加观察进入 M32；成长瞬间进入 M33。 |
| M31 成长节点详情 | [设计图](../assets/design/mobile/pages/m31-growth-node.png) | 阅读来源 M30；观察 M32；添加观察 M32/new；相关书 M24。 |
| M32 家长观察详情与编辑 | [设计图](../assets/design/mobile/pages/m32-observation.png) | 保存返回来源节点 M31 或时间线 M33；主题选择用面板。 |
| M33 成长回忆时间线 | [设计图](../assets/design/mobile/pages/m33-growth-timeline.png) | 点击阅读 M30 或观察 M32；节点 M31；添加观察 M32/new。 |

## 花费记账

| 页面 | 原设计 | 需核对的交互 |
| --- | --- | --- |
| M05 花费概览 | [设计图](../assets/design/mobile/05-spending.png) | 全部流水进入 M34；购买详情进入 M36；补价格进入 M37；导出进入 M45。 |
| M34 购买与退款流水 | [设计图](../assets/design/mobile/pages/m34-transactions.png) | 新增购买 M35；付款及指定退款详情 M36；导出当前筛选 CSV；家庭记录导出另进 M45。 |
| M35 购买记录新增与编辑 | [设计图](../assets/design/mobile/pages/m35-purchase-editor.png) | 保存到 M36；物品选择面板检索库存；补价格页 M37 使用相同账本规则。 |
| M36 购买详情与退款 | [设计图](../assets/design/mobile/pages/m36-purchase-detail.png) | 编辑 M35；添加退款底部面板；物品详情 M12/M24/M25。 |
| M37 补充价格 | [设计图](../assets/design/mobile/pages/m37-missing-prices.png) | 有购买行更新原行；无行经确认创建购买及购买行，日期允许未知；幂等防重复。详情 M12/M24，套装金额跳主购买。 |

## 家庭与设置

| 页面 | 原设计 | 需核对的交互 |
| --- | --- | --- |
| M38 设置首页 | [设计图](../assets/design/mobile/pages/m38-settings.png) | 进入 M39–M50 对应设置；P1支持切换孩子，仅重新加载孩子相关视图，家庭书架库存与家庭账本不随之复制或清空。 |
| M39 宝宝资料与测量记录 | [设计图](../assets/design/mobile/pages/m39-child-profile.png) | 保存返回设置；形象进入 M40；新增测量和查看历史在页内面板完成。已保存测量不会被并发的偏好更新覆盖。 |
| M40 宝宝形象与3D模型管理 | [设计图](../assets/design/mobile/pages/m40-avatar.png) | 生成/导入任务 M13；返回指定宝宝版本检查正背侧，确认启用或拒绝并保留旧版；启用后进入 M02；素材管理 M46。 |
| M41 家庭成员与邀请管理 | [设计图](../assets/design/mobile/pages/m41-family.png) | 邀请详情在页内面板显示链接与有效期；接收方走 M42；不自动向外部发送消息。 |
| M43 偏好与提醒设置 | [设计图](../assets/design/mobile/pages/m43-preferences.png) | 切换页内分组编辑；城市搜索面板；保存后重算推荐与提醒。 |
| M44 隐私与AI授权 | [设计图](../assets/design/mobile/pages/m44-privacy.png) | 素材清理 M46；任务 M47；账号删除 M49；条款 M50。 |
| M45 数据导出与备份 | [设计图](../assets/design/mobile/pages/m45-data.png) | 进度进入 M13；下载经家庭授权；恢复如由部署管理员执行须明确说明并提供流程。 |
| M46 照片与模型资产管理 | [设计图](../assets/design/mobile/pages/m46-assets.png) | 资产详情采用页内面板；跳转关联物品 M12/M24 或模型 M40；清理任务 M13。 |
| M48 成长收藏箱与归档 | [设计图](../assets/design/mobile/pages/m48-archive.png) | 物品详情 M12/M24；恢复时重新确认合身与洗护；永久删除采用范围确认面板。 |
| M49 家长账号与安全 | [设计图](../assets/design/mobile/pages/m49-account.png) | 邮箱验证用页内验证码面板；退出回 M06；家庭权属 M41；导出 M45。 |
| M50 帮助与产品说明 | [设计图](../assets/design/mobile/pages/m50-help.png) | 文章在同一页展开；反馈通过可复制诊断摘要，不默认附带家庭照片或敏感数据。 |

具体空态、失败态和操作限制以[页面规范](mobile-pages.json)和[完整页面说明](05-mobile-pages.md)为准。
