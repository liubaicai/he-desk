package cn.he.desk

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import org.json.JSONObject
import java.util.UUID

private val avatars = mapOf("" to "默认小鲸", "whale" to "小鲸玩偶", "toddler" to "卡通宝宝")
internal fun avatarPath(preset: String) = when (preset) {
    "toddler" -> "/assets/samples/avatars/sample-avatar-toddler-thumb.webp"
    "whale" -> "/assets/decorations/prop-whale-plush.webp"
    else -> "/assets/decorations/decoration-whale.svg"
}
private fun ProfileDimension.value(row: JSONObject) = row.lib(key).removeSuffix(".0")

@Composable fun ProfileScreen(ui: Desk) = key(ui.childId, ui.readOnly) {
    WebTitle("宝宝资料")
    BackHandler { ui.back() }
    val home = ui.home()
    val viewer = ui.readOnly
    val history = remember(home, viewer) { if (viewer) emptyList() else profileHistory(home).sortedByDescending { it.lib("date") } }
    val counts = remember(history) { history.groupingBy { it.lib("date") }.eachCount() }
    val first = remember(history) { history.indices.reversed().associateBy { history[it].lib("date") } }
    var showHistory by rememberSaveable { mutableStateOf(false) }
    var picking by rememberSaveable { mutableStateOf(false) }
    var original by rememberSaveable { mutableStateOf(JSONObject().put("nickname",home.lib("nickname"))
        .put("birth",home.lib("birth")).put("avatarPreset",home.lib("avatarPreset")).toString()) }
    var name by rememberSaveable { mutableStateOf(home.lib("nickname")) }
    var birth by rememberSaveable { mutableStateOf(home.lib("birth")) }
    var avatar by rememberSaveable { mutableStateOf(home.lib("avatarPreset")) }
    var revision by rememberSaveable { mutableStateOf<String?>(null) }
    var adding by rememberSaveable { mutableStateOf(false) }
    val child = ui.childId
    fun save(data: JSONObject, base: JSONObject? = null) {
        val latest = ui.store.rows("settings").firstOrNull { it.lib("id") == "home" } ?: JSONObject().put("id","home")
        check(!ui.readOnly && profileChild(latest) == child) { "当前宝宝或权限已变化，请重新打开资料" }
        if (base != null) {
            val unchanged = if (data.lib("action") == "profile") listOf("nickname","birth","avatarPreset").all { latest.lib(it) == base.lib(it) }
            else profileHistory(latest).any { row -> row.lib("id") == base.lib("id") && row.lib("date") == base.lib("date") &&
                profileDimensions.all { it.value(row) == it.value(base) } }
            check(unchanged) { "资料已更新，请重新打开页面核对后保存" }
        }
        val edit = profileEdit(latest, data)
        ui.store.saveProfile(edit.home, edit.patch)
        ui.refresh(); ui.message("已保存到本机")
    }
    LazyColumn(Modifier.fillMaxSize().background(prefBack).imePadding(), contentPadding = PaddingValues(HouseStyle.page), verticalArrangement = Arrangement.spacedBy(HouseStyle.section)) {
        item {
            Box(Modifier.fillMaxWidth().heightIn(min = 120.dp)) {
                PrefArt("prop-oak-plank-thumb",Modifier.fillMaxWidth().height(22.dp).align(Alignment.BottomCenter))
                PrefArt("m40-avatar-shelf-original",Modifier.size(94.dp,76.dp).align(Alignment.BottomEnd))
                PrefArt("prop-pothos-thumb",Modifier.size(40.dp).align(Alignment.TopEnd))
                PrefArt("m34-whale-frame-original",Modifier.size(42.dp).align(Alignment.CenterEnd).offset(x = (-32).dp,y = 4.dp))
                PrefArt("m33-timeline-books-original",Modifier.size(82.dp,64.dp).align(Alignment.BottomStart))
                PrefArt("m33-timeline-whale-original",Modifier.size(58.dp).align(Alignment.CenterStart))
                Column(Modifier.align(Alignment.Center), horizontalAlignment = Alignment.CenterHorizontally) {
                    PrefPhoto(avatarPath(if(viewer) "" else avatar), 77.dp)
                    if(!viewer) HouseButton("更换头像 ›", compact = true) { picking = !picking }
                }
            }
            if(picking && !viewer) PrefCard { PrefSelect("预设头像", avatars, avatar) { avatar = it; picking = false } }
        }
        item {
            PrefCard {
                if(viewer) {
                    Text("昵称  ${home.lib("nickname")}")
                    PrefSmall("出生月份和测量记录不向只读成员展示。")
                } else {
                    PrefInput("昵称", name) { name = it.take(24) }
                    PrefInput("出生月份", birth) { birth = it.take(7) }
                    PrefSmall("无需精确生日。格式为年-月，例如 2024-06。")
                }
            }
        }
        if(!viewer) {
            item {
                PrefCard {
                    val stamp = history.firstOrNull()?.lib("date").orEmpty()
                    PrefHeading(when { stamp.isNotBlank() -> "最近测量 · $stamp"
                        home.lib("height").isNotBlank() || home.lib("weight").isNotBlank() -> "初始数据 · 未记录日期"
                        else -> "最近测量" }, "draft")
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                        var shown = false
                        for(field in profileDimensions.take(2)) {
                            val row = history.firstOrNull { field.value(it).isNotBlank() } ?: home
                            if(field.value(row).isEmpty()) continue
                            shown = true
                            Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
                                PrefArt("m39-measure-${field.key}-original", Modifier.size(46.dp))
                                Column {
                                    PrefSmall(field.label); Text("${field.value(row)} ${field.unit}", color = prefSea, style = HouseStyle.type(16, true))
                                    if(row.lib("date") != stamp) PrefSmall(row.lib("date").ifBlank { "初始数据" })
                                }
                            }
                        }
                        if(!shown) PrefSmall("还没有身高、体重数据。")
                    }
                    PrefSmall("测量自愿填写，不会覆盖已启用的模型。")
                    HouseButton("新增测量", Modifier.fillMaxWidth()) { adding = !adding }
                    if(adding) MeasureFields(null) { save(it); adding = false }
                }
            }
            item {
                PrefFold("肩宽等更多尺寸", "database") {
                    val values = profileDimensions.drop(2).mapNotNull { field ->
                        val row = history.firstOrNull { field.value(it).isNotBlank() } ?: home
                        field.value(row).takeIf { it.isNotEmpty() }?.let { "${field.label}  $it ${field.unit}   ${row.lib("date")}" }
                    }
                    if(values.isEmpty()) PrefSmall("暂未填写，可在新增测量中补充。") else values.forEach { Text(it) }
                }
            }
            item { PrefCard(0.dp) { PrefLink("查看测量历史（${history.size}）", "book") { showHistory = !showHistory } } }
            if(showHistory) {
                if(history.isEmpty()) item { PrefSmall("还没有带日期的测量记录。") }
                itemsIndexed(history, key = { _, row -> row.getString("id") }) { index, row ->
                    val date = row.lib("date")
                    val ordinal = if(counts.getValue(date) > 1) " · 同日记录 ${index - first.getValue(date) + 1}" else ""
                    PrefCard {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(date + ordinal, Modifier.weight(1f), style = HouseStyle.type(16, true))
                            HouseButton("更正", compact = true) { revision = row.toString() }
                        }
                        Text(profileDimensions.filter { it.value(row).isNotBlank() }.joinToString("  ·  ") { "${it.label} ${it.value(row)} ${it.unit}" })
                    }
                }
            }
            item {
                PrefButton("保存资料") {
                    runCatching {
                        val data = JSONObject().put("action","profile").put("nickname",name.trim()).put("birth",birth.trim()).put("avatarPreset",avatar)
                        save(data, JSONObject(original)); original = data.toString()
                    }.onFailure { ui.message(it.message ?: "保存失败") }
                }
            }
        }
    }
    if(!viewer) revision?.let { raw ->
        val base = remember(raw) { JSONObject(raw) }
        AlertDialog(onDismissRequest = { revision = null }, title = { Text("更正测量") }, text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                MeasureFields(base) { save(it, base); revision = null }
            }
        }, confirmButton = { HouseButton("取消", compact = true) { revision = null } })
    }
}

