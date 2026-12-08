#!/usr/bin/env python3
"""Build the mobile specification and local visual catalogue from mobile-pages.json.

Run from any directory. This regenerates ONLY the two declared documentation outputs.
--check validates the manifest, page/route/image coverage and generated outputs without writing.
"""
from __future__ import annotations

import argparse
import hashlib
import html
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "docs/mobile-pages.json"
SPEC = ROOT / "docs/05-mobile-pages.md"
GALLERY = ROOT / "docs/mobile-page-gallery.html"

INTRO = """# 手机版最终产品：页面、路由与效果图规格

版本：v1.1 · 2026-12-08 · 状态：开发规格与视觉概念，应用尚未实现。

本文是**最终产品的页面覆盖基线**，不是只列第一版的入口。每个页面模板都有实际效果图、URL、功能、操作去向、异常状态和需求编号。新增/编辑或查看/编辑共用模板时，所有 URL 变体都明确列出；复用同一图表示共用布局，不代表所有状态已经各画一张。

手机是主要平台，按 360–430 CSS px 设计，桌面和平板按相同业务规则扩展。图中的长内容是可滚动页面示意，禁止为了塞进一个屏幕而等比缩小全部文字。

- [打开可搜索的效果图目录](mobile-page-gallery.html)：按模块、页面名、编号或 URL 查找，点图查看原图。
- [机器可读页面清单](mobile-pages.json)：维护页面、路由、功能与图像映射的源数据。
- [产品设计复核与范围收敛](06-product-design-review.md)：功能缺失、冗余收敛、统计口径和逐期开放规则；v1.1跨页规则以此修订为准。
- [产品需求](01-product-requirements.md)与[技术方案](03-technical-design.md)：业务规则和技术背景。
- [资源说明](../assets/design/README.md)：桌面版与原始手机版图的归档。

页面与路由冲突时，以本版规格为准；金额、隐私和推荐规则继续遵守产品需求。AI 生成图片只约束视觉方向，不能覆盖本文的状态机、数据口径与权限规则。

## 1. 导航、路由和页面复用约定

### 1.1 五个主导航

| 导航 | 主路由 | 页面 | 说明 |
| --- | --- | --- | --- |
| 今日 | `/today` | M01 | 今日摘要与快捷入口 |
| 衣柜 | `/wardrobe` | M08 | 实体感衣柜；试穿 M02 为同模块独立页面 |
| 书架 | `/bookshelf` | M03 | 家具书架；管理列表 M20 为独立页面 |
| 成长 | `/growth` | M04 | 成长树与来源记录 |
| 花费 | `/spending` | M05 | 统计与流水入口 |

`/` 只执行重定向：未登录到 M06，已登录但未建立/加入家庭到 M07，其余到 M01。它没有独立视觉页面。未知 URL 显示 M51 的 404 状态。最终五个主导航保留页面滚动与筛选；P0暂不显示成长入口，P1开放后形成五栏；子页以返回栏为主，表单固定保存操作避开键盘和底部安全区。

### 1.2 标识与查询参数

- `:garmentId` 为家庭衣物 ID；`:bookId` 为拥有的一册或一套书的 OwnedBook ID；`:editionId` 是候选/公共书目的版本 ID，两者不能混用。
- `:setId` 指套装实体，关联一个套装主 OwnedBook；单册与套装拥有关系需显式保存。
- `:draftId` 为录入草稿；`:taskId` 为任务；`:purchaseId` 为购买记录；`:nodeId` 为成长节点。
- 路由模式中的 `:参数` 不是字面 URL；实现时替换成合法 ID。UUID/opaque ID 的格式由 API 统一，不能直接当权限凭据。
- `new`、`check`、`compare`、`recommendations`、`wishlist` 等静态段必须优先于动态 `:bookId` 匹配；`/tasks` 和 `/tasks/:taskId` 分别为列表与详情。
- 日期、筛选、tab、列表游标等使用白名单查询参数。本文列的是业务参数，分页可统一追加 `cursor`，不得改变路由身份。
- `mode=view|edit`、`step=…` 与 `tab=…` 是同一模板状态；截图展示代表态，功能差异见各页说明。
- `returnTo` 只接受站内白名单；不要把照片签名 URL、邮箱、邀请密钥或模型供应商密钥放入一般查询参数。
- 当前家庭与孩子是会话上下文。多孩子可在设置切换；跳转实体深链时先检查归属，必要时提示切换孩子。切换家庭（如后续支持）必须清空上个家庭缓存，禁止跨家庭渲染。

### 1.3 登录、角色与写入规则

采用家长邮箱验证码作为本版登录设计；输入邮箱、发送验证码、验证均在 M06，不另建密码找回页。此选型可替换，但替换时必须同步更新路由与验收。

| 角色 | 允许的主要行为 |
| --- | --- |
| 未登录 | 登录、有限邀请预览、公开帮助与法律说明、通用异常页 |
| 只读成员 | 查看被授权家庭的库存、阅读、成长、统计与可用试穿；不得触发收费生成或修改家庭数据 |
| 编辑成员 | 衣物图书录入、阅读观察、购买与退款、搭配编辑、已授权范围内的识别/3D任务 |
| 家庭管理员 | 编辑成员能力，加成员角色、AI授权、全家导出与恢复确认、敏感资产清理和家庭删除；恢复执行者为部署管理员 |

本人账号操作由本人验证完成；角色变更立即由服务端生效。每页所写“可编辑”均受角色约束，不能仅在前端隐藏按钮。删除物品、删除图片、删除购买、删除孩子、注销本人和解散家庭是不同动作，禁止混为一个删除接口。

### 1.4 本版明确纳入和未纳入的范围

已纳入：原始需求全部能力、家长协作、手机完整录入管理、想读清单、固定宝宝模型、独立衣物3D生成验收、草稿和任务、账号与数据管理。

未纳入：商城支付/下单、公开社区、儿童自行注册、医疗发育诊断、精准布料合身保证、无授权的图书全文库。没有这些页面不属于遗漏。系统相机/相册/权限弹窗由操作系统提供；应用内替代操作与失败状态必须实现。

"""

