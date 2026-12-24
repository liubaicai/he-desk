package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import org.json.JSONObject

private val archiveTypes = linkedMapOf("" to "全部", "garments" to "衣物", "books" to "图书")
private val archiveReasons = listOf("全部原因", "偏小归档", "已送人", "已出售", "已退货", "已归档")
private val archiveInk = Color(0xFF3E2C22)
private val historyBlue = Color(0xFF3C788F)
private val boxShape = RoundedCornerShape(15.dp)

private data class ArchivedItem(val kind: String, val row: JSONObject) {
    val cloth = kind == "garments"
    val key = "$kind:${row.libId}"
    val reason = when {
        cloth && row.retired -> row.lib("lifecycle")
        row.lib("archiveReason") in listOf("gifted", "已送出", "已送人", "送出") -> "已送人"
        row.lib("archiveReason") in listOf("sold", "已出售", "出售") -> "已出售"
        row.lib("fit") == "偏小" -> "偏小归档"
        else -> "已归档"
    }
    fun matches(query: String): Boolean {
        if (query.isBlank()) return true
        if (cloth) return wardrobeMatches(row, query, "")
        val code = LibraryRules.isbn(query)
        if (code.isNotEmpty()) return LibraryRules.isbn(row.lib("isbn")) == code
        return listOf("name", "size", "category", "author", "position").any { row.lib(it).contains(query, true) }
    }
    fun hint(books: List<ArchivedItem>): String {
        if (cloth || books.size < 2) return ""
        val place = row.lib("position").trim()
        if (place.isNotEmpty() && books.count { LibraryRules.norm(it.row.lib("position")) == LibraryRules.norm(place) } == 1) return "归档前位置：$place"
        val code = LibraryRules.isbn(row.lib("isbn"))
        if (code.isNotEmpty() && books.count { LibraryRules.isbn(it.row.lib("isbn")) == code } == 1) return "ISBN $code"
        val suffix = row.libId.takeLast(6)
        return "记录 " + if (books.count { it.row.libId.takeLast(6) == suffix } == 1) suffix else row.libId
    }
}

