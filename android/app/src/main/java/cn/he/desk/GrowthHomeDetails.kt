@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package cn.he.desk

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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.YearMonth

private val meanings = listOf("听、说与亲子阅读中的表达。", "分类、记忆、探索和理解周围事物。", "在故事与生活中辨认和表达情绪。",
    "用听、看、触摸等方式感受生活。", "记录生活自理、习惯和日常小事。", "从音乐、绘画和手作体验表达。", "留意身边植物与季节的变化。")
internal fun String.memoryDate(year: Boolean = true): String {
    if (!isHouseDate()) return "日期未填"
    val d = LocalDate.parse(this)
    return (if (year) "${d.year}年" else "") + "${d.monthValue}月${d.dayOfMonth}日"
}

@Composable private fun TreeRefresh(ui: Desk, title: String) {
    val scope = rememberCoroutineScope()
    var status by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp, Alignment.CenterHorizontally)) {
        TreeButton(title, Modifier.widthIn(min = 72.dp), primary = false, size = 12, enabled = !busy, ink = treeBrown) {
            busy = true
            status = "正在读取最新成长记录…"
            scope.launch {
                try {
                    val success = ui.store.addresses().isEmpty() || ui.store.sync().startsWith("已同步")
                    ui.refresh()
                    status = if (success) "已重新核对来源。" else "没能读取最新资料，仍显示上次加载的记录。可再试一次。"
                } finally { busy = false }
            }
        }
        if (status.isNotEmpty()) TreeText(status, 11)
    }
}