APPENDIX = """
## 4. 非独立页面的面板、弹窗与状态

以下交互已经属于对应页面，不额外创造 URL 或用其他页面图冒充独立设计。它们是开发验收范围；当前每页效果图只展示一个代表态。

| 交互 | 所属页面 | 必须提供的操作与状态 |
| --- | --- | --- |
| 城市搜索、活动时段、天气手填 | M18 / M43 | 城市候选、定位自愿、来源切换、取消恢复原值 |
| 相机/相册选择、重拍、裁切、图片预览 | M10 / M11 / M21 / M23 | 明确照片角色；上传进度与失败重试；退出保留草稿 |
| 衣物/图书筛选与批量状态 | M09 / M20 | 清空筛选、选中数量、逐项失败、确认归档 |
| 换单品和搭配槽位选择 | M02 / M15 | 搜索真实库存、不可穿提示、连体槽位互斥 |
| 库存提醒详情、暂缓天数 | M19 | 展示计算依据，跳转相关库存，处理后重算 |
| 衣物归档/送人/出售 | M12 / M48 | 状态变更与实付账本分离，不凭出售状态创造收入流水 |
| 图书借出/归还 | M20 / M24 | 借出日期、可选借阅备注、归还，不改变已有共读记录 |
| 套装册目选择、关联副本 | M25 | 新建副本与关联已有单册必须不同操作 |
| 退款新增/编辑/查看/删除 | M36 | 明确购买行、退款ID、实付上限、实际日期、原因；保存失败不关闭面板 |
| 测量历史、新增和更正 | M39 | 每次记录独立ID与日期，不能覆盖过去测量；修改体型提醒模型适配影响 |
| 模型导入、预览与版本启用 | M40 | 校验文件与骨架；检查前后视角；保留旧版本，失败不覆盖 |
| 邀请链接与成员角色 | M41 | 角色/有效期、复制、撤销；不自动给他人发送消息 |
| 资产详情与清理范围 | M46 | 原图→衍生图→模型关系、引用、备份清除规则 |
| 邮箱验证、退出会话、注销 | M49 | 重新验证；共享家庭归属提示；取消不产生变更 |
| 隐私政策、条款和帮助文章 | M50 | `article` 参数定位文章；未登录可读且不加载家庭数据 |
| 全局孩子选择、统一新增入口 | M38 / M01 | 选择孩子后清理页面缓存；新增衣物→M10，新增图书→M21 |
| 未保存离开、删除、恢复与覆盖确认 | 所有写入页面 | 取消/保留草稿/确认操作；不能只有一个不可撤回的按钮 |

全局状态必须覆盖：初次加载、增量加载、空数据、筛选无结果、离线、服务不可用、上传失败、相机拒权、登录过期、只读成员、并发冲突、资源已删除。局部失败优先留在原页面处理，只有无法继续访问时使用 M51。

代表图 M51 展示 404；403 改为“暂无访问权限”，不暴露他家资源；离线改为“网络暂时断开”，可重试并保留草稿。列表无数据不能渲染演示库存；禁止把图片里的示例文本当默认业务数据。

## 5. 关键功能闭环与验收路径

### 5.1 衣物入库与3D换装

`M08 → M10（页内识别，可选查看M13）→ M11 → M12`。可选3D增强：`M12 → M55（配置）→ M13（3D生成）→ M55（验收）→ M02`。

日常搭配：`M01/M18二维方案 → 换件/收藏M15 → M16 → 记穿着M17`，不依赖3D资产。

1. 上传正背照片和可选标签；少背面允许先入库，生成时明确补全限制。
2. 识别只产生候选；家长确认后创建衣物和购买关联。
3. 手动录入可跳过识别。衣物入库与3D任务独立，3D失败不影响库存。
4. M55 选择宝宝模型版本，生成独立衣物资产；任务返回后查看正背侧、图案与穿模情况。
5. 确认才启用新版本；重做保留当前可用资产。无模板/特殊剪裁明确提示近似或需要人工处理。
6. M02 只组合兼容的已启用衣物资产；模型版本不兼容时进入重新适配，不静默替换宝宝外形。

### 5.2 固定宝宝模型

`M38 → M39（资料/测量）→ M40（创建或导入）→ M13 → M40（预览验收）→ M02`

宝宝模型版本与衣物版本必须分别保存。最小新增数据实体：`AvatarVersion`（模型、骨架、体型、状态）、`GarmentModelVersion`（来源照片、模板参数、材质、生成任务、验收状态）、`GarmentAvatarFit`（服装版本与宝宝版本的适配关系）。激活指针单独保存，生成失败不得覆盖原版本。

宝宝只需穿着正常衣物的参考资料，不要求裸露照片。二维AI试穿结果可以作为预览资产，但不能挂上“可旋转3D已完成”的状态。

### 5.3 图书录入、查重和套装

`M03 → M21（页内识别）→ M23 → M24 / M25`。多候选时进入M22，有重复风险时进入M26；M13是可选任务详情，不是每次录入的必经页。

买前独立查询：`M03 → M26 → M27 / M54 → M53 或 M23`。

查重分同版、同作品不同版、套装包含、主题相近。资料不完整就展示未核实，不把无匹配当作确定不重复。候选选择返回后保留同一个草稿ID，用户明确确认“仍然添加”才能创建副本。无ISBN与服务不可用允许手工继续。

套装是独立关系，不只是“数量6”：已有单册关联、册目补全、解除关系、归档均需有定义。购买以主购买行计一次，拆册分摊只作分析。

### 5.4 阅读、观察与成长重算

`M24 → M30 → M31 → M04 / M33`；独立生活观察：`M04 → M32 → M31`。

阅读和观察拥有独立ID。编辑/删除阅读后，重新计算主题来源、共读次数和最近喜好；不删除独立观察。修改/删除观察也重算节点状态。异步重算时展示更新中与失败重试，不抢先把节点标为已更新。

不强制读完，不自动认定掌握能力，重复共读保留每次感受。M30支持借入、图书馆和其他非自有来源，只创建书目与阅读日志，不创造家庭库存或支出；M54进入该流程必须先明确来源。

### 5.5 购买、补价、退款与统计

`M05 → M34 → M35 → M36`；已有未知价：`M05 → M37`；退款：`M36 → 退款面板 → M34/M05`。

金额为人民币分，未知为null，0元是明确的0元，礼物另标。一次订单可以多个购买行，退款关联购买行且累计不超过实付。统计按支付与退款实际发生日期；当期净投入可以为负，不截断为0。

更正误录的退款保留审计信息。删除或归档库存不自动删除账务，用户明确删购买记录时才重算账本。图中示例金额不代表所有页面的同一笔完整账目。

### 5.6 邀请、权限与数据清理

`M41 → M42 → M06（必要时）→ M42确认 → M01`。

管理员邀请/授权；验证并确认后加入，不能访问邀请就自动成为成员。过期、撤销、已加入均有对应状态；成员被移除后，旧页面的写入也应被服务端拒绝。

导出：`M45 → M13 → M45限时下载`。删除资产：`M46 → 范围确认 → M13 → M46结果`。恢复备份须重新应用删除清单。图片清理不等同库存清理；外部AI处理已发生时，撤回授权不应假装瞬间撤回第三方全部副本，需显示实际处理结果与保留规则。

### 5.7 草稿和中断恢复

任何录入中断进入 M52。登录过期后，重新验证并恢复同一草稿；服务器识别结果到达不能静默覆盖家长已经修改的字段。识别、库存提交、购买提交和任务重试分别有幂等键。

草稿策略建议：确认过保存成功的服务器草稿保留至主动清理；仅本机未上传草稿受浏览器存储回收影响，必须告知并提示上传。临时孤立上传资源按部署策略清理，不能在还有草稿引用时删除。导出下载链接有效期与业务草稿有效期不同。

## 6. 视觉与实现约束

- 最终版顶层五入口，按发布阶段隐藏未开放入口；主按钮雾蓝，次按钮描边，危险操作使用单独确认。所有页统一图标集、标题字号、圆角、间距和返回行为。
- 建议正文16 CSS px、触控目标至少44 CSS px，刘海/底部安全区与软键盘需实机测试。图片像素尺寸不等于实际CSS布局尺寸。
- 奶油白与浅木色仅是视觉方向。金额、错误信息、权限和次要文字须满足可读性，不用过浅字体模拟图中的效果。
- 表单可分组折叠和滚动；固定按钮不能遮挡最后字段。正面/背面、喜好四项、退款日期等关键字段不得为了照抄图片而省略。
- 每页关联一张代表效果图；编辑态、空态、错误态、弹窗按文字规格实现。若某图遗漏字段或多画装饰，以本文功能和验收为准。
- 生成图包含占位书目、人物、时间和金额；个别头像、标识和字体存在差异。应用应统一同一宝宝资产、同一图标集和真实计算结果，不把跨图人物差异带入模型系统。
- 顶层页面可以轻量空间装饰；管理、财务、隐私页优先保证操作效率，不把全部业务做进大型3D场景。
- 这些是静态概念效果，不是设计组件源文件、可点击产品或已经实现的三维资产。仍需在实现阶段校验浏览器相机、性能、页面可访问性与真实数据。

## 7. 开发完成与版本维护规则

逐页验收须同时检查：路由能直达、刷新可恢复、权限正确、主要操作完成、错误/空态可用、返回路径明确、图片只作参考、不使用演示数据冒充真实结果。

新增独立页面必须先给清单新增ID、路由、功能、状态和效果图；同模板变体须加入已有条目，不能藏在开发代码里。路由重命名需更新入口、深链、测试与本文件。

本文件与图册由[生成脚本](../scripts/build_mobile_page_spec.py)根据[页面清单](mobile-pages.json)生成，不能只编辑生成后的表格而忘记源数据。重新生成与校验：

```bash
python3 scripts/build_mobile_page_spec.py
python3 scripts/build_mobile_page_spec.py --check
```

校验覆盖：页面编号与路由唯一、所有需求编号有页面、每个页面有独立图、PNG文件结构/CRC、归档图片SHA-256、文档本地链接、生成文件与清单一致。它不替代视觉逐像素验收或功能测试。
"""

