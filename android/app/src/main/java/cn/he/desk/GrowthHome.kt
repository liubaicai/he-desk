@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import coil.compose.AsyncImage
import coil.request.ImageRequest
import coil.decode.SvgDecoder
import java.io.File

internal const val leafArt = "/assets/decorations/decoration-leaf.svg"
internal fun treeIcon(name: String) = "/assets/icons/$name-96x96.png"
internal fun treeArt(name: String) = "/assets/decorations/$name-original.webp"
private val fruitKeys = listOf("language", "cognition", "social", "sensory", "habits", "arts")
internal fun treeTopicArt(topic: String?) = "/assets/decorations/decoration-growth-${fruitKeys[growthThemes.indexOf(if (topic == "自然观察") "感官" else topic).coerceAtLeast(0)]}.svg"
internal val treeBrown = Color(0xff573a2d)
internal val treeBlue = Color(0xff28596d)
internal val treePaper = Brush.verticalGradient(0f to Color(0xfffdf4e9), .82f to Color(0xfffff8f0), 1f to Color(0xfff3e7d7))

@Composable internal fun TreeText(value: String, size: Int, color: Color = treeBrown, bold: Boolean = false,
    modifier: Modifier = Modifier, lines: Int = Int.MAX_VALUE, height: Int = (size * 1.4f).toInt(), align: TextAlign = TextAlign.Start) {
    Text(value, modifier, color, size.sp, fontWeight = if (bold) FontWeight.ExtraBold else FontWeight.Medium,
        letterSpacing = 0.sp, lineHeight = height.sp, maxLines = lines, overflow = TextOverflow.Ellipsis, textAlign = align)
}

internal fun Modifier.treePanel(bg: Color = Color(0xfffffaf4), edge: Color = Color(0xfff4e5d9), r: Int = 13, depth: Int = 2): Modifier {
    val shape = RoundedCornerShape(r.dp)
    return shadow(depth.dp, shape, clip = true, ambientColor = Color(0xff956540), spotColor = Color(0xff98603c))
        .background(bg).border(1.dp, edge, shape)
}

@Composable internal fun TreeButton(label: String, modifier: Modifier = Modifier, art: String? = null,
    primary: Boolean = true, size: Int = 15, enabled: Boolean = true, fill: Color = Color(0xfffff4e9),
    edge: Color = Color(0xffedcfb2), ink: Color = Color(0xff864c33), click: () -> Unit) {
    val shape = RoundedCornerShape(21.dp)
    Row(modifier.heightIn(min = 44.dp).alpha(if (enabled) 1f else .6f)
        .shadow(if (primary) 2.dp else 0.dp, shape).clip(shape)
        .background(if (primary) Brush.verticalGradient(listOf(Color(0xff5196a6), Color(0xff337589))) else SolidColor(fill))
        .border(1.dp, if (primary) Color.Transparent else edge, shape)
        .clickable(enabled = enabled, role = Role.Button, onClick = click).padding(horizontal = 5.dp, vertical = 3.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically) {
        if (art != null) {
            if (primary && art.endsWith(".png")) AsyncImage("file:///android_asset$art", null, Modifier.size((size+2).dp), colorFilter = ColorFilter.tint(Color.White))
            else Picture(art, Modifier.size((size+2).dp))
        }
        TreeText(label, size, if (primary) Color.White else ink, true, align = TextAlign.Center)
    }
}

@Composable internal fun TreeThumb(event: GrowthEvent?, modifier: Modifier, featured: Boolean = false) {
    val path = event?.photo.orEmpty()
    Box(modifier.clip(RoundedCornerShape(if (featured) 12.dp else 8.dp)).background(Color(0xfff4e7d7)), contentAlignment = Alignment.Center) {
        if (path.isBlank()) {
            Picture(if (!featured && event?.reading == true) treeIcon("book-open") else treeTopicArt(event?.tag),
                if (featured) Modifier.matchParentSize() else Modifier.size(40.dp))
        } else {
            val context = LocalContext.current
            val version by SyncStore.changes.collectAsState()
            val request = remember(path, version) {
                runCatching {
                    val src = resourceSource(context, path)
                    ImageRequest.Builder(context).data(src).apply {
                        if (src is File) memoryCacheKey("$path:${src.lastModified()}")
                        if (path.endsWith(".svg")) decoderFactory(SvgDecoder.Factory())
                    }.build()
                }.getOrNull()
            }
            var failed by remember(request) { mutableStateOf(false) }
            if (request == null || failed) Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Picture(treeIcon(if (event?.reading == true) "book-open" else "camera"), Modifier.size(18.dp))
                TreeText(if (event?.reading == true) "封面暂不可用" else "照片暂不可用", 10, align = TextAlign.Center)
            } else AsyncImage(request, null, Modifier.matchParentSize(), onError = { failed = true },
                contentScale = if (featured || event?.reading != true) ContentScale.Crop else ContentScale.Fit)
        }
    }
}

