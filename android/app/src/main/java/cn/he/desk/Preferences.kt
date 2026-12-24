package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.*
import org.json.JSONObject

@Composable internal fun PrefInput(label: String, value: String, modifier: Modifier = Modifier, onChange: (String) -> Unit) =
    OutlinedTextField(value, onChange, label = { Text(label) }, singleLine = true, modifier = modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp),
        colors = OutlinedTextFieldDefaults.colors(unfocusedBorderColor = prefLine, unfocusedContainerColor = Color.White, focusedContainerColor = Color.White))

@Composable internal fun PrefToggle(label: String, on: Boolean, set: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(label, Modifier.weight(1f)); Switch(on, set)
    }
}

@Composable internal fun PreferencesScreen(ui: Desk) = key(ui.route) {
    val route = ui.route
    ui.home()
    if (route in listOf("settings/assets", "settings/garment-ai", "settings/data", "settings/cdn") && !ui.canManageFamily) {
        PrefPage(ui, "设置") {
            PrefCard { Text("仅家庭管理员可以管理此项设置。") }
            PrefLink("家长账号与安全", "identity") { ui.go("settings/account") }
        }
    } else when (route) {
        "preferences", "settings/preferences" -> PersonalSettings(ui)
        "sync" -> ServerPanel(ui)
        "family", "settings/family", "settings/account", "settings/login", "settings/onboarding", "settings/invite" -> SettingsFamily(ui)
        "conflicts" -> PrefPage(ui, "核对变更") {
            val conflicts = ui.store.conflicts()
            if(conflicts.isEmpty()) Text("没有需要处理的变更")
            conflicts.forEach { row ->
                val kind = row.getString("kind"); val id = row.getString("id")
                PrefCard {
                    Text("$kind · " + row.optString("error"), fontWeight = FontWeight.Bold)
                    Text("本机内容"); Text(row.optJSONObject("local")?.toString(2) ?: "已删除")
                    Text("家庭服务"); Text(row.optJSONObject("remote")?.toString(2) ?: "无此记录")
                    Row { listOf(true,false).forEach { local ->
                        TextButton(enabled = !local || !ui.readOnly, onClick = {
                            runCatching { ui.store.resolve(kind,id,local); ui.refresh() }.onFailure { ui.message(it.message.orEmpty()) }
                        }) { Text(if(local) "保留本机并重试" else "采用服务端") }
                    } }
                }
            }
        }
        "privacy", "settings/privacy" -> SettingsPrivacy(ui)
        "settings/garment-ai" -> SettingsAI(ui)
        "settings/cdn" -> SettingsCDN(ui)
        "settings/assets" -> SettingsPhotos(ui)
        "settings/data" -> SettingsExport(ui)
        "settings/children/home" -> ProfileScreen(ui)
        else -> if(route.startsWith("settings/help")) SettingsHelp(ui, route.removePrefix("settings/help").trim('/')) else SettingsHome(ui)
    }
}

private val inventoryKinds = listOf("上装", "下装", "连体衣", "外套", "鞋袜", "帽子", "其他", "袜子")
private fun choices(vararg names: String) = names.associateWith { it.ifEmpty { "不限" } }

