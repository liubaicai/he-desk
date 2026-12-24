package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONObject

internal fun LibraryNav.parentSets(book: JSONObject) = rows("books", true).filter { set ->
    set.libSet && set.libArray("members").any { it.lib("bookId") == book.libId }
}.sortedBy { it.libArchived }

@Composable private fun LibraryNav.detailEvents(): List<GrowthEvent> {
    val logs = ui.rows("reading")
    val books = ui.rows("books")
    val current = child
    return remember(logs, books, current) { growthEvents(logs, emptyList(), books.filter { it.liveRecord }, current) }
}

@Composable internal fun LibraryNav.detailReadings() = detailEvents().map { it.row }

internal fun JSONObject.copyReads(logs: List<JSONObject>): List<JSONObject> {
    if (libSet || libId.isBlank()) return emptyList()
    val isbn = if (lib("isbnSource") == "candidate") "" else LibraryRules.isbn(lib("isbn"))
    return logs.filter { it.lib("bookId") == libId && it.lib("editionId").isBlank() && it.lib("source") !in listOf("借阅", "图书馆", "其他") &&
        (it.lib("isbn").isBlank() || isbn.isNotBlank() && LibraryRules.isbn(it.lib("isbn")) == isbn) }
}

@Composable internal fun LibraryNav.BookInfo(x: JSONObject) {
    val linked = x.lib("editionId").takeIf { it.isNotBlank() }?.let { item("editions", it) }
    val isbn = LibraryRules.isbn(x.lib("isbn"))
    val mismatch = x.lib("editionId").isNotBlank() && (linked == null || isbn.isBlank() || LibraryRules.isbn(linked.lib("isbn")) != isbn)
    val source = listOf("provenance", "sourceLabel", "source").firstNotNullOfOrNull { x.lib(it).takeIf(String::isNotBlank) }.orEmpty()
    val label = when { x.optBoolean("demo") -> "演示资料"; mismatch || (source.isBlank() && linked == null) -> "待核实"; else -> "已登记" }
    ItemFold("目录与来源 · $label", Icons.Rounded.LibraryBooks) {
        Text(x.libLine("publisher", "translator", "language", "medium", "tag").ifBlank { "书目信息待补" })
        if (x.lib("isbn").isNotBlank()) Text("ISBN ${x.lib("isbn")}")
        if (mismatch) Text("关联目录与这册 ISBN 无法核对，来源待核实", color = detailRust)
        if (source.isNotBlank()) Text("${if (mismatch) "原来源备注" else "来源"} · $source")
        else if (linked == null) Text("未登记来源，书目信息尚未核实")
        if (linked != null && !mismatch) {
            TextButton({ open("catalog", linked.libId) }) { Text("查看馆外书目") }
            val url = linked.lib("sourceUrl")
            if (linked.optJSONObject("catalogEvidence")?.lib("isbn") == isbn && Regex("https://openlibrary[.]org/books/OL[0-9]+M/?").matches(url)) {
                val browser = androidx.compose.ui.platform.LocalUriHandler.current
                TextButton({ runCatching { browser.openUri(url) }.onFailure { ui.message("此设备无法打开书目页") } }) { Text("打开书目页") }
            }
        }
        if (x.lib("minMonths").isNotBlank() || x.lib("maxMonths").isNotBlank()) Text("适龄 ${x.lib("minMonths").ifBlank { "?" }} 至 ${x.lib("maxMonths").ifBlank { "?" }} 个月")
        if (x.optBoolean("exclude")) Text("已暂停轮读推荐")
        if (x.lib("summary").isNotBlank()) Text(x.lib("summary"))
        Text("目录", fontWeight = FontWeight.Bold)
        Text(x.lib("toc").ifBlank { "暂无已录入的目录" })
        if (x.lib("notes").isNotBlank()) Text(x.lib("notes"))
        for ((key, name) in mapOf("copyrightPhoto" to "版权页", "tocPhoto" to "目录", "boxPhoto" to "套盒")) {
            if (x.lib(key).isNotBlank()) {
                Text(name); ItemPhoto(x.lib(key), name, Modifier.fillMaxWidth().height(134.dp))
            }
        }
    }
}

@Composable internal fun LibraryNav.BookLoan(x: JSONObject) {
    val loan = x.libStock == "借出"
    Text(if (loan) "登记归还" else "登记借出", fontWeight = FontWeight.Bold)
    if (x.lib("loanedAt").isNotBlank()) Text("借出  ${x.libLine("loanedAt", "loanNote")}")
    if (!loan && x.lib("returnedAt").isNotBlank()) Text("归还  ${x.libLine("returnedAt", "returnNote")}")
    if (writable) key(loan) {
        var note by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf("") }
        LibField(if (loan) "归还备注（选填）" else "借阅备注（选填）", note, 240) { note = it }
        Button({
            val next = x.libCopy().libStates(if (loan) "在家" else "借出")
            if (loan) next.put("returnedAt", LibraryRules.today()).put("returnNote", note.trim())
            else next.put("loanedAt", LibraryRules.today()).put("loanNote", note.trim()).put("returnNote", "")
            save(kind, next, false)
        }) { Text(if (loan) "确认已归还" else "确认借出") }
    }
}