internal fun List<GrowthEvent>.treeLabels(detail: Boolean = false): List<String> {
    val order = if (detail) listOf("尝试过", "接触过", "家长观察") else listOf("接触过", "尝试过", "家长观察")
    return order.filter { label -> any { it.status == label } }
}

@Composable internal fun TreeBadges(labels: List<String>, detail: Boolean = false) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(3.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        labels.ifEmpty { listOf("尚待探索") }.forEachIndexed { index, text ->
            Row(Modifier.background(if (detail) Color(0xccf9ffff) else Color(0xffe7f0df), RoundedCornerShape(16.dp))
                .padding(5.dp, if (detail) 3.dp else 1.dp), verticalAlignment = Alignment.CenterVertically) {
                if (detail && index == 0) {
                    TreeText(if (labels.isEmpty()) "·" else "✓", 11, Color.White, true,
                        Modifier.background(Color(0xff62949e), RoundedCornerShape(50)).size(16.dp), height = 16, align = TextAlign.Center)
                    Spacer(Modifier.width(3.dp))
                }
                TreeText(text, if (detail) 11 else 10, if (detail) treeBlue else Color(0xff405734), detail)
            }
        }
    }
}

@Composable internal fun GrowthHome(ui: Desk, events: List<GrowthEvent>, push: (String) -> Unit, view: (GrowthEvent) -> Unit) {
    val latest = events.firstOrNull()
    val featured = events.firstOrNull { it.tag in growthThemes } ?: latest
    val tag = featured?.tag?.takeIf { it in growthThemes }
    val grouped = events.groupBy { it.tag }
    val active = growthThemes.count { it in grouped }
    val contact = events.firstOrNull { it.reading && it.tag in growthThemes }
    val related = tag?.let { grouped[it] }.orEmpty()
    val companion = related.firstOrNull { it.reading != featured?.reading }
    Column(Modifier.fillMaxSize().background(treePaper).verticalScroll(rememberScrollState()).padding(top = 13.dp, bottom = 20.dp)) {
        BoxWithConstraints(Modifier.padding(horizontal = 12.dp).fillMaxWidth().treePanel(Color(0xfffff6e8), Color(0xfff0ddc8), 19)
            .heightIn(min = 35.dp).padding(4.dp), contentAlignment = Alignment.Center) {
            val small = maxWidth < 320.dp
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceEvenly, modifier = Modifier.fillMaxWidth()) {
                val counts = listOf(Triple("共读", events.count { it.reading }, "次"), Triple("点亮", active, "类"), Triple("观察", events.count { !it.reading }, "条"))
                counts.take(if (ui.readOnly) 2 else 3).forEachIndexed { i, (name, count, unit) ->
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                        if (i > 0) { Spacer(Modifier.size(1.dp, 25.dp).background(Color(0xffe4ccad))); Spacer(Modifier.width(2.dp)) }
                        Picture(listOf(treeIcon("book-open"), leafArt, treeIcon("search"))[i], Modifier.size(16.dp))
                        TreeText(name, if (small) 10 else 12)
                        TreeText("$count", 16, Color(0xff255e7b), true)
                        TreeText(unit, if (small) 10 else 12)
                    }
                }
            }
        }
        // The ground overlaps the top edge of the card; the six anchors stay in tree coordinates.
        BoxWithConstraints(Modifier.padding(horizontal = 3.dp).fillMaxWidth().layout { measurable, constraints ->
            val p = measurable.measure(constraints)
            layout(p.width, p.height - 21.dp.roundToPx()) { p.placeRelative(0, -3.dp.roundToPx()) }
        }.aspectRatio(12f/11f).clipToBounds()) {
            val w = maxWidth
            val h = maxHeight
            Picture("/assets/illustrations/illustration-growth-tree-mobile.webp", Modifier.matchParentSize().graphicsLayer {
                transformOrigin = TransformOrigin(.5f, .63f); translationY = -size.height*.027f; scaleX = 1.075f; scaleY = 1.075f
            })
            if (active > 0) Picture("/assets/decorations/decoration-sparkle.svg", Modifier.offset(w*.52f, h*.11f).size(w*.09f, h*.1f).rotate(-13f).alpha(.85f))
            Picture(leafArt, Modifier.offset(w*.43f, h*.2f).size(w*.09f, h*.1f).rotate(17f).alpha(.9f))
            Picture("/assets/backgrounds/bg-growth-tree-original-ground.webp", Modifier.align(Alignment.BottomCenter).offset(y = -h*.04f).fillMaxWidth().aspectRatio(941f/201f))
            Picture(treeArt("m04-tree-books"), Modifier.align(Alignment.BottomStart).offset(w*.22f, -h*.1f).width(w*.25f).aspectRatio(238f/153f))
            if (contact != null) Column(Modifier.align(Alignment.TopCenter).offset(y = h*.06f).width(53.dp)
                .background(Brush.radialGradient(0f to Color(0xe6e3edb1), .65f to Color(0x60799740), 1f to Color.Transparent))
                .clickable(role = Role.Button) { push(contact.topic) }.semantics { contentDescription = "查看${contact.topic}的共读来源" },
                horizontalAlignment = Alignment.CenterHorizontally) {
                Picture(treeArt("m04-contact-kitten"), Modifier.size(41.dp, 34.dp))
                TreeText("接触过", 9, treeBlue, true, Modifier.treePanel(Color(0xfffffaf0), Color(0xff92aaa0), 14, 0).padding(4.dp, 1.dp))
            }
            growthThemes.indices.reversed().forEach { index ->
                val topic = growthThemes[index]
                val left = if (index in 2..3) .24f else .28f
                val x = w * (if (index % 2 == 0) left else 1f - left)
                val y = h * (.29f + .19f * (index/2))
                TreeFruit(index, grouped[topic].orEmpty().treeLabels(), topic == tag, w <= 344.dp,
                    Modifier.offset(x, y).layout { measurable, constraints ->
                        val p = measurable.measure(constraints)
                        layout(p.width, p.height) { p.placeRelative(-p.width/2, -(p.height*.38f).toInt()) }
                    }) { push(topic) }
            }
        }
        Column(Modifier.padding(horizontal = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Column(Modifier.fillMaxWidth().treePanel(Color(0xfffff9f2), Color(0xffead5ba), 15, 3).padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(5.dp)) {
                Row(Modifier.fillMaxWidth().then(if (featured != null) Modifier.clickable { view(featured) } else Modifier),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    TreeThumb(featured, Modifier.size(60.dp), true)
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        TreeText(featured?.title ?: "一起记录第一个成长瞬间", 17, Color(0xff1a5068), true)
                        val info = when {
                            featured == null -> "共读或记录一次生活观察，树上就会出现相应的记录。"
                            featured.reading -> listOf(featured.date, featured.row.gText("source").ifBlank { "自有" }, featured.row.gText("progress"), featured.row.gText("mood")).filter(String::isNotBlank).joinToString(" · ")
                            else -> listOf(featured.observationLabel, featured.date).filter(String::isNotBlank).joinToString(" · ")
                        }
                        TreeText(info, 12, Color(0xff6c5241), height = 22)
                        if (tag != null) TreeBadges(related.treeLabels())
                    }
                }
                if (companion != null) Row(Modifier.fillMaxWidth().treePanel(Color(0xfffff2e1), Color(0xffefdbc2), 12, 0)
                    .clickable { view(companion) }.heightIn(min = 44.dp).padding(7.dp, 3.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                    Picture(treeIcon(if (companion.reading) "book-open" else "observation"), Modifier.size(17.dp))
                    Column(Modifier.weight(1f)) {
                        TreeText(if (companion.reading) "同类共读" else "同类家长观察", 10)
                        TreeText(companion.title, 12, treeBlue, true, lines = 1)
                    }
                    TreeText(companion.date, 10); TreeText("›", 17)
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    if (!ui.readOnly) TreeButton("⊕ 添加观察", Modifier.weight(1f), primary = false, size = 14, fill = Color(0xffffe1c2), ink = Color(0xff774518)) { push("新增/${tag.orEmpty()}") }
                    TreeButton(when (featured?.reading) { true -> "查看共读"; false -> "查看观察"; null -> "去书架共读" },
                        Modifier.weight(1f), treeIcon(if (featured?.reading == false) "search" else "book-open"), size = 14) {
                        if (featured == null) ui.go("books") else view(featured)
                    }
                }
            }
            Row(Modifier.fillMaxWidth().treePanel(Color(0xfffff7e9), Color(0xffebd6bd), 15).clickable { push("成长回忆") }
                .heightIn(min = 44.dp).padding(9.dp, 5.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Picture(leafArt, Modifier.size(21.dp)); TreeText("最近的成长瞬间", 12, bold = true)
                Spacer(Modifier.size(1.dp, 17.dp).background(Color(0xffe7d5be)))
                TreeText(if (latest == null) "还没有可显示的记录" else listOf(latest.date, latest.title).filter(String::isNotBlank).joinToString(" · "), 11, treeBlue, modifier = Modifier.weight(1f), lines = 1)
                TreeText("›", 18, Color(0xffbd7655))
            }
            TreeText("记录探索与陪伴，不代表能力测评。", 11, Color(0xff846f60), modifier = Modifier.fillMaxWidth(), align = TextAlign.Center)
        }
    }
}

