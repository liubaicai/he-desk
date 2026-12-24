package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

private val themesArt = mapOf("睡前" to "moon", "感官" to "star", "自然" to "sprout", "语言" to "little-book",
    "认知" to "sun", "情绪" to "heart", "艺术" to "flower", "生活" to "whale")
private val papers = listOf(0xFFB4DADA, 0xFFFDCCB8, 0xFFF5DB97, 0xFFBFDAB1, 0xFFD5CEEB, 0xFFB8D7EF)

// Original title cards, never presented as scanned publisher artwork.
@Composable private fun KidsCover(book: JSONObject, modifier: Modifier) {
    val shape = RoundedCornerShape(3.dp, 9.dp, 9.dp, 3.dp)
    val paper = Color(papers[Math.floorMod(book.libId.hashCode(), papers.size)])
    val art = themesArt[book.lib("tag")] ?: "cloud"
    Box(modifier.shadow(3.dp, shape).clip(shape).background(Brush.verticalGradient(listOf(paper, bookCream)))
        .border(1.dp, Color(0x1874442C), shape)) {
        Box(Modifier.fillMaxHeight().width(7.dp).background(Brush.horizontalGradient(listOf(Color(0x35644425), Color(0x60FFFFFF), Color(0x18644425)))))
        Column(Modifier.fillMaxSize().padding(start=10.dp, end=4.dp, top=9.dp, bottom=5.dp),
            verticalArrangement=Arrangement.SpaceEvenly, horizontalAlignment=Alignment.CenterHorizontally) {
            BookText(book.libName, 13, true, lines=3, center=true)
            Picture("/assets/decorations/decoration-$art-192x192.png", Modifier.size(39.dp))
        }
    }
}

@Composable private fun LibraryNav.Outbound(label: String, url: String) {
    val browser = LocalUriHandler.current
    BookButton(label, compact=true) {
        runCatching { browser.openUri(url) }.onFailure { ui.message("暂时无法打开浏览器") }
    }
}

@Composable internal fun LibraryNav.KidsInfo() {
    var snap by remember { mutableStateOf<KidsSnapshot?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) { snap = KidsCatalog.load(ui.context) }
    BookCard(Color(0xFFEAF4F2)) {
        val data = snap
        BookText(if (data == null) "正在读取书库…" else "${data.books.size} 条书目 · 第 ${data.version} 版", 19, true, bookBlue)
        if (data != null) {
            for ((source, rows) in data.books.groupBy { it.lib("source") }.toSortedMap()) {
                BookText("${rows.first().kidsSource}  ·  ${rows.size} 条", 14, bold=source == "cn")
            }
            BookText(if (busy) "正在检查书库更新…" else data.status, color=bookMuted)
            if (!busy) BookButton("检查书库更新", Modifier.fillMaxWidth(), true) {
                busy = true
                scope.launch { try { snap = KidsCatalog.load(ui.context, force=true) } finally { busy = false } }
            }
        }
        BookText("打开「发现新书」时每天最多自动检查一次。推荐和查重在本机完成，检查书库时不上传宝宝档案或家庭藏书。", 12)
    }
    BookCard {
        BookText("这份书单怎么读", 16, true)
        BookText("简体精选按具体版本登记，适读年龄和共读提示供家长参考。优良书单和圆梦绘本沿用来源分龄，书名转为简体便于检索，译名、版本和实际在售情况请另行核对。主题为辅助分类，插图为小鲸书名卡。")
        BookText("先排除已知同版藏书，再结合阅读偏好、共读时的喜欢记录和书架上缺少的主题进行排序。不同版本可能同名。")
    }
    BookCard {
        BookText("开放资料来源", 16, true)
        BookText("教育部終身教育司 2025【適合嬰幼兒閱讀之優良圖書入選書單】資料集（160250）")
        Outbound("查看入选书单", "https://data.gov.tw/dataset/160250")
        BookText("國立公共資訊圖書館 2025 圓夢繪本資料庫之繪本收錄明細表（99537）")
        Outbound("查看绘本目录", "https://data.gov.tw/dataset/99537")
        BookText("此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。", 12, color=bookMuted)
        Outbound("政府資料開放授權條款（第 1 版）", "https://data.gov.tw/license")
    }
}

