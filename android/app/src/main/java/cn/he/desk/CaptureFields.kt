package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import java.io.File
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

@Composable
internal fun CaptureISBN(row: JSONObject, change: (String, String) -> Unit) {
    val locked = listOf("chosenFrom", "editionId", "wishlistId").any { row.captureText(it).isNotBlank() }
    val value = row.captureText("isbn")
    val invalid = value.isNotBlank() && captureIsbn(value).isEmpty()
    CaptureInput("ISBN", value, "10 位或 13 位，可留空", locked = locked, error = invalid) { change("isbn", it) }
    if (invalid) CaptureNote("请核对 ISBN，或留空后继续。", color = MaterialTheme.colorScheme.error)
    if (locked) CaptureNote("已关联书目，请核对原书版本。")
}

// Remove only the fields supplied by the previous edition that the user has not edited.
private fun replaceEdition(row: JSONObject, item: JSONObject?, source: String = ""): JSONObject {
    val next = JSONObject(row.toString())
    val previous = next.remove("editionSelection") as? JSONObject
    val keys = bookFields.keys - setOf("position", "notes")
    val supplied = previous?.optJSONObject("fields")
    for (key in keys) if (supplied?.has(key) == true && supplied.opt(key) == next.opt(key)) next.remove(key)
    if (previous?.lib("cover")?.isNotEmpty() == true && previous.lib("cover") == next.lib("photo")) next.remove("photo")
    if (next.remove("chosenFrom") != null && previous == null) next.put("editionNeedsReview", true)
    if (row.lib("isbnSource") == "candidate" && row.lib("editionId").isBlank() && row.lib("wishlistId").isBlank()) {
        next.remove("isbn"); next.remove("isbnSource")
    }
    if (item == null) return next
    val entered = captureIsbn(next.lib("isbn"))
    val incoming = captureIsbn(item.lib("isbn"))
    require(entered.isBlank() || incoming == entered) { "候选版本与已核验 ISBN 不同，请保留原号码并手动填写。" }
    val added = JSONObject()
    for (key in keys) {
        if (item.lib(key).isNotBlank() && (next.lib(key).isBlank() || key == "name" && next.libName == "新图书")) {
            added.put(key, item.get(key))
            next.put(key, item.get(key))
        }
    }
    if (incoming.isNotEmpty()) next.put("isbn", incoming).put("isbnSource", if (entered.isBlank()) "candidate" else "entered")
    if (source.isNotEmpty() && item.libId.isNotBlank()) {
        val info = JSONObject().put("id", item.libId).put("source", source).put("fields", added).put("isbn", incoming)
        if (next.lib("photo").isBlank() && item.lib("photo").let { it.startsWith("/api/media/") || it.startsWith("/assets/samples/books/") }) {
            next.put("photo", item.lib("photo")); info.put("cover", item.lib("photo"))
        }
        next.put("chosenFrom", item.libId).put("editionSelection", info)
    }
    return next
}