@Composable internal fun GrowthNode(ui: Desk, topic: String, rows: List<GrowthEvent>, numbers: Map<GrowthEvent, Int>,
    push: (String) -> Unit, view: (GrowthEvent) -> Unit) {
    val focus = topic == "自然观察"
    val tag = if (focus) "感官" else topic
    val related = rows.filter { it.bookRoute != null }.distinctBy { it.bookRoute }
    var expanded by rememberSaveable { mutableStateOf(false) }
    LazyColumn(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xfff7e9db), Color(0xfffff8f1), Color(0xfffff2e4)))),
        contentPadding = PaddingValues(bottom = 18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            Box(Modifier.fillMaxWidth().height(73.dp)) {
                Picture(treeArt("m31-growth-frame"), Modifier.width(61.dp).aspectRatio(162f/193f))
                Picture(treeArt("m31-growth-shelf"), Modifier.align(Alignment.TopEnd).offset(y = (-45).dp).width(137.dp).aspectRatio(359f/241f))
                Picture(treeArt("m31-growth-book"), Modifier.align(Alignment.TopCenter).offset(y = (-40).dp).width(144.dp).requiredHeight(84.dp))
                TreeText("成长节点详情", 24, bold = true, modifier = Modifier.align(Alignment.BottomCenter), height = 30)
            }
        }
        item {
            Column(Modifier.padding(horizontal = 22.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                Box(contentAlignment = Alignment.CenterStart) {
                    Row(Modifier.fillMaxWidth().background(Brush.horizontalGradient(listOf(Color(0xffe8eff0), Color(0xffd5e3e7))), RoundedCornerShape(14.dp))
                        .heightIn(min = 39.dp).padding(start = 30.dp, end = 8.dp, top = 4.dp, bottom = 4.dp),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                        TreeText(topic, 20, bold = true)
                        TreeBadges(rows.treeLabels(detail = true), detail = true)
                    }
                    Picture(treeArt("m31-status-leaves"), Modifier.offset(x = (-11).dp).size(41.dp, 42.dp))
                }
                TreeText(meanings[treeTopics.indexOf(topic)], 15, Color(0xff6c4937), true, Modifier.padding(horizontal = 8.dp))
                Row(Modifier.fillMaxWidth().background(Color(0xfffaecd7), RoundedCornerShape(12.dp)).heightIn(min = 29.dp).padding(8.dp,3.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    TreeText("i", 12, Color.White, true, Modifier.background(Color(0xffefb957), RoundedCornerShape(50)).size(16.dp), height = 16, align = TextAlign.Center)
                    TreeText("节点不代表能力掌握，仅记录孩子在这方面的经历。", 11, Color(0xff71462e))
                }
            }
        }
        if (rows.isEmpty()) item {
            Column(Modifier.padding(horizontal = 13.dp).fillMaxWidth().treePanel(Color(0xfffffbf5), Color(0xffefdbcc),14).padding(16.dp),
                horizontalAlignment = Alignment.CenterHorizontally) {
                Picture(treeTopicArt(tag), Modifier.align(Alignment.Start).size(56.dp))
                TreeText("尚待探索", 17, bold = true)
                TreeText(if (focus) "还没有归入自然观察的记录。把一次共读或生活发现归到这里，就能留下探索的足迹。" else "还没有可显示的来源。一次共读或生活小记录，就能留下探索的足迹。", 13, Color(0xff725b4e), align = TextAlign.Center, height = 20)
            }
        }
        items(rows, key = { "${it.reading}:${it.row.gId}" }) { e -> SourceCard(e, numbers[e]) { view(e) } }
        item {
            Column(Modifier.fillMaxWidth().padding(horizontal = 38.dp, vertical = 3.dp), verticalArrangement = Arrangement.spacedBy(8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                if (!ui.readOnly) TreeButton("添加生活观察", Modifier.fillMaxWidth(), treeIcon("add"), size = 17) { push("新增/$topic") }
                TreeButton("看看相关书籍", Modifier.fillMaxWidth(), treeIcon("book-open"), primary = false, size = 17, edge = Color(0xffc27853)) {
                    when {
                        related.size == 1 -> related.first().bookRoute?.let(ui::go)
                        related.isEmpty() && focus -> ui.go("books/home/$tag")
                        else -> expanded = !expanded
                    }
                }
                if (expanded && related.size != 1) Column(Modifier.fillMaxWidth().treePanel().padding(9.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (related.isEmpty()) {
                        TreeText(if (rows.any { it.reading }) "历史共读仍保留，没有可确认的当前版本。" else "还没有关联图书。", 13)
                        TreeButton("去书架找这类书", primary = false, size = 13) { ui.go("books/home/$tag") }
                    }
                    related.forEach { e ->
                        Row(Modifier.fillMaxWidth().clickable { e.bookRoute?.let(ui::go) }.heightIn(min = 46.dp), verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                            val cover = e.book.gText("photo")
                            Picture(cover.ifBlank { treeIcon("book-open") }, Modifier.size(43.dp))
                            Column(Modifier.weight(1f)) {
                                TreeText(e.title, 14, bold = true)
                                TreeText(if (e.row.gText("editionId").isBlank()) "家中藏书" else "馆外书目", 11)
                            }
                            TreeText("›", 18)
                        }
                    }
                }
                if (topic == "感官" && (!ui.readOnly || rows.any { it.topic == "自然观察" })) TreeButton("自然观察", Modifier.fillMaxWidth(), primary = false, size = 17) { push("自然观察") }
                TreeRefresh(ui, "刷新来源")
            }
        }
    }
}

@Composable private fun SourceCard(e: GrowthEvent, ordinal: Int?, view: () -> Unit) {
    val read = e.reading
    val r = e.row
    val note = r.gText("notes").ifBlank { if (!read) "没有填写观察详情" else r.gText("parentReview").ifBlank {
        listOf(r.gText("source"), r.gText("progress")).filter(String::isNotBlank).joinToString(" · ").ifBlank { "亲子共读记录" }
    } }
    val date = e.date.memoryDate(!e.date.startsWith(houseDay().year.toString()))
    val label = if (read) "共读" else if (r.gText("evidence") == "tried") "尝试过" else "生活中发现"
    Column(Modifier.padding(horizontal = 13.dp).fillMaxWidth().treePanel(Color(0xfffffbf5), Color(0xffefdbcc),14).padding(9.dp,7.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.background(if (read) Color(0xffe6eef0) else Color(0xfff8e5d8), RoundedCornerShape(14.dp)).padding(8.dp, 3.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                Picture(if (read) treeIcon("book-open") else treeArt("m32-status-binocular"), Modifier.size(19.dp))
                TreeText(if (read) "阅读证据" else "家长观察", 14, if (read) treeBlue else Color(0xff815037), true)
            }
            TreeText("$date · $label" + (ordinal?.let { " · 同日记录 $it" } ?: ""),11, align = TextAlign.End)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TreeThumb(e, Modifier.fillMaxWidth(.27f).height(66.dp))
            Column(Modifier.weight(1f)) {
                TreeText(if (read) "绘本${e.caption}" else e.title, 14, bold = true)
                TreeText(note, 11, Color(0xff715a4c), lines = if (read) 3 else 4)
            }
            TreeButton(if (read) "查看阅读  ›" else "查看观察  ›", Modifier.align(Alignment.CenterVertically), size = 12, click = view)
        }
    }
}

@Composable internal fun MemoryTopicLink(topic: String, push: (String) -> Unit) {
    Row(Modifier.heightIn(min = 44.dp).clickable { push(topic) }.padding(vertical = 7.dp)
        .background(Color(0xffe9edd7), RoundedCornerShape(15.dp)).padding(7.dp, 5.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        Picture(treeTopicArt(topic), Modifier.size(15.dp)); TreeText(topic, 12, Color(0xff606f43), true)
    }
}

private fun monthTitle(month: String): String = if (month.isEmpty()) "所有月份" else YearMonth.parse(month).let { "${it.year}年${it.monthValue}月" }

@Composable private fun MemoryTools(filter: MemoryFilter, writable: Boolean, update: (MemoryFilter) -> Unit) {
    var monthOpen by remember { mutableStateOf(false) }
    var topicOpen by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally)) {
        TreeButton(monthTitle(filter.month) + " ﹀", Modifier.fillMaxWidth(.51f), treeIcon("calendar"), false, 17,
            fill = Color(0xffedf3f5), edge = Color(0xffd1dde2), ink = treeBlue) { monthOpen = true }
        Box {
            TreeButton((filter.theme.ifBlank { "主题筛选" }) + " ﹀", Modifier.widthIn(min = 116.dp), leafArt, false, 14,
                fill = Color(0xfff7f1e1), edge = Color(0xffe9dfbf), ink = Color(0xff63784d)) { topicOpen = true }
            DropdownMenu(topicOpen, { topicOpen = false }, containerColor = Color(0xfffffaf2)) {
                (listOf("") + growthThemes).forEach { topic ->
                    DropdownMenuItem({ TreeText(topic.ifBlank { "全部主题" }, 14, bold = filter.theme == topic) }, { topicOpen = false; update(filter.copy(theme = topic)) })
                }
            }
        }
    }
    if (monthOpen) {
        val start = if (filter.month.isEmpty()) YearMonth.from(houseDay()) else YearMonth.parse(filter.month)
        var year by rememberSaveable { mutableIntStateOf(start.year) }
        var month by rememberSaveable { mutableIntStateOf(start.monthValue) }
        AlertDialog(onDismissRequest = { monthOpen = false }, title = { Text("选择月份") }, text = {
            Column {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    TextButton({ year-- }, enabled = year > 1) { Text("‹") }; Text("${year}年"); TextButton({ year++ }, enabled = year < 9999) { Text("›") }
                }
                (1..12).chunked(4).forEach { group -> Row {
                    group.forEach { m -> TextButton({ month = m }, Modifier.weight(1f).background(if (m == month) Color(0xffdfeef2) else Color.Transparent, RoundedCornerShape(16.dp)), contentPadding = PaddingValues(0.dp)) { Text("${m}月") } }
                } }
            }
        }, confirmButton = { Button({ monthOpen = false; update(filter.copy(month = YearMonth.of(year, month).toString())) }) { Text("查看") } },
            dismissButton = { TextButton({ monthOpen = false; update(filter.copy(month = "")) }) { Text("所有月份") } })
    }
    Row(Modifier.fillMaxWidth().padding(2.dp, 8.dp, 2.dp, 4.dp), horizontalArrangement = Arrangement.spacedBy(7.dp)) {
        listOf("全部", "共读", "生活观察").take(if (writable) 3 else 2).forEach { type ->
            val art = when (type) { "共读" -> treeIcon("book-open"); "生活观察" -> leafArt; else -> null }
            TreeButton(type, Modifier.weight(1f), art, filter.type == type, 15, fill = Color(0xfffaeadc), ink = Color(0xff755546)) { update(filter.copy(type = type)) }
        }
    }
}

