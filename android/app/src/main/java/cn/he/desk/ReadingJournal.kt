@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package cn.he.desk

import android.app.DatePickerDialog
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate

private val journalPaper = Brush.linearGradient(listOf(Color(0xfffffcf5), Color(0xfff9efe3)))
private val journalLight = Color(0xfffff8ee)
private val journalText = Color(0xff5f5146)
private val journalSources = listOf("自有" to "家中藏书", "借阅" to "借入", "图书馆" to "图书馆", "其他" to "其他")
private val journalProgress = listOf("读了一会儿", "读完了")
private val journalThemes = listOf("inherit" to "随书目主题", "" to "不关联") + treeTopics.map { it to it }
private val JSONObject.isbnKey get() = LibraryRules.isbn(lib("isbn"))
private val JSONObject.versionKey get() = JSONArray().put(isbnKey).put(lib("editionId")).toString()

@Composable private fun LibraryNav.journalEvents(): List<GrowthEvent> {
    val logs = ui.rows("reading")
    val books = ui.rows("books")
    val current = child
    return remember(logs, books, current) { growthEvents(logs, emptyList(), books.filter { it.liveRecord }, current) }
}

// A title, version and storage location can all be identical for several physical copies.
private fun copyChoices(books: List<JSONObject>, history: Boolean): List<Pair<String,String>> {
    val labels = books.associateWith { b ->
        val place = if (b.libArchived) "归档" else b.lib("position").ifBlank { if (history) b.libStock else "" }
        val parts = if (history) listOf(b.libName,place) else listOf(b.libName,b.lib("edition"),b.isbnKey.ifBlank { "ISBN 未登记" },place)
        parts.filter(String::isNotBlank).joinToString(" · ")
    }
    val groups = books.groupBy { labels[it] }
    return books.map { b ->
        val label = labels.getValue(b)
        val group = groups.getValue(label)
        val suffix = b.libId.takeLast(6)
        val unique = if (group.size == 1) "" else (if (history) " · " + b.isbnKey.ifBlank { "版本未登记" } else "") +
            " · 记录 " + if (group.count { it.libId.endsWith(suffix) } == 1) suffix else b.libId
        b.libId to label + unique
    }
}

@Composable private fun JournalDate(value: String, modifier: Modifier, choose: (String) -> Unit) {
    val context = LocalContext.current
    val day = if (value.isHouseDate()) LocalDate.parse(value) else houseDay()
    Row(modifier.treePanel(Color(0xfffffaf2),logEdge,16,0).heightIn(min = 44.dp).clickable {
        DatePickerDialog(context, { _, y, m, d -> choose(LocalDate.of(y,m+1,d).toString()) }, day.year,day.monthValue-1,day.dayOfMonth).show()
    }.padding(horizontal = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        TreeText(if (value.isHouseDate()) value.memoryDate() else "请选择日期", 14, logInk,true,Modifier.weight(1f))
        Picture(treeIcon("chevron-down"),Modifier.size(16.dp))
    }
}

@Composable private fun ReadingSelect(label: String, choices: List<Pair<String,String>>, value: String, change: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        TreeText(label,13,journalText,true)
        Box {
            Row(Modifier.fillMaxWidth().treePanel(Color(0xfffffcf7), logEdge, 11, 0).clickable { open = true }.heightIn(min = 46.dp).padding(start = 14.dp,end = 5.dp), verticalAlignment = Alignment.CenterVertically) {
                TreeText(choices.firstOrNull { it.first == value }?.second ?: "请选择",16,logInk,true,Modifier.weight(1f))
                Picture(treeIcon("chevron-down"),Modifier.size(15.dp))
            }
            DropdownMenu(open, { open = false }, modifier = Modifier.heightIn(max = 370.dp), containerColor = logMilk) {
                var query by remember { mutableStateOf("") }
                if (choices.size > 9) OutlinedTextField(query,{ query = it },Modifier.padding(6.dp),singleLine = true, label = { Text("搜索") })
                choices.filter { (key, text) -> key.isBlank() || text.contains(query, ignoreCase = true) }.forEach { (key, text) ->
                    DropdownMenuItem({ TreeText(text,14,if (key == value) logBlue else logInk,key == value) }, { open = false; change(key) })
                }
            }
        }
    }
}