private fun Desk.archivedItems(): List<ArchivedItem> = listOf("garments", "books").flatMap { kind ->
    rows(kind).filter { row ->
        !row.optBoolean("deleted") && (kind != "garments" || row.lib("assignedChildId").ifBlank { childId } == childId) &&
            (row.libArchived || (kind == "garments" && row.retired))
    }.map { ArchivedItem(kind, it) }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable internal fun ArchiveBody(ui: Desk, kind: String) {
    var type by rememberSaveable(kind) { mutableStateOf(kind.takeIf { it in archiveTypes }.orEmpty()) }
    var reason by rememberSaveable { mutableStateOf(archiveReasons.first()) }
    var term by rememberSaveable { mutableStateOf("") }
    var draft by rememberSaveable { mutableStateOf("") }
    var searching by rememberSaveable { mutableStateOf(false) }
    val focus = LocalFocusManager.current
    fun submit(value: String) { term = value.trim(); draft = term; searching = term.isNotEmpty(); focus.clearFocus() }
    WebAction("搜索") { searching = !searching; focus.clearFocus() }
    val all = ui.archivedItems()
    val items = all.filter { (type.isBlank() || it.kind == type) && (reason == archiveReasons.first() || reason == it.reason) && it.matches(term) }
    val books = items.filterNot { it.cloth }.groupBy { LibraryRules.norm(it.row.libName) }
    val purchases = if (ui.readOnly) emptySet() else ui.rows("purchases").filterNot { it.optBoolean("deleted") || it.libArchived }
        .flatMap { it.orderLines() }.map { "${it.lib("kind")}:${it.libId}" }.toSet()
    fun logs(kind: String) = ui.rows(kind).filter { !it.optBoolean("deleted") && !it.libArchived && it.lib("childId").ifBlank { ui.childId } == ui.childId }
    val wears = logs("wear").flatMap { it.libIds().distinct() }.groupingBy { it }.eachCount()
    val readings = logs("reading").groupingBy { it.lib("bookId") }.eachCount()
    val clothing = type == "garments"
    BoxWithConstraints(Modifier.fillMaxWidth().clip(boxShape).background(Brush.linearGradient(listOf(Color(0xFFFEF6EC), Color(0xFFF2DBC4))))) {
        val narrow = maxWidth < 324.dp
        val chestWidth = (maxWidth * .56f).coerceAtMost(230.dp)
        Box(Modifier.matchParentSize(), contentAlignment = Alignment.BottomEnd) {
            Picture("/assets/decorations/m48-archive-chest-original.webp", Modifier.width(chestWidth)
                .wrapContentHeight(align = Alignment.Bottom, unbounded = true).aspectRatio(521f / 344f))
        }
        Column(Modifier.fillMaxWidth(.48f).heightIn(min = if (clothing) 96.dp else if (narrow) 108.dp else 121.dp).padding(start = 10.dp, top = 12.dp, bottom = 8.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(if (clothing) "小小衣服，\n装着长大的回忆。" else "把用过的好物留在回忆里", fontWeight = FontWeight.ExtraBold,
                fontSize = if (clothing || narrow) 17.sp else 19.sp, lineHeight = if (narrow) 22.sp else 25.sp, color = archiveInk)
            if (clothing) Spacer(Modifier.size(58.dp, 3.dp).background(Color(0xFFF3AC80), RoundedCornerShape(50)))
            Text("${all.size} 件历史物品 · 账本与使用记录保留", color = Color(0xFF68584F), fontSize = if (clothing) 11.sp else 12.sp, lineHeight = 17.sp)
        }
    }
    if (searching) Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        BasicTextField(draft, { draft = it.take(60) }, Modifier.weight(1f).semantics { contentDescription = "搜索收藏箱" },
            textStyle = TextStyle(color = archiveInk, fontSize = 14.sp), singleLine = true,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = { submit(draft) }),
            decorationBox = { field ->
                Box(Modifier.fillMaxWidth().heightIn(min = 44.dp).background(Color(0xFFFFF8F1), boxShape).border(1.dp, Color(0xFFEDD9C9), boxShape)
                    .padding(horizontal = 8.dp), contentAlignment = Alignment.CenterStart) {
                    if (draft.isEmpty()) Text(if (type == "books") "书名、ISBN 或原位置" else "搜索收藏箱", color = Color.Gray, fontSize = 14.sp, maxLines = 1)
                    field()
                }
            })
        ArchiveAction("搜索") { submit(draft) }
        if (term.isNotEmpty()) ArchiveAction("清除") { submit("") }
    }
    ArchiveOptions(archiveTypes.values.toList(), archiveTypes.getValue(type)) { choice -> type = archiveTypes.entries.first { it.value == choice }.key }
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = if (maxWidth < 324.dp) 3 else 6
        Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
            archiveReasons.chunked(columns).forEach { group -> ArchiveOptions(group, reason) { reason = it } }
        }
    }
    if (items.isEmpty()) {
        val keep = type.isNotEmpty() && all.any { it.kind == type }
        Column(Modifier.fillMaxWidth().heightIn(min = 107.dp).shadow(2.dp, boxShape).background(Color(0xFFFFFBF5)).border(1.dp, Color(0xFFEED7C4), boxShape).padding(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterVertically)) {
            Text(if (all.isEmpty()) "收藏箱还没有归档物品" else "这个筛选下还没有归档物品", color = archiveInk, fontWeight = FontWeight.Bold, fontSize = 17.sp)
            if (all.isNotEmpty()) ArchiveAction(if (keep) "查看该类型的全部归档" else "查看全部归档") {
                if (!keep) type = ""
                reason = archiveReasons.first()
                submit("")
            }
        }
    }
    items.forEach { item -> key(item.key) {
        val count = (if (item.cloth) wears else readings)[item.row.libId] ?: 0
        val hint = item.hint(books[LibraryRules.norm(item.row.libName)].orEmpty())
        ArchiveRow(ui, item, count, hint, item.key in purchases)
    } }
    FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Text("归档后仍保留记录。偏小但未归档的衣物仍在衣柜。", Modifier.align(Alignment.CenterVertically), fontSize = 11.sp, lineHeight = 16.sp, color = Color(0xFF66574E))
        ArchiveAction("查看偏小衣物") { ui.go("garments/items/" + WardrobeFilter(filter = "偏小").route()) }
    }
}

@Composable private fun ArchiveOptions(labels: List<String>, choice: String, onChange: (String) -> Unit) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        labels.forEach { label ->
            val active = label == choice
            Box(Modifier.weight(1f).heightIn(min = 44.dp).clip(RoundedCornerShape(16.dp))
                .background(if (active) historyBlue else Color(0xFFF6E5D6)).semantics { selected = active }.clickable { onChange(label) },
                contentAlignment = Alignment.Center) {
                Text(label, fontSize = if (labels.size > 3) 12.sp else 13.sp, lineHeight = 16.sp, fontWeight = FontWeight.Bold,
                    color = if (active) Color.White else Color(0xFF514238), textAlign = TextAlign.Center)
            }
        }
    }
}

