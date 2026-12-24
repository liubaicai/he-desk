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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.*
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.*
import coil.compose.AsyncImage

private val periods = listOf("" to "全部", "春秋" to "春秋", "夏季" to "夏季", "秋冬" to "冬季", "四季" to "四季")
private val periodIcons = listOf("", "spring", "summer", "winter", "")
private val cream = Color(0xFFFFFAF1)
private val teal = Color(0xFF417E98)
private val outline = Color(0xFFECDFD0)
private val pill = RoundedCornerShape(50)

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
    val visible = rows().filter { (season.isEmpty() || it.lib("season") == season) && wardrobeMatches(it, keyword, "") }
    val hasArchive = rows(kind, true).any { !it.optBoolean("demo") && (it.libArchived || it.lib("lifecycle") in listOf("已送人", "已出售", "已退货")) }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val width = maxWidth.coerceAtMost(600.dp)
        val narrow = width <= 345.dp
        // Reserve space for both action buttons above the phone's system navigation bar.
        val rackScale = ((maxHeight - 330.dp) / (width * .97f)).coerceIn(.73f, 1f)
        val gradient = Brush.verticalGradient(.30f to Color(0xFFFBF5ED), .74f to Color(0xFFF3DFCA), 1f to Color(0xFFFFF9F0))
        Column(Modifier.fillMaxSize().background(gradient).verticalScroll(rememberScrollState()), horizontalAlignment = Alignment.CenterHorizontally) {
            Column(Modifier.width(width).padding(horizontal = if (narrow) 9.dp else 13.dp).padding(top = 4.dp, bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    CabinetStat("合身可穿", visible.count { it.libWearable }, width, Modifier.weight(1.1f)) { items(filter = "合身可穿") }
                    CabinetStat("待洗", visible.count { it.lib("care") == "待洗" }, width, Modifier.weight(1f)) { items(filter = "待洗") }
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
                    periods.forEachIndexed { i, (value, label) ->
                        val active = season == value
                        val color = if (active) teal else Color(0xFFFDF8F0)
                        Row(Modifier.weight(1f).height(44.dp).clip(pill).semantics { selected = active }
                            .clickable { season = value }.padding(vertical = 3.dp).background(color, pill)
                            .border(1.dp, if (active) teal else outline, pill),
                            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(if (narrow) 2.dp else 4.dp, Alignment.CenterHorizontally)) {
                            if (periodIcons[i].isNotEmpty()) AsyncImage("file:///android_asset/assets/decorations/m08-${periodIcons[i]}-original.webp", null,
                                Modifier.size(if (narrow) 12.dp else 15.dp), colorFilter = if (active) ColorFilter.tint(Color.White) else null)
                            Text(label, fontWeight = FontWeight.Bold, fontSize = if (narrow) 11.sp else 12.sp,
                                maxLines = 1, color = if (active) Color.White else Color(0xFF66564D))
                        }
                    }
                    val shape = RoundedCornerShape(13.dp)
                    Box(Modifier.size(44.dp).clip(shape).background(if (search) Color(0xFFE6F0F1) else cream)
                        .border(1.dp, outline, shape).clickable { search = !search; focus.clearFocus() }, contentAlignment = Alignment.Center) {
                        Icon(Icons.Rounded.Search, "查找衣物", Modifier.size(18.dp), tint = Color.Black)
                    }
                }
                if (search) {
                    Row(Modifier.fillMaxWidth().shadow(5.dp, RoundedCornerShape(13.dp)).background(cream).padding(7.dp),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                        BasicTextField(draft, { draft = it.take(140) }, Modifier.weight(1f).semantics { contentDescription = "搜索衣物名称或尺码" },
                            textStyle = TextStyle(fontSize = 16.sp, color = Color(0xFF432F27)), singleLine = true,
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = { submit(draft) }),
                            decorationBox = { field ->
                                Box(Modifier.fillMaxWidth().heightIn(min = 44.dp).background(Color(0xFFFFFCF7), RoundedCornerShape(8.dp))
                                    .border(1.dp, outline, RoundedCornerShape(8.dp)).padding(horizontal = 7.dp), contentAlignment = Alignment.CenterStart) {
                                    if (draft.isEmpty()) Text("名称或尺码", color = Color.Gray, fontSize = 16.sp, maxLines = 1)
                                    field()
                                }
                            })
                        SmallAction("查找") { submit(draft) }
                        if (keyword.isNotEmpty()) SmallAction("清除关键词") { submit("") }
                    }
                }
                if (focused) Row(Modifier.fillMaxWidth().padding(horizontal = 5.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(if (visible.isEmpty()) "没有符合条件的衣物" else "当前：" + listOf(keyword, season).filter { it.isNotEmpty() }.joinToString(" · "),
                        Modifier.weight(1f), color = Color(0xFF655046), fontSize = 12.sp, lineHeight = 16.sp)
                    Text("清空筛选", Modifier.clickable { clear() }.padding(4.dp), color = Color(0xFF38617B), fontSize = 12.sp, textDecoration = TextDecoration.Underline)
                }
                WardrobeCabinet(width, rackScale, visible, { items(it) }, { open("detail", it) })
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    if (writable) CabinetAction(true, width, Modifier.weight(1f)) { ui.go("capture/garments") }
                    CabinetAction(false, width, Modifier.weight(1f)) { ui.go("tryon") }
                }
                if (!focused && visible.isEmpty()) Text("衣柜 0 件 · 内置示例仅供试穿", Modifier.align(Alignment.CenterHorizontally),
                    color = Color(0xFF68482F), fontSize = 13.sp, lineHeight = 18.sp)
                if (hasArchive) SmallAction("查看衣物收藏箱", Modifier.fillMaxWidth()) { open("archive") }
                // Keep the native management shortcuts reachable even with an empty closet.
                Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).clip(pill).clickable { manage = !manage },
                    horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                    Text("衣物管理", fontSize = 13.sp, color = Color(0xFF63442E))
                    Icon(if (manage) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore, null, Modifier.size(19.dp))
                }
                if (manage) {
                    val links = listOf("items" to "查看全部", "care" to "洗护尺码", "outfits" to "搭配收藏", "wearHistory" to "穿着日记", "reminders" to "衣柜提醒") +
                        if (writable) listOf("edit" to "手动新增") else emptyList()
                    links.chunked(3).forEach { group ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            group.forEach { (route, label) -> SmallAction(label, Modifier.weight(1f)) { open(route) } }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SmallAction(label: String, modifier: Modifier = Modifier, click: () -> Unit) {
    Box(modifier.heightIn(min = 44.dp).clip(pill).background(cream).border(1.dp, outline, pill).clickable(onClick = click).padding(horizontal = 10.dp),
        contentAlignment = Alignment.Center) { Text(label, fontSize = 12.sp, color = Color(0xFF624332), fontWeight = FontWeight.Bold) }
}

@Composable
private fun CabinetStat(label: String, count: Int, width: Dp, modifier: Modifier, click: () -> Unit) {
    val wash = label == "待洗"
    val art = if (wash) "wash" else "wear"
    val size = (width * .09f).coerceIn(28.dp, 36.dp)
    Row(modifier.heightIn(min = 48.dp).clip(RoundedCornerShape(17.dp)).background(if (wash) Color(0xFFF8E5E5) else Color(0xFFE6EFF1))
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

@Composable
private fun CabinetAction(camera: Boolean, width: Dp, modifier: Modifier, click: () -> Unit) {
    val colors = if (camera) listOf(Color(0xFF5192A9), Color(0xFF2F6D83)) else listOf(Color(0xFFFFFAF1), Color(0xFFFFEFDD))
    val ink = if (camera) Color.White else Color(0xFF674531)
    Row(modifier.heightIn(min = 46.dp).shadow(if (camera) 4.dp else 1.dp, pill).background(Brush.verticalGradient(colors))
        .border(1.dp, if (camera) teal else Color(0xFFF1C5BA), pill).clickable(onClick = click),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally)) {
        if (camera) Icon(Icons.Rounded.PhotoCamera, null, Modifier.size(20.dp), tint = ink) else CabinetGlyph("衣架", ink)
        Text(if (camera) "拍照录入" else "去试穿", fontSize = (width.value * .04f).coerceIn(13f, 17f).sp, color = ink, fontWeight = FontWeight.ExtraBold)
    }
}
