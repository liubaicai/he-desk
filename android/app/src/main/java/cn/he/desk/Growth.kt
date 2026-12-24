package cn.he.desk

import android.app.DatePickerDialog
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import org.json.JSONObject
import java.time.LocalDate

internal val growthInk = Color(0xFF235267)
internal val growthCream = Color(0xFFFFF8EF)
internal val growthShape = RoundedCornerShape(18.dp)

@Composable
internal fun GrowthCard(modifier: Modifier = Modifier, tint: Color = growthCream, content: @Composable ColumnScope.() -> Unit) {
    Surface(modifier.fillMaxWidth(), shape = growthShape, color = tint, contentColor = growthInk, shadowElevation = 2.dp) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp), content = content)
    }
}

@Composable
internal fun GrowthOptions(labels: List<String>, selected: String, change: (String) -> Unit) {
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        labels.forEach { label -> FilterChip(label == selected, { change(label) }, { Text(label) }) }
    }
}

@Composable
internal fun GrowthInput(label: String, value: String, limit: Int = 140, money: Boolean = false, multiline: Boolean = false, change: (String) -> Unit) {
    OutlinedTextField(value, { if (it.length <= limit || it.length < value.length) change(it) }, Modifier.fillMaxWidth(),
        label = { Text(label) }, minLines = if (multiline) 3 else 1, singleLine = !multiline,
        keyboardOptions = KeyboardOptions(keyboardType = if (money) KeyboardType.Decimal else KeyboardType.Text))
}

@Composable
internal fun GrowthDate(title: String, value: String, clear: Boolean = true, change: (String) -> Unit) {
    val context = LocalContext.current
    Row(verticalAlignment = Alignment.CenterVertically) {
        OutlinedButton({
            val d = if (value.isHouseDate()) LocalDate.parse(value) else houseDay()
            DatePickerDialog(context, { _, y, m, day -> change(LocalDate.of(y, m + 1, day).toString()) }, d.year, d.monthValue - 1, d.dayOfMonth).show()
        }, Modifier.weight(1f)) { Text("$title  ${value.ifBlank { "请选择" }}") }
        if (clear && value.isNotEmpty()) TextButton({ change("") }) { Text("清空") }
    }
}

@Composable
internal fun GrowthDelete(label: String, name: String, remove: () -> Unit) {
    var confirm by remember { mutableStateOf(false) }
    TextButton({ confirm = true }) { Text(label, color = MaterialTheme.colorScheme.error) }
    if (confirm) AlertDialog(onDismissRequest = { confirm = false }, title = { Text("确认${label}？") },
        text = { Text(name) }, confirmButton = { Button({ confirm = false; remove() }) { Text("确认删除") } },
        dismissButton = { TextButton({ confirm = false }) { Text("取消") } })
}

@Composable
internal fun GrowthPhoto(path: String, modifier: Modifier) {
    var large by remember { mutableStateOf(false) }
    Picture(path, modifier.clip(growthShape).clickable { large = true })
    if (large) Dialog({ large = false }) {
        Surface(shape = growthShape) {
            Column { Picture(path, Modifier.fillMaxWidth().fillMaxHeight(.72f)); TextButton({ large = false }) { Text("关闭照片") } }
        }
    }
}

internal val GrowthEvent.observationLabel get() = if (row.gText("evidence") == "observed") "观察到" else status
internal val GrowthEvent.bookRoute get() = book?.let { if (row.gText("editionId").isBlank()) "books/detail/${it.gId}" else "books/catalog/${it.gId}" }
internal val GrowthEvent.caption get() = if (title.startsWith('《') && title.endsWith('》')) title else "《$title》"
internal val treeTopics = growthThemes + "自然观察"

@Composable internal fun RecordUnavailable(message: String, button: String, back: () -> Unit) {
    Column(Modifier.fillMaxWidth().treePanel(Color(0xfffffcf6),Color(0xffefd6c0),16).heightIn(min = 160.dp).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp,Alignment.CenterVertically),horizontalAlignment = Alignment.CenterHorizontally) {
        TreeText(message,18,Color(0xff253f4d),true)
        TreeButton(button,Modifier.widthIn(min = 84.dp),click = back)
    }
}

// Resolve the historical edition separately from the theme inherited from a book. A renamed
// or replaced book must not lend the old reading its new cover or a link to a different edition.
private fun GrowthEvent.exactEdition(editions: Map<String, JSONObject>): GrowthEvent {
    if (!reading) return this
    val edition = row.gText("editionId")
    val candidate = if (edition.isNotBlank()) editions[edition] else book
    val exact = candidate?.takeIf {
        !it.optBoolean("deleted") && it.gText("format") != "set" && row.gText("name").isNotBlank() &&
            it.gText("name").trim() == row.gText("name").trim() && LibraryRules.isbn(row.gText("isbn")) == LibraryRules.isbn(it.gText("isbn"))
    }
    return copy(book = exact)
}