@Composable private fun LibraryNav.WishButton(b: JSONObject, local: Boolean, modifier: Modifier, compact: Boolean = false, showIcon: Boolean = false) {
    val wished = rows("wishlist").any { local && it.lib("editionId") == b.libId } || kidsWished(b, rows("wishlist"))
    if (!wished && !writable) return
    HouseAction(modifier, primary = !wished, compact = compact, onClick = {
        if (wished) open("wish") else if (local) addWish(b) else addWish(b.libCopy().put("notes", listOf(b.kidsSource, b.lib("ageLabel"), b.lib("tip"))
            .filter(String::isNotBlank).joinToString(" · ").take(600)), false)
    }) {
        if (showIcon) Icon(if (wished) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder, null, Modifier.size(18.dp))
        Text(if (wished) "已加入想读" else "加入想读", textAlign = TextAlign.Center)
    }
}

@Composable internal fun LibraryNav.KidsDetail() {
    var data by remember(id) { mutableStateOf<KidsSnapshot?>(null) }
    LaunchedEffect(id) { data = KidsCatalog.load(ui.context) }
    val b = data?.books?.find { it.libId == id } ?: return BookText(if (data == null) "正在翻开这本书…" else "这条书目已更新，请返回重新选择。")
    BookCard {
        Row(horizontalArrangement=Arrangement.spacedBy(15.dp), verticalAlignment=Alignment.CenterVertically) {
            KidsCover(b, Modifier.size(114.dp, 149.dp))
            Column(Modifier.weight(1f), verticalArrangement=Arrangement.spacedBy(5.dp)) {
                BookText(b.libName, 19, true)
                if (b.lib("author").isNotBlank()) BookText(b.lib("author"))
                if (b.lib("translator").isNotBlank()) BookText("译者  ${b.lib("translator")}")
                BookText(b.libLine("language", "tag"), 13, true, bookBlue)
                BookText(b.lib("ageLabel").ifBlank { "年龄待核实" }, 14, true, bookMuted)
            }
        }
        if (b.lib("award").isNotBlank()) BookText(b.lib("award"), 14, true, bookBlue)
        if (b.lib("publisher").isNotBlank()) BookText(b.lib("publisher"))
        if (b.shelfIsbn.isNotEmpty()) BookText("ISBN ${b.shelfIsbn}") else BookText("未核实简体出版版本，购书前请对照书名和作者。", 12, color=bookMuted)
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val showIcons = (maxWidth - HouseStyle.gap) / 2 >= 48.dp + 75.dp * LocalDensity.current.fontScale
            HouseActionRow {
                HouseAction(actionCell(), onClick = { open("check", b.shelfIsbn.ifBlank { b.libName }) }) {
                    if (showIcons) Icon(Icons.Rounded.Search, null, Modifier.size(18.dp))
                    Text("买前查重", textAlign = TextAlign.Center)
                }
                WishButton(b, false, actionCell(), showIcon = showIcons)
            }
        }
    }
    val prompt = when (b.lib("tag")) {
        "情绪" -> "指一指角色的表情，问问宝宝，看起来是什么心情？你遇到这种事时，想要一个抱抱吗？"
        "语言" -> "挑一句宝宝喜欢的话，第二遍读到句尾时停一停，等宝宝接上一个声音或动作。"
        "认知", "自然" -> "选一个画面里的小细节，请宝宝在下一页也找一找。再看看家里有没有类似的东西。"
        "睡前" -> "睡前放慢语速，一起选一幅喜欢的画，轻轻和画里的朋友说晚安。"
        "感官", "艺术" -> "选一种颜色或形状，沿着轮廓用手指画一画，再让宝宝带你找一找。"
        "生活" -> "从画里找一个家里也会做的动作，和宝宝一起模仿，再回忆今天什么时候做过。"
        else -> "让宝宝先选一幅喜欢的画。跟着手指说出看到的东西，翻页前一起猜猜下一页会有什么。"
    }
    BookCard(Color(0xFFE7F2EF)) {
        BookText("一起读的小点子", 16, true, bookBlue)
        BookText(b.lib("tip").ifBlank { prompt }, 15)
    }
    BookCard {
        BookText("查评价与版本", 15, true)
        BookActions { for ((label, link) in kidsLinks(b)) Outbound(label, link) }
        BookText("点击后在外部网站按${if (b.shelfIsbn.isBlank()) "书名" else "ISBN"}搜索，价格以实际页面为准。", 12, color=bookMuted)
    }
    BookCard {
        BookText(listOf(b.kidsSource, b.lib("year"), b.lib("topic")).filter(String::isNotBlank).joinToString(" · "), 14, true)
        if (b.lib("original").isNotBlank()) BookText("原书名  ${b.lib("original")}")
        BookActions {
            BookButton("书库与来源", compact=true) { open("kidsInfo") }
            when (b.lib("source")) {
                "nlpi" -> Outbound("圆梦绘本网站", "https://storybook.nlpi.edu.tw/")
                "cn" -> Outbound("版本参考", "https://books.google.com/books?vid=ISBN${b.shelfIsbn}")
            }
        }
    }
}

