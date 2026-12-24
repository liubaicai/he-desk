package cn.he.desk

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate

private val periods = mapOf("all" to "任意时段", "morning" to "上午", "afternoon" to "下午", "evening" to "晚上")
private val rainfall = mapOf("no" to "无雨", "light" to "小雨", "heavy" to "明显降雨", "unknown" to "不确定")

@Composable
private fun WeatherSummary(plan: Boolean, city: String, saved: JSONObject?, prior: JSONObject?, enabled: Boolean, edit: () -> Unit) {
    Box(Modifier.fillMaxWidth().heightIn(min = 139.dp)) {
        Picture("/assets/decorations/m18-cottage-original.webp", Modifier.align(Alignment.TopEnd).fillMaxWidth(.49f).height(148.dp))
        val sky = if (prior?.lib("rain") == "no") "partly" else "overcast"
        Picture("/assets/decorations/m18-sky-$sky-original.webp", Modifier.align(Alignment.TopCenter).offset(y = 14.dp).size(60.dp, 45.dp))
        Column(Modifier.padding(horizontal = HouseStyle.inset), verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            WeatherCityBadge(city.ifEmpty { if (enabled) "设置城市" else "城市未设置" }, manual = true, enabled = enabled, click = edit)
            val info = if (prior != null) {
                Row(Modifier.heightIn(min = 51.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(prior.getDouble("temp").degrees(), color = weatherBlue, style = HouseStyle.type(48, true))
                    Text("°C ", Modifier.align(Alignment.Top), color = weatherBlue, style = HouseStyle.type(26, true))
                    Text(rainfall[prior.lib("rain")] ?: "降雨待确认", style = HouseStyle.type(20, true))
                }
                val stamp = prior.lib("recordedAt").ifBlank { prior.lib("updated") }
                val updated = runCatching { weatherStamp(Instant.parse(stamp).toEpochMilli()) }.getOrDefault("时间未记录")
                val source = if (plan) "未来计划假设" else "手动输入"
                "$source · ${periods[prior.lib("period")] ?: "任意时段"} · $updated · 非实时预报"
            } else {
                Text(if (plan) "待填计划条件" else "待填天气", Modifier.padding(top = 18.dp), style = HouseStyle.type(20, true))
                if (saved == null) "可查逐时预报，也可手动输入。" else {
                    val date = saved.lib("date").ifBlank { saved.lib("updated") }
                    "历史／缓存条件 · $date · ${saved.lib("temp")}°C，不会用于新建议"
                }
            }
            Text(info, Modifier.background(Color(0xdffff7ed), RoundedCornerShape(6.dp)).padding(3.dp),
                style = HouseStyle.type(12), color = HouseStyle.muted)
        }
    }
}

@Composable
private fun WeatherModes(plan: Boolean, switch: () -> Unit) {
    val labels = listOf("今天的条件", "未来出行计划")
    val current = labels[if (plan) 1 else 0]
    HouseTabs(labels, current) { if (it != current) switch() }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun WeatherCityFields(ui: Desk, draft: String, update: (String) -> Unit, cancel: () -> Unit, applyCity: () -> Unit) {
    var showCities by rememberSaveable { mutableStateOf(false) }
    val known = (listOf(ui.home().lib("city")) + ui.rows("weather").filter { it.liveRecord }.map { it.lib("city") })
        .filter { it.isNotBlank() }.distinct().take(3)
    LibField("城市", draft, 40, change = update)
    if (known.isNotEmpty()) FlowRow(horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap), verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
        known.forEach { city -> HouseChip(city, draft == city) { update(city) } }
    }
    Text((if (showCities) "▾ " else "▸ ") + "选一个支持预报的城市", Modifier.fillMaxWidth().clickable { showCities = !showCities }.padding(vertical = 9.dp), style = HouseStyle.type(14))
    if (showCities) FlowRow(horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap), verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
        weatherCities.forEach { city -> HouseChip(city, draft == city) { update(city) } }
    }
    Text("不使用定位，只有点击查看预报才查询选定城市。", style = HouseStyle.type(12), color = weatherBrown)
    HouseActionRow {
        WeatherButton("撤销城市修改", actionCell(), click = cancel)
        WeatherButton("使用这个城市", actionCell(), primary = true, click = applyCity)
    }
}

