package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject

@Composable private fun LibForm.select(key: String, label: String, values: List<String>, neutral: String? = "未知") {
    ItemSelect(label, this[key], values, neutral) { this[key] = it }
}

@Composable internal fun LibraryNav.BookEditorFields(form: LibForm, set: Boolean, changeSet: (Boolean) -> Unit, excluded: Boolean, exclude: (Boolean) -> Unit) {
    WebTitle(if (id.isBlank()) "新增图书" else "编辑图书信息")
    val x = form.base
    val pay = if (id.isBlank()) null else itemPayment(x)
    val parent = if (pay != null && pay.order == null) parentSets(x).firstOrNull() else null
    Box(Modifier.fillMaxWidth().background(Color(0xFFF8E7D6), RoundedCornerShape(16.dp))) {
        Picture("/assets/backgrounds/bg-book-editor-original-ledge.webp", Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(16.dp))
        Row(Modifier.fillMaxWidth().padding(9.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
            if (x.lib("photo").isBlank()) Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Icon(Icons.Rounded.MenuBook, null); Text("暂无封面", style = HouseStyle.type(12))
            } else ItemPhoto(x.lib("photo"), "封面", Modifier.size(78.dp, 96.dp))
            Text(form["name"].ifBlank { "新图书" }, Modifier.weight(1f), style = HouseStyle.type(20, true), color = detailSea)
            Picture("/assets/backgrounds/bg-book-editor-original-reader.webp", Modifier.size(85.dp, 100.dp))
        }
    }
    ItemFold("基本信息", Icons.Rounded.MenuBook, initial = true) {
        form.field("name", "书名 *"); form.field("author", "作者")
        form.select("language", "语言", listOf("中文", "英文", "双语", "其他"))
        form.select("medium", "形式", listOf("精装绘本", "平装", "纸板书", "翻翻书", "其他"))
        LibRow {
            Text("类型", style = HouseStyle.type(14, true))
            for (choice in listOf(false, true)) HouseChip(if (choice) "套装" else "单册", set == choice, enabled = id.isBlank() || set == choice) { changeSet(choice) }
        }
        if (set) {
            form.field("setCount", "套装总册数", 3)
            if (id.isNotBlank()) TextButton({ open("detail", id) }) { Text("查看或管理册目") }
        }
    }
    ItemFold("版本与译者", Icons.Rounded.LibraryBooks, if (form["publisher"].isBlank() || form["isbn"].isBlank()) "待完善" else "") {
        form.field("translator", "译者"); form.field("publisher", "出版社")
        form.field("edition", "版次", 120); form.field("isbn", "ISBN（选填）", 36)
        if (x.lib("source").isNotBlank()) Text("来源 · ${x.lib("source")}")
    }
    ItemFold("主题与适龄参考", Icons.Rounded.Spa) {
        form.select("tag", "成长主题", treeTopics)
        form.field("minMonths", "适龄起点（月）", 3); form.field("maxMonths", "适龄上限（月）", 3)
        form.field("summary", "简介", 3000, 2); form.field("toc", "目录（每行一项）", 6000, 3)
        form.field("notes", "内容备注", 3000, 2)
    }
    val stock = form["inventoryStatus"]
    ItemFold("存放与阅读状态", Icons.Rounded.Bookmarks, "${form["position"].ifBlank { stock }} / ${form["readingStatus"].ifBlank { "未标记" }}") {
        form.field("position", "书架位置")
        if (x.libStock == "借出") Text("库存 · 借出，请从详情页登记归还")
        else form.select("inventoryStatus", "库存状态", listOf("在家", "暂收起"), null)
        form.select("readingStatus", "阅读状态", listOf("未读", "常读"), "未标记")
        LibRow { Switch(excluded, exclude); Text("暂停轮读推荐") }
        val history = x.copyReads(detailReadings())
        Text(when { set -> "共读分别记在实际单册"; history.isEmpty() -> "暂无共读记录"; else -> "已记录 ${history.size} 次，最近 ${history.first().lib("date")}" })
        if (id.isNotBlank()) {
            if (set) x.libArray("members").forEach { member ->
                val copy = member.lib("bookId").takeIf(String::isNotBlank)?.let { item(kind, it) }
                if (copy != null && !copy.libArchived && !copy.libSet) TextButton({ open("reading", "new:${copy.libId}") }) { Text("补录共读 · ${copy.libName}") }
            } else TextButton({ open("reading", "new:$id") }) { Text("补录以前读过") }
        }
    }
    if (pay != null) ItemFold("购买信息", Icons.Rounded.AccountBalanceWallet, if (parent != null) "套装单册" else pay.text) {
        if (parent != null) TextButton({ open("detail", parent.libId) }) { Text("到套装主记录补充") }
        else TextButton({ ui.openItemCost(kind, x) }) { Text(if (pay.order == null) "登记一笔购买" else "查看或编辑原账目") }
    }
    Text("ⓘ 未知字段可稍后补充。", style = HouseStyle.type(13), color = detailSea)
}

