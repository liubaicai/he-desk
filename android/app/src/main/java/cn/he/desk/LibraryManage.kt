package cn.he.desk

import android.icu.text.Collator
import android.icu.text.RuleBasedCollator
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONObject
import java.util.Locale

@Composable internal fun LibraryNav.ManageItems() {
    val initial = remember(id) { wardrobeFilter(if (books) "" else id) }
    val query = remember(id) { runCatching { JSONObject(id) }.getOrElse { JSONObject() } }
    var term by rememberSaveable { mutableStateOf(if (books) query.lib("q") else initial.keyword) }
    var batch by rememberSaveable { mutableStateOf(false) }
    var expanded by rememberSaveable { mutableStateOf(books && query.lib("theme").isNotBlank()) }
    var alert by rememberSaveable { mutableStateOf(initial.alert) }
    var bay by rememberSaveable { mutableStateOf(initial.bay) }
    var wearable by rememberSaveable { mutableStateOf(initial.filter == "合身可穿") }
    var filters by rememberSaveable {
        mutableStateOf(JSONObject().put("tag", query.lib("theme")).put("season", initial.season)
            .put("fit", initial.filter.takeIf { it in LibraryRules.fits })
            .put("care", initial.filter.takeIf { it in LibraryRules.care })
            .put("archive", initial.filter.takeIf { it == "已归档" }).toString())
    }
    val f = remember(filters) { JSONObject(filters) }
    fun update(k: String, value: String) { filters = f.libCopy().put(k, value).toString() }
    fun clear() { term = ""; alert = ""; bay = ""; wearable = false; filters = "{}"; expanded = false }
    val all = rows(kind, true)
    val archive = if (books) f.lib("stock") == "曾经持有" else f.lib("archive").isNotEmpty()
    val reminder = if (alert.isBlank()) null else libraryReminders(rows(), ui.home(), LibraryRules.today()).find { it.key == alert }
    val scope = if (alert.isBlank()) null else reminder?.ids.orEmpty().toSet()
    val isbn = LibraryRules.isbn(term)
    val text = LibraryRules.norm(term)
    val comparator = remember { (Collator.getInstance(Locale.CHINA) as RuleBasedCollator).apply { setNumericCollation(true) } }
    val matches = all.filter { x ->
        if ((x.libArchived || (!books && x.retired)) != archive) return@filter false
        fun same(k: String, value: String = x.lib(k)) = f.lib(k).isBlank() || f.lib(k) == value
        if (books) {
            same("tag") && same("language") && same("format", if (x.libSet) "套装" else "单册") &&
                (f.lib("reading").isBlank() || (!x.libSet && same("reading", x.libReading))) &&
                (archive || same("stock", x.libStock)) &&
                when {
                    term.isBlank() -> true
                    isbn.isNotBlank() -> LibraryRules.isbn(x.lib("isbn")) == isbn
                    else -> text.isNotBlank() && listOf("name", "author", "tag", "isbn").any { text in LibraryRules.norm(x.lib(it)) }
                }
        } else {
            (scope == null || x.libId in scope) && (!wearable || x.libWearable) && wardrobeMatches(x, term, bay) &&
                same("category") && same("season") && same("fit") && same("care") && same("size")
        }
    }
    val sortKey = when (f.lib("sort")) { "书名", "按名称" -> "name"; "作者" -> "author"; "按尺码" -> "size"; else -> "" }
    val grouped = if (!books) emptySet() else matches.filter { it.libSet }.flatMap { it.libArray("members") }.map { it.lib("bookId") }.toSet()
    val ungrouped = matches.filterNot { books && !it.libSet && it.libId in grouped }
    val result = if (sortKey.isEmpty()) ungrouped else ungrouped.sortedWith { a, b -> comparator.compare(a.lib(sortKey), b.lib(sortKey)) }
    val byId = all.associateBy { it.libId }
    BackHandler(batch) { batch = false }
    if (writable) WebAction(if (batch) "完成" else "多选") { batch = !batch }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
        OutlinedTextField(term, { term = it.take(140) }, Modifier.weight(1f), singleLine = true,
            placeholder = { Text(if (books) "书名、作者或 ISBN" else "搜索名称、尺码", fontSize = 14.sp) },
            leadingIcon = { Icon(Icons.Rounded.Search, null) }, trailingIcon = if (term.isBlank()) null else ({
                IconButton({ term = "" }) { Icon(Icons.Rounded.Clear, "清除搜索") }
            }), shape = RoundedCornerShape(26.dp), colors = OutlinedTextFieldDefaults.colors(unfocusedBorderColor = detailCream, unfocusedContainerColor = detailPaper))
        if (!books) OutlinedButton({ expanded = !expanded }, contentPadding = PaddingValues(horizontal = 10.dp)) {
            Icon(Icons.Rounded.Tune, null, Modifier.size(17.dp)); Text(" 筛选")
        }
    }
    @Composable fun Filters() {
        if (expanded) key(filters) {
            var draft by rememberSaveable { mutableStateOf(filters) }
            val pending = JSONObject(draft)
            LibPanel {
                @Composable fun select(k: String, label: String, options: List<String>, empty: String = "全部") {
                    ItemSelect(label, pending.lib(k), options, empty) { draft = pending.put(k, it).toString() }
                }
                if (books) {
                    select("tag", "主题", (LibraryRules.themes + all.map { it.lib("tag") }).filter(String::isNotBlank))
                    select("format", "类型", listOf("单册", "套装"))
                    select("stock", "库存", listOf("在家", "借出", "暂收起", "曾经持有"))
                    select("language", "语言", all.map { it.lib("language") }.filter(String::isNotBlank))
                    select("sort", "排序", listOf("书名", "作者"), "最近更新")
                } else {
                    select("category", "类别", LibraryRules.categories)
                    select("season", "季节", LibraryRules.seasons)
                    select("fit", "合身", LibraryRules.fits)
                    select("care", "洗护", LibraryRules.care)
                    select("size", "尺码", all.map { it.lib("size") }.filter(String::isNotBlank).distinct().sortedWith(comparator))
                    select("sort", "排序", listOf("按名称", "按尺码"), "最近更新")
                    select("archive", "范围", listOf("已归档"), "在用库存")
                }
                LibRow {
                    OutlinedButton({ clear() }) { Text("清空筛选") }
                    Button({ filters = draft; expanded = false }) { Text("应用筛选") }
                }
            }
        }
    }
    if (books) {
        val selected = f.lib("reading").ifBlank { f.lib("stock") }.ifBlank { "全部" }
        LibRow {
            for (label in listOf("全部", "未读", "常读", "借出", "暂收起")) {
                val active = label == selected
                Text(label, Modifier.clip(RoundedCornerShape(22.dp)).background(if (active) detailSea else detailPaper)
                    .clickable {
                        filters = f.libCopy().put("reading", label.takeIf { it == "未读" || it == "常读" })
                            .put("stock", label.takeIf { it == "借出" || it == "暂收起" }).toString()
                    }.padding(horizontal = 12.dp, vertical = 10.dp), color = if (active) Color.White else detailInk, fontSize = 14.sp)
            }
        }
        if (f.lib("stock").isNotEmpty() && (f.lib("reading").isNotEmpty() || selected !in listOf("借出", "暂收起"))) LibRow {
            Text("库存 ${f.lib("stock")}"); TextButton({ update("stock", "") }) { Text("清除库存筛选") }
        }
    } else {
        Filters()
        if (alert.isNotEmpty()) LibRow {
            Text(reminder?.title ?: "这个提醒已解决或不再适用。")
            TextButton({ clear() }) { Text("看全部衣物") }
        }
        LibRow {
            @Composable fun toggle(label: String, on: Boolean, change: () -> Unit) {
                FilterChip(on, change, { Text(if (on) "$label ×" else label) }, shape = RoundedCornerShape(22.dp))
            }
            if (bay.isNotEmpty()) toggle(bay, true) { bay = "" }
            if (wearable) toggle("在用可穿", true) { wearable = false }
            for (k in listOf("archive", "category", "season", "size")) if (f.lib(k).isNotBlank()) toggle(f.lib(k), true) { update(k, "") }
            val fit = f.lib("fit").ifBlank { "合身" }
            val care = f.lib("care").takeIf { it.isNotBlank() && it != "待洗" } ?: "可穿"
            toggle(fit, f.lib("fit") == fit) { update("fit", if (f.lib("fit") == fit) "" else fit) }
            for (v in listOf(care, "待洗")) toggle(v, f.lib("care") == v) { update("care", if (f.lib("care") == v) "" else v) }
        }
        Row(Modifier.fillMaxWidth().background(detailBlue, RoundedCornerShape(12.dp)).clickable { open("care") }.padding(horizontal = 10.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Icon(Icons.Rounded.Info, null, Modifier.size(18.dp), tint = detailSea)
            Text("洗护与合身状态分别管理。", Modifier.weight(1f), fontSize = 14.sp, color = detailSea)
            Picture("/assets/decorations/m09-care-whale-original.webp", Modifier.size(67.dp, 36.dp))
        }
    }
    if (result.isEmpty()) LibPanel {
        Text(if (books) "没有匹配的图书" else "没有符合条件的衣物")
        OutlinedButton({ clear() }) { Text("清空筛选") }
    } else key(term, filters, bay, alert, wearable) {
        LibPages(result, if (books) 6 else 16) { pageRows ->
            if (batch && writable) key(pageRows.map { it.libId }) {
                // Disposed items can only return to use after a separate status review.
                val allowed = pageRows.filterNot { !books && it.retired }
                if (allowed.size < pageRows.size) Text("已变更去向的衣物请在详情中逐件核对。")
                if (allowed.isNotEmpty()) Batch(allowed) { batch = false }
            } else if (books) {
                Box(Modifier.fillMaxWidth()) {
                    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(15.dp)).background(Color(0xFFD7A16C)).padding(horizontal = 9.dp, vertical = 6.dp)) {
                        pageRows.forEach { book -> key(book.libId) {
                            Picture("/assets/backgrounds/bg-book-management-original-rail.webp", Modifier.fillMaxWidth().height(10.dp))
                            ManagedBook(book, byId, result.count { it.libName == book.libName } > 1)
                        } }
                        Spacer(Modifier.height(17.dp))
                    }
                    Picture("/assets/decorations/m20-whale-original.webp", Modifier.align(Alignment.BottomStart).size(43.dp, 31.dp))
                    Picture("/assets/decorations/m20-rainbow-original.webp", Modifier.align(Alignment.BottomEnd).size(51.dp, 33.dp))
                }
            } else pageRows.forEach { garment -> ManagedGarment(garment) }
        }
    }
    if (books) {
        val sets = matches.count { it.libSet }
        Text("ⓘ 阅读和库存状态分别管理 · ${matches.size - sets} 册已登记 · $sets 套装", fontSize = 12.sp, color = detailInk)
    }
    if (writable) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (books || !batch) Button({ ui.go("capture/$kind") }, Modifier.weight(1f), contentPadding = PaddingValues(horizontal = 9.dp)) {
            Icon(Icons.Rounded.PhotoCamera, null, Modifier.size(19.dp)); Text(if (books) " 拍照录入图书" else " 拍照录入")
        }
        if (books) OutlinedButton({ batch = !batch }) { Text(if (batch) "退出批量" else "批量管理") }
    }
    if (books) {
        ItemPaper { ItemSummary("更多筛选", Icons.Rounded.Tune, expanded = expanded) { expanded = !expanded } }
        Filters()
    }
    LibRow {
        if (books) OutlinedButton({ open("check", term) }) { Text("买前查重") }
        if (writable) TextButton({ open("edit") }) { Text("手动新增") }
        if (archive) TextButton({ open("archive") }) { Text("在收藏箱查看") }
        if (term.isNotEmpty() || f.keys().asSequence().any { f.lib(it).isNotBlank() } || wearable || bay.isNotEmpty()) TextButton({ clear() }) { Text("清空筛选") }
    }
}