@Composable
internal fun WeatherManual(ui: Desk, plan: Boolean, scroll: ScrollState) {
    val today = LocalDate.now(weatherZone)
    val enabled = !ui.readOnly
    val id = if (plan) "plan" else "home"
    val saved = ui.rows("weather").firstOrNull { it.liveRecord && it.libId == id }
    val prior = ui.savedWeather(plan)
    val initialCity = saved?.lib("city").orEmpty().ifBlank { ui.home().lib("city") }
    val initialDate = prior?.lib("date").orEmpty().ifBlank { prior?.lib("updated").orEmpty() }
        .ifBlank { today.plusDays(if (plan) 1 else 0).toString() }
    val initialPeriod = saved?.lib("period").orEmpty().ifBlank { "all" }
    val initialSpace = saved?.lib("space").orEmpty().ifBlank { "室外" }
    val initialMinutes = (saved?.optInt("minutes")?.takeIf { it in 10..720 } ?: 60).toString()
    val initialActivity = saved?.lib("activity").orEmpty().ifBlank { ui.home().lib("activity").ifBlank { "日常" } }
    val initialRain = prior?.lib("rain").orEmpty().ifBlank { "unknown" }
    val initialTemp = prior?.getDouble("temp")?.degrees().orEmpty()
    var city by rememberSaveable { mutableStateOf(initialCity) }
    var draft by rememberSaveable { mutableStateOf(city) }
    var date by rememberSaveable { mutableStateOf(initialDate) }
    var period by rememberSaveable { mutableStateOf(initialPeriod) }
    var space by rememberSaveable { mutableStateOf(initialSpace) }
    var minutes by rememberSaveable { mutableStateOf(initialMinutes) }
    var activity by rememberSaveable { mutableStateOf(initialActivity) }
    var rain by rememberSaveable { mutableStateOf(initialRain) }
    var temp by rememberSaveable { mutableStateOf(initialTemp) }
    var location by rememberSaveable { mutableStateOf(false) }
    var manual by rememberSaveable { mutableStateOf(prior == null) }
    var beforeCity by rememberSaveable { mutableStateOf(arrayListOf<String>()) }
    var help by rememberSaveable { mutableStateOf(false) }
    var pending by rememberSaveable { mutableStateOf("") }
    var status by rememberSaveable { mutableStateOf("") }
    var jump by remember { mutableStateOf("") }
    val focus = LocalFocusManager.current
    val changed = city != initialCity || draft.trim() != city || date != initialDate || period != initialPeriod ||
        space != initialSpace || minutes != initialMinutes || activity != initialActivity || rain != initialRain || temp != initialTemp
    fun clearConditions() {
        temp = ""
        rain = "unknown"
        manual = true
        status = "请重新填写天气。"
    }
    fun changeCity(value: String) {
        if (value.trim() != draft.trim()) {
            if (beforeCity.isEmpty()) beforeCity = arrayListOf(date, period, temp, rain, manual.toString(), status)
            clearConditions()
        }
        draft = value
    }
    fun cancelCity() {
        if (beforeCity.isNotEmpty() && beforeCity[0] == date && beforeCity[1] == period) {
            temp = beforeCity[2]
            rain = beforeCity[3]
            manual = beforeCity[4].toBoolean()
            status = beforeCity[5]
        }
        beforeCity = arrayListOf()
        draft = city
        location = false
        focus.clearFocus()
    }
    fun useCity() {
        city = draft.trim()
        draft = city
        beforeCity = arrayListOf()
        location = false
        focus.clearFocus()
    }
    fun editCity() { location = true; jump = "city" }
    fun leave(target: String) {
        if (target == "back" || changed) ui.back()
        if (target != "back") ui.go(target)
    }
    fun switch() {
        val next = if (plan) "weather/manual" else "weather/plan"
        if (changed) pending = next else leave(next)
    }
    BackHandler(enabled && changed) { pending = "back" }
    if (pending.isNotEmpty()) AlertDialog(onDismissRequest = { pending = "" }, title = { Text("天气条件还没保存") },
        text = { Text("切换后会丢失本次输入。确定切换？") }, dismissButton = { HouseButton("继续填写", compact = true) { pending = "" } },
        confirmButton = { HouseButton("确定切换", primary = true, compact = true) { val next = pending; pending = ""; leave(next) } })
    if (help) AlertDialog(onDismissRequest = { help = false }, title = { Text("天气说明") },
        text = { Text("首页和天气详情自动查询当前城市的逐时预报，只使用城市地名或粗略中心坐标和日期，不读取定位。管理员切换城市可更新家庭默认城市。手填天气和出行计划单独保存，过期预报只供查看。") },
        confirmButton = { HouseButton("关闭", compact = true) { help = false } })
    fun save() {
        focus.clearFocus()
        val value = temp.toDoubleOrNull()
        if (draft.isBlank()) {
            status = "请先填写城市名称。"
            editCity()
            return
        }
        if (date < LibraryRules.today()) { status = "请选择今天或未来的日期。"; return }
        if (value == null || value !in -70.0..65.0 || !temp.matches(Regex("[-+]?\\d+(?:\\.\\d?)?"))) {
            status = "请填写 −70 到 65℃ 之间的温度，最多一位小数。"
            manual = true
            return
        }
        useCity()
        val future = date > LibraryRules.today()
        val row = JSONObject().put("id", if (future) "plan" else "home").put("city", city).put("date", date).put("period", period)
            .put("temp", value).put("rain", rain).put("space", space).put("minutes", minutes.toInt())
            .put("activity", activity).put("source", "manual").put("manualEntry", 1).put("recordedAt", Instant.now().toString())
            .put("kind", if (future) "assumption" else "actual")
        val before = ui.rows("weather")
        ui.save("weather", row)
        if (before === ui.rows("weather")) return
        if (!future && ui.canSaveWeatherCity() && ui.home().lib("city") != city) {
            ui.save("settings", ui.home().libCopy().put("city", city))
        }
        temp = value.degrees()
        status = ""
        manual = false
        location = false
        if (future != plan) {
            ui.back()
            ui.go(if (future) "weather/plan" else "weather/manual")
        } else jump = "advice"
    }
    WeatherSummary(plan, draft.trim(), saved, prior, enabled, ::editCity)
    Column(verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
        WeatherModes(plan, ::switch)
        OutingForecast(ui, draft.trim(), date, period, ::editCity) { h ->
            temp = h.temp.degrees()
            manual = true
            status = "已带入 ${h.time} 温度，降雨未改动，尚未保存。"
            jump = "manual"
        }
    }
    OutingFields(enabled, period, space, minutes, activity, date,
        { if (period != it) { period = it; clearConditions() } }, { space = it }, { minutes = it }, { activity = it },
        { if (date != it) { date = it; clearConditions() } })
    var cityY by remember { mutableIntStateOf(0) }
    var manualY by remember { mutableIntStateOf(0) }
    var adviceY by remember { mutableIntStateOf(0) }
    val reduce = LocalReduceMotion.current
    LaunchedEffect(jump) {
        if (jump.isNotEmpty()) {
            withFrameNanos { }
            val offset = when (jump) { "city" -> cityY; "manual" -> manualY; else -> adviceY }
            if (reduce) scroll.scrollTo(offset) else scroll.animateScrollTo(offset)
            jump = ""
        }
    }
    HouseCard(Modifier.onGloballyPositioned { cityY = it.positionInParent().y.toInt() }, padding = HouseStyle.gap) {
        Text("📍 城市设置", Modifier.fillMaxWidth().clickable(enabled = enabled) { location = !location }.padding(vertical = HouseStyle.gap), style = HouseStyle.type(16, true))
        if (location && enabled) WeatherCityFields(ui, draft, ::changeCity, ::cancelCity) {
            if (draft.isBlank()) ui.message("请填写城市名称。") else useCity()
        }
    }
    HouseCard(Modifier.onGloballyPositioned { manualY = it.positionInParent().y.toInt() }, color = HouseStyle.tint, padding = HouseStyle.gap) {
        Row(Modifier.fillMaxWidth().heightIn(min = HouseStyle.compact).clickable { manual = !manual },
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            WeatherArt(0, true)
            Text("手动填写温度与降雨", Modifier.weight(1f), style = HouseStyle.type(15, true))
            Text(if (manual) "⌃" else "⌄")
        }
        if (manual) Row(horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("温度（°C）", style = HouseStyle.type(13))
                OutlinedTextField(temp, { temp = it.take(8); status = "" }, Modifier.fillMaxWidth(), enabled = enabled,
                    shape = RoundedCornerShape(HouseStyle.control), singleLine = true)
            }
            Column(Modifier.weight(1f)) {
                Text("降雨", style = HouseStyle.type(13))
                WeatherPicker(rain, rainfall, enabled) { rain = it }
            }
        }
    }
    Text("ⓘ 改日期、城市或时段后，请重新填写天气。", Modifier.padding(horizontal = HouseStyle.inset), style = HouseStyle.type(12), color = HouseStyle.muted)
    if (status.isNotBlank()) Text(status, Modifier.padding(horizontal = HouseStyle.inset), color = HouseStyle.danger, style = HouseStyle.type(12))
    if (enabled) HouseAction(Modifier.fillMaxWidth(), primary = true, onClick = ::save) {
        WeatherArt(1, true)
        Text("生成穿搭建议")
    } else Text("仅可查看。家庭编辑成员可以生成建议。", style = HouseStyle.type(13))
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
        val caption = when { plan -> "计划条件"; prior != null -> "今天条件"; saved != null -> "缓存条件"; else -> "手动天气" }
        Text("$caption · ", style = HouseStyle.type(12), color = weatherBrown)
        Text(if (plan) "查看今天" else "查看出行计划", Modifier.clickable(onClick = ::switch), color = weatherBlue, style = HouseStyle.type(12))
        Text(" · ", style = HouseStyle.type(12))
        Text("天气说明", Modifier.clickable { help = true }, color = weatherBlue, style = HouseStyle.type(12))
    }
    if (prior != null) Box(Modifier.onGloballyPositioned { adviceY = it.positionInParent().y.toInt() }) { ManualAdvice(ui, prior, changed) }
}