ENTITIES = {
    "首页与通用": "家庭/孩子上下文、任务或页面关联实体",
    "衣柜与试穿": "Garment、Outfit、WearLog、AvatarVersion、GarmentModelVersion",
    "书架与阅读": "BookEdition（书目）、OwnedBook（藏书）、ReadingLog、套装关系",
    "成长记录": "SkillNode、GrowthEvidence、ReadingLog、Observation",
    "花费记账": "Purchase、PurchaseLine、Refund；金额统一人民币分",
    "家庭与设置": "Household、Membership、Child、Asset、用户授权与设置",
}


def permission(page):
    ident = page["id"]
    if ident in {"M06", "M42", "M50", "M51"}:
        return "可在未登录时访问公开部分；不得预加载家庭私有数据。"
    if ident == "M07":
        return "已验证家长；仅新建自己的家庭或使用有效邀请加入。"
    if ident in {"M41", "M44", "M45", "M46"}:
        return "家庭管理员管理；其他成员仅看允许的说明/自己的数据，不开放全家导出或敏感清理。"
    if ident == "M39":
        return "编辑成员可更正资料；管理员才能新增、归档或永久删除孩子，删除需重新验证。"
    if ident == "M43":
        return "本人显示偏好由本人修改；孩子阅读/穿衣偏好需要编辑权限；外部通知和云端授权另按权限处理。"
    if ident == "M49":
        return "本人操作并按风险重新验证；家庭权属操作另需管理员权限。"
    return "当前家庭授权成员可查看；写入、生成和批量操作至少需要编辑角色，敏感授权遵循全局管理员规则。"