@Composable
internal fun CaptureBookSearch(ui: Desk, row: JSONObject, change: (String, String) -> Unit, next: (JSONObject) -> Unit) {
    val isbn = captureIsbn(row.captureText("isbn"))
    val scope = rememberCoroutineScope()
    val current by rememberUpdatedState(isbn)
    var busy by remember { mutableStateOf(false) }
    var query by rememberSaveable { mutableStateOf(row.captureText("name")) }
    var external by remember(isbn) { mutableStateOf<JSONObject?>(null) }
    var chosen by rememberSaveable(isbn, query) { mutableStateOf("") }
    val library = ui.rows("books").filterNot { it.optBoolean("deleted") }
    val shelf = library.filterNot { it.libArchived }
    val title = LibraryRules.norm(query.trim())
    val context = LocalContext.current.applicationContext
    val cover = row.lib("photo")
    var coverHint by remember(cover) { mutableStateOf("") }
    var similarId by remember(cover) { mutableStateOf("") }
    val compare = cover.isNotBlank() && row.lib("isbn").isBlank() && title.isEmpty() && shelf.isNotEmpty()
    LaunchedEffect(cover, compare) {
        if (!compare || coverHint.isNotBlank()) return@LaunchedEffect
        val result = withContext(Dispatchers.IO) {
            try {
                val file = if (cover.startsWith("/api/media/")) ui.store.cacheFile(cover) else {
                    val local = File(cover).canonicalFile
                    require(local.parentFile == File(context.filesDir, "photos").canonicalFile)
                    local
                }
                require(file.length() in 1L..20L * 1024 * 1024)
                compareCovers(context, file, shelf)
            } catch (e: CancellationException) { throw e }
            catch (_: Exception) { "暂时无法比较该封面，请填写书名或 ISBN。" to "" }
        }
        coverHint = result.first
        similarId = result.second
    }
    val matches = (shelf + ui.rows("editions")).filter {
        !it.libArchived && !it.optBoolean("deleted") && when {
            isbn.isNotEmpty() -> captureIsbn(it.captureText("isbn")) == isbn
            row.lib("isbn").isNotBlank() -> false
            title.isNotBlank() -> LibraryRules.norm(it.libName).contains(title)
            else -> false
        }
    }.distinctBy { listOf(it.libName, it.lib("isbn"), it.lib("publisher"), it.lib("edition")) }
    val candidates = listOfNotNull(external) + matches
    Row(verticalAlignment = Alignment.CenterVertically) {
        CaptureNote(if (row.optBoolean("editionNeedsReview")) "旧版资料待复核，请对照手中的书。" else "ⓘ 请对照手中的书，不会自动入库。", Modifier.weight(1f), capBlue)
        Picture("/assets/decorations/m22-matches-shelf-original.webp", Modifier.size(80.dp, 38.dp))
    }
    if (cover.isNotEmpty()) CaptureCard {
        CaptureLabel("草稿封面")
        Picture(cover, Modifier.fillMaxWidth().height(115.dp))
        if (compare) {
            CaptureNote(coverHint.ifBlank { "正在本机对照已有封面…" })
            shelf.firstOrNull { it.libId.isNotBlank() && it.libId == similarId }?.let { item ->
                CaptureButton("核对相似封面《${item.libName}》", Modifier.fillMaxWidth(), small = true) { query = item.libName }
            }
        }
    }
    CaptureCard {
        CaptureLabel("搜索其它书目")
        CaptureISBN(row, change)
        if (isbn.isEmpty()) CaptureInput("书名", query, "在小屋搜索书名") { query = it }
        else CaptureNote(if (row.lib("isbnSource") == "candidate") "候选 ISBN  $isbn。请与实物核对。" else "已核验 ISBN  $isbn。只可选用同版。")
        if (isbn.isNotEmpty()) CaptureButton(if (busy) "查询中…" else "仅发送 ISBN 查询 Open Library", Modifier.fillMaxWidth(), enabled = !busy, small = true) {
            busy = true
            scope.launch {
                runCatching {
                    withContext(Dispatchers.IO) { JSONObject(ui.store.request("/api/catalog/lookup", "POST", JSONObject().put("isbn", isbn))) }
                }.onSuccess { reply ->
                    if (current == isbn) {
                        val item = reply.optJSONObject("book")
                        if (item != null && captureIsbn(item.captureText("isbn")) == isbn) external = item
                        else ui.message(if (reply.optString("status") == "disabled") "小屋未启用外部目录" else "没有找到匹配书目")
                    }
                }.onFailure { ui.message(captureFailure(it)) }
                busy = false
            }
        }
    }
    if (candidates.isEmpty() && !compare) CaptureCard { CaptureLabel("尚未找到匹配书目"); CaptureNote("可更正 ISBN，或手动填写书目。") }
    val copies = shelf.filter { isbn.isNotBlank() && captureIsbn(it.lib("isbn")) == isbn }
    if (copies.isNotEmpty()) CaptureNote("已登记同版 ${copies.size} 册" + if (copies.any { it.libStock == "借出" }) "（含借出）" else "，请核对是否重复。", color = capBrown)
    else if (matches.any { it in shelf }) CaptureNote("小屋已有相似图书，加入书架前请核对是否重复。", color = capBrown)
    var limit by remember(isbn, query) { mutableIntStateOf(10) }
    if (candidates.size > 1 && isbn.isBlank()) CaptureNote("仅凭书名无法确认是哪一版，请对照实物选择。")
    for ((index, item) in candidates.take(limit).withIndex()) {
        val selected = chosen == item.toString()
        CaptureCard(Modifier.clickable { chosen = item.toString() }, if (selected) capTint else capPaper) {
            CaptureNote("候选版本 ${index + 1}", color = capBlue)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                val photo = item.captureText("photo")
                if (photo.isNotBlank()) Picture(photo, Modifier.size(57.dp, 78.dp))
                else CaptureNote("无封面", Modifier.width(57.dp), center = true)
                Column(Modifier.weight(1f)) {
                    CaptureLabel(item.libName)
                    CaptureNote(listOf("author", "publisher", "translator", "edition", "medium", "isbn").map { item.lib(it) }.filter { it.isNotBlank() }.joinToString(" · "))
                    CaptureNote(when { item === external -> "Open Library"; item in shelf -> "家中已有"; else -> "小屋书目" }, color = capBlue)
                }
                RadioButton(selected, { chosen = item.toString() })
            }
        }
    }
    if (limit < candidates.size) CaptureButton("查看更多候选", Modifier.fillMaxWidth()) { limit += 10 }
    candidates.firstOrNull { it.toString() == chosen }?.let { item ->
        CaptureButton("选择此版本 ›", Modifier.fillMaxWidth(), true) {
            val source = when { item === external -> ""; item in shelf -> "owned"; else -> "catalog" }
            runCatching {
                if (source.isNotEmpty()) {
                    val latest = ui.store.rows(if (source == "owned") "books" else "editions").firstOrNull { it.libId == item.libId }
                    require(latest != null && !latest.libArchived && !latest.optBoolean("deleted") && latest.toString() == item.toString()) { "候选书目已变化，请重新选择。" }
                }
                replaceEdition(row, item, source)
            }.onSuccess(next).onFailure { ui.refresh(); ui.message(captureFailure(it)) }
        }
    }
    CaptureButton("都不是，手动录入", Modifier.fillMaxWidth(), candidates.isEmpty()) {
        val manual = replaceEdition(row, null)
        if (query.isNotBlank() && row.lib("name").isBlank()) manual.put("name", query.trim())
        next(manual)
    }
    val clues = library.mapNotNull { book ->
        val nameMatch = title.isNotBlank() && LibraryRules.norm(book.libName) == title
        when {
            book.libArchived && (nameMatch || isbn.isNotBlank() && captureIsbn(book.lib("isbn")) == isbn) -> "历史藏书 · ${book.libName}，不计入当前库存"
            book.libSet && title.isNotBlank() && book.libArray("members").any { LibraryRules.norm(it.libName) == title } -> "《${book.libName}》中有同名册目，请核实单册。"
            nameMatch && isbn.isNotBlank() && captureIsbn(book.lib("isbn")) != isbn -> "${book.libName} · ISBN 不一致或待核实"
            else -> null
        }
    }
    if (clues.isNotEmpty()) CaptureFold("查看 ${clues.size} 条核对线索") { clues.forEach { CaptureNote(it) } }
    if (isbn.isNotEmpty() || query.isNotBlank()) CaptureButton("查看重复证据", Modifier.fillMaxWidth(), small = true) {
        ui.go("books/check/" + if (isbn.isNotEmpty()) "isbn:$isbn" else query.trim().take(140))
    }
}

