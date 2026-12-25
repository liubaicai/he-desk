package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.*
import org.json.JSONObject

@Composable internal fun PrefInput(label: String, value: String, modifier: Modifier = Modifier, onChange: (String) -> Unit) =
    OutlinedTextField(value, onChange, label = { Text(label) }, singleLine = true, modifier = modifier.fillMaxWidth(), shape = RoundedCornerShape(HouseStyle.control))

@Composable internal fun PrefToggle(label: String, on: Boolean, set: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = HouseStyle.field), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
        Text(label, Modifier.weight(1f), style = HouseStyle.type(15)); Switch(on, set)
    }
}

@Composable internal fun PreferencesScreen(ui: Desk) = key(ui.route) {
    val route = ui.route
    ui.home()
    when (route) {
        "preferences", "settings/preferences" -> PersonalSettings(ui)
        "sync" -> ServerPanel(ui)
        "conflicts" -> ReviewChanges(ui)
        "privacy", "settings/privacy", "settings/garment-ai", "settings/services" -> ExternalServices(ui)
        "settings/assets" -> SettingsPhotos(ui)
        "settings/data" -> SettingsExport(ui)
        "settings/children/home" -> ProfileScreen(ui)
        else -> if(route.startsWith("settings/help")) SettingsHelp(ui, route.removePrefix("settings/help").trim('/')) else SettingsHome(ui)
    }
}

private val conflictLabels = mapOf(
    "settings" to "偏好与资料", "garments" to "衣物", "books" to "图书", "wear" to "穿搭",
    "purchases" to "购买记录", "name" to "名称", "city" to "城市", "nickname" to "昵称",
    "photo" to "照片", "size" to "尺码", "date" to "日期", "note" to "备注", "demo" to "显示示例",
    "activity" to "默认活动", "layerFeeling" to "穿衣体感", "thresholds" to "库存提醒"
)

@Composable private fun ReviewChanges(ui: Desk) = PrefPage(ui, "核对变更") {
    val conflicts = ui.store.conflicts()
    if (conflicts.isEmpty()) Text("没有需要处理的变更")
    for (row in conflicts) key(row.toString()) {
        val kind = row.getString("kind")
        val id = row.getString("id")
        val local = row.optJSONObject("local")?.takeUnless { row.optBoolean("deleted") }
        val remote = row.optJSONObject("remote")?.takeUnless { it.optBoolean("deleted") }
        val title = local?.lib("name").orEmpty().ifBlank { remote?.lib("name").orEmpty() }
        var keep by remember { mutableStateOf<Boolean?>(null) }
        PrefCard {
            PrefHeading(listOfNotNull(conflictLabels[kind] ?: kind, title.ifBlank { null }).joinToString(" · "), "draft")
            PrefSmall(row.optString("error"))
            val fields = listOfNotNull(local, remote).flatMap { it.keys().asSequence().toList() }.distinct()
                .filter { it !in setOf("id", "_rev", "updatedAt") && local?.opt(it)?.toString() != remote?.opt(it)?.toString() }
            fun describe(value: JSONObject?) = when {
                value == null -> "已删除或不存在"
                fields.isEmpty() -> "没有可显示的字段差异"
                else -> fields.joinToString("\n") { field ->
                    val text = if (value.isNull(field)) "未填写" else value.optString(field).ifBlank { "空" }
                    "${conflictLabels[field] ?: field}  ${text.take(120)}${if (text.length > 120) "…" else ""}"
                }
            }
            for ((label, value) in listOf("本机" to local, "服务器" to remote)) {
                Text(label, style = HouseStyle.type(15, true))
                Text(describe(value))
            }
            PrefFold("完整记录", "database") {
                Text(local?.toString(2) ?: "本机无记录")
                Text(remote?.toString(2) ?: "服务器无记录")
            }
            HouseActionRow {
                HouseButton("保留本机", actionCell(), compact = true, enabled = !ui.readOnly) { keep = true }
                HouseButton("采用服务器", actionCell(), compact = true) { keep = false }
            }
        }
        keep?.let { useLocal ->
            PrefConfirm(if (useLocal) "保留本机版本？" else "采用服务器版本？",
                if (useLocal) "下次同步时会尝试用本机版本更新服务器。" else "将放弃这条记录在本机尚未同步的修改。",
                { keep = null }) {
                keep = null
                runCatching { ui.store.resolve(kind, id, useLocal, row) }.onFailure { ui.message(it.message.orEmpty()) }
                ui.refresh()
            }
        }
    }
}

private val inventoryKinds = listOf("上装", "下装", "连体衣", "外套", "鞋袜", "帽子", "其他", "袜子")
private fun choices(vararg names: String) = names.associateWith { it.ifEmpty { "不限" } }