@Composable private fun HistoryFilters(filters: LibForm, options: List<Pair<String,String>>, people: List<String>) {
    var selected by rememberSaveable { mutableIntStateOf(-1) }
    val compact = LocalConfiguration.current.screenWidthDp < 360
    val dateActive = listOf("from","to","mood").any { filters[it].isNotEmpty() }
    val bookActive = listOf("q","source").any { filters[it].isNotEmpty() }
    val labels = listOf("日期" to if (dateActive) "已选" else "全部",
        "书籍" to if (filters["book"].isEmpty()) (if (bookActive) "已选" else "全部") else options.firstOrNull { it.first == filters["book"] }?.second?.substringBefore(" · ").orEmpty(),
        "陪读者" to filters["person"].ifBlank { "全部" })
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(Modifier.fillMaxWidth(),horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            labels.forEachIndexed { i, (text,value) ->
                Row(Modifier.weight(1f).treePanel(if (i == selected) Color(0xffe7f2f4) else logMilk, if (i == selected) Color(0xffa8ccd0) else logEdge,22,0)
                    .heightIn(min = 44.dp).clickable { selected = if (selected == i) -1 else i }.padding(horizontal = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(3.dp, Alignment.CenterHorizontally),verticalAlignment = Alignment.CenterVertically) {
                    Picture(treeIcon(listOf("calendar","book-open","family")[i]),Modifier.size(if (compact) 14.dp else 16.dp))
                    TreeText("$text · $value",if (compact) 10 else 12,journalText,modifier = Modifier.weight(1f,fill = false),lines = 1)
                    TreeText("▾",10,journalText)
                }
            }
        }
        if (selected >= 0) key(selected) {
            val staged = libForm(filters.result())
            var error by remember { mutableStateOf("") }
            Column(Modifier.fillMaxWidth().treePanel().padding(12.dp),verticalArrangement = Arrangement.spacedBy(8.dp)) {
                when (selected) {
                    0 -> {
                        for ((field,label) in listOf("from" to "从","to" to "到")) Row(verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            TreeText(label,14,logInk); JournalDate(staged[field],Modifier.weight(1f)) { staged[field] = it }
                            TextButton({ staged[field] = "" }) { Text("清除") }
                        }
                        JournalSelect("孩子喜好 · " + staged["mood"].ifBlank { "全部" }, listOf("" to "全部") + LibraryRules.moods.map { it to it }) { staged["mood"] = it }
                    }
                    1 -> {
                        ReadingSelect("选择图书或版本",options,staged["book"]) { staged["book"] = it }
                        staged.field("q","搜索书名、共读人、备注")
                        JournalSelect("图书来源 · " + staged["source"].ifBlank { "全部" },listOf("" to "全部") + journalSources) { staged["source"] = it }
                    }
                    2 -> ReadingSelect("陪读者",listOf("" to "全部") + people.map { it to it },staged["person"]) { staged["person"] = it }
                }
                if (error.isNotBlank()) TreeText(error,13,Color(0xff9a3b2d))
                JournalButton("应用",Modifier.fillMaxWidth(),primary = true) {
                    if (staged["to"].isNotBlank() && staged["from"] > staged["to"]) error = "开始日期不能晚于结束日期。"
                    else {
                        for (field in listOf("book","from","to","mood","person","q","source")) filters[field] = staged[field]
                        selected = -1
                    }
                }
            }
        }
    }
}