private val measureKeys = listOf("lengthCm", "chestCm", "sleeveCm")
private val garmentKeys = clothesFields.keys + clothesChoices.keys + "price"

@Composable internal fun LibraryNav.GarmentEditor(old: JSONObject?) {
    WebTitle("确认这件衣服")
    val draftId = "m11-edit-$id"
    val stored = item("drafts", draftId)?.takeIf { it.lib("kind") == "garmentedit" && it.lib("garmentId") == id &&
        it.lib("childId").ifBlank { child } == child && !it.libArchived }
    val base = old ?: JSONObject().put("assignedChildId", child)
    val rev = base.optInt("_rev", if (base.optBoolean("demo")) 0 else 1)
    val data = rememberSaveable { mutableStateOf(JSONObject().apply {
        val fields = stored?.optJSONObject("fields")
        if (fields != null) for (k in garmentKeys) if (fields.has(k)) put(k, fields.lib(k))
    }.toString()) }
    val form = LibForm(base, data)
    var reviewed by rememberSaveable { mutableIntStateOf(stored?.optInt("baseRev", rev) ?: rev) }
    var draftSnapshot by rememberSaveable { mutableStateOf(stored?.toString()) }
    var price by rememberSaveable { mutableStateOf(form["price"].toLongOrNull().priceInput()) }
    val pay = if (old != null) itemPayment(old) else null
    val purchased = pay?.order != null
    var config by remember { mutableStateOf<JSONObject?>(null) }
    val phone = ui.store.addresses().isEmpty()
    val photos = if (phone) runCatching { ui.store.cacheFile(base.lib("photo")).isFile }.getOrDefault(false)
        else listOf("photo", "back").all { base.lib(it).startsWith("/api/media/") }
    if (photos && old != null) LaunchedEffect(id, phone) {
        config = withContext(Dispatchers.IO) { runCatching {
            if (phone) PhoneAiSettings(ui.context).status() else JSONObject(ui.store.request("/api/garment-ai/status"))
        }.getOrNull() }
    }
    val canBuild = photos && !config?.lib("revision").isNullOrBlank()
    val plan = GarmentBuild(config, phone, inventory = true)
    var build by remember(config?.lib("revision"), base.lib("photo"), base.lib("back")) { mutableStateOf(false) }
    val stale = reviewed != rev || draftSnapshot != stored?.toString()
    fun commit(draft: Boolean) {
        if (!writable || stale) return ui.message("记录已有更新，请核对后再保存")
        val row = form.result()
        if (!draft && row.lib("name").isBlank()) return ui.message("请先填写名称")
        for (k in measureKeys) {
            val value = row.lib(k)
            if (value.isBlank()) row.remove(k) else {
                val cm = value.toDoubleOrNull()
                if (cm == null || cm !in 1.0..200.0) return ui.message("实测尺寸请填写 1 至 200 厘米")
                row.put(k, cm)
            }
        }
        if (purchased) row.put("price", base.opt("price")) else {
            if (price.isBlank()) row.remove("price") else row.put("price", parseYuan(price) ?: return ui.message("价格备注请填写有效金额，最多两位小数"))
        }
        if (draft) {
            val existing = item("drafts", draftId)
            if (old == null || id.length > 90 || existing != null && stored == null) return ui.message("这件衣物暂不能存编辑草稿，本页输入会保留")
            val patch = JSONObject()
            for (k in garmentKeys) if (row.lib(k) != base.lib(k)) patch.put(k, row.opt(k) ?: JSONObject.NULL)
            val next = (stored?.libCopy() ?: JSONObject().put("childId", child)).put("id", draftId).put("kind", "garmentedit").put("garmentId", id)
                .put("name", row.lib("name").ifBlank { old.libName }).put("fields", patch).put("baseRev", rev)
                .put("configure", build && canBuild).put("updated", LibraryRules.today())
            val before = ui.rows("drafts")
            save("drafts", next, false)
            if (ui.rows("drafts") !== before) {
                draftSnapshot = item("drafts", draftId)?.toString()
                ui.message("草稿已保存，可从草稿箱继续。衣柜和账目都没有改动。")
            }
            return
        }
        if (base.lib("fit") != row.lib("fit")) row.put("fitCheckedAt", LibraryRules.today().takeUnless { row.lib("fit") in listOf("", "待复查") })
        if (build) {
            if (!canBuild) return ui.message("请核对照片和 3D 设置，或取消生成贴图后保存")
            if (ui.store.rows(captureQueue).any { it.libId == id }) return ui.message("请先在任务中心处理待提交内容")
            row.put("androidCaptureId", newCaptureId()).put("updated", LibraryRules.today())
        }
        val before = ui.rows(kind)
        save(kind, row, false)
        if (ui.rows(kind) === before) return
        if (stored != null) ui.remove("drafts", draftId)
        if (build) {
            val expected = base.optInt("_rev", 0) + ui.store.pendingCount(kind, id).coerceAtLeast(1)
            val task = JSONObject().put("id", id).put("mode", "build").put("intent", newCaptureId()).put("inventory", true)
                .put("stamp", row.lib("androidCaptureId")).put("expectedRev", expected).put("revision", config?.lib("revision"))
                .put("regenerate", true).put("name", row.libName)
            runCatching {
                if (phone) ui.store.enqueuePhoneCapture(row, true, plan.mode, task.lib("revision"))
                else { ui.store.save(captureQueue, task); ui.store.schedule() }
                ui.refresh()
            }.onFailure {
                ui.message("衣物已保存，贴图提交失败。${captureFailure(it)}"); pop(); return
            }
        }
        pop()
        if (build) ui.go("tasks/jobs")
    }
    if (old != null) WebAction("存草稿") { commit(true) }
    ItemPaper {
        Row(Modifier.fillMaxWidth().padding(4.dp), horizontalArrangement = Arrangement.spacedBy(1.dp)) {
            for ((slot, name) in listOf("photo" to "正面", "back" to "背面")) {
                val filled = base.lib(slot).isNotBlank()
                Box(Modifier.weight(1f).aspectRatio(1.27f).background(Brush.verticalGradient(listOf(Color(0xFFECE0D0), Color(0xFFF7EFE3)))), contentAlignment = Alignment.Center) {
                    if (filled) {
                        val rail = if (slot == "photo") "front" else "rear"
                        Picture("/assets/decorations/m11-photo-rail-$rail-original.webp", Modifier.align(Alignment.TopCenter).fillMaxWidth(.78f).height(21.dp))
                        ItemPhoto(base.lib(slot), name, Modifier.fillMaxSize().padding(top = 21.dp))
                    } else Icon(Icons.Rounded.PhotoCamera, null, tint = detailSea)
                    Text(if (old == null) name else "补拍$name", Modifier.align(Alignment.BottomEnd)
                        .clickable(enabled = old != null) { openCapture(ui, kind, id, true, slot = slot) }
                        .padding(5.dp).background(detailPaper, RoundedCornerShape(12.dp)).padding(horizontal = 6.dp, vertical = 3.dp),
                        style = HouseStyle.type(12), color = detailSea)
                }
            }
        }
        Row(Modifier.fillMaxWidth().heightIn(min = HouseStyle.field), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
            Picture("/assets/decorations/m11-name-whale-original.webp", Modifier.size(58.dp, 29.dp))
            BasicTextField(form["name"], { if (it.length <= 120 || it.length < form["name"].length) form["name"] = it },
                Modifier.fillMaxWidth(.59f).semantics { contentDescription = "衣物名称" }.padding(vertical = 9.dp), singleLine = true,
                textStyle = HouseStyle.type(20, true).copy(textAlign = TextAlign.Center, color = detailSea),
                decorationBox = { input -> Box(contentAlignment = Alignment.Center) {
                    if (form["name"].isBlank()) Text("衣物名称 *", style = HouseStyle.type(16), color = detailSea)
                    input()
                } })
            Picture("/assets/decorations/m11-name-rays-original.webp", Modifier.size(19.dp, 23.dp))
        }
    }
    if (stale) {
        Text("衣物或草稿有更新。请核对最新记录，本页输入仍保留。", color = HouseStyle.danger)
        HouseButton("已核对最新记录，保留本页输入") { reviewed = rev; draftSnapshot = stored?.toString() }
    } else if (stored != null) Text("已载入暂存的草稿，尚未改动衣柜记录。", style = HouseStyle.type(13))
    ItemFold("基本信息", Icons.Rounded.Info, initial = true) {
        form.select("category", "类别", LibraryRules.categories, "待分类")
        form.field("color", "颜色"); form.field("size", "尺码")
        form.select("season", "季节", LibraryRules.seasons)
        form.field("material", "材质")
        var show by rememberSaveable { mutableStateOf(false) }
        Row(Modifier.fillMaxWidth().clickable { show = !show }.heightIn(min = HouseStyle.action), verticalAlignment = Alignment.CenterVertically) {
            Text("合身与洗护摘要", Modifier.weight(1f), style = HouseStyle.type(14, true))
            ItemTag(form["fit"].ifBlank { "待确认" } + " · " + form["care"].ifBlank { "待确认" })
            Picture("/assets/decorations/m11-laundry-original.webp", Modifier.size(42.dp))
            Icon(if (show) Icons.Rounded.ExpandMore else Icons.Rounded.ChevronRight, null)
        }
        if (show) {
            form.select("fit", "合身", LibraryRules.fits, "合身待确认")
            form.select("care", "洗护状态", LibraryRules.care, "洗护待确认")
            form.select("weight", "厚薄", listOf("薄", "适中", "厚"))
        }
    }
    ItemFold("实测尺寸", Icons.Rounded.Straighten, if (measureKeys.any { form[it].isNotBlank() }) "已填写" else "选填") {
        form.field("lengthCm", "衣长（厘米）"); form.field("chestCm", "胸宽（厘米）"); form.field("sleeveCm", "袖长（厘米）")
    }
    ItemFold("购买信息", Icons.Rounded.ShoppingCart, if (purchased) pay?.text.orEmpty() else "价格未知") {
        if (!purchased) {
            LibField("价格备注（元）", price, 14) { price = it }
            Text("仅作备注，不计入账本。", style = HouseStyle.type(13))
        }
        if (old != null) TextButton({ ui.openItemCost(kind, old) }) { Text(if (purchased) "查看或编辑原账目" else "登记一笔购买") }
    }
    ItemFold("照片与图案", Icons.Rounded.PhotoLibrary) {
        form.field("pattern", "图案"); form.field("notes", "备注", 3000, 2)
        if (base.lib("label").isNotBlank()) {
            ItemPhoto(base.lib("label"), "标签", Modifier.fillMaxWidth().height(105.dp))
            form.field("size", "对照标签核对尺码")
        }
        if (old != null) LibRow {
            TextButton({ openCapture(ui, kind, id, true, slot = if (base.lib("photo").isNotBlank() && base.lib("back").isBlank()) "back" else "photo") }) { Text("补拍正背面或标签") }
            TextButton({ openCapture(ui, kind, id, true, slot = "label") }) { Text("补拍标签") }
        }
    }
    if (old != null) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Rounded.ViewInAr, null, tint = detailSea)
            Text(if (canBuild) " 保存后${plan.label}" else " 保存后生成 3D 贴图", Modifier.weight(1f), style = HouseStyle.type(16, true))
            Checkbox(build, { build = it }, enabled = canBuild || build)
        }
        Text(if (canBuild) plan.disclosure else if (phone) "请核对正面照片和本机 AI 设置。" else "需要正背面原图和小屋连接。", style = HouseStyle.type(13), color = HouseStyle.muted)
    }
    HouseButton("✓  确认保存", Modifier.fillMaxWidth(), primary = true) { commit(false) }
    if (old != null) Text("生成后可在后台任务预览并确认启用。", style = HouseStyle.type(13), color = HouseStyle.muted)
}