def overview(pages):
    out = ["## 2. 页面与路由总表\n", "每个图链接直接指向归档PNG；同一行内的多个URL是明确复用的同一页面模板。\n"]
    groups = list(dict.fromkeys(p["group"] for p in pages))
    for group in groups:
        out += [f"### {group}\n", "| ID | 页面 | URL 路由 | 效果图 |", "| --- | --- | --- | --- |"]
        for p in pages:
            if p["group"] != group:
                continue
            routes = "<br>".join(f"`{r}`" for r in p["routes"])
            out.append(f'| [{p["id"]}](#{p["id"].lower()}) | {p["name"]} | {routes} | [查看效果图](../{p["image"]}) |')
        out.append("")
    return "\n".join(out)


def details(pages):
    out = ["## 3. 逐页功能与交互规格\n"]
    for p in pages:
        out += [f'<a id="{p["id"].lower()}"></a>', f'### {p["id"]} · {p["name"]}\n']
        out.append("**URL：** " + "、".join(f'`{r}`' for r in p["routes"]) + "\n")
        if p.get("query"):
            out.append(f'**查询参数/模式：** {p["query"]}。\n')
        out.append(f'**效果图：** [{p["id"]} {p["name"]}](../{p["image"]})（本页代表态）。\n')
        out.append(f'**首次交付：** {p["releasePhase"]}；同页增强功能按阶段开放。**共用组件：** {", ".join(p["sharedComponents"])}。\n')
        out.append("**功能：**\n")
        out.extend(f"- {feature}。" for feature in p["features"])
        out += ["", f'**入口与主要操作去向：** {p["actions"]}\n', f'**状态与验收重点：** {p["states"]}\n', f'**权限：** {permission(p)}\n', f'**关联数据：** {ENTITIES[p["group"]]}。\n', '**需求覆盖：** ' + '、'.join(p['requirements']) + '。\n']
    return "\n".join(out)