@Composable internal fun LibraryNav.ReadingHistory() {
    WebTitle("我们的共读时光")
    val logs = journalEvents()
    val order = remember(logs) { growthOrdinals(logs) }
    val books = rows("books", true).filterNot { it.libSet }.associateBy { it.libId }
    val catalog = rows("editions",true).associateBy { it.libId }
    val versions = books.values.filter { it.isbnKey.isNotBlank() }.associateBy { "edition-${it.isbnKey}" } + catalog
    val options = listOf("" to "全部图书") + copyChoices(books.values.toList(),true) + versions.map { (key,b) -> key to "${b.libName} · 同版 ${b.isbnKey}" }
    val filters = libForm(JSONObject().put("book",id))
    val key = filters["book"]
    val copy = books[key]
    val edition = versions[key]
    val isbn = if (key.startsWith("edition-")) LibraryRules.isbn(key.removePrefix("edition-")) else edition?.isbnKey.orEmpty()
    val invalid = key.isNotBlank() && copy == null && edition == null && isbn.isEmpty()
    val canAdd = writable && !invalid && (key.isBlank() || copy?.liveRecord == true || catalog[key]?.liveRecord == true)
    val hasConditions = listOf("from","to","mood","person","q","source").any { filters[it].isNotBlank() } || key != id
    val matches = logs.filter { e ->
        val row = e.row
        val scope = when {
            key.isEmpty() -> true
            copy != null -> row.lib("editionId").isBlank() && row.lib("bookId") == key
            isbn.isNotEmpty() -> row.isbnKey == isbn
            else -> row.lib("editionId") == key
        }
        scope && !invalid && row.libMatches(filters["q"]) && (filters["mood"].isBlank() || row.lib("mood") == filters["mood"]) &&
            (filters["source"].isBlank() || row.lib("source").ifBlank { "自有" } == filters["source"]) &&
            (filters["person"].isBlank() || row.lib("caregiver") == filters["person"]) && e.date >= filters["from"] &&
            (filters["to"].isBlank() || e.date.isNotEmpty() && e.date <= filters["to"])
    }
    fun clear() {
        for (field in listOf("from","to","mood","person","q","source")) filters[field] = ""
        filters["book"] = if (invalid) "" else id
    }
    Column(Modifier.fillMaxSize().background(journalPaper)) {
        LazyColumn(Modifier.fillMaxWidth().weight(1f),contentPadding = PaddingValues(10.dp,16.dp),verticalArrangement = Arrangement.spacedBy(6.dp)) {
            item { Box(Modifier.padding(bottom = 6.dp)) { HistoryFilters(filters, options, logs.map { it.row.lib("caregiver") }.filter(String::isNotBlank).distinct().sorted()) } }
            if (key.isNotBlank() && !invalid) item {
                Row(Modifier.fillMaxWidth().background(Color(0xffe8f2f2),RoundedCornerShape(11.dp)).padding(10.dp,6.dp),verticalAlignment = Alignment.CenterVertically) {
                    val name = if (copy != null) options.first { it.first == key }.second else edition?.libName ?: isbn
                    TreeText(name + if (copy != null) " · 只看这册" else " · 已确认的同版共读",12,treeBlue,modifier = Modifier.weight(1f))
                    if (hasConditions) TextButton(::clear) { Text("清除条件") }
                }
            }
            if (matches.isEmpty()) item {
                Column(Modifier.fillMaxWidth().treePanel(Color(0xfffffcf6),logEdge,16).heightIn(min = 173.dp).padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp,Alignment.CenterVertically),horizontalAlignment = Alignment.CenterHorizontally) {
                    Picture("/assets/ui/ui-state-empty-reading.svg",Modifier.size(74.dp,57.dp))
                    TreeText(if (invalid) "筛选条件无法匹配" else "还没有符合条件的共读记录",18,logInk,true)
                    if (hasConditions || invalid) JournalButton("清除条件", click = ::clear)
                    if (!canAdd && writable) JournalButton("去书架选一本") { ui.go("books") }
                }
            }
            matches.groupBy { it.date }.forEach { (date,entries) ->
                item { HistoryDay(date) }
                items(entries,key = { it.row.libId }) { e -> HistoryRow(e,order[e],books[e.row.lib("bookId")],catalog[e.row.lib("editionId")]) }
            }
            if (matches.isNotEmpty()) item {
                JournalCaption("共读 ${matches.size} 次  ·  ${matches.sumOf { it.row.optInt("minutes") }} 分钟",Modifier.padding(start = 17.dp,top = 5.dp))
                TextButton({ ui.go("growth") }) { Text("成长树") }
            }
        }
        if (canAdd) Box(Modifier.fillMaxWidth().background(Color(0xfffff8ee)).padding(13.dp,9.dp)) {
            TreeButton("记一次共读",Modifier.fillMaxWidth().heightIn(min = 47.dp),treeIcon("book-open"),size = 21) {
                open("reading",if (copy == null && catalog[key] != null) "catalog:$key" else "new:$key")
            }
        }
    }
}

private fun Modifier.historyLine(marker: Boolean) = drawBehind {
    val x = 6.dp.toPx()
    drawLine(Color(0xffe0e1d5),Offset(x,-3.dp.toPx()),Offset(x,size.height+3.dp.toPx()),2.dp.toPx())
    if (marker) drawCircle(Color(0xff6f9dab),5.dp.toPx(),Offset(x,size.height/2))
}.padding(start = 17.dp)