@Composable
internal fun WeatherSaveActions(ui: Desk, manual: JSONObject, pieces: List<JSONObject>) {
    var action by rememberSaveable { mutableStateOf("") }
    var name by rememberSaveable { mutableStateOf("${manual.lib("city")} ${manual.lib("activity")}") }
    HouseActionRow {
        WeatherButton("收藏为搭配", actionCell(), primary = true) { action = "outfits" }
        if (manual.libId == "home") WeatherButton("记下实际穿着", actionCell()) { action = "wear" }
    }
    if (action.isEmpty()) return
    val outfit = action == "outfits"
    AlertDialog(onDismissRequest = { action = "" }, title = { Text(if (outfit) "收藏为搭配" else "记下实际穿着") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                Text(pieces.joinToString("、") { it.libName })
                LibField(if (outfit) "搭配名称" else "穿着标题", name, 80) { name = it }
            }
        }, dismissButton = { HouseButton("取消", compact = true) { action = "" } }, confirmButton = {
            HouseButton("确认保存", primary = true, compact = true, enabled = name.isNotBlank()) {
                val row = JSONObject().put("name", name.trim()).put("childId", ui.childId).put("scene", manual.lib("activity"))
                    .put("garmentIds", JSONArray(pieces.map { it.libId })).put("items", JSONArray(pieces.map { item ->
                        JSONObject().put("id", item.libId).put("name", item.libName).put("category", item.lib("category")).put("photo", item.lib("photo"))
                    }))
                // Pending conditions are uploaded before this outfit. Each accepted edit increments the revision.
                if (outfit) row.put("composer", 1).put("favorite", true).put("weather", manual).put("source", "weather")
                    .put("weatherId", manual.libId).put("weatherRev", manual.optLong("_rev", 1) + ui.store.pendingCount("weather", manual.libId))
                else row.put("wearEntry", 1).put("date", manual.lib("date"))
                val before = ui.rows(action)
                ui.save(action, row)
                if (before !== ui.rows(action)) { action = ""; ui.message("已保存") }
            }
        })
}