def coverage(pages):
    requirements = [*(f"W{i:02}" for i in range(1, 9)), *(f"B{i:02}" for i in range(1, 7)), "F01", "S01", "S02"]
    out = ["\n## 8. 原始需求覆盖矩阵\n", "以下编号来自产品需求；本表自动从逐页映射生成，避免只画主页面而漏掉操作链路。\n", "| 需求 | 覆盖页面 |", "| --- | --- |"]
    for requirement in requirements:
        ids = [f'[{p["id"]}](#{p["id"].lower()})' for p in pages if requirement in p["requirements"]]
        out.append(f'| {requirement} | {"、".join(ids)} |')
    return "\n".join(out) + "\n"


def build_spec(pages):
    routes = sum(len(p['routes']) for p in pages)
    counts = Counter(p['group'] for p in pages)
    summary = f'**交付范围：{len(pages)} 个页面模板、{routes} 个明确 URL 模式、{len(pages)} 张逐页效果图（原有5张 + 新增{len(pages)-5}张）。** 查询参数状态与弹层不重复计数。\n\n'
    summary += "模块数量：" + "；".join(f"{k} {v}页" for k, v in counts.items()) + "。\n\n"
    return INTRO + summary + overview(pages) + "\n" + details(pages) + APPENDIX + coverage(pages)