@Composable private fun ArchiveAction(label: String, modifier: Modifier = Modifier, primary: Boolean = false, action: () -> Unit) {
    val shape = RoundedCornerShape(22.dp)
    Box(modifier.heightIn(min = 44.dp).clip(shape).background(if (primary) historyBlue else Color(0xFFFFFAF3))
        .border(1.dp, if (primary) historyBlue else Color(0xFFE6CBB4), shape).clickable(onClick = action).padding(10.dp, 5.dp), contentAlignment = Alignment.Center) {
        Text(label, fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, color = if (primary) Color.White else Color(0xFF624539))
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable private fun ArchiveRow(ui: Desk, item: ArchivedItem, count: Int, hint: String, purchase: Boolean) {
    val x = item.row
    val cloth = item.cloth
    val edit = !ui.readOnly
    val review = edit && cloth && x.libArchived && x.lib("lifecycle").ifBlank { "在用" } == "在用" && item.reason == "偏小归档"
    val set = !cloth && x.libSet
    var menu by remember { mutableStateOf(false) }
    var snapshot by remember { mutableStateOf<ArchivedItem?>(null) }
    fun detail() = ui.go("${item.kind}/detail/${x.libId}")
    Column(Modifier.fillMaxWidth().shadow(2.dp, boxShape).background(Color(0xFFFFF8F1)).border(1.dp, Color(0xFFEDDACC), boxShape).padding(6.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Box(Modifier.size(83.dp, 81.dp).clip(RoundedCornerShape(9.dp)).background(Color(0xFFF1E1D5)).clickable { detail() }, contentAlignment = Alignment.Center) {
                if (x.lib("photo").isNotBlank()) Picture(x.lib("photo"), Modifier.fillMaxSize())
                else Icon(if (cloth) Icons.Rounded.Checkroom else Icons.Rounded.MenuBook, null, tint = Color(0xFF765544))
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(x.libName, Modifier.clickable { detail() }, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold, color = archiveInk)
                    val gift = item.reason == "已送人"
                    Text(item.reason, Modifier.background(if (gift) Color(0xFFFCEEDF) else Color(0xFFE4EEF1), RoundedCornerShape(8.dp)).padding(5.dp, 1.dp),
                        color = if (gift) Color(0xFF935022) else Color(0xFF3A6273), fontSize = 11.sp, lineHeight = 16.sp)
                }
                val notes = listOfNotNull(hint.takeIf { it.isNotEmpty() }, x.libLine("category", "size").takeIf { it.isNotEmpty() },
                    x.lib("archivedOn").takeIf { x.libArchived && LibraryRules.validDate(it) }?.let { "归档于 $it" },
                    if (count > 0) (if (cloth) "曾穿着" else "共读") + " $count 次" else "历史记录继续保留",
                    if (purchase) "已保留购买记录" else null)
                notes.forEach { Text(it, fontSize = 11.sp, lineHeight = 15.sp, color = Color(0xFF66574E)) }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    ArchiveAction(if (set) "查看册目" else "查看回忆") {
                        if (set) detail() else ui.go("${item.kind}/${if (cloth) "wearHistory" else "history"}/${x.libId}")
                    }
                    if (edit && !x.libArchived) ArchiveAction("核对去向", primary = true) { detail() }
                }
            }
            if (edit && x.libArchived && !review) Box(Modifier.align(Alignment.Top)) {
                IconButton({ menu = true }, Modifier.size(44.dp)) { Icon(Icons.Rounded.MoreHoriz, "管理归档：${x.libName}") }
                DropdownMenu(menu, { menu = false }) {
                    DropdownMenuItem({ Text("查看详情") }, { menu = false; detail() })
                    DropdownMenuItem({ Text(if (cloth && x.retired) "解除归档" else "恢复使用") }, { menu = false; snapshot = item })
                }
            }
        }
        if (review) Column(Modifier.fillMaxWidth().background(Color(0xFFEAF2F4), boxShape).border(1.dp, Color(0xFFC9DCE3), boxShape).padding(8.dp),
            verticalArrangement = Arrangement.spacedBy(7.dp)) {
            Text("ⓘ  恢复前请重新确认尺码和洗护状态。", Modifier.fillMaxWidth().background(Color(0xFFDCE8ED), RoundedCornerShape(12.dp)).padding(9.dp, 6.dp),
                fontSize = 13.sp, lineHeight = 18.sp, color = Color(0xFF385667))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                ArchiveAction("恢复使用", Modifier.weight(1f), true) { snapshot = item }
                ArchiveAction("查看详情", Modifier.weight(1f)) { detail() }
            }
        }
    }
    if (edit) snapshot?.let { RestoreDialog(ui, it) { snapshot = null } }
}