@Composable private fun HistoryDay(date: String) {
    val day = date.takeIf { it.isHouseDate() }?.let(LocalDate::parse)
    val today = houseDay()
    val label = when (day) { null -> "日期未记录"; today -> "今天"; today.minusDays(1) -> "昨天"; else -> "更早" }
    Row(Modifier.historyLine(true),horizontalArrangement = Arrangement.spacedBy(9.dp),verticalAlignment = Alignment.CenterVertically) {
        TreeText(label,14,Color.White,true,Modifier.background(Color(0xff6294a4),RoundedCornerShape(16.dp)).padding(12.dp,3.dp))
        if (day != null) TreeText(date.memoryDate(day.year != today.year) + "（周${"一二三四五六日"[day.dayOfWeek.value-1]}）",12,journalText)
    }
}

@Composable private fun LibraryNav.HistoryRow(event: GrowthEvent, ordinal: Int?, physical: JSONObject?, edition: JSONObject?) {
    val r = event.row
    val current = physical ?: edition
    val stale = current != null && r.isbnKey != current.isbnKey
    val photo = r.lib("photo").ifBlank { if (!stale) current.gText("photo") else "" }
    val mood = r.lib("mood")
    val liked = mood == "喜欢" || mood == "很喜欢"
    val progress = r.lib("progress").ifBlank { "进度未记录" }
    Row(Modifier.fillMaxWidth().historyLine(false).treePanel(Color(0xfffffbf4),logEdge,14).clickable { open("reading",r.libId) }.padding(8.dp),
        horizontalArrangement = Arrangement.spacedBy(9.dp), verticalAlignment = Alignment.CenterVertically) {
        val cover = Modifier.size(78.dp).clip(RoundedCornerShape(8.dp)).background(Color(0xfff6e9d8))
            .then(if (!stale && physical?.liveRecord == true) Modifier.clickable(onClickLabel = "查看图书") { open("detail",physical.libId) } else Modifier)
        if (photo.isNotEmpty()) Picture(photo,cover) else Column(cover,horizontalAlignment = Alignment.CenterHorizontally,verticalArrangement = Arrangement.Center) {
            Picture(treeIcon("book-closed"),Modifier.size(21.dp)); TreeText("封面未记录",9)
        }
        Column(Modifier.weight(1f),verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                TreeText(event.caption,14,Color(0xff3c3026),true,Modifier.weight(1f))
                if (event.topic in treeTopics) HistoryBadge(event.topic,leafArt,true)
                TreeText("›",18)
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(5.dp),verticalArrangement = Arrangement.spacedBy(4.dp)) {
                HistoryBadge(progress,treeIcon("book-open"),progress == "读完了")
                if (r.lib("source").isNotBlank() && r.lib("source") != "自有") HistoryBadge(r.lib("source"))
                if (stale) HistoryBadge(if (r.isbnKey.isBlank()) "版本未记录" else "历史版本")
                if (ordinal != null) HistoryBadge("同日记录 $ordinal")
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(7.dp),verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) { Picture(treeIcon("user"),Modifier.size(14.dp)); TreeText(r.lib("caregiver").ifBlank { "陪读者未记" },11) }
                Box {
                    TreeText((if (liked) "♥ " else "♡ ") + mood.ifBlank { "喜好未记录" },11,if (liked) Color(0xffa84d44) else journalText,
                        modifier = Modifier.background(if (liked) Color(0xfffce2d9) else Color(0xffefe8df),RoundedCornerShape(11.dp)).padding(6.dp,1.dp))
                    if (mood == "很喜欢") Picture(treeArt("m29-reading-joy"), Modifier.align(Alignment.TopEnd).offset(7.dp,(-4).dp).size(13.dp))
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Picture(treeIcon("clock"),Modifier.size(14.dp)); TreeText(if (r.optInt("minutes") > 0) "${r.optInt("minutes")}分钟" else "未记录",11)
                }
            }
        }
    }
}

@Composable private fun HistoryBadge(text: String, image: String? = null, green: Boolean = false) {
    Box {
        Row(Modifier.background(if (green) Color(0xffe6eee0) else Color(0xffe5eff2),RoundedCornerShape(11.dp)).padding(6.dp,1.dp),
            horizontalArrangement = Arrangement.spacedBy(3.dp),verticalAlignment = Alignment.CenterVertically) {
            if (image != null) Picture(image,Modifier.size(13.dp))
            TreeText(text,11,if (green) Color(0xff41634d) else Color(0xff3e6271))
        }
        if (text == "读完了") Picture(treeArt("m29-reading-done"), Modifier.align(Alignment.TopEnd).offset(7.dp,(-4).dp).size(13.dp))
    }
}