@Composable internal fun GrowthMemories(ui: Desk, events: List<GrowthEvent>, numbers: Map<GrowthEvent, Int>, filter: MemoryFilter,
    update: (MemoryFilter) -> Unit, push: (String) -> Unit, view: (GrowthEvent) -> Unit) {
    val groups = events.filter(filter::accepts).groupBy { it.date.take(7) }
    Column(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xfff8e7d9), Color(0xfffdf3e9))))) {
        LazyColumn(Modifier.fillMaxWidth().weight(1f), contentPadding = PaddingValues(13.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            item { Column { MemoryTools(filter, !ui.readOnly, update) } }
            if (groups.isEmpty()) item {
                Column(Modifier.fillMaxWidth().treePanel(Color(0xfffff8ed), Color(0xfff3dfcc),17,0).padding(vertical = 23.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Picture("/assets/decorations/decoration-sprout.svg", Modifier.size(37.dp,40.dp))
                    TreeText(if (filter.isEmpty) "还没有可显示的成长记录" else "没有符合筛选的成长记录", 17, bold = true)
                    TreeButton(if (filter.isEmpty) "去书架共读" else "清空筛选", Modifier.widthIn(min = 98.dp), primary = false, size = 14, ink = treeBrown) {
                        if (filter.isEmpty) ui.go("books") else update(MemoryFilter("", "", "全部"))
                    }
                }
            }
            groups.forEach { (month, rows) ->
                if (filter.month.isEmpty()) item { TreeText(if (month.isEmpty()) "日期未填" else monthTitle(month), 15, treeBlue, true, Modifier.padding(start = 21.dp)) }
                items(rows, key = { "${it.reading}:${it.row.gId}" }) { e -> MemoryCard(ui,e,numbers[e],push) { view(e) } }
            }
            item { TreeRefresh(ui, "刷新记录") }
        }
        if (!ui.readOnly) Row(Modifier.fillMaxWidth().background(Brush.verticalGradient(listOf(Color(0xfffffbf3), Color(0xfffbedde)))).padding(5.dp,9.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
            Picture(treeArt("m33-timeline-books"), Modifier.size(66.dp,54.dp))
            Box(Modifier.weight(1f)) {
                TreeButton("添加生活观察", Modifier.fillMaxWidth().heightIn(min = 46.dp), treeIcon("add"), size = 17) { push("新增/${filter.theme}") }
                Picture(treeArt("m33-add-rays"),Modifier.align(Alignment.TopEnd).offset(5.dp,(-5).dp).size(18.dp))
            }
            Picture(treeArt("m33-timeline-whale"),Modifier.size(66.dp,54.dp))
        }
    }
}

@Composable private fun MemoryCard(ui: Desk, e: GrowthEvent, ordinal: Int?, push: (String) -> Unit, view: () -> Unit) {
    val read = e.reading
    val r = e.row
    Column(Modifier.fillMaxWidth().drawBehind {
        val x = 11.dp.toPx()
        drawLine(Color(0xffefd0ba), Offset(x, -4.dp.toPx()), Offset(x, size.height + 4.dp.toPx()), 2.dp.toPx())
        drawCircle(Color(0xfffff9ec),6.dp.toPx(),Offset(x,19.dp.toPx()))
        drawCircle(Color(0xffe5a68a),4.dp.toPx(),Offset(x,19.dp.toPx()))
    }.padding(start = 24.dp).treePanel(Color(0xfffff6ed), Color(0xfff4dfcf),16).clickable(onClick = view).padding(9.dp,6.dp)) {
        Row(Modifier.fillMaxWidth().heightIn(min = 44.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            TreeText(e.date.memoryDate(false), 15, treeBlue, true, Modifier.background(Color(0xffe1ebeb), RoundedCornerShape(17.dp)).padding(9.dp,2.dp))
            Row(Modifier.background(Color(0xfff9e7d9), RoundedCornerShape(16.dp)).padding(7.dp,6.dp), verticalAlignment = Alignment.CenterVertically) {
                Picture(if (read) treeIcon("book-open") else leafArt, Modifier.size(16.dp))
                TreeText(if (read) " 共读记录  ›" else " 生活观察 · ${e.observationLabel}  ›", 11, Color(0xff8f523c), true)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
            if (e.photo.isNotBlank()) TreeThumb(e, Modifier.fillMaxWidth(.34f).aspectRatio(1.13f))
            Column(Modifier.weight(1f)) {
                Row(Modifier.fillMaxWidth().heightIn(min = 44.dp), verticalAlignment = Alignment.CenterVertically) {
                    TreeText(if (read) "共读了${e.caption}" else e.title, 16, bold = true, modifier = Modifier.weight(1f)); TreeText("›", 18)
                }
                val count = listOfNotNull(if (read) "1 次共读" else null, ordinal?.let { "同日记录 $it" }).joinToString(" · ")
                if (count.isNotEmpty()) TreeText(count,11,Color(0xffa36146),true,Modifier.background(Color(0xfffae8d9),RoundedCornerShape(12.dp)).padding(6.dp,1.dp))
                val desc = if (read) listOf(r.gText("source"), if (r.optInt("minutes") > 0) "${r.optInt("minutes")} 分钟" else "").filter(String::isNotBlank).joinToString(" · ") else r.gText("notes").takeUnless { it == e.title }.orEmpty()
                if (desc.isNotBlank()) TreeText(desc, 12, lines = 3)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    if (e.topic in treeTopics) MemoryTopicLink(e.topic, push)
                    e.bookRoute?.let { route ->
                        Row(Modifier.heightIn(min = 44.dp).clickable { ui.go(route) }.padding(vertical = 7.dp).background(Color(0xffe0edf2),RoundedCornerShape(15.dp)).padding(7.dp,5.dp),verticalAlignment = Alignment.CenterVertically) {
                            Picture(treeIcon("book-open"),Modifier.size(14.dp)); TreeText(" 查看图书",12,treeBlue,true)
                        }
                    }
                }
            }
        }
    }
}