@Composable private fun PersonalSettings(ui: Desk) {
    val home = ui.home()
    val uid = ui.accountInfo?.optString("id").orEmpty()
    val edit = !ui.readOnly
    val defaults = home.optJSONObject("thresholds") ?: JSONObject().put("上装", 2).put("下装", 2).put("鞋袜", 2)
    var activity by rememberSaveable { mutableStateOf(home.lib("activity").ifEmpty { "日常" }) }
    var feeling by rememberSaveable { mutableStateOf(home.lib("layerFeeling").ifEmpty { "适中" }) }
    var language by rememberSaveable { mutableStateOf(home.lib("readingLanguage")) }
    var theme by rememberSaveable { mutableStateOf(home.lib("readingTheme")) }
    var budget by rememberSaveable { mutableStateOf(home.lib("readingBudget").removeSuffix(".0")) }
    var fit by rememberSaveable { mutableStateOf(home.lib("fitReviewDays")) }
    var mins by rememberSaveable { mutableStateOf(ArrayList(inventoryKinds.map { defaults.lib(it) })) }
    var demo by rememberSaveable { mutableStateOf(home.optBoolean("demo", true)) }
    var large by rememberSaveable { mutableStateOf(ui.prefs.getString("displayScale.$uid", home.lib("displayScale")) == "large") }
    var reduced by rememberSaveable { mutableStateOf(ui.prefs.getString("motion.$uid", home.lib("motion")) == "reduce") }
    PrefPage(ui, "偏好与提醒") {
        if(edit) {
            PrefCard {
                PrefToggle("显示示例衣物和绘本", demo) { demo = it }
                PrefSmall("在衣柜和书架中展示，不计入实际库存和花费。")
            }
            PrefFold("穿衣偏好", "heart", initial = true) {
                Row(verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                    Text("体感", Modifier.width(78.dp), style = HouseStyle.type(15, true))
                    listOf("偏冷", "适中", "偏热").forEach { name ->
                        HouseChip(name, feeling == name, Modifier.weight(1f)) { feeling = name }
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                    Text("默认活动",Modifier.width(78.dp), style = HouseStyle.type(15, true))
                    PrefSelect("", choices("日常","户外散步","公园玩耍","出游"), activity) { activity = it }
                }
            }
            PrefFold("阅读偏好", "book", listOf(language,theme).filter { it.isNotBlank() }.joinToString(" / ")) {
                PrefSelect("阅读语言", choices("","中文","英文","双语","其他"),language) { language = it }
                PrefSelect("阅读主题", choices("","语言","认知","情绪","感官","生活","艺术"),theme) { theme = it }
                PrefInput("参考预算（元）", budget) { budget = it }
            }
            PrefFold("库存与尺码提醒", "database") {
                PrefSmall("留空或填 0 不提醒。尺码复查按最后一次手动确认日期计算。")
                inventoryKinds.indices.chunked(2).forEach { indices ->
                    Row(horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                        indices.forEach { i -> PrefInput(inventoryKinds[i]+"最低数量", mins[i], Modifier.weight(1f)) { v ->
                            if (v.length <= 2 && v.all { it in '0'..'9' }) mins = ArrayList(mins).apply { set(i,v) }
                        } }
                    }
                }
                PrefInput("尺码复查天数", fit) { fit = it }
            }
        } else PrefSmall("当前仅可修改设备显示设置。")
        PrefFold("通知方式", "bell", "应用内") {
            PrefSmall("目前只显示应用内提醒，不会请求定位或外部推送。")
            PrefLink("查看或暂缓提醒") { ui.go("garments/reminders/") }
        }
        PrefFold("显示与无障碍", "settings", "字体 / 减少动态", !edit) {
            PrefSelect("字体", mapOf("false" to "标准", "true" to "大字"), large.toString()) { large = it.toBoolean() }
            PrefSelect("动态效果", mapOf("false" to "标准", "true" to "减少动态"), reduced.toString()) { reduced = it.toBoolean() }
            PrefSmall("保存只影响这台设备的显示。")
        }
        PrefButton("保存偏好") {
            runCatching {
                if (edit) {
                    require((fit.isEmpty() || fit.toIntOrNull() in 0..365) && (budget.isEmpty() ||
                        (Regex("[0-9]{1,7}(\\.[0-9]{1,2})?").matches(budget) && budget.toDouble() <= 1000000))) { "请核对预算与复查天数" }
                    val threshold = JSONObject()
                    inventoryKinds.forEachIndexed { i, kind -> threshold.put(kind, mins[i].toIntOrNull() ?: 0) }
                    val row = JSONObject(home.toString()).put("activity",activity).put("layerFeeling",feeling)
                        .put("readingLanguage",language).put("readingTheme",theme).put("readingBudget",budget.toDoubleOrNull() ?: JSONObject.NULL)
                        .put("fitReviewDays",fit.toIntOrNull() ?: 0).put("thresholds", threshold)
                    row.put("demo",demo)
                    check(!ui.readOnly && uid == ui.accountInfo?.optString("id").orEmpty()) { "连接状态已变化，请重新打开偏好设置" }
                    ui.store.save("settings",row)
                }
                ui.prefs.edit().putString("displayScale.$uid",if(large) "large" else "normal")
                    .putString("motion.$uid", if(reduced) "reduce" else "normal").apply()
                ui.refresh(); ui.message("偏好已保存"); ui.back()
            }.onFailure { ui.message(it.message ?: "保存失败") }
        }
        PrefSmall(if(edit) "保存后更新推荐与提醒。" else "显示偏好仅保存在此设备。")
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Picture("/assets/backgrounds/m43-footer-books-original.webp", Modifier.size(96.dp,52.dp))
            Picture("/assets/backgrounds/m43-footer-house-original.webp", Modifier.size(110.dp,52.dp))
        }
    }
}

