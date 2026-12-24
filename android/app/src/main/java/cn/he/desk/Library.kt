package cn.he.desk

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import org.json.JSONObject

internal fun JSONObject.lib(key: String) = if (isNull(key)) "" else optString(key)
internal val JSONObject.libId get() = lib("id")
internal val JSONObject.libName get() = lib("name").ifBlank { "未命名" }
internal val JSONObject.libArchived get() = optBoolean("archived")
internal val JSONObject.libSet get() = lib("format") == "set"
internal val JSONObject.libStock get() = lib("inventoryStatus").ifBlank { lib("status").takeIf { it in listOf("借出", "暂收起") } ?: "在家" }
internal val JSONObject.libReading get() = if (has("readingStatus")) lib("readingStatus") else when (lib("status")) {
    "借出" -> ""
    "常读" -> "常读"
    else -> "未读"
}
internal fun JSONObject.libStates(stock: String = libStock, reading: String = libReading): JSONObject =
    put("inventoryStatus", stock).put("readingStatus", reading).put("status", if (stock == "借出") stock else reading)
internal val JSONObject.libWearable get() = !libArchived && !optBoolean("deleted") && lib("care") == "可穿" && lib("fit") == "合身" && lib("lifecycle").ifBlank { "在用" } == "在用"
internal fun JSONObject.libCopy() = JSONObject(toString())
internal fun JSONObject.libArray(key: String): List<JSONObject> {
    val array = optJSONArray(key) ?: return emptyList()
    return (0 until array.length()).mapNotNull { array.optJSONObject(it) }
}
internal fun JSONObject.libIds(): List<String> {
    val array = optJSONArray("garmentIds") ?: return emptyList()
    return (0 until array.length()).map { array.optString(it) }
}
internal fun JSONObject.libLine(vararg keys: String) = keys.map { lib(it) }.filter(String::isNotBlank).joinToString(" · ")
internal fun JSONObject.libMatches(query: String): Boolean {
    val q = LibraryRules.norm(query)
    return q.isBlank() || q in LibraryRules.norm(libLine("name", "author", "publisher", "isbn", "tag", "category", "color", "size", "material", "position", "notes", "scene", "caregiver", "edition", "translator")) ||
        libArray("members").any { q in LibraryRules.norm(it.libName) } || libArray("items").any { q in LibraryRules.norm(it.libName) }
}

// The cabinet, today's look and try-on use the same inventory. Built-in models live only in the fitting room.
internal fun List<JSONObject>.wardrobeFor(child: String, archived: Boolean = false) = filter { row ->
    !row.optBoolean("deleted") && row.lib("assignedChildId").ifBlank { child } == child &&
        (archived || !row.libArchived && row.lib("lifecycle") !in listOf("已送人", "已出售", "已退货"))
}

internal fun Desk.usable() = rows("garments").wardrobeFor(childId)

internal class LibraryNav(val ui: Desk, val kind: String, val route: String, val push: (String) -> Unit, val pop: () -> Unit) {
    val books = kind == "books"
    val page = route.substringBefore('/')
    val id = route.substringAfter('/', "")
    val writable get() = !ui.readOnly
    val child get() = ui.childId
    fun rows(type: String = kind, archived: Boolean = false): List<JSONObject> {
        val current = child
        if (type == "garments") return ui.rows(type).wardrobeFor(current, archived)
        return ui.rows(type).filter { row ->
            !row.optBoolean("deleted") && (archived || !row.libArchived) && when (type) {
                "wear", "reading", "outfits" -> row.lib("childId").ifBlank { current } == current
                else -> true
            }
        }
    }
    fun item(type: String = kind, key: String = id) = rows(type, true).find { it.libId == key }
    fun open(page: String, key: String = "") = push("$page/$key")
    fun save(type: String, row: JSONObject, back: Boolean = true): Boolean {
        if (!writable || !ui.save(type, row)) return false
        if (back) pop()
        return true
    }
}