@Composable
internal fun CaptureFields(row: JSONObject, book: Boolean, change: (String, String) -> Unit,
                           retake: (String) -> Unit, search: () -> Unit) {
    @Composable fun field(key: String, label: String = (if (book) bookFields else clothesFields).getValue(key)) {
        val hint = when { key != "name" -> "可留空"; book -> "请输入书名"; else -> "给衣服起个名字" }
        CaptureInput(label, row.captureText(key), hint, multiline = key in setOf("toc", "notes", "summary")) { change(key, it) }
    }
    @Composable fun pick(key: String, label: String, values: List<String> = clothesChoices.getValue(key), fallback: String = "") {
        var menu by remember { mutableStateOf(false) }
        Box {
            val value = row.captureText(key).ifBlank { fallback }
            Row(Modifier.fillMaxWidth().clickable { menu = true }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                Text(label, Modifier.width(80.dp), color = capInk, style = HouseStyle.type(14, true))
                Row(Modifier.weight(1f).heightIn(min = HouseStyle.field).border(1.dp, capEdge, RoundedCornerShape(HouseStyle.control))
                    .padding(horizontal = HouseStyle.inset), verticalAlignment = Alignment.CenterVertically) {
                    Text(value.ifBlank { "待确认" }, Modifier.weight(1f), color = capInk, style = HouseStyle.type(15))
                    Text("⌄", color = capBlue)
                }
            }
            DropdownMenu(menu, { menu = false }) {
                (values + "").forEach { option -> DropdownMenuItem({ Text(option.ifEmpty { "未选择" }) }, { change(key, option); menu = false }) }
            }
        }
    }
    if (!book) {
        CaptureCard { field("name", "名称") }
        CaptureFold("基本信息", initial = true) {
            pick("category", "类别", fallback = "上装")
            field("color"); field("size"); pick("season", "季节", fallback = "四季"); field("material")
            CaptureFold("合身与洗护摘要", row.lib("fit").ifBlank { "合身" } + " · " + row.lib("care").ifBlank { "可穿" }) {
                pick("fit", "合身", fallback = "合身"); pick("care", "洗护状态", fallback = "可穿"); pick("weight", "厚薄")
            }
        }
        CaptureFold("实测尺寸", "选填") { field("lengthCm"); field("chestCm", "胸宽 cm"); field("sleeveCm") }
        CaptureFold("购买信息", "价格备注") {
            val price = if (row.has("priceYuan")) row.lib("priceYuan") else row.lib("price").toBigDecimalOrNull()?.movePointLeft(2)?.toPlainString().orEmpty()
            CaptureInput("价格（元）", price, "不计入账本") { change("priceYuan", it) }
        }
        CaptureFold("照片与图案") {
            field("pattern"); field("notes")
            CaptureButton("补拍正背面或标签", Modifier.fillMaxWidth()) { retake(if (row.has("photo") && !row.has("back")) "back" else "photo") }
            CaptureButton("查看或更换标签", Modifier.fillMaxWidth()) { retake("label") }
        }
        return
    }
    CaptureCard {
        CaptureLabel("基本信息")
        field("name"); field("author")
        pick("language", "语言", listOf("中文", "英文", "双语", "其他"))
        pick("medium", "形式", listOf("精装绘本", "平装", "纸板书", "翻翻书", "其他"))
        val set = row.captureText("format") == "set"
        Row(horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            HouseChip("单册", !set) { change("format", "single") }
            HouseChip("套装", set) { change("format", "set") }
        }
        if (set) {
            OutlinedTextField(row.captureText("setCount"), { change("setCount", it) }, Modifier.fillMaxWidth(), label = { Text("套装总册数") }, shape = RoundedCornerShape(HouseStyle.control))
            val members = row.optJSONArray("members").captureObjects()
            var member by rememberSaveable { mutableStateOf("") }
            members.forEachIndexed { index, item ->
                Row {
                    Text(item.captureText("name"), Modifier.weight(1f))
                    TextButton({ change("members", JSONArray(members.filterIndexed { i, _ -> i != index }).toString()) }) { Text("移除册目") }
                }
            }
            OutlinedTextField(member, { member = it }, Modifier.fillMaxWidth(), label = { Text("册目名称") }, shape = RoundedCornerShape(HouseStyle.control))
            HouseButton("添加册目", compact = true, enabled = member.isNotBlank() && members.size < 99) {
                change("members", JSONArray(members).put(JSONObject().put("name", member.trim())).toString())
                member = ""
            }
        }
    }
    CaptureFold("版本与译者", row.lib("publisher").ifBlank { "待完善" }) {
        field("translator"); field("publisher"); field("edition"); CaptureISBN(row, change)
        CaptureButton("更正 ISBN 或补拍资料", Modifier.fillMaxWidth()) { retake("isbn") }
        CaptureButton("核对候选版本", Modifier.fillMaxWidth(), action = search)
    }
    CaptureFold("主题与适龄参考") {
        field("tag"); field("minMonths", "起始月龄"); field("maxMonths", "上限月龄"); field("summary"); field("toc"); field("notes")
    }
    CaptureFold("存放与阅读状态", row.libStock + " · " + row.libReading) {
        field("position"); pick("inventoryStatus", "库存状态", listOf("在家", "借出", "暂收起"), row.libStock)
        pick("readingStatus", "阅读状态", listOf("未读", "常读"), row.libReading)
        CaptureToggle("暂停轮读", row.optBoolean("exclude")) { change("exclude", it.toString()) }
    }
    CaptureFold("购买信息", "一并登记花费") {
        val purchase = row.optJSONObject("editorPurchase") ?: JSONObject().put("source", "none").put("amount", "").put("date", "")
        fun editPurchase(key: String, value: String) {
            change("editorPurchase", JSONObject(purchase.toString()).put(key, value).toString())
        }
        val source = purchase.captureText("source")
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            for ((key, label) in mapOf("none" to "不登记", "paid" to "购买", "gift" to "礼物", "unknown" to "未知")) {
                HouseChip(label, source == key) { editPurchase("source", key) }
            }
        }
        if (source == "paid") OutlinedTextField(purchase.captureText("amount"), { editPurchase("amount", it) }, Modifier.fillMaxWidth(), label = { Text("实付金额（元）") }, shape = RoundedCornerShape(HouseStyle.control))
        if (source != "none") {
            OutlinedTextField(purchase.captureText("date"), { editPurchase("date", it) }, Modifier.fillMaxWidth(), label = { Text("购买日期 YYYY-MM-DD · 可留空") }, shape = RoundedCornerShape(HouseStyle.control))
        }
    }
}