def build_gallery(pages):
    e = html.escape
    groups = list(dict.fromkeys(p['group'] for p in pages))
    cards = []
    for p in pages:
        routes = " ".join(p['routes'])
        keywords = e(f"{p['id']} {p['name']} {p['group']} {routes}", quote=True)
        features = "".join(f"<li>{e(x)}</li>" for x in p['features'])
        route_html = "".join(f"<code>{e(x)}</code>" for x in p['routes'])
        image = "../" + p['image']
        cards.append(f'''<article class="card" id="{p['id'].lower()}" data-search="{keywords}" data-group="{e(p['group'])}">
<a class="image" href="{e(image)}" target="_blank" rel="noopener"><img src="{e(image)}" loading="lazy" alt="{e(p['id']+' '+p['name']+' 效果图')}"></a>
<div class="body"><div class="tag">{e(p['id'])} · {e(p['group'])}</div><h2>{e(p['name'])}</h2><div class="routes">{route_html}</div><ul>{features}</ul><details><summary>查看操作与异常状态</summary><p>{e(p['actions'])}</p><p>{e(p['states'])}</p></details><a href="05-mobile-pages.md#{p['id'].lower()}">开发规格 ↗</a></div></article>''')
    options = ''.join(f'<option>{e(g)}</option>' for g in groups)
    return '''<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>小鲸成长屋 · 手机版页面与效果图</title>
<style>
:root{color-scheme:light;--bg:#fff9f2;--ink:#293640;--blue:#477c94;--border:#e9ddd0}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.65 system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}header{max-width:1450px;margin:auto;padding:32px 24px 18px}h1{margin:0;font-size:clamp(24px,4vw,36px)}header p{max-width:1000px;color:#53636b}a{color:#326b84;text-underline-offset:3px}.toolbar{position:sticky;top:0;z-index:10;background:#fff9f2f5;border-block:1px solid var(--border);padding:12px 24px;display:flex;flex-wrap:wrap;gap:12px;align-items:center;backdrop-filter:blur(10px)}input,select{font:inherit;padding:10px 14px;min-height:46px;border:1px solid #cabbab;border-radius:12px;background:white;color:var(--ink)}input{flex:1;min-width:210px}select{max-width:100%}#count{min-width:100px;color:#53636b}.grid{max-width:1500px;margin:24px auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:24px;padding:0 24px}.card{border:1px solid var(--border);border-radius:20px;overflow:hidden;background:white;box-shadow:0 5px 18px #6b4d2810;align-self:start}.image{display:block;background:#f2e7d9;overflow:hidden}.image img{display:block;width:100%;height:auto;min-height:200px}.body{padding:18px}h2{font-size:21px;line-height:1.35;margin:8px 0 12px}.tag{color:var(--blue);font-weight:600;font-size:13px}code{display:block;font-size:12px;overflow-wrap:anywhere;background:#f5f7f8;padding:5px 8px;border-radius:6px;margin:4px 0}.body ul{padding-left:20px;font-size:14px}.body details{font-size:14px;margin:14px 0}summary{cursor:pointer;min-height:40px;padding:8px 0}.body>a{font-size:14px}[hidden]{display:none!important}footer{padding:32px 24px;text-align:center;color:#53636b}.empty{padding:40px;text-align:center}a:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid #477c94;outline-offset:3px}@media(max-width:620px){.grid{grid-template-columns:1fr;padding:0 16px}.toolbar{padding:10px 16px}header{padding:24px 16px 12px}}@media print{.toolbar{position:static}.card{break-inside:avoid}.grid{grid-template-columns:repeat(3,1fr)}}
</style></head><body>
<header><h1>🐋 小鲸成长屋 · 手机版完整页面图册</h1><p>55 个页面模板 · 以手机为主平台 · 原有5张 + 新增50张。点击图片打开归档原图；搜索页面名、ID或URL。这里是本地设计文档，不是已实现的产品，各页概念图只展示代表状态。</p><p><a href="05-mobile-pages.md">完整开发规格</a> · <a href="mobile-pages.json">机器可读清单</a> · <a href="../README.md">项目导航</a></p></header>
<div class="toolbar"><input id="search" type="search" aria-label="搜索页面" placeholder="搜索：衣服添加 / M55 / /books/new"><select id="group" aria-label="选择模块"><option value="">全部模块</option>''' + options + '''</select><span id="count" aria-live="polite"></span></div>
<main class="grid">''' + "\n".join(cards) + '''</main><p id="empty" class="empty" hidden>没有匹配页面，试试其他关键词。</p>
<footer>概念效果与演示数据 · 文字规格优先于图片中的占位内容 · 不向外部加载字体、脚本或跟踪资源</footer>
<script>
const search=document.querySelector('#search'),group=document.querySelector('#group'),cards=[...document.querySelectorAll('.card')];
function filter(){const q=search.value.trim().toLocaleLowerCase(),g=group.value;let n=0;for(const c of cards){const ok=(!q||c.dataset.search.toLocaleLowerCase().includes(q))&&(!g||c.dataset.group===g);c.hidden=!ok;if(ok)n++;}document.querySelector('#count').textContent=n+' / '+cards.length+' 页';document.querySelector('#empty').hidden=n!==0;}
search.addEventListener('input',filter);group.addEventListener('change',filter);filter();
</script></body></html>
'''


