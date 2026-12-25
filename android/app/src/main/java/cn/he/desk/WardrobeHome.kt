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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.*
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.*
import coil.compose.AsyncImage

private val periods = listOf("" to "全部", "春秋" to "春秋", "夏季" to "夏季", "秋冬" to "冬季", "四季" to "四季")
private val periodIcons = listOf("", "spring", "summer", "winter", "")
internal fun wardrobeInset(width: Dp) = if (width <= 345.dp) 9.dp else HouseStyle.page

@Composable
internal fun LibraryNav.WardrobeHome() {
    var season by rememberSaveable { mutableStateOf("") }
    var keyword by rememberSaveable { mutableStateOf("") }
    var draft by rememberSaveable { mutableStateOf("") }
    var search by rememberSaveable { mutableStateOf(false) }
    var manage by rememberSaveable { mutableStateOf(false) }
    val focused = keyword.isNotBlank() || season.isNotEmpty()
    val focus = LocalFocusManager.current
    fun submit(value: String) {
        draft = value.trim()
        keyword = draft
        search = draft.isNotEmpty()
        focus.clearFocus()
    }
    fun clear() { season = ""; submit("") }
    fun items(bay: String = "", filter: String = "") = open("items", WardrobeFilter(keyword, season, filter, bay).route())
    val owned = rows()
    val samples = wardrobeSamples(owned)
    val visible = (owned + samples).filter { (season.isEmpty() || it.lib("season") == season) && wardrobeMatches(it, keyword, "") }
    val hasArchive = rows(kind, true).any { !it.optBoolean("demo") && (it.libArchived || it.lib("lifecycle") in listOf("已送人", "已出售", "已退货")) }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val width = maxWidth.coerceAtMost(600.dp)
        val narrow = width <= 345.dp
        val showSeasonIcons = width >= 345.dp * androidx.compose.ui.platform.LocalDensity.current.fontScale
        // Reserve space for both action buttons above the phone's system navigation bar.
        val rackScale = ((maxHeight - 330.dp) / (width * .97f)).coerceIn(.73f, 1f)
        val gradient = Brush.verticalGradient(.30f to Color(0xFFFBF5ED), .74f to Color(0xFFF3DFCA), 1f to Color(0xFFFFF9F0))
        Column(Modifier.fillMaxSize().background(gradient).verticalScroll(rememberScrollState()), horizontalAlignment = Alignment.CenterHorizontally) {
            Column(Modifier.width(width).padding(horizontal = wardrobeInset(width)).padding(top = 4.dp, bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                    CabinetStat("合身可穿", visible.count { it.libWearable }, width, Modifier.weight(1.1f)) { items(filter = "合身可穿") }
                    CabinetStat("待洗", visible.count { it.lib("care") == "待洗" }, width, Modifier.weight(1f)) { items(filter = "待洗") }
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
                    periods.forEachIndexed { i, (value, label) ->
                        val active = season == value
                        val color = if (active) HouseStyle.sea else HouseStyle.paper
                        val pill = RoundedCornerShape(HouseStyle.control)
                        Row(Modifier.weight(1f).height(44.dp).clip(pill).semantics { selected = active }
                            .clickable { season = value }.padding(vertical = 3.dp).background(color, pill)
                            .border(1.dp, if (active) HouseStyle.sea else HouseStyle.edge, pill),
                            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(if (narrow) 2.dp else 4.dp, Alignment.CenterHorizontally)) {
                            if (showSeasonIcons && periodIcons[i].isNotEmpty()) AsyncImage("file:///android_asset/assets/decorations/m08-${periodIcons[i]}-original.webp", null,
                                Modifier.size(if (narrow) 12.dp else 15.dp), colorFilter = if (active) ColorFilter.tint(Color.White) else null)
                            Text(label, style = HouseStyle.type(if (narrow) 11 else 12, true),
                                maxLines = 1, color = if (active) Color.White else HouseStyle.ink)
                        }
                    }
                    val shape = RoundedCornerShape(HouseStyle.control)
                    Box(Modifier.size(44.dp).clip(shape).background(if (search) HouseStyle.tint else HouseStyle.paper)
                        .border(1.dp, HouseStyle.edge, shape).clickable { search = !search; focus.clearFocus() }, contentAlignment = Alignment.Center) {
                        Icon(Icons.Rounded.Search, "查找衣物", Modifier.size(18.dp), tint = HouseStyle.ink)
                    }
                }
                if (search) {
                    Row(Modifier.fillMaxWidth().houseCard().padding(HouseStyle.gap),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                        BasicTextField(draft, { draft = it.take(140) }, Modifier.weight(1f).semantics { contentDescription = "搜索衣物名称或尺码" },
                            textStyle = HouseStyle.type(15).copy(color = HouseStyle.ink), singleLine = true,
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = { submit(draft) }),
                            decorationBox = { field ->
                                Box(Modifier.fillMaxWidth().heightIn(min = HouseStyle.field).background(HouseStyle.paper, RoundedCornerShape(HouseStyle.control))
                                    .border(1.dp, HouseStyle.edge, RoundedCornerShape(HouseStyle.control)).padding(horizontal = HouseStyle.gap), contentAlignment = Alignment.CenterStart) {
                                    if (draft.isEmpty()) Text("名称或尺码", color = HouseStyle.muted, style = HouseStyle.type(15), maxLines = 1)
                                    field()
                                }
                            })
                        HouseButton("查找", compact = true) { submit(draft) }
                        if (keyword.isNotEmpty()) HouseButton("清除关键词", compact = true) { submit("") }
                    }
                }
                if (focused) Row(Modifier.fillMaxWidth().padding(horizontal = 5.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(if (visible.isEmpty()) "没有符合条件的衣物" else "当前：" + listOf(keyword, season).filter { it.isNotEmpty() }.joinToString(" · "),
                        Modifier.weight(1f), color = HouseStyle.muted, style = HouseStyle.type(12))
                    HouseButton("清空筛选", compact = true) { clear() }
                }
                WardrobeCabinet(width, rackScale, visible, { items(it) }) { key ->
                    if (samples.any { it.libId == key }) ui.go("tryon/$key") else open("detail", key)
                }
                HouseActionRow {
                    if (writable) HouseAction(actionCell(), primary = true, onClick = { ui.go("capture/garments") }) {
                        Icon(Icons.Rounded.PhotoCamera, null, Modifier.size(20.dp))
                        Text("拍照录入")
                    }
                    HouseAction(actionCell(), onClick = { ui.go("tryon") }) {
                        CabinetGlyph("衣架", LocalContentColor.current)
                        Text("去试穿")
                    }
                }
                val sampleCount = visible.count { it in samples }
                if (sampleCount > 0 || !focused && visible.isEmpty()) Text(
                    if (sampleCount > 0) "我的衣物 ${visible.size - sampleCount} 件 · 试穿示例 $sampleCount 件" else "衣柜 0 件",
                    Modifier.align(Alignment.CenterHorizontally), color = HouseStyle.muted, style = HouseStyle.type(13))
                if (hasArchive) HouseButton("查看衣物收藏箱", Modifier.fillMaxWidth()) { open("archive") }
                // Keep the native management shortcuts reachable even with an empty closet.
                HouseAction(Modifier.fillMaxWidth(), compact = true, onClick = { manage = !manage }) {
                    Text("衣物管理")
                    Icon(if (manage) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore, null, Modifier.size(19.dp))
                }
                if (manage) {
                    val links = listOf("items" to "查看全部", "care" to "洗护尺码", "outfits" to "搭配收藏", "wearHistory" to "穿着日记", "reminders" to "衣柜提醒") +
                        if (writable) listOf("edit" to "手动新增") else emptyList()
                    links.chunked(3).forEach { group ->
                        HouseActionRow {
                            group.forEach { (route, label) -> HouseButton(label, actionCell(), compact = true) { open(route) } }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CabinetStat(label: String, count: Int, width: Dp, modifier: Modifier, click: () -> Unit) {
    val wash = label == "待洗"
    val art = if (wash) "wash" else "wear"
    val size = (width * .09f).coerceIn(28.dp, 36.dp)
    Row(modifier.heightIn(min = HouseStyle.action).houseCard(if (wash) Color(0xFFF8E5E5) else HouseStyle.tint)
        .then(if (count > 0) Modifier.clickable(onClick = click) else Modifier).padding(4.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(if (width <= 345.dp) 4.dp else 7.dp, Alignment.CenterHorizontally)) {
        Picture("/assets/decorations/m08-$art-stat-original.webp", Modifier.size(size))
        Text(buildAnnotatedString {
            append("$label ")
            withStyle(SpanStyle(fontWeight = FontWeight.Black, fontSize = (width.value * .06f).coerceIn(18f, 27f).sp)) { append(count.toString()) }
            append(" 件")
        }, fontSize = (width.value * .0355f).coerceIn(11f, 15f).sp, color = if (wash) Color(0xFF884A51) else Color(0xFF285065), fontWeight = FontWeight.ExtraBold)
    }
}