@Composable internal fun LibraryNav.BookDetail(x: JSONObject) {
    val editable = writable && !x.libArchived
    if (editable) WebAction("编辑") { open("edit", id) }
    val isbn = LibraryRules.isbn(x.lib("isbn"))
    val events = detailEvents().filter { event ->
        val r = event.row
        val own = r.lib("editionId").isEmpty() && r.lib("bookId") == id
        val snapshot = LibraryRules.isbn(r.lib("isbn"))
        if (isbn.isBlank() || snapshot.isBlank()) own else isbn == snapshot
    }
    val logs = events.map { it.row }
    val themes = (listOf(x.lib("tag")) + events.map { it.topic }).filter { it in treeTopics }.distinct()
    val sets = parentSets(x)
    val payment = itemPayment(x)
    val parent = if (payment.order == null) sets.firstOrNull() else null
    val stock = if (x.libArchived) "已归档" else x.libStock
    val cover = if (x.optBoolean("demo") && id == "demo-ocean-whale" && x.lib("photo") == "/assets/samples/books/sample-book-ocean-whale-design.webp")
        "/assets/samples/books/sample-book-ocean-whale-detail-design.webp" else x.lib("photo")
    Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(13.dp)).background(Brush.verticalGradient(listOf(Color(0xFFFEF1E7), Color(0xFFF8E7D7))))) {
        Picture("/assets/decorations/m24-detail-vine-original.webp", Modifier.align(Alignment.TopStart).width(39.dp))
        Picture("/assets/backgrounds/bg-book-detail-original-shelf.webp", Modifier.align(Alignment.TopEnd).size(82.dp, 30.dp))
        Row(Modifier.fillMaxWidth().padding(start = 5.dp, top = 10.dp, end = 6.dp, bottom = 5.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
            Box(Modifier.weight(1.02f).height(205.dp).align(Alignment.Bottom)) {
                Picture("/assets/backgrounds/bg-book-detail-original-pedestal.webp", Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(27.dp))
                if (cover.isNotBlank()) ItemPhoto(cover, "封面", Modifier.fillMaxSize().padding(start = 7.dp, end = 7.dp, bottom = 23.dp))
                else Column(Modifier.align(Alignment.Center).background(detailBlue, RoundedCornerShape(10.dp)).padding(17.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(Icons.Rounded.MenuBook, null); Text("封面待补")
                }
            }
            Column(Modifier.weight(.94f).padding(top = 22.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(x.libName, color = detailSea, fontSize = 25.sp, lineHeight = 30.sp, fontWeight = FontWeight.ExtraBold)
                Text(listOf(x.lib("edition").ifBlank { x.lib("medium") }, x.lib("author")).filter(String::isNotBlank).joinToString(" · ").ifBlank { "版本与作者待补" }, fontSize = 12.sp, lineHeight = 16.sp)
                if (themes.isNotEmpty()) LibRow {
                    themes.forEach { theme -> Box(Modifier.clickable { ui.go("growth/nodes/$theme") }) { ItemTag(theme) } }
                }
                Column(Modifier.fillMaxWidth().background(detailPaper, RoundedCornerShape(13.dp)).padding(horizontal = 8.dp, vertical = 4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Rounded.Home, null, Modifier.size(16.dp), tint = detailRust)
                        Text(" $stock" + x.lib("position").takeIf(String::isNotBlank)?.let { if (stock == "在家") " · $it" else " · 原存放 $it" }.orEmpty(), fontSize = 12.sp)
                    }
                    if (writable && (editable || payment.order != null || parent != null)) {
                        HorizontalDivider(color = detailCream)
                        Row(Modifier.fillMaxWidth().clickable { if (parent != null) open("detail", parent.libId) else ui.openItemCost(kind, x) }.heightIn(min = 39.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Rounded.LocalOffer, null, Modifier.size(14.dp), tint = detailRust)
                            Text(if (parent != null) " 整套购买 · 到套装主记录补充" else " ${payment.text}", Modifier.weight(1f), fontSize = 12.sp, lineHeight = 16.sp)
                            if (payment.order == null && parent == null) Text("登记", fontSize = 12.sp, color = detailSea, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
    ItemPaper(tint = detailBlue) {
        Row(Modifier.fillMaxWidth().heightIn(min = 57.dp), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
            Picture("/assets/decorations/m24-reading-book-original.webp", Modifier.size(48.dp, 38.dp))
            Text(" 已经一起读了 ", fontWeight = FontWeight.ExtraBold, fontSize = 19.sp, color = detailSea)
            Text("${logs.size}", color = detailRust, fontWeight = FontWeight.ExtraBold, fontSize = 28.sp)
            Text(" 次", fontSize = 19.sp, fontWeight = FontWeight.Bold, color = detailSea)
        }
        val others = logs.count { it.lib("bookId") != id && it.lib("editionId").isBlank() }
        val outside = logs.count { it.lib("editionId").isNotBlank() }
        if (others + outside > 0) Text("同版共读汇总 · 其他副本 $others 次 · 馆外 $outside 次", Modifier.padding(8.dp), fontSize = 12.sp)
        val unknown = logs.count { LibraryRules.isbn(it.lib("isbn")).isBlank() }
        if (isbn.isNotBlank() && unknown > 0) Text("含这册 $unknown 条未记录版本的共读", Modifier.padding(8.dp), fontSize = 12.sp)
        val moodRows = logs.filter { it.lib("mood") in LibraryRules.moods && LibraryRules.validDate(it.lib("date")) }
        val date = moodRows.firstOrNull()?.lib("date")
        val mood = if (date == null) (if (logs.isEmpty()) "未读" else "暂未记录喜好") else
            moodRows.filter { it.lib("date") == date }.map { it.lib("mood") }.distinct().joinToString("、") + " · " + date
        val review = logs.firstOrNull { it.lib("parentReview").isNotBlank() }?.lib("parentReview") ?: "暂未记录"
        Column(Modifier.background(detailPaper, RoundedCornerShape(14.dp)).padding(horizontal = 10.dp, vertical = 4.dp)) {
            for ((art, label, text) in listOf(Triple("child", "孩子最近喜好", mood), Triple("chat", "家长评价", review))) {
                if (art == "chat") HorizontalDivider(color = detailCream)
                Row(Modifier.fillMaxWidth().heightIn(min = 43.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Picture("/assets/decorations/m24-reading-$art-original.webp", Modifier.size(25.dp))
                    Text(label, fontSize = 13.sp)
                    if (art == "child") ItemTag(text, detailPeach, detailRust) else Text(text, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(7.dp)) {
        for (history in listOf(true, false)) Box(Modifier.weight(1f).clip(RoundedCornerShape(13.dp)).background(if (history) detailBlue else detailPeach).clickable {
            if (history) open("history", if (isbn.isNotEmpty()) "edition-$isbn" else id)
            else ui.go(themes.singleOrNull()?.let { "growth/nodes/$it" } ?: "growth")
        }) {
            val art = if (history) "history" else "growth"
            Picture("/assets/decorations/m24-$art-wave-original.webp", Modifier.align(Alignment.BottomCenter).fillMaxWidth())
            Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                if (history) Icon(Icons.Rounded.MenuBook, null, Modifier.size(20.dp)) else Picture("/assets/decorations/decoration-sprout.svg", Modifier.size(23.dp))
                Text(when { !history -> "相关成长主题"; isbn.isBlank() -> "阅读历史"; else -> "同版阅读历史" }, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = if (history) detailSea else detailRust)
                Icon(Icons.Rounded.ChevronRight, null, Modifier.size(16.dp))
            }
        }
    }
    BookInfo(x)
    ItemFold("套装归属与更多管理", Icons.Rounded.Settings) {
        if (sets.isEmpty()) Text("未关联现有套装")
        for (set in sets) TextButton({ open("detail", set.libId) }) { Text(set.libName) }
        if (x.libArchived) Text("归档图书仅供查阅，阅读与账目仍保留。 ${x.libLine("archivedOn", "archiveReason")}")
        else {
            LibRow {
                OutlinedButton({ open("compare", "books:$id") }) { Text("内容比较") }
                if (editable) OutlinedButton({ addWish(x, catalog = false) }) { Text("加入想读") }
            }
            BookLoan(x)
        }
        ItemArchive(x)
    }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        if (editable) Button({ open("reading", "new:$id") }, Modifier.weight(1.4f), contentPadding = PaddingValues(horizontal = 8.dp, vertical = 12.dp)) {
            Icon(Icons.Rounded.MenuBook, null, Modifier.size(19.dp)); Text(" 记录一次共读")
        }
        OutlinedButton({ open("history", id) }, Modifier.weight(1f), contentPadding = PaddingValues(horizontal = 6.dp, vertical = 12.dp)) {
            Icon(Icons.Rounded.Schedule, null, Modifier.size(18.dp)); Text(" 查看这册记录")
        }
    }
}