@Composable internal fun CompareBookCovers(photo: String, cover: String, original: Boolean, choose: (Boolean) -> Unit, retake: () -> Unit) {
    var zoom by remember(photo, cover) { mutableStateOf("") }
    CaptureCard {
        CaptureLabel(if (original) "上架使用实拍封面" else "上架使用重绘封面")
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            for ((label, path) in listOf("实拍" to photo, "重绘" to cover)) {
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    Picture(path, Modifier.fillMaxWidth().height(172.dp).clickable { zoom = path })
                    CaptureNote(label)
                }
            }
        }
        CaptureNote("点图片放大，对照书名、作者、出版社和插画。")
        CaptureToggle("改用实拍封面", original, set = choose)
        CaptureButton("更换封面", Modifier.fillMaxWidth(), small = true, action = retake)
    }
    if (zoom.isNotBlank()) CaptureZoom(zoom) { zoom = "" }
}

@Composable internal fun CaptureHero(row: JSONObject, book: Boolean, retake: (String) -> Unit) {
    var zoom by remember { mutableStateOf("") }
    CaptureCard(color = Color(0xfff9ede0), padding = 9.dp) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            val slots = if (book) listOf("photo") else listOf("photo", "back")
            for (slot in slots) {
                val photo = row.captureText(slot)
                val label = if (book) "封面" else clothesPhotos.getValue(slot)
                val width = if (book) Modifier.width(90.dp) else Modifier.weight(1f)
                Column(width.clip(RoundedCornerShape(13.dp)).background(capPaper), horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.fillMaxWidth().height(if (book) 106.dp else 137.dp).clickable { if (photo.isNotEmpty()) zoom = photo else retake(slot) }, contentAlignment = Alignment.Center) {
                        if (photo.isNotEmpty()) Picture(photo, Modifier.fillMaxSize()) else CaptureNote("暂无$label")
                    }
                    CaptureButton(if (photo.isEmpty()) "补拍$label" else "更换$label", Modifier.fillMaxWidth(), small = true) { retake(slot) }
                }
            }
            if (book) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    CaptureNote(if (row.has("bookOriginal")) "识别结果" else if (row.has("editionId")) "已选版本" else "书目资料")
                    CaptureLabel(row.captureText("name").ifBlank { "待填写书名" })
                }
                Picture("/assets/backgrounds/bg-book-editor-original-reader.webp", Modifier.width(72.dp).height(118.dp))
            }
        }
    }
    if (zoom.isNotEmpty()) CaptureZoom(zoom) { zoom = "" }
}