@Composable internal fun LibraryNav.KidsDiscovery(filters: KidsFilter, reset: () -> Unit) {
    WebAction("书库") { open("kidsInfo") }
    var snap by remember { mutableStateOf<KidsSnapshot?>(null) }
    LaunchedEffect(Unit) {
        snap = KidsCatalog.load(ui.context)
        snap = KidsCatalog.load(ui.context, check=true)
    }
    val pref = remember(ui, child) {
        val session = ui.store.session()
        val account = session.optJSONObject("account")
        val instance = session.lib("instanceId").ifBlank { ui.store.addresses().firstOrNull().orEmpty() }
        val scope = org.json.JSONArray(listOf(instance, account?.lib("home"), account?.lib("id"), child)).toString()
        "kids.hidden.$scope"
    }
    var hidden by remember(pref) { mutableStateOf(ui.prefs.getStringSet(pref, emptySet()).orEmpty().toSet()) }
    fun setHidden(next: Set<String>) {
        hidden = next
        ui.prefs.edit().putStringSet(pref, next).apply()
    }
    val query = filters.text
    var category by rememberSaveable { mutableStateOf("") }
    val args = filters.copy(collection=category)
    val local = rows("editions")
    val owned = rows()
    val wishes = rows("wishlist")
    val reading = shelfReading()
    val liked = remember(owned, reading) { owned.filter { reading.liked(it) }.map { it.lib("tag") }.filter(String::isNotBlank).toSet() }
    val books = snap?.books
    val day = LibraryRules.today()
    var index by remember { mutableStateOf<List<KidsEntry>?>(null) }
    LaunchedEffect(books, local) {
        if (books != null) index = withContext(Dispatchers.Default) { local.map { KidsEntry(it, true) } + books.map { KidsEntry(it) } }
    }
    var results by remember { mutableStateOf<List<KidsPick>?>(null) }
    LaunchedEffect(index, owned, wishes, liked, hidden, args, day) {
        val entries = index ?: return@LaunchedEffect
        results = withContext(Dispatchers.Default) { rankKids(entries, owned, wishes, liked, hidden, args, day) }
    }
    val groups = remember(books) {
        linkedMapOf("" to "为你选", "cn" to "简体精选", "moe" to "分龄书单", "nlpi" to "圆梦绘本").apply {
            if (books?.any { it.lib("award").isNotBlank() } == true) put("award", "获奖绘本")
            put("gap", "补充主题")
        }
    }
    val strip = rememberScrollState()
    LaunchedEffect(category) { if (category.isEmpty()) strip.scrollTo(0) }
    Row(Modifier.fillMaxWidth().horizontalScroll(strip).selectableGroup(), horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
        for ((code, label) in groups) {
            HouseChip(label, category == code) { category = code }
        }
    }
    val matches = results
    if (matches == null) BookText("正在整理书目…", color=bookBlue)
    else {
        var pageIndex by rememberSaveable(args) { mutableIntStateOf(0) }
        val last = matches.lastIndex.coerceAtLeast(0) / 6
        val current = pageIndex.coerceIn(0, last)
        Row(Modifier.fillMaxWidth(), verticalAlignment=Alignment.CenterVertically) {
            val count = if (current == 0) "${matches.size} 条 · 离线可查" else "第 ${current + 1} / ${last + 1} 组"
            BookText(count, 13, color=bookMuted, modifier=Modifier.weight(1f))
            if (args != KidsFilter()) TextButton(onClick = { category=""; reset() }, contentPadding=PaddingValues(horizontal=6.dp)) {
                Text("重置", style=HouseStyle.typography.labelMedium)
            }
            if (last > 0) {
                val iconOnly = androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp < 340 * LocalDensity.current.fontScale
                if (current > 0) TextButton(onClick={ pageIndex = current - 1 }, contentPadding=PaddingValues(horizontal=6.dp)) {
                    if (iconOnly) Icon(Icons.Rounded.ChevronLeft, "上一组", Modifier.size(22.dp))
                    else Text("上一组", style=HouseStyle.typography.labelMedium)
                }
                TextButton(onClick={ pageIndex = (current + 1) % (last + 1) }, contentPadding=PaddingValues(horizontal=6.dp)) {
                    val label = if (current == last) "回到首组" else "换一组"
                    if (iconOnly && current > 0) Icon(if (current == last) Icons.Rounded.Refresh else Icons.Rounded.ChevronRight, label, Modifier.size(22.dp))
                    else {
                        Icon(Icons.Rounded.Refresh, null, Modifier.size(18.dp))
                        Spacer(Modifier.width(4.dp))
                        Text(label, style=HouseStyle.typography.labelMedium)
                    }
                }
            }
        }
        if (filters.cents != null) BookText("已剔除已知超预算的版本。价格待核实的书仍会显示。", 12, color=bookMuted)
        if (matches.isEmpty()) BookCard {
            BookText(if (books.isNullOrEmpty()) "本机书库暂不可用，请到书库检查更新。" else "没有符合条件的新书，试试放宽月龄或主题。", 15, true)
            BookActions {
                BookButton("查看全部新书") { category=""; reset() }
                if (query.isNotBlank()) BookButton("查家中藏书") { open("check", query.trim()) }
            }
        }
        for (pick in matches.drop(current * 6).take(6)) key(pick.entry.key) {
            val entry = pick.entry
            val b = entry.book
            fun detail() = open(if (entry.local) "catalog" else "kids", b.libId)
            BookCard {
                Row(Modifier.fillMaxWidth().clickable { detail() }, horizontalArrangement=Arrangement.spacedBy(12.dp), verticalAlignment=Alignment.CenterVertically) {
                    val cover = Modifier.size(91.dp, 116.dp)
                    if (entry.local) BookCover(b, cover) else KidsCover(b, cover)
                    Column(Modifier.weight(1f), verticalArrangement=Arrangement.spacedBy(4.dp)) {
                        BookText(b.libName, 17, true, lines=2)
                        BookText(if (entry.local) b.catalogSource else b.kidsSource, 12, color=bookMuted)
                        BookText(listOf(entry.tag, if (entry.local) b.ageText else b.lib("ageLabel")).filter(String::isNotBlank).joinToString(" · "), 13, true, bookBlue)
                        BookText(pick.reason, 13, color=if (pick.overlap) Color(0xFF934C35) else bookInk, lines=3)
                        if (entry.local || filters.cents != null) BookText(b.priceText, 12, color=bookMuted)
                    }
                }
                HouseActionRow {
                    if (writable) BookButton("不感兴趣", actionCell(1.1f), compact=true) {
                        if (entry.local) save("editions", b.libCopy().put("exclude", true), false)
                        else setHidden(hidden + entry.key)
                    }
                    BookButton("详情", actionCell(.8f), compact=true) { detail() }
                    WishButton(b, entry.local, actionCell(1.4f), compact=true)
                }
            }
        }
    }
    if (hidden.isNotEmpty() && writable) BookFold("已隐藏的童书（${hidden.size}）") {
        BookButton("全部恢复") { setHidden(emptySet()) }
        val excluded = books.orEmpty().filter { it.libId in hidden }
        if (excluded.isNotEmpty()) LibPages(excluded) { batch ->
            for (b in batch) BookButton("恢复${b.bookTitle}") { setHidden(hidden - b.libId) }
        }
    }
    HouseActionRow {
        BookButton("想读清单", actionCell()) { open("wish") }
        BookButton("买前查重", actionCell()) { open("check", query) }
    }
    HouseActionRow {
        BookButton("阅读偏好", actionCell()) { ui.go("preferences") }
        BookButton("书库与来源", actionCell()) { open("kidsInfo") }
    }
}