@Composable private fun LibraryNav.ManagedGarment(x: JSONObject) {
    ItemPaper {
        Row(Modifier.fillMaxWidth().clickable { open("detail", x.libId) }.heightIn(min = 103.dp).padding(8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            LibThumb(x, false, Modifier.fillMaxWidth(.27f).height(88.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(x.libName, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                LibRow {
                    ItemTag(x.lib("category"), detailPeach, detailRust)
                    ItemTag(x.lib("season"), Color(0xFFF7E8C8), detailInk)
                    if (x.lib("size").isNotBlank()) ItemTag("尺码 ${x.lib("size")}")
                }
                LibRow {
                    if (x.retired) ItemTag(x.lib("lifecycle"), detailPeach, detailRust)
                    if (x.lib("fit") == "合身") ItemTag("合身", Color(0xFFDDEBCC), Color(0xFF355939)) else ItemTag(x.lib("fit"))
                    if (x.lib("care") == "待洗") ItemTag("待洗", detailPeach, detailRust) else ItemTag(x.lib("care"))
                }
            }
            Icon(Icons.Rounded.ChevronRight, null, tint = detailSea)
        }
    }
}

@Composable private fun LibraryNav.ManagedBook(x: JSONObject, byId: Map<String, JSONObject>, repeated: Boolean) {
    var show by rememberSaveable { mutableStateOf(false) }
    val seen = mutableSetOf<String>()
    val members = x.libArray("members").mapNotNull { member ->
        val copy = byId[member.lib("bookId")]?.takeUnless { it.libSet }
        if (copy != null && !seen.add(copy.libId)) null else member to copy
    }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Brush.horizontalGradient(listOf(Color(0xFFFFF5E8), Color(0xFFF9EADB)))).padding(7.dp)) {
        Row(Modifier.fillMaxWidth().clickable { if (x.libArchived) open("archive") else open("detail", x.libId) }.heightIn(min = 100.dp),
            horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) {
            LibThumb(x, true, Modifier.fillMaxWidth(.36f).height(98.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(x.libName, fontSize = 19.sp, lineHeight = 23.sp, color = detailSea, fontWeight = FontWeight.Bold)
                if (repeated) Text(x.libLine("edition", "position").ifBlank { "记录 ${x.libId.takeLast(6)}" }, fontSize = 12.sp)
                if (x.libSet) {
                    ItemTag("套装" + x.lib("setCount").takeIf { it.isNotEmpty() }?.let { " · $it 册" }.orEmpty())
                    if (members.isNotEmpty()) TextButton({ show = !show }, contentPadding = PaddingValues(horizontal = 3.dp)) {
                        Text(if (show) "收起册目" else "展开册目 ${members.size} 项", fontSize = 13.sp)
                    }
                } else {
                    BookState("reading", "阅读", x.libReading.ifBlank { "未标记" })
                    BookState("inventory", "库存", if (x.libArchived) "曾经持有" else x.libStock)
                }
            }
            if (x.libArchived) ItemTag("收藏箱") else Icon(Icons.Rounded.ChevronRight, null, tint = detailSea)
        }
        if (show) for ((member, copy) in members) Row(Modifier.fillMaxWidth().clickable(enabled = copy != null) {
            if (copy != null) open("detail", copy.libId)
        }.heightIn(min = 44.dp).padding(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(copy?.libName ?: member.libName, Modifier.weight(1f), color = detailSea)
            Text(when { copy == null -> "仅册目，未登记副本"; copy.libArchived -> "曾经持有"; else -> copy.libStock }, fontSize = 12.sp)
        }
    }
}

@Composable private fun BookState(art: String, label: String, value: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        Picture("/assets/decorations/m20-$art-status-original.webp", Modifier.size(16.dp))
        Text(label, fontSize = 13.sp)
        when (value) {
            "在家" -> ItemTag(value, Color(0xFFD6E8DF), Color(0xFF366259))
            "未读" -> ItemTag(value, Color(0xFFF1D2D3), detailRust)
            "借出" -> ItemTag(value, Color(0xFFF8DFB9), detailRust)
            else -> ItemTag(value)
        }
    }
}