@Composable internal fun LibraryNav.ReadingEditor() {
    WebTitle("记录这次共读")
    val fresh = id == "new" || id.startsWith("new:") || id.startsWith("catalog:")
    val logs = journalEvents()
    val event = if (fresh) null else logs.firstOrNull { it.row.libId == id }
    val ordinal = remember(logs,event) { event?.let { growthOrdinals(logs)[it] } }
    var edit by rememberSaveable { mutableStateOf(fresh) }
    var reset by rememberSaveable { mutableIntStateOf(0) }
    BackHandler(!fresh && edit && writable) { edit = false }
    key(edit,reset) {
        Column(Modifier.fillMaxSize().background(journalPaper).verticalScroll(rememberScrollState()).padding(12.dp),verticalArrangement = Arrangement.spacedBy(6.dp)) {
            when {
                fresh && !writable -> TreeText("当前角色仅可查看记录",16)
                !fresh && event == null -> RecordUnavailable("这条共读记录已不存在","返回共读记录", pop)
                !edit || !writable -> ReadingDetails(requireNotNull(event),ordinal) { edit = true }
                else -> ReadingForm(event,ordinal,{ edit = false },{ reset++ })
            }
        }
    }
}

@Composable private fun ReadingHero(old: JSONObject?, target: JSONObject?, ordinal: Int?, change: (() -> Unit)? = null) {
    val same = old == null || target != null && target.lib("name").trim() == old.lib("name").trim() && target.isbnKey == old.isbnKey
    val photo = old.gText("photo").ifBlank { if (same) target.gText("photo") else "" }
    val name = old.gText("name").ifBlank { target.gText("name") }
    Row(Modifier.fillMaxWidth().padding(bottom = 2.dp).clip(RoundedCornerShape(17.dp))
        .background(Brush.horizontalGradient(listOf(Color(0xfff2d9ba), Color(0xfffaecd7)))).padding(horizontal = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(9.dp),verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(90.dp,66.dp).shadow(3.dp,RoundedCornerShape(7.dp)).background(Color(0xfff6e4cb)),contentAlignment = Alignment.Center) {
            if (photo.isNotEmpty()) Picture(photo,Modifier.matchParentSize()) else Picture(treeIcon("book-open"),Modifier.size(20.dp))
        }
        Column(Modifier.weight(1f)) {
            TreeText(if (name.isBlank()) "选择一本书" else "《${name.removeSurrounding("《","》")}》",17,Color(0xff30291f),true)
            if (old == null && target != null && target.isbnKey.isNotBlank()) TreeText("ISBN ${target.isbnKey}",12)
            if (ordinal != null) HistoryBadge("同日记录 $ordinal")
            if (change != null) Box(Modifier.heightIn(min = 44.dp).clickable(onClick = change),contentAlignment = Alignment.CenterStart) { TreeText("更换图书或来源",12) }
        }
        Picture(treeArt("m30-reading-shelf"),Modifier.align(Alignment.Bottom).size(62.dp,40.dp))
    }
}

@Composable private fun LibraryNav.ReadingTheme(theme: String) {
    if (theme in treeTopics) MemoryTopicLink(theme) { ui.go("growth/nodes/$it") } else TreeText("未关联成长主题",14)
}