@Composable
fun LibraryScreen(ui: Desk, kind: String, initialPage: String = "home/") = key(kind, initialPage) {
    var stack by rememberSaveable { mutableStateOf(arrayListOf(initialPage)) }
    val holder = rememberSaveableStateHolder()
    val route = stack.last()
    val token = "${stack.size}:$route"
    val nav = LibraryNav(ui, kind, route, { stack = ArrayList(stack + it) }, {
        if (stack.size > 1) {
            holder.removeState(token)
            stack = ArrayList(stack.dropLast(1))
        } else ui.back()
    })
    BackHandler(stack.size > 1) { nav.pop() }
    val title = when (nav.page) {
        "detail" -> if (nav.books) "图书详情" else "衣物详情"
        "items" -> if (nav.books) "图书管理" else "衣物管理"
        "archive" -> "成长收藏箱"
        "edit" -> if (nav.books) "编辑图书" else "编辑衣物"
        "reading" -> if (nav.id.startsWith("new:") || nav.id.startsWith("catalog:")) "记录这次共读" else "共读详情"
        "history" -> "我们的共读时光"
        "wish" -> "想读清单"
        "wishEdit" -> "想读心愿"
        "check" -> "买前查重"
        "compare" -> "图书内容比较"
        "catalog" -> if (nav.id.isBlank()) "馆外书目" else "书目详情"
        "catalogEdit" -> "登记书目"
        "recommend" -> "为宝宝找本好书"
        "kids" -> "童书详情"
        "kidsInfo" -> "离线童书库"
        "wear" -> "记录穿着"
        "wearHistory" -> "穿着记录"
        "outfits" -> "搭配收藏"
        "outfit" -> if (nav.id.isBlank() || nav.id.startsWith("new:")) "新建搭配" else "编辑搭配"
        "outfitDetail" -> "搭配详情"
        "care" -> "洗护与尺码"
        "reminders" -> "提醒中心"
        else -> if (nav.books) "宝贝书架" else "宝贝的衣柜"
    }
    holder.SaveableStateProvider(token) {
        if(nav.page == "home") {
            WebTitle(title)
            if(nav.books) {
                if(nav.writable) WebAction("录入") { ui.go("capture/books") }
                nav.BookshelfHome()
            } else {
                WebAction("搭配收藏") { nav.open("outfits") }
                nav.WardrobeHome()
            }
        } else if (nav.page == "history") nav.ReadingHistory()
        else if (nav.page == "reading") nav.ReadingEditor()
        else if (nav.page == "wear" || nav.page == "outfit") {
            WebTitle(title)
            nav.WearEditor()
        }
        else Page(title) {
            if(nav.page == "reminders") WebAction("规则") { ui.go("preferences") }
            when (nav.page) {
                "items" -> nav.ManageItems()
                "archive" -> ArchiveBody(ui,kind)
                "outfitDetail" -> nav.OutfitDetail()
                "detail" -> nav.Detail()
                "edit", "catalogEdit", "wishEdit" -> nav.ItemEditor()
                "wish", "recommend", "catalog" -> nav.BookDiscovery()
                "kids" -> nav.KidsDetail()
                "kidsInfo" -> nav.KidsInfo()
                "check", "compare" -> nav.BookCheck()
                "reminders" -> nav.Reminders()
                "wearHistory", "outfits", "care" -> nav.WardrobeLogs()
                else -> AccessNotice(ui)
            }
        }
    }
}

@Composable
internal fun LibRow(content: @Composable RowScope.() -> Unit) {
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically, content = content)
}

@Composable
internal fun LibPanel(content: @Composable ColumnScope.() -> Unit) {
    Surface(Modifier.fillMaxWidth(), shape = RoundedCornerShape(20.dp), color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, Color(0x35AC8359))) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp), content = content)
    }
}

@Composable
internal fun LibArt(art: String, title: String, detail: String) {
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(Brush.horizontalGradient(listOf(Color(0xFFFFECCC), Color(0xFFF8F3E7)))).padding(14.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = Color(0xFF603F2F))
            Text(detail, style = MaterialTheme.typography.bodySmall, color = Color(0xFF755342))
        }
        Picture("/assets/decorations/$art.webp", Modifier.size(88.dp, 72.dp))
    }
}

@Composable
internal fun LibChoice(values: List<String>, current: String, empty: String = "全部", choose: (String) -> Unit) {
    LibRow {
        for (v in (listOf("") + values).distinct()) FilterChip(selected = v == current, onClick = { choose(v) }, label = { Text(v.ifEmpty { empty }) })
    }
}

@Composable
internal fun LibField(label: String, value: String, limit: Int = 160, lines: Int = 1, change: (String) -> Unit) {
    OutlinedTextField(value, { if (it.length <= limit || it.length < value.length) change(it) }, Modifier.fillMaxWidth(),
        label = { Text(label) }, singleLine = lines == 1, minLines = lines, shape = RoundedCornerShape(15.dp))
}

@Composable
internal fun LibThumb(row: JSONObject, books: Boolean, modifier: Modifier) {
    val picture = row.lib("photo")
    Box(modifier.clip(RoundedCornerShape(10.dp)).background(if (books) Color(0xFFFFF8E7) else Color(0xFFFFF6EE)), contentAlignment = Alignment.Center) {
        if (picture.isNotBlank()) Picture(picture, Modifier.fillMaxSize())
        else Icon(if (books) Icons.Rounded.MenuBook else Icons.Rounded.Checkroom, null, Modifier.size(34.dp), tint = Color(0xFFAA7853))
    }
}