@Composable private fun ServerPanel(ui: Desk) {
    val p=ui.prefs
    var lan by rememberSaveable{mutableStateOf(SyncProtocol.lanAddress(p.getString("lan",null), p.getString("remote",null)))}
    var remote by rememberSaveable{mutableStateOf(p.getString("remote","").orEmpty())}
    var first by rememberSaveable{mutableStateOf(p.getBoolean("lanFirst",true))}
    var auto by rememberSaveable{mutableStateOf(p.getBoolean("auto",true))}
    var wifi by rememberSaveable{mutableStateOf(p.getBoolean("wifiOnly",true))}
    var background by rememberSaveable{mutableStateOf(p.getBoolean("background",true))}
    var result by remember{mutableStateOf("")}
    var busy by remember{mutableStateOf(false)}
    var confirm by remember{mutableStateOf(false)}
    var clearLocal by remember { mutableStateOf(false) }
    val scope=rememberCoroutineScope()
    fun start(block:suspend ()->String){
        busy=true;result="正在连接…"
        scope.launch{ result=runCatching{withContext(Dispatchers.IO){block()}}.getOrElse{it.message?:"连接失败"};busy=false;ui.refresh() }
    }
    fun addresses()=SyncProtocol.addresses(lan,remote,first,auto)
    fun save(){
        p.edit().putString("lan",lan.trim()).putString("remote",remote.trim()).putBoolean("auto",auto).putBoolean("wifiOnly",wifi).putBoolean("lanFirst",first).putBoolean("background",background).apply()
        ui.store.schedule();ui.refresh();result="同步设置已保存"
    }
    PrefPage(ui,"服务器与同步") {
        PrefCard {
            PrefHeading("${ui.store.pending()} 项待同步", "database")
            Text(ui.store.status())
            PrefButton("立即同步", !busy && ui.store.addresses().isNotEmpty()) { start { ui.store.sync() } }
            PrefLink("核对变更 (${ui.store.conflicts().size})", "draft") { ui.go("conflicts") }
            if(result.isNotBlank()) Text(result, color = prefSea)
        }
        PrefCard {
            PrefSmall("留空即可仅保存在手机。远程连接建议使用 HTTPS 或可信组网，HTTP 会明文传输数据。")
            PrefInput("局域网地址",lan){lan=it.trim()}
            PrefInput("远程或组网地址",remote){remote=it.trim()}
            PrefToggle("局域网优先",first){first=it};PrefToggle("连接失败自动切换",auto){auto=it}
            PrefToggle("仅 Wi-Fi 上传原图",wifi){wifi=it};PrefToggle("允许后台同步",background){background=it}
            HouseActionRow {
                HouseButton("测试连接", actionCell(), enabled = !busy) { start {
                    val client=okhttp3.OkHttpClient.Builder().followRedirects(false).callTimeout(8,java.util.concurrent.TimeUnit.SECONDS).build()
                    SyncProtocol.addresses(lan,remote,first,true).joinToString("\n"){url->
                        val state=runCatching{client.newCall(okhttp3.Request.Builder().url("$url/api/family/session").build()).execute().use{r->
                            check(r.isSuccessful);val json=JSONObject(r.body!!.string());when(json.getString("mode")){"local"->"服务器可用";"mail"->"此服务需要登录，请使用单用户服务";else->error("未知服务")}
                        }}.getOrElse{"连接失败"};"$url  $state"
                    }.ifBlank{"请先填写服务地址"}
                } }
                HouseButton("保存设置", actionCell(), primary = true, enabled = !busy) {
                    runCatching{if(addresses().isEmpty())save() else confirm=true}.onFailure{result=it.message.orEmpty()}
                }
            }
        }
        HouseAction(compact = true, onClick = { clearLocal = true }) { Text("清除本机数据", color = HouseStyle.danger) }
    }
    if(clearLocal) PrefConfirm("清除本机数据？", "将永久清除本机记录、照片、连接信息及 ${ui.store.pending()} 条待同步变更。不会删除服务器数据。", { clearLocal = false }) {
        clearLocal = false
        runCatching { ui.store.resetLocal(); ui.refresh(); ui.go("today") }.onFailure { ui.message(it.message ?: "清除失败") }
    }
    if(confirm) PrefConfirm("连接服务器？", "请确认这些地址都指向自己的服务器。同步会发送本机待处理的记录和照片，并下载服务器资料。\n" + addresses().joinToString("\n"), { confirm=false }) { confirm=false;save() }
}