@Composable private fun PersonalSettings(ui: Desk) {
    val home = ui.home()
    val uid = ui.accountInfo?.optString("id").orEmpty()
    val edit = !ui.readOnly
    val local = ui.localFamily
    val defaults = home.optJSONObject("thresholds") ?: JSONObject().put("上装", 2).put("下装", 2).put("鞋袜", 2)
    var city by rememberSaveable { mutableStateOf(home.lib("city")) }
    var activity by rememberSaveable { mutableStateOf(home.lib("activity").ifEmpty { "日常" }) }
    var feeling by rememberSaveable { mutableStateOf(home.lib("layerFeeling").ifEmpty { "适中" }) }
    var language by rememberSaveable { mutableStateOf(home.lib("readingLanguage")) }
    var theme by rememberSaveable { mutableStateOf(home.lib("readingTheme")) }
    var budget by rememberSaveable { mutableStateOf(home.lib("readingBudget").removeSuffix(".0")) }
    var fit by rememberSaveable { mutableStateOf(home.lib("fitReviewDays")) }
    var mins by rememberSaveable { mutableStateOf(ArrayList(inventoryKinds.map { defaults.lib(it) })) }
    var demo by rememberSaveable { mutableStateOf(home.optBoolean("demo", false)) }
    var large by rememberSaveable { mutableStateOf(ui.prefs.getString("displayScale.$uid", home.lib("displayScale")) == "large") }
    var reduced by rememberSaveable { mutableStateOf(ui.prefs.getString("motion.$uid", home.lib("motion")) == "reduce") }
    var picking by rememberSaveable { mutableStateOf(false) }
    if (picking) {
        var draft by rememberSaveable { mutableStateOf(city) }
        AlertDialog(onDismissRequest = { picking = false }, title = { Text("选择天气城市") }, text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                PrefInput("手动输入城市或区县", draft) { draft = it.take(40) }
                Text("常用城市", Modifier.padding(top = 12.dp), fontWeight = FontWeight.Bold)
                listOf("北京","上海","广州","深圳","杭州","成都","南京","武汉","西安").chunked(3).forEach { cities ->
                    Row { cities.forEach { name -> TextButton({ draft = name }, Modifier.weight(1f)) { Text(name) } } }
                }
                PrefSmall("仅按手动选择的城市查询天气，不读取设备定位。")
            }
        }, confirmButton = { TextButton({ city = draft.trim(); picking = false }) { Text("确定") } },
            dismissButton = { TextButton({ picking = false }) { Text("取消") } })
    }
    PrefPage(ui, "偏好与提醒") {
        if(edit) {
            PrefFold("穿衣与天气", "heart", initial = true) {
                Row(verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                    Text("体感", Modifier.width(78.dp),fontWeight = FontWeight.Bold)
                    listOf("偏冷", "适中", "偏热").forEach { name ->
                        Box(Modifier.weight(1f).background(if(feeling == name) Color(0xff408094) else Color(0xfffcf4ec),RoundedCornerShape(23.dp))
                            .border(1.dp,if(feeling == name) Color(0xff408094) else prefLine,RoundedCornerShape(23.dp))
                            .clickable { feeling = name }.heightIn(min = 44.dp),contentAlignment = Alignment.Center) {
                            Text(if(feeling == name) "✓ $name" else name,color = if(feeling == name) Color.White else prefInk)
                        }
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                    Text("城市",Modifier.width(78.dp),fontWeight = FontWeight.Bold)
                    Box(Modifier.weight(1f).background(Color(0xfffcf4ec),RoundedCornerShape(12.dp)).border(1.dp,prefLine,RoundedCornerShape(12.dp))) {
                        PrefLink(if(city.isEmpty()) "手动选择或输入" else "$city · 手动选择") { picking = true }
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                    Text("默认活动",Modifier.width(78.dp),fontWeight = FontWeight.Bold)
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
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        indices.forEach { i -> PrefInput(inventoryKinds[i]+"最低数量", mins[i], Modifier.weight(1f)) { v ->
                            if (v.length <= 2 && v.all { it in '0'..'9' }) mins = ArrayList(mins).apply { set(i,v) }
                        } }
                    }
                }
                PrefInput("尺码复查天数", fit) { fit = it }
            }
        } else PrefSmall("当前角色只能在此设备修改字体和动态效果。")
        PrefFold("通知方式", "bell", "应用内") {
            PrefSmall("目前只显示应用内提醒，不会请求定位或外部推送。")
            PrefLink("查看或暂缓提醒") { ui.go("garments/reminders/") }
        }
        PrefFold("显示与无障碍", "settings", "字体 / 减少动态", !edit) {
            PrefSelect("字体", mapOf("false" to "标准", "true" to "大字"), large.toString()) { large = it.toBoolean() }
            PrefSelect("动态效果", mapOf("false" to "标准", "true" to "减少动态"), reduced.toString()) { reduced = it.toBoolean() }
            PrefSmall("保存只影响当前账号在这台设备的显示。")
        }
        if (local && edit) PrefFold("演示数据", "identity") {
            PrefSelect("示例衣物与绘本", mapOf("true" to "显示示例", "false" to "仅显示我录入的数据"), demo.toString()) { demo = it.toBoolean() }
        }
        PrefButton("保存偏好") {
            runCatching {
                if (edit) {
                    require((fit.isEmpty() || fit.toIntOrNull() in 0..365) && (budget.isEmpty() ||
                        (Regex("[0-9]{1,7}(\\.[0-9]{1,2})?").matches(budget) && budget.toDouble() <= 1000000))) { "请核对预算与复查天数" }
                    val threshold = JSONObject()
                    inventoryKinds.forEachIndexed { i, kind -> threshold.put(kind, mins[i].toIntOrNull() ?: 0) }
                    val row = JSONObject(home.toString()).put("city",city.trim()).put("activity",activity).put("layerFeeling",feeling)
                        .put("readingLanguage",language).put("readingTheme",theme).put("readingBudget",budget.toDoubleOrNull() ?: JSONObject.NULL)
                        .put("fitReviewDays",fit.toIntOrNull() ?: 0).put("thresholds", threshold)
                    if (local) row.put("demo",demo)
                    check(!ui.readOnly && uid == ui.accountInfo?.optString("id").orEmpty()) { "账号或权限已更改" }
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
    var lan by rememberSaveable{mutableStateOf(p.getString("lan","").orEmpty())}
    var remote by rememberSaveable{mutableStateOf(p.getString("remote","").orEmpty())}
    var first by rememberSaveable{mutableStateOf(p.getBoolean("lanFirst",true))}
    var auto by rememberSaveable{mutableStateOf(p.getBoolean("auto",true))}
    var wifi by rememberSaveable{mutableStateOf(p.getBoolean("wifiOnly",true))}
    var background by rememberSaveable{mutableStateOf(p.getBoolean("background",true))}
    var result by remember{mutableStateOf("")}
    var busy by remember{mutableStateOf(false)}
    var confirm by remember{mutableStateOf(false)}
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
            PrefLink("家长账号与安全", "identity") { ui.go("settings/account") }
            if(result.isNotBlank()) Text(result, color = prefSea)
        }
        PrefCard {
            PrefSmall("留空即可仅保存在手机。远程连接建议使用 HTTPS 或可信组网，HTTP 会明文传输家庭数据。")
            PrefInput("局域网地址，如 http://192.168.1.10:4173",lan){lan=it.trim()}
            PrefInput("远程或组网地址",remote){remote=it.trim()}
            PrefToggle("局域网优先",first){first=it};PrefToggle("连接失败自动切换",auto){auto=it}
            PrefToggle("仅 Wi-Fi 上传原图",wifi){wifi=it};PrefToggle("允许后台同步",background){background=it}
            Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                OutlinedButton(enabled=!busy,onClick={start{
                    val client=okhttp3.OkHttpClient.Builder().followRedirects(false).callTimeout(8,java.util.concurrent.TimeUnit.SECONDS).build()
                    SyncProtocol.addresses(lan,remote,first,true).joinToString("\n"){url->
                        val state=runCatching{client.newCall(okhttp3.Request.Builder().url("$url/api/family/session").build()).execute().use{r->
                            check(r.isSuccessful);val json=JSONObject(r.body!!.string());when(json.getString("mode")){"local"->"家庭服务可用";"mail"->"需邮箱登录";else->error("未知服务")}
                        }}.getOrElse{"连接失败"};"$url  $state"
                    }.ifBlank{"请先填写服务地址"}
                }}){Text("测试连接")}
                Button(enabled=!busy,onClick={runCatching{if(addresses().isEmpty())save() else confirm=true}.onFailure{result=it.message.orEmpty()}}){Text("保存设置")}
            }
        }
        PrefLink("资源与版本", "download") { ui.go("updates") }
    }
    if(confirm) PrefConfirm("连接家庭服务？", "请确认这些地址都指向自己的家庭服务器。同步会发送本机待处理的记录和照片，并下载家庭资料。\n" + addresses().joinToString("\n"), { confirm=false }) { confirm=false;save() }
}