@Composable private fun MeasureFields(base: JSONObject?, submit: (JSONObject) -> Unit) {
    var draft by rememberSaveable { mutableStateOf(JSONObject().apply {
        put("action",if(base == null) "measurement" else "measurement-revise")
        put("measurementId",base?.lib("id") ?: UUID.randomUUID().toString())
        put("date",base?.lib("date") ?: profileToday().toString())
        profileDimensions.forEach { field -> put(field.key, base?.let { field.value(it) }.orEmpty()) }
    }.toString()) }
    var error by remember { mutableStateOf("") }
    val data = remember(draft) { JSONObject(draft) }
    fun change(key: String, text: String) { draft = JSONObject(draft).put(key,text).toString(); error = "" }
    PrefInput("测量日期 · 年-月-日",data.lib("date")) { change("date", it) }
    PrefSmall("至少填一项，最多保留一位小数。" + if(base != null) "清空的项目会从这条记录中移除。" else "")
    for(field in profileDimensions) OutlinedTextField(data.lib(field.key), { change(field.key,it) }, Modifier.fillMaxWidth(), singleLine = true,
        shape = RoundedCornerShape(HouseStyle.control), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), label = { Text("${field.label}（${field.unit}）") })
    if(error.isNotEmpty()) Text(error, color = HouseStyle.danger)
    PrefButton("保存测量") { runCatching { submit(data) }.onFailure { error = it.message ?: "保存失败" } }
}
