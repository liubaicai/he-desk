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
private fun WeatherSummary(city: String, date: String, period: String, forecastHour: WeatherHour?,
                           loading: Boolean, prior: JSONObject?, enabled: Boolean, edit: () -> Unit) {
    Box(Modifier.fillMaxWidth().heightIn(min = 132.dp)) {
        Picture("/assets/decorations/m18-cottage-original.webp", Modifier.align(Alignment.TopEnd).fillMaxWidth(.49f).height(142.dp))
        val activeRain = forecastHour?.forecastRain ?: prior?.lib("rain")
        val sky = if (activeRain == "no") "partly" else "overcast"
        Picture("/assets/decorations/m18-sky-$sky-original.webp", Modifier.align(Alignment.TopCenter).offset(y = 14.dp).size(60.dp, 45.dp))
        Column(Modifier.padding(horizontal = HouseStyle.inset), verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            WeatherCityBadge(city.ifEmpty { if (enabled) "设置城市" else "城市未设置" }, manual = true, enabled = enabled, click = edit)
            val info = when {
                forecastHour != null -> {
                    Row(Modifier.heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(forecastHour.temp.forecastLabel(), color = weatherBlue, style = HouseStyle.type(46, true))
                        Text("°C ", Modifier.align(Alignment.Top), color = weatherBlue, style = HouseStyle.type(24, true))
                        Text(forecastHour.sky, style = HouseStyle.type(19, true))
                    }
                    buildString {
                        append("$date ${forecastHour.time} · ${periods[period] ?: "任意时段"}")
                        forecastHour.rain?.let { append(" · 降水 $it%") }
                    }
                }
                prior != null -> {
                    Row(Modifier.heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(prior.getDouble("temp").degrees(), color = weatherBlue, style = HouseStyle.type(46, true))
                        Text("°C ", Modifier.align(Alignment.Top), color = weatherBlue, style = HouseStyle.type(24, true))
                        Text(rainfall[prior.lib("rain")] ?: "", style = HouseStyle.type(19, true))
                    }
                    "${prior.lib("date")} · ${periods[prior.lib("period")] ?: "任意时段"}"
                }
                city.isBlank() -> {
                    Text("请选择城市", Modifier.padding(top = 16.dp), style = HouseStyle.type(20, true))
                    ""
                }
                loading -> {
                    Text("正在加载天气…", Modifier.padding(top = 16.dp), style = HouseStyle.type(20, true))
                    "$date · ${periods[period] ?: "任意时段"}"
                }
                else -> {
                    Text("暂未获取到天气", Modifier.padding(top = 16.dp), style = HouseStyle.type(20, true))
                    "$date · ${periods[period] ?: "任意时段"}"
                }
            }
            if (info.isNotEmpty()) Text(info, Modifier.background(Color(0xdffff7ed), RoundedCornerShape(6.dp)).padding(3.dp),
                style = HouseStyle.type(12), color = HouseStyle.muted)
        }
    }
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
    HouseActionRow {
        WeatherButton("撤销城市修改", actionCell(), click = cancel)
        WeatherButton("使用这个城市", actionCell(), primary = true, click = applyCity)
    }
}