@Composable internal fun CaptureSuggestions(data: JSONObject, applyValues: ((String, String) -> Unit)? = null, book: Boolean = false) {
    val labels = if (book) bookFields + ("isbn" to "ISBN") else clothesFields + mapOf("category" to "类别", "season" to "季节", "weight" to "厚薄", "fit" to "合身", "care" to "洗护")
    val values = labels.filterKeys { data.captureText(it).isNotBlank() }
    if (values.isEmpty()) return
    CaptureCard {
        CaptureLabel("识别建议")
        for ((key, label) in values) Row {
            Text(label, Modifier.width(84.dp), color = capMuted)
            Text(data.captureText(key), Modifier.weight(1f), color = capInk)
        }
        if (applyValues != null) CaptureButton("使用建议并继续核对", Modifier.fillMaxWidth()) {
            values.keys.forEach { applyValues(it, data.captureText(it)) }
        }
    }
}

@Composable
internal fun CapturePreview(ui: Desk, garment: String, model: JSONObject) {
    val version = model.getString("id")
    val root = "/api/models/$garment/texture/$version/"
    var paths by remember(root) { mutableStateOf<List<String>>(emptyList()) }
    var problem by remember(root) { mutableStateOf("") }
    var retry by remember { mutableIntStateOf(0) }
    LaunchedEffect(root, retry) {
        problem = ""
        runCatching {
            withContext(Dispatchers.IO) {
                listOf("front", "back").map { side ->
                    val path = if (model.optBoolean("phone")) model.getString(side) else root + side
                    (ui.store.cacheFile(path).takeIf { it.isFile } ?: ui.store.download(path)).absolutePath
                }
            }
        }.onSuccess { paths = it }.onFailure { problem = captureFailure(it) }
    }
    var zoom by remember(root) { mutableStateOf("") }
    if (zoom.isNotBlank()) CaptureZoom(zoom) { zoom = "" }
    CaptureLabel("正面与背面贴图")
    CaptureNote(if ("image" in model.optJSONArray("enhanced")?.strings().orEmpty()) "生图结果用于试穿，透明正面图用于衣柜。请核对颜色、包边和图案。" else "基础贴图，未使用生图重绘。")
    if (problem.isNotEmpty()) {
        Text(problem)
        TextButton({ retry++ }) { Text("重试加载") }
    } else if (paths.size == 2) {
        val fitted = remember(paths, model.toString()) { JSONObject(model.toString()).put("front", paths[0]).put("back", paths[1]) }
        BabyStage(listOf(fitted), Modifier.fillMaxWidth().height(300.dp))
        Row { paths.forEach { path -> Picture(path, Modifier.weight(1f).height(115.dp).clickable { zoom = path }) } }
    } else LinearProgressIndicator(Modifier.fillMaxWidth())
    if (model.optBoolean("inferBack")) Text("背面由系统推断，请仔细核对。")
    model.optJSONArray("warnings")?.let { warnings -> for (i in 0 until warnings.length()) Text(warnings.optString(i)) }
}