internal fun growthOrdinals(events: List<GrowthEvent>): Map<GrowthEvent, Int> = buildMap {
    val grouped = events.filter { it.date.isNotBlank() }.groupBy { e ->
        val r = e.row
        if (e.reading) {
            val edition = r.gText("editionId")
            val id = edition.ifBlank { r.gText("bookId") }
            if (id.isBlank()) null else listOf("reading", e.date, edition.isNotBlank().toString(), id, LibraryRules.isbn(r.gText("isbn")))
        } else if (r.gText("name").isBlank()) null else listOf("observation", e.date, e.title, e.topic, r.gText("evidence"))
    }
    grouped.forEach { (key, rows) -> if (key != null && rows.size > 1) rows.forEachIndexed { i, event -> put(event, i + 1) } }
}

internal data class MemoryFilter(val month: String, val theme: String, val type: String) {
    val isEmpty get() = month.isBlank() && theme.isBlank() && type == "全部"
    fun accepts(e: GrowthEvent) = (theme.isBlank() || e.tag == theme) && e.date.startsWith(month) && (type == "全部" || e.reading == (type == "共读"))
}

@Composable
fun GrowthScreen(ui: Desk) {
    val child = ui.childId
    val reading = ui.rows("reading")
    val notes = if (ui.readOnly) emptyList() else ui.rows("observations")
    val books = ui.rows("books")
    val editions = ui.rows("editions")
    val events = remember(child, reading, notes, books, editions) {
        val byId = editions.filter { it.liveRecord }.associateBy { it.gId }
        growthEvents(reading, notes, books.filter { it.liveRecord }, child).map { it.exactEdition(byId) }
    }
    val numbering = remember(events) { growthOrdinals(events) }
    val start = ui.route.substringAfter('/', "")
    val entry = when (start.substringBefore('/')) {
        "nodes" -> start.substringAfter('/').takeIf { it in treeTopics } ?: "成长节点"
        "timeline" -> "成长回忆"
        "observations" -> if (start == "observations/new") "新增/" else "家长观察/${start.substringAfter('/')}"
        else -> "成长树"
    }
    var stack by rememberSaveable(child, start) { mutableStateOf(listOf(entry)) }
    var month by rememberSaveable(child) { mutableStateOf("") }
    var type by rememberSaveable(child) { mutableStateOf("全部") }
    var tag by rememberSaveable(child) { mutableStateOf("") }
    val filter = MemoryFilter(month, tag, if (ui.readOnly && type == "生活观察") "全部" else type)
    val holder = rememberSaveableStateHolder()
    fun token(i: Int) = "$child:${i}:${stack[i]}"
    fun push(page: String) {
        if (page == "成长回忆") { month = ""; type = "全部"; tag = "" }
        stack = stack + page
    }
    fun pop(depth: Int = 1) {
        val keep = (stack.size-depth).coerceAtLeast(0)
        for (i in keep..stack.lastIndex) holder.removeState(token(i))
        if (keep == 0) ui.back() else stack = stack.take(keep)
    }
    fun view(e: GrowthEvent) {
        if (e.reading) ui.go("books/reading/${e.row.gId}") else push("家长观察/${e.row.gId}")
    }
    val page = stack.last().substringBefore('/')
    val selected = stack.last().substringAfter('/', "")
    val previous = stack.getOrNull(stack.lastIndex-1)
    val event = events.firstOrNull { !it.reading && it.row.gId == selected }
    val depth = if (page == "编辑观察" && previous == "家长观察/$selected") 2 else 1
    BackHandler(stack.size > 1) { pop() }
    WebTitle(when(page) {
        "成长树" -> "宝贝的成长树"
        "新增", "编辑观察" -> "记下一点小成长"
        else -> page
    })
    holder.SaveableStateProvider(token(stack.lastIndex)) {
        when (page) {
            "成长树" -> GrowthHome(ui, events, ::push, ::view)
            "成长节点" -> Box(Modifier.fillMaxSize().background(treePaper).padding(12.dp)) {
                RecordUnavailable("没有这个主题","回成长树") { ui.go("growth") }
            }
            "成长回忆" -> GrowthMemories(ui, events, numbering, filter, {
                month = it.month; type = it.type; tag = it.theme
            }, ::push, ::view)
            "新增", "编辑观察", "家长观察" -> {
                if (ui.readOnly || page != "新增" && event == null) {
                    Column(Modifier.fillMaxSize().background(treePaper).padding(12.dp)) {
                        RecordUnavailable(if (ui.readOnly) "这条观察不可查看或修改" else "未找到这条观察", "返回来源") { pop() }
                    }
                } else {
                    val fromTimeline = stack.getOrNull(stack.lastIndex-depth) == "成长回忆"
                    GrowthObservation(ui, if (page == "新增") null else event, page != "家长观察",
                        selected.takeIf { it in treeTopics }.orEmpty(), event?.let { numbering[it] },
                        fromTimeline && event != null && !filter.accepts(event), ::push, onDelete = { pop(depth) }) { saved ->
                        val row = GrowthEvent(saved, false, saved.gText("tag"), null)
                        when {
                            page == "新增" && previous == "成长树" -> {
                                pop()
                                push(if (selected in growthThemes) selected else "成长回忆")
                            }
                            page == "新增" && fromTimeline && !filter.accepts(row) -> { pop(); view(row) }
                            else -> pop(depth)
                        }
                    }
                }
            }
            else -> GrowthNode(ui, page, events.filter { it.tag == page || it.topic == page }, numbering, ::push, ::view)
        }
    }
}