@Composable private fun RestoreDialog(ui: Desk, item: ArchivedItem, close: () -> Unit) {
    var checked by remember { mutableStateOf(false) }
    var fit by remember { mutableStateOf("待复查") }
    var care by remember { mutableStateOf("收纳") }
    var stock by remember { mutableStateOf("在家") }
    val account = remember { ui.accountInfo?.lib("id") to ui.childId }
    fun restore() {
        if (!checked || ui.readOnly) return
        ui.refresh()
        val live = ui.archivedItems().find { it.key == item.key }?.row
        if (live == null || !live.libArchived || live.toString() != item.row.toString() || account != (ui.accountInfo?.lib("id") to ui.childId)) {
            close()
            ui.message("收藏记录已变化，请核对最新状态后再试")
            return
        }
        val copy = live.libCopy().put("archived", false)
        copy.remove("archivedOn")
        copy.remove("archiveReason")
        if (item.cloth) {
            copy.put("fit", fit).put("care", care)
            if (fit == "待复查") copy.remove("fitCheckedAt") else copy.put("fitCheckedAt", LibraryRules.today())
        } else copy.libStates(stock)
        ui.save(item.kind, copy)
        if (ui.rows(item.kind).any { it.libId == copy.libId && !it.libArchived && !it.optBoolean("deleted") }) {
            close()
            ui.message("已恢复，账本与历史记录保留")
        }
    }
    AlertDialog(onDismissRequest = close, title = { Text("恢复 ${item.row.libName}") }, text = {
        Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(9.dp)) {
            Text("归档会解除，购买账目和使用回忆不会重算。已送出、出售或退货的原去向仍保留。")
            if (item.cloth) {
                Text("重新确认合身状态")
                ArchiveOptions(LibraryRules.fits, fit) { fit = it }
                Text("重新确认洗护状态")
                ArchiveOptions(LibraryRules.care, care) { care = it }
            } else {
                Text("恢复到")
                ArchiveOptions(listOf("在家", "暂收起"), stock) { stock = it }
            }
            Row(Modifier.fillMaxWidth().clickable { checked = !checked }, verticalAlignment = Alignment.CenterVertically) {
                Checkbox(checked, { checked = it }); Text("我已核对物品当前状态")
            }
        }
    }, confirmButton = { Button(onClick = { restore() }, enabled = checked) { Text("确认恢复") } },
        dismissButton = { TextButton(onClick = close) { Text("取消") } })
}