@Composable
internal fun LibItem(row: JSONObject, books: Boolean, sub: String, click: () -> Unit) {
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).clickable(onClick = click).padding(5.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        LibThumb(row, books, Modifier.size(58.dp, 68.dp))
        Column(Modifier.weight(1f)) {
            Text(row.libName, fontWeight = FontWeight.SemiBold)
            if (sub.isNotBlank()) Text(sub, style = MaterialTheme.typography.bodySmall)
        }
        Icon(Icons.Rounded.ChevronRight, "打开")
    }
}

@Composable
internal fun LibConfirm(label: String, body: String, action: () -> Unit) {
    var show by remember { mutableStateOf(false) }
    TextButton(onClick = { show = true }) { Text(label, color = MaterialTheme.colorScheme.error) }
    if (show) AlertDialog(onDismissRequest = { show = false }, title = { Text(label) }, text = { Text(body) },
        confirmButton = { TextButton(onClick = { show = false; action() }) { Text("确认") } },
        dismissButton = { TextButton(onClick = { show = false }) { Text("取消") } })
}

@Composable
internal fun <T> LibPages(rows: List<T>, size: Int = 12, render: @Composable (List<T>) -> Unit) {
    var index by rememberSaveable { mutableIntStateOf(0) }
    if (rows.isEmpty()) return Text("暂时没有符合条件的记录")
    val last = rows.lastIndex / size
    val current = index.coerceIn(0, last)
    render(rows.drop(current * size).take(size))
    if (last > 0) LibRow {
        TextButton({ index = current - 1 }, enabled = current > 0) { Text("上一页") }
        Text("${current + 1} / ${last + 1}")
        TextButton({ index = current + 1 }, enabled = current < last) { Text("下一页") }
    }
}

@Composable
internal fun LibraryNav.Batch(pageRows: List<JSONObject>, finish: () -> Unit) {
    var selected by rememberSaveable { mutableStateOf(arrayListOf<String>()) }
    val chosen = pageRows.filter { it.libId in selected }
    val archived = pageRows.first().libArchived
    val actions = when {
        archived -> listOf("恢复")
        books -> listOf("常读", "未读", "在家", "暂收起", "归档")
        else -> LibraryRules.care + listOf("待复查", "归档")
    }
    var pending by remember { mutableStateOf("") }
    LibPanel {
        LibRow {
            Text("已选 ${chosen.size} 项")
            TextButton({ selected = if (chosen.size == pageRows.size) arrayListOf() else ArrayList(pageRows.map { it.libId }) }) {
                Text(if (chosen.size == pageRows.size) "取消全选" else "全选本页")
            }
        }
        LibRow {
            for (action in actions) OutlinedButton({ pending = action }, enabled = chosen.isNotEmpty()) { Text(action) }
        }
        for (row in pageRows) Row(verticalAlignment = Alignment.CenterVertically) {
            fun toggle() { selected = ArrayList(if (row.libId in selected) selected - row.libId else selected + row.libId) }
            Checkbox(row.libId in selected, { toggle() })
            Box(Modifier.weight(1f)) {
                LibItem(row, books, if (books) "${row.libReading}  ${row.libStock}" else row.libLine("size", "fit", "care")) { toggle() }
            }
        }
    }
    if (pending.isNotEmpty()) {
        val available = chosen.filterNot { books && it.libStock == "借出" && pending !in listOf("常读", "未读") }
        AlertDialog(onDismissRequest = { pending = "" }, title = { Text("批量$pending") },
            text = { Text("确认更新 ${available.size} 项？" + if (available.size < chosen.size) "已借出的图书会跳过，请先登记归还。" else "") },
            dismissButton = { TextButton({ pending = "" }) { Text("取消") } },
            confirmButton = { TextButton(enabled = available.isNotEmpty(), onClick = {
                for (row in available) {
                    val update = row.libCopy()
                    when (pending) {
                        "归档" -> update.put("archived", true)
                        "恢复" -> {
                            update.put("archived", false).remove("archiveReason")
                            if (books) update.libStates("在家") else update.put("fit", "待复查").remove("fitCheckedAt")
                        }
                        "常读", "未读" -> update.libStates(reading = pending)
                        "在家", "暂收起" -> update.libStates(stock = pending)
                        "待复查" -> update.put("fit", pending).remove("fitCheckedAt")
                        else -> update.put("care", pending)
                    }
                    save(kind, update, false)
                }
                pending = ""
                finish()
            }) { Text("确认") } })
    }
}