@Composable private fun LibraryNav.ReadingDetails(event: GrowthEvent, ordinal: Int?, edit: () -> Unit) {
    val row = event.row
    val outside = row.lib("editionId")
    val target = if (outside.isNotEmpty()) item("editions",outside) else item("books",row.lib("bookId"))
    ReadingHero(row,target,ordinal)
    val summary = listOf("共读日期" to when { event.date.isNotBlank() -> event.date.memoryDate(); row.lib("date").isBlank() -> ""; else -> "日期待核对" },
        "图书来源" to row.lib("source").ifBlank { "自有" },"阅读进度" to row.lib("progress"),"孩子喜好" to row.lib("mood"),
        "时长" to (if (row.optInt("minutes") > 0) "${row.optInt("minutes")} 分钟" else ""), "陪读者" to row.lib("caregiver"))
    Column(Modifier.fillMaxWidth().treePanel(journalLight,logEdge,12,0).padding(11.dp,8.dp)) {
        summary.forEachIndexed { index, (key,value) ->
            if (index > 0) HorizontalDivider(color = Color(0xffeee0d0))
            Row(Modifier.fillMaxWidth().padding(vertical = 5.dp)) {
                TreeText(key,15,logInk,true,Modifier.width(105.dp)); TreeText(value.ifBlank { "未记录" },15,Color(0xff624e44))
            }
        }
    }
    listOf("家长评价" to row.lib("parentReview"),"页码、角色与趣事" to row.libLine("pages","characters","notes"),"关联成长主题" to "").forEach { (title,value) ->
        if (value.isNotBlank() || title == "关联成长主题") Column(Modifier.fillMaxWidth().treePanel().padding(12.dp),verticalArrangement = Arrangement.spacedBy(5.dp)) {
            TreeText(title,16,logInk,true)
            if (value.isNotBlank()) TreeText(value,14) else ReadingTheme(event.topic)
        }
    }
    if (writable) TreeButton("编辑记录",Modifier.fillMaxWidth(),treeIcon("edit"),size = 17,click = edit)
}

@Composable private fun ReadingFold(title: String, icon: String, optional: Boolean = false, start: Boolean = false,
    body: @Composable ColumnScope.() -> Unit) {
    var expanded by rememberSaveable { mutableStateOf(start) }
    Column(Modifier.fillMaxWidth().treePanel(journalLight,Color(0xffeddfce),11,0)) {
        Row(Modifier.fillMaxWidth().clickable { expanded = !expanded }.heightIn(min = 46.dp).padding(horizontal = 10.dp),
            verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            Picture(icon,Modifier.size(19.dp)); TreeText(title,14,logInk,true)
            if (optional) TreeText("·  选填",11,journalText)
            Spacer(Modifier.weight(1f)); Picture(treeIcon(if (expanded) "chevron-up" else "chevron-down"),Modifier.size(16.dp))
        }
        if (expanded) Column(Modifier.padding(start = 11.dp,end = 11.dp,top = 3.dp,bottom = 11.dp),verticalArrangement = Arrangement.spacedBy(8.dp),content = body)
    }
}

@Composable private fun ReadingRow(icon: String, title: String, content: @Composable RowScope.() -> Unit) {
    Row(Modifier.fillMaxWidth().treePanel(Color(0xfffbf4e9),Color(0xfff0e5d5),11,0).padding(11.dp,5.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),verticalAlignment = Alignment.CenterVertically) {
        Picture(treeIcon(icon),Modifier.size(18.dp)); TreeText(title,13,logInk,true,Modifier.width(76.dp)); content()
    }
}

@Composable private fun ReadingOptions(form: LibForm) {
    ReadingRow("calendar","共读日期") { JournalDate(form["date"],Modifier.weight(1f)) { form["date"] = it } }
    ReadingRow("book-open","阅读进度") {
        journalProgress.forEach { value ->
            val active = form["progress"] == value
            Row(Modifier.weight(1f).treePanel(if (active) Color(0xffe3eff1) else Color(0xfffff9ef),if (active) logBlue else logEdge,14,0)
                .semantics { selected = active }.clickable(role = Role.RadioButton) { form["progress"] = value }.heightIn(min = 44.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp,Alignment.CenterHorizontally),verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(13.dp).border(1.dp,if (active) logBlue else Color(0xffbf9982),RoundedCornerShape(50)).padding(3.dp)
                    .background(if (active) logBlue else Color.Transparent,RoundedCornerShape(50)))
                TreeText(value,12,if (active) logBlue else journalText,true)
            }
        }
    }
    Row(Modifier.padding(top = 2.dp),verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Picture("/assets/decorations/decoration-heart.svg",Modifier.size(18.dp)); TreeText("孩子的喜欢程度",15,logInk,true); TreeText("（选填）",11,journalText)
    }
    val colors = listOf(Color(0xfff9dbd6),Color(0xfffae8ce),Color(0xffdbeaf4),Color(0xffeee5f3))
    val icons = listOf("heart","star","cloud","thought")
    for (indices in icons.indices.chunked(2)) Row(Modifier.fillMaxWidth(),horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        indices.forEach { i ->
            val value = LibraryRules.moods[i]
            val active = form["mood"] == value
            val shape = RoundedCornerShape(14.dp)
            Row(Modifier.weight(1f).clip(shape).background(colors[i]).border(if (active) 2.dp else 1.dp,if (active) logBlue else logMilk,shape)
                .semantics { selected = active }.clickable(role = Role.RadioButton) { form["mood"] = value }.heightIn(min = 50.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp,Alignment.CenterHorizontally),verticalAlignment = Alignment.CenterVertically) {
                Picture(treeArt("m30-mood-${icons[i]}"),Modifier.size(45.dp)); TreeText(value,17,logInk,true)
            }
        }
    }
    if (form["progress"].isNotBlank() || form["mood"].isNotBlank()) Row(Modifier.fillMaxWidth(),horizontalArrangement = Arrangement.End) {
        if (form["progress"].isNotBlank()) TextButton({ form["progress"] = "" }) { TreeText("清除进度",12,treeBlue) }
        if (form["mood"].isNotBlank()) TextButton({ form["mood"] = "" }) { TreeText("清除喜好",12,treeBlue) }
    }
    ReadingFold("时长与陪读者",treeIcon("clock"),true) {
        form.field("minutes","时长（分钟，可留空）",4); form.field("caregiver","陪读者",40)
    }
    ReadingFold("家长评价",treeIcon("edit"),true) { form.field("parentReview","家长评价",1200,2) }
    ReadingFold("页码、角色与趣事",treeIcon("book-open"),true) {
        form.field("pages","页码",80); form.field("characters","角色",120); form.field("notes","这次的趣事",1600,3)
    }
}