@Composable internal fun AccessNotice(ui: Desk, ledger: Boolean = false) {
    val forbidden = ledger || ui.route.substringBefore('/') == "forbidden"
    val offline = !forbidden && ui.route.substringBefore('/') == "offline"
    val missing = !offline && !forbidden
    val local = ui.localFamily
    val signedIn = ui.accountInfo != null
    val scope = rememberCoroutineScope()
    var retrying by remember { mutableStateOf(false) }
    val heading = when { offline -> "暂时连不上小屋"; forbidden -> "现在无法访问"; else -> "这个页面暂时找不到了。" }
    val explanation = when {
        offline -> "先检查网络。没有可恢复的原页面地址，重试会打开今日小屋。已经保存在小屋里的草稿不会因此被清空。"
        forbidden -> (if (ledger) "当前账号仅可查看，无法访问花费账本。" else "此页面仅向家庭管理员开放。") +
            if (local) "本机模式不能切换邮箱账号。你可以返回今日小屋或查看帮助。" else "你可以请家庭管理员核对权限，或换一个家长账号。"
        else -> "内容可能已移走，或链接已经失效。"
    }
    val primary = when {
        retrying -> "正在重试…"
        offline -> "重试打开小屋"
        forbidden && !local -> if (signedIn) "切换家长账号" else "登录家长账号"
        else -> "回到今日小屋"
    }
    Column(Modifier.fillMaxWidth().padding(horizontal = 5.dp).padding(top = 15.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        if (missing) Picture("/assets/decorations/m51-missing-original.webp", Modifier.fillMaxWidth().aspectRatio(744f / 445f))
        else AccessArt(if (offline) "离线" else "403")
        Spacer(Modifier.height(16.dp))
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val textSize = if (missing) (maxWidth.value / 12.3f).coerceIn(21f, 29f) else 23f
            Text(heading, Modifier.fillMaxWidth(), color = Color(0xFF294D62), fontSize = textSize.sp, lineHeight = (textSize * 1.2f).sp,
                fontWeight = FontWeight.Black, textAlign = TextAlign.Center)
        }
        Spacer(Modifier.height(8.dp))
        Text(explanation, Modifier.padding(horizontal = 12.dp), color = Color(0xFF5D6B75), fontSize = 14.sp, lineHeight = 20.sp, textAlign = TextAlign.Center)
        Spacer(Modifier.height(22.dp))
        Box(Modifier.fillMaxWidth().heightIn(min = if (missing) 52.dp else 46.dp).shadow(5.dp, boxShape).background(Color(0xFF347791))
            .clickable(enabled = !retrying) {
                when {
                    offline -> scope.launch {
                        retrying = true
                        if (ui.store.addresses().isNotEmpty()) {
                            val status = ui.store.sync()
                            if (!status.startsWith("已同步")) ui.message(status)
                        }
                        ui.refresh(); ui.go("today")
                    }
                    forbidden && !local -> ui.go(if (signedIn) "settings/account" else "settings/login")
                    else -> ui.go("today")
                }
            }, contentAlignment = Alignment.Center) {
            Text(primary, color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = if (missing) 21.sp else 16.sp)
        }
        if (offline || (forbidden && !local)) {
            Spacer(Modifier.height(9.dp))
            ArchiveAction("回到今日小屋", Modifier.fillMaxWidth()) { ui.go("today") }
        }
        Spacer(Modifier.height(if (missing) 27.dp else 16.dp))
        Row(Modifier.fillMaxWidth().heightIn(min = if (missing) 60.dp else 48.dp).clip(boxShape).background(Color(0xFFFAECDE))
            .clickable { ui.go("settings/help") }.padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) {
            if (missing) {
                Picture("/assets/decorations/m51-help-book-original.webp", Modifier.size(48.dp, 38.dp))
                Spacer(Modifier.size(1.dp, 22.dp).background(Color(0xFFEDC6A4)))
            } else Icon(Icons.Rounded.MenuBook, null, tint = Color(0xFF34556A))
            Text("需要帮助？查看使用说明", Modifier.weight(1f), color = Color(0xFF34556A), fontSize = 16.sp, fontWeight = FontWeight.Bold)
            Icon(Icons.Rounded.ChevronRight, null, Modifier.size(17.dp), tint = Color(0xFF90664F))
        }
    }
}

@Composable private fun AccessArt(label: String) {
    Box(Modifier.fillMaxWidth().aspectRatio(1.8f)) {
        Picture("/assets/decorations/prop-whale-plush.webp", Modifier.align(Alignment.BottomStart).fillMaxWidth(.48f).padding(start = 9.dp, bottom = 13.dp))
        val arch = RoundedCornerShape(68.dp, 68.dp, 8.dp, 8.dp)
        Box(Modifier.align(Alignment.BottomEnd).padding(end = 38.dp, bottom = 13.dp).fillMaxWidth(.42f).fillMaxHeight(.81f)
            .shadow(5.dp, arch).background(Brush.horizontalGradient(List(16) { listOf(Color(0xFFEBBF8C), Color(0xFFE8B77E), Color(0xFFEEC997))[it % 3] }))
            .border(4.dp, Color(0xFFDDB683), arch), contentAlignment = Alignment.Center) {
            Text(label, Modifier.rotate(-4f).background(Color(0xFFFBdfa9), RoundedCornerShape(6.dp)).border(1.dp, Color(0xFFCF9C57), RoundedCornerShape(6.dp)).padding(9.dp, 2.dp),
                fontSize = 19.sp, color = Color(0xFF89522A), fontWeight = FontWeight.Bold)
        }
        Picture("/assets/decorations/prop-pothos-thumb.webp", Modifier.align(Alignment.BottomEnd).fillMaxWidth(.17f).aspectRatio(1f))
    }
}