@Composable
internal fun WeatherManual(ui: Desk, initialPlan: Boolean, scroll: ScrollState) {
    val today = LocalDate.now(weatherZone)
    val enabled = !ui.readOnly
    val initialSaved = ui.rows("weather").firstOrNull { it.liveRecord && it.libId == if (initialPlan) "plan" else "home" }
    val initialPrior = ui.savedWeather(initialPlan)
    val initialCity = initialSaved?.lib("city").orEmpty().ifBlank { ui.home().lib("city") }
    val initialDate = initialPrior?.lib("date").orEmpty().ifBlank { initialPrior?.lib("updated").orEmpty() }
        .ifBlank { today.plusDays(if (initialPlan) 1 else 0).toString() }
    val initialPeriod = initialSaved?.lib("period").orEmpty().ifBlank { "all" }
    val initialSpace = initialSaved?.lib("space").orEmpty().ifBlank { "室外" }
    val initialMinutes = (initialSaved?.optInt("minutes")?.takeIf { it in 10..720 } ?: 60).toString()
    val initialActivity = initialSaved?.lib("activity").orEmpty().ifBlank { ui.home().lib("activity").ifBlank { "日常" } }
    var city by rememberSaveable { mutableStateOf(initialCity) }
    var draft by rememberSaveable { mutableStateOf(city) }
    var date by rememberSaveable { mutableStateOf(initialDate) }
    var period by rememberSaveable { mutableStateOf(initialPeriod) }
    var space by rememberSaveable { mutableStateOf(initialSpace) }
    var minutes by rememberSaveable { mutableStateOf(initialMinutes) }
    var activity by rememberSaveable { mutableStateOf(initialActivity) }
    var forecastHour by remember { mutableStateOf<WeatherHour?>(null) }
    var location by rememberSaveable { mutableStateOf(false) }
    var pending by rememberSaveable { mutableStateOf(false) }
    var status by rememberSaveable { mutableStateOf("") }
    var jump by remember { mutableStateOf("") }
    val focus = LocalFocusManager.current
    val future = date > LibraryRules.today()
    val prior = ui.savedWeather(future)?.takeIf { it.lib("date") == date }
    val changed = city != initialCity || draft.trim() != city || date != initialDate || period != initialPeriod ||
        space != initialSpace || minutes != initialMinutes || activity != initialActivity
    fun cancelCity() {
        draft = city
        location = false
        focus.clearFocus()
    }
    fun useCity() {
        val next = draft.trim()
        if (next != city) forecastHour = null
        city = next
        draft = city
        status = ""
        location = false
        focus.clearFocus()
    }
    fun editCity() { location = true; jump = "city" }
    BackHandler(enabled && changed) { pending = true }
    if (pending) AlertDialog(onDismissRequest = { pending = false }, title = { Text("出行条件还没保存") },
        text = { Text("返回后会丢失本次修改。确定离开？") }, dismissButton = { HouseButton("继续编辑", compact = true) { pending = false } },
        confirmButton = { HouseButton("确定离开", primary = true, compact = true) { pending = false; ui.back() } })
    fun save() {
        focus.clearFocus()
        if (draft.isBlank()) {
            status = "请先填写城市名称。"
            editCity()
            return
        }
        if (date < LibraryRules.today()) { status = "请选择今天或未来的日期。"; return }
        useCity()
        val active = forecastHour
        val value = active?.temp ?: prior?.takeIf { it.lib("city") == city }?.optDouble("temp")
        if (value == null || value !in -70.0..65.0) {
            status = "暂未获取到该日期的天气预报，请刷新预报后再试。"
            return
        }
        val rain = active?.forecastRain ?: prior?.lib("rain").orEmpty().ifBlank { "unknown" }
        val isFuture = date > LibraryRules.today()
        val row = JSONObject().put("id", if (isFuture) "plan" else "home").put("city", city).put("date", date).put("period", period)
            .put("temp", value).put("rain", rain).put("space", space).put("minutes", minutes.toInt())
            .put("activity", activity).put("source", "manual").put("manualEntry", 1).put("recordedAt", Instant.now().toString())
            .put("kind", if (isFuture) "assumption" else "actual")
        val before = ui.rows("weather")
        ui.save("weather", row)
        if (before === ui.rows("weather")) return
        if (!isFuture && ui.canSaveWeatherCity() && ui.home().lib("city") != city) {
            ui.save("settings", ui.home().libCopy().put("city", city))
        }
        status = ""
        location = false
        jump = "advice"
    }
    val normalizedCity = weatherCity(city)
    val cityValid = normalizedCity.matches(weatherCityPattern)
    val dateValid = runCatching { LocalDate.parse(date) in today..today.plusDays(6) }.getOrDefault(false)
    val weatherState = if (cityValid && dateValid) rememberWeather(ui, normalizedCity, date) else null
    WeatherSummary(city, date, period, forecastHour, weatherState?.loading == true, prior, enabled, ::editCity)
    OutingForecast(weatherState, cityValid, dateValid, date, period, forecastHour?.time.orEmpty(), ::editCity) { _, h ->
        forecastHour = h
        status = ""
    }
    OutingFields(enabled, period, space, minutes, activity, date,
        { period = it }, { space = it }, { minutes = it }, { activity = it },
        { if (date != it) { date = it; forecastHour = null } })
    var cityY by remember { mutableIntStateOf(0) }
    var adviceY by remember { mutableIntStateOf(0) }
    val reduce = LocalReduceMotion.current
    LaunchedEffect(jump) {
        if (jump.isNotEmpty()) {
            withFrameNanos { }
            val offset = when (jump) { "city" -> cityY; else -> adviceY }
            if (reduce) scroll.scrollTo(offset) else scroll.animateScrollTo(offset)
            jump = ""
        }
    }
    HouseCard(Modifier.onGloballyPositioned { cityY = it.positionInParent().y.toInt() }, padding = HouseStyle.gap) {
        Text("📍 城市设置", Modifier.fillMaxWidth().clickable(enabled = enabled) { location = !location }.padding(vertical = HouseStyle.gap), style = HouseStyle.type(16, true))
        if (location && enabled) WeatherCityFields(ui, draft, { draft = it }, ::cancelCity) {
            if (draft.isBlank()) ui.message("请填写城市名称。") else useCity()
        }
    }
    if (status.isNotBlank()) Text(status, Modifier.padding(horizontal = HouseStyle.inset), color = HouseStyle.danger, style = HouseStyle.type(12))
    if (enabled) HouseAction(Modifier.fillMaxWidth(), primary = true, onClick = ::save) {
        WeatherArt(1, true)
        Text("生成穿搭建议")
    } else Text("仅可查看。家庭编辑成员可以生成建议。", style = HouseStyle.type(13))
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