@Composable private fun TreeFruit(index: Int, labels: List<String>, selected: Boolean, compact: Boolean, modifier: Modifier, click: () -> Unit) {
    val lit = labels.isNotEmpty()
    val topic = growthThemes[index]
    val fruit = treeArt("m04-node-${fruitKeys[index]}")
    val label = labels.joinToString("、").ifBlank { "尚待探索" }
    val shape = RoundedCornerShape(15.dp)
    Column(modifier.width(88.dp).heightIn(min = 46.dp).clickable(role = Role.Button, onClick = click)
        .padding(top = if (compact) 0.dp else 8.dp), horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterVertically)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            if (compact) Picture(fruit, Modifier.size(22.dp))
            Box(contentAlignment = Alignment.TopCenter) {
                if (!compact) Box(Modifier.matchParentSize(), contentAlignment = Alignment.TopCenter) {
                    Picture(fruit, Modifier.offset(y = (-27).dp).wrapContentSize(Alignment.TopCenter, unbounded = true).size(37.dp)
                        .rotate(if (index%2 == 0) -6f else 7f)
                        .then(if (lit) Modifier.background(Brush.radialGradient(listOf(Color(0xffffde65), Color.Transparent))) else Modifier))
                }
                Row(Modifier.then(if (selected) Modifier.border(2.dp, Color(0xfffff1a7), shape).padding(2.dp) else Modifier)
                    .shadow(3.dp, shape).background(Brush.verticalGradient(if (lit) listOf(Color(0xfffff7bf), Color(0xffffd57d)) else listOf(Color(0xfffff1ca), Color(0xfff2c68a))))
                    .border(1.dp, if (lit) Color(0xffb17929) else Color(0xffa97441), shape).widthIn(min = if (compact) 59.dp else 65.dp)
                    .padding(horizontal = 4.dp, vertical = 5.dp), horizontalArrangement = Arrangement.spacedBy(3.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(15.dp).clipToBounds()) {
                        Picture(treeArt("m04-node-glyphs"), Modifier.wrapContentSize(Alignment.CenterStart, unbounded = true).offset(x = (-15*index).dp).size(90.dp, 15.dp))
                    }
                    TreeText(topic, if (compact) 13 else 14, Color(0xff583722), true, height = 15)
                }
            }
        }
        TreeText(label, 9, if (lit) Color(0xff354f33) else Color(0xff4e392f), modifier = Modifier.widthIn(max = 84.dp)
            .background(if (lit) Color(0xffeef4db) else Color(0xd9fffbef), RoundedCornerShape(8.dp)).padding(4.dp, 1.dp), height = 10, align = TextAlign.Center)
    }
}