def validate(pages, require_images):
    errors = []
    if len(pages) != 55:
        errors.append(f'Expected 55 page templates, got {len(pages)}')
    seen_ids, seen_routes, seen_images = set(), set(), set()
    required_fields = {'id','name','group','routes','image','features','actions','states','requirements','releasePhase','sharedComponents'}
    for p in pages:
        if missing := required_fields - p.keys():
            errors.append(f'{p.get("id")}: missing fields {missing}')
            continue
        if p['releasePhase'] not in {'P0','P1','P2'} or not p['sharedComponents']:
            errors.append(f'{p["id"]}: invalid release phase or missing shared components')
        if p['id'] in seen_ids:
            errors.append(f'Duplicate page ID {p["id"]}')
        seen_ids.add(p['id'])
        if p['image'] in seen_images:
            errors.append(f'Reused image across independent page templates: {p["image"]}')
        seen_images.add(p['image'])
        for route in p['routes']:
            if route in seen_routes:
                errors.append(f'Duplicate route: {route}')
            if not route.startswith('/') or '?' in route:
                errors.append(f'Invalid route pattern: {route}')
            seen_routes.add(route)
        if require_images and not (ROOT/p['image']).is_file():
            errors.append(f'{p["id"]}: missing image {p["image"]}')
    if seen_ids != {f'M{i:02}' for i in range(1,56)}:
        errors.append('Page IDs must be continuous M01–M55')
    for p in pages:
        for ref in re.findall(r'\bM\d{2}\b', p['actions']+' '+p['states']):
            if ref not in seen_ids:
                errors.append(f'{p["id"]}: unknown page reference {ref}')
    expected = {*(f'W{i:02}' for i in range(1,9)), *(f'B{i:02}' for i in range(1,7)), 'F01','S01','S02'}
    covered = {r for p in pages for r in p['requirements']}
    if covered != expected:
        errors.append(f'Requirement coverage mismatch: missing={expected-covered}, unexpected={covered-expected}')
    return errors