@Composable private fun LibraryNav.ReadingForm(event: GrowthEvent?, ordinal: Int?, view: () -> Unit, reload: () -> Unit) {
    val old = event?.row
    val draft = old?.libCopy() ?: JSONObject().put("date",LibraryRules.today()).put("childId",child)
    if (!draft.has("growthTheme")) draft.put("growthTheme","inherit")
    val form = libForm(draft)
    val original = rememberSaveable { old?.toString().orEmpty() }
    val initialChild = rememberSaveable { child }
    var source by rememberSaveable { mutableStateOf(old.gText("source").ifBlank {
        when { old.gText("editionId").isNotBlank() -> "借阅"; id.startsWith("catalog:") -> ""; else -> "自有" }
    }) }
    var choice by rememberSaveable { mutableStateOf(if (old == null) id.substringAfter(':',"") else old.lib("editionId").ifBlank { old.lib("bookId") }) }
    val owned = source == "自有"
    val pool = rows(if (owned) "books" else "editions").filterNot { it.libSet }
    val current = pool.firstOrNull { it.libId == choice }
    val same = old != null && choice.isNotBlank() && choice == old.lib(if (owned) "bookId" else "editionId")
    var shown by rememberSaveable(choice) { mutableStateOf(current?.versionKey) }
    var showSource by rememberSaveable { mutableStateOf(source.isBlank() || !same && current == null) }
    var error by rememberSaveable { mutableStateOf("") }
    var changed by rememberSaveable { mutableStateOf(false) }
    val differentEdition = !same && current != null && current.versionKey != shown
    val stale = changed || original != old?.toString().orEmpty()
    fun unchanged(): Boolean {
        if (!writable || child != initialChild) { error = "宝宝资料或权限已变化，请重新打开共读。"; return false }
        if (old != null && ui.store.rows("reading").firstOrNull { it.libId == old.libId && it.liveRecord }?.toString() != original) {
            ui.refresh(); changed = true; return false
        }
        return true
    }
    ReadingHero(if (same || old != null && choice.isBlank() && old.lib("editionName").isNotBlank()) old else null,
        current,ordinal, if (showSource) null else ({ showSource = true }))
    if (showSource) ReadingFold("图书与来源",treeIcon("book-closed"),start = true) {
        ReadingSelect("图书来源",listOf("" to "请选择来源") + journalSources,source) {
            if ((it == "自有") != owned) choice = ""
            source = it
        }
        val history = if (same && current == null) listOf(choice to (old.gText("name") + if (owned) "（历史藏书）" else "（历史书目）")) else emptyList()
        val choices = listOf("" to if (owned) "请选择" else "登记新书目") + copyChoices(pool,false) + history
        ReadingSelect(if (owned) "家中单册" else "馆外书目",choices,choice) { choice = it }
        if (!owned) {
            if (choice.isBlank()) { form.field("editionName","馆外书名"); form.field("editionIsbn","ISBN（可留空）",25) }
            JournalCaption("馆外共读只记书目和共读，不会登记为藏书或账目。")
        }
    }
    ReadingOptions(form)
    ReadingFold("关联成长主题","/assets/decorations/decoration-sprout.svg") {
        val theme = if (form["growthTheme"] == "inherit") (if (same && old?.has("tag") == true) old.lib("tag") else current.gText("tag")) else form["growthTheme"]
        ReadingTheme(theme)
        ReadingSelect("主题",journalThemes,form["growthTheme"]) { form["growthTheme"] = it }
    }
    if (error.isNotBlank()) TreeText(error,13,Color(0xff983b2c))
    if (stale) {
        TreeText("这次共读已有更新，输入仍保留。请核对后重新加载。",13)
        JournalButton("重新加载最新记录", click = reload)
    }
    if (differentEdition && current != null) {
        TreeText("所选图书版次已更新，请核对 ${current.libLine("name","edition","isbn")}。",13)
        JournalButton("确认所选新版次") { shown = current.versionKey; error = "" }
    }
    TreeButton("保存共读记录",Modifier.fillMaxWidth(),treeIcon("save"),size = 17,enabled = !stale && !differentEdition) saveReading@{
        if (!unchanged()) return@saveReading
        val row = form.result()
        val minutes = row.lib("minutes").toIntOrNull()
        error = when {
            source !in LibraryRules.sources -> "请选择图书来源"
            !LibraryRules.validDate(row.lib("date")) -> "请填写有效的共读日期"
            row.lib("minutes").isNotBlank() && (minutes == null || minutes !in 1..1440) -> "时长可留空，填写时应为 1 至 1440 分钟"
            row.lib("progress").isNotEmpty() && row.lib("progress") !in journalProgress -> "请重新选择阅读进度"
            row.lib("mood").isNotEmpty() && row.lib("mood") !in LibraryRules.moods -> "请重新选择孩子喜好"
            else -> ""
        }
        if (error.isNotBlank()) return@saveReading
        row.put("minutes", minutes ?: JSONObject.NULL).put("readingEntry",1).put("source",source)
        if (row.lib("growthTheme") == "inherit") row.remove("growthTheme")
        for (field in listOf("editionId","bookId","viewedEdition","editionName","editionIsbn")) row.remove(field)
        if (choice.isBlank() && !owned) {
            val isbn = LibraryRules.isbn(form["editionIsbn"])
            val name = form["editionName"].trim()
            if (name.isBlank() || isbn.isBlank() && form["editionIsbn"].isNotBlank()) {
                error = "请填写馆外书名和有效 ISBN，号码可留空"; return@saveReading
            }
            row.put("editionName",name).put("editionIsbn",isbn).put("name",name).put("isbn",isbn).remove("tag")
        } else {
            row.put(if (owned) "bookId" else "editionId",choice)
            if (!same) {
                val latest = ui.store.rows(if (owned) "books" else "editions").firstOrNull { it.libId == choice && it.liveRecord && !it.libSet }
                if (latest == null) { showSource = true; error = "请先选择一本可读的单册"; return@saveReading }
                if (latest.versionKey != shown) { ui.refresh(); error = "请核对所选图书版次。"; return@saveReading }
                for (field in listOf("name","tag","isbn")) row.put(field,latest.lib(field))
                row.put("viewedEdition",latest.versionKey)
            }
        }
        val before = ui.rows("reading")
        save("reading",row,back = false)
        if (ui.rows("reading") !== before && ui.rows("reading").any { it.liveRecord && it.libId == row.libId }) pop()
        else error = "未能确认保存，输入仍保留，请重试。"
    }
    if (old != null) Row(Modifier.fillMaxWidth(),verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.SpaceBetween) {
        if (!stale) LibConfirm("删除记录","删除这次共读？成长树会同步变化。") {
            if (unchanged()) {
                ui.remove("reading",old.libId)
                if (ui.rows("reading").none { it.libId == old.libId && it.liveRecord }) pop() else error = "删除未完成，请重试。"
            }
        }
        JournalButton("查看记录",click = view)
    }
    Row(Modifier.fillMaxWidth(),horizontalArrangement = Arrangement.SpaceBetween) {
        Picture(treeArt("m30-footer-closed"),Modifier.size(74.dp,62.dp)); Picture(treeArt("m30-footer-open"),Modifier.size(80.dp,62.dp))
    }
}