def validate_png(path):
    import struct
    import zlib
    data = path.read_bytes()
    if not data.startswith(b'\x89PNG\r\n\x1a\n'):
        return [f'Not PNG: {path.relative_to(ROOT)}']
    pos, end, width, height = 8, False, 0, 0
    errors = []
    while pos + 12 <= len(data):
        length = struct.unpack('>I',data[pos:pos+4])[0]
        kind = data[pos+4:pos+8]
        payload = data[pos+8:pos+8+length]
        chunk_end = pos + 12 + length
        if chunk_end > len(data):
            errors.append(f'Truncated PNG chunk: {path.name}')
            break
        expected = struct.unpack('>I',data[pos+8+length:chunk_end])[0]
        if zlib.crc32(kind+payload) & 0xffffffff != expected:
            errors.append(f'PNG CRC mismatch: {path.name}')
        if kind == b'IHDR':
            width, height = struct.unpack('>II', payload[:8])
        pos = chunk_end
        if kind == b'IEND':
            end = True
            break
    if not end or width <= 0 or height <= width:
        errors.append(f'Missing IEND or not a portrait PNG: {path.name} ({width}x{height})')
    return errors


def validate_links(path):
    text = path.read_text()
    errors = []
    if path.suffix == '.md':
        targets = re.findall(r'\]\(([^)]+)\)', text)
    else:
        targets = re.findall(r'(?:href|src)="([^"]+)"', text)
    for target in targets:
        target = target.strip('<>')
        if target.startswith(('#','http:','https:','mailto:')):
            continue
        dest = path.parent / target.split('#')[0]
        if not (dest.is_file() or (target.endswith('/') and dest.is_dir())):
            errors.append(f'{path.name}: broken link {target}')
    return errors


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    pages = sorted(json.loads(MANIFEST.read_text())['pages'], key=lambda p:p['id'])
    errors = validate(pages, require_images=args.check)
    outputs = {SPEC:build_spec(pages), GALLERY:build_gallery(pages)}
    if args.check:
        for path, expected in outputs.items():
            if not path.exists() or path.read_text() != expected:
                errors.append(f'Generated document out of date: {path.relative_to(ROOT)}')
            if path.exists():
                errors.extend(validate_links(path))
        for path in [ROOT/'README.md', ROOT/'assets/design/README.md', *sorted((ROOT/'docs').glob('*.md'))]:
            errors.extend(validate_links(path))
        for p in pages:
            path = ROOT/p['image']
            if path.is_file():
                errors.extend(validate_png(path))
        records = []
        for batch in ('a','b','c'):
            record_path = ROOT/f'assets/design/mobile/render-batch-{batch}.json'
            if not record_path.is_file():
                errors.append(f'Missing generation provenance: {record_path.name}')
                continue
            raw = json.loads(record_path.read_text())
            # The batch writers may use either an array or an envelope with records.
            records.extend(raw if isinstance(raw,list) else raw.get('records',raw.get('images',[])))
        expected_new_ids = {f'M{i:02}' for i in range(6,56)}
        record_ids = [r['id'] for r in records]
        if set(record_ids) != expected_new_ids or len(record_ids) != 50:
            errors.append(f'Generation provenance expected 50 unique new IDs, got {len(record_ids)}')
        pages_by_id = {p['id']:p for p in pages}
        for record in records:
            path = ROOT/record.get('path',record.get('target',''))
            if not path.is_file():
                errors.append(f'Missing provenance destination: {record["id"]}')
                continue
            if str(path.relative_to(ROOT)) != pages_by_id.get(record['id'],{}).get('image'):
                errors.append(f'Provenance path mismatch: {record["id"]}')
            if hashlib.sha256(path.read_bytes()).hexdigest() != record.get('sha256',record.get('hash')):
                errors.append(f'Provenance hash mismatch: {record["id"]}')
    if errors:
        for error in errors:
            print('ERROR:', error)
        raise SystemExit(1)
    if not args.check:
        for path, content in outputs.items():
            path.write_text(content)
        print('Generated docs/05-mobile-pages.md and docs/mobile-page-gallery.html')
    else:
        print(f'PASS: {len(pages)} page templates, {sum(len(p["routes"]) for p in pages)} route patterns, 55 unique portrait PNGs, 50 provenance hashes, 17 requirements, local links and generated content.')

if __name__ == '__main__':
    main()
