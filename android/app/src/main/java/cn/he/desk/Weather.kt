package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.*
import org.json.JSONObject

internal val weatherInk = Color(0xff293e50)
internal val weatherBlue = Color(0xff397288)
internal val weatherBrown = Color(0xff76553f)

internal class WeatherState {
    var now by mutableLongStateOf(System.currentTimeMillis())
    var data by mutableStateOf<WeatherDay?>(null)
    var loading by mutableStateOf(true)
    var issue by mutableStateOf("")
    var retry by mutableIntStateOf(0)
    val current get() = data?.current(now)
    val fresh get() = data?.fresh(now) == true
}

@Composable
internal fun rememberWeather(ui: Desk, city: String, date: String): WeatherState {
    val state = remember(city, date) { WeatherState() }
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val routes = ui.store.addresses()
    LaunchedEffect(state, state.retry, lifecycle, routes) {
        if (city.isBlank()) {
            state.loading = false
            return@LaunchedEffect
        }
        val cache = ui.context.getSharedPreferences("weather", 0)
        val key = "$date/$city"
        var force = state.retry > 0
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            var lastHour = -1
            while (isActive) {
                val now = System.currentTimeMillis()
                state.now = now
                val hour = weatherTime(now).hour
                val cached = runCatching { weatherDay(JSONObject(cache.getString(key, null) ?: ""), city, date) }
                    .getOrNull()?.takeIf { it.usable(now) }
                state.data = cached
                if (force || cached?.fresh(now) != true || lastHour >= 0 && hour != lastHour ||
                    date == LibraryRules.today() && cached.current(now) == null) {
                    state.loading = true
                    state.issue = ""
                    force = false
                    try {
                        val family: ((String) -> String)? = if (routes.isEmpty()) null else ui.store::familyWeather
                        val day = withContext(Dispatchers.IO) { loadWeather(city, date, now, family) }
                        state.data = day
                        val edit = cache.edit().putString(key, day.encode())
                        cache.all.keys.filter { it.substringBefore('/') < LibraryRules.today() }.forEach { edit.remove(it) }
                        edit.apply()
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        state.issue = e.message ?: "暂时无法获取天气"
                    } finally {
                        state.loading = false
                    }
                } else state.loading = false
                lastHour = hour
                state.now = System.currentTimeMillis()
                val untilHour = 3600_000L - state.now % 3600_000L
                val wait = if (state.fresh) state.data!!.at + weatherTTL - state.now else 60_000L
                delay(minOf(untilHour, wait).coerceAtLeast(1000L) + 100L)
            }
        }
    }
    return state
}

private fun Desk.forecastCity() = weatherCity(home().lib("city").ifBlank {
    rows("weather").firstOrNull { it.libId == "home" && it.liveRecord }?.lib("city").orEmpty()
})

internal fun Desk.canSaveWeatherCity(): Boolean {
    val profile = store.session()
    return !readOnly && (store.addresses().isEmpty() || profile.lib("mode") == "local" ||
        profile.optJSONObject("account")?.lib("role") == "admin")
}

@Composable
private fun currentWeatherState(ui: Desk, city: String): WeatherState {
    var date by remember { mutableStateOf(LibraryRules.today()) }
    val state = rememberWeather(ui, city, date)
    LaunchedEffect(state.now) { date = LibraryRules.today() }
    return state
}

@Composable
internal fun HomeWeather(ui: Desk, openRequest: Int = 0) {
    var handled by rememberSaveable { mutableIntStateOf(0) }
    LaunchedEffect(openRequest) {
        if (openRequest > handled) ui.go("weather/manual")
        handled = openRequest
    }
    val city = ui.forecastCity()
    val state = currentWeatherState(ui, city)
    val hour = state.current
    val summary = hour?.let { "$city ${it.temp.degrees()}℃" } ?: city.ifBlank { "选择城市" }
    val hint = when {
        city.isEmpty() -> ""
        hour != null -> (if (state.fresh) "" else "缓存 · ") + hour.sky
        state.loading -> "查询中…"
        else -> "暂无预报 · 重试"
    }
    LaunchedEffect(summary, hint) {
        ui.prefs.edit().putString("weatherText", if (hour == null) "" else "$summary · $hint").apply()
    }
    Surface(onClick = { ui.go("weather/now") }, shape = RoundedCornerShape(24.dp), color = Color(0xfffffbf7),
        border = BorderStroke(1.dp, Color(0xfff0e4d3)), modifier = Modifier.widthIn(max = 148.dp).heightIn(min = 44.dp)
            .semantics { contentDescription = "天气与穿搭，$summary，$hint" }) {
        Column(Modifier.padding(horizontal = 9.dp, vertical = 5.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            val title = if (hour == null && state.loading && city.isNotEmpty()) "$city · 查询中" else "${hour?.mark.orEmpty()} $summary".trim()
            Text(title, fontSize = 12.sp, lineHeight = 16.sp,
                fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (hour != null || !state.loading && city.isNotEmpty()) Text(hint, fontSize = 11.sp, lineHeight = 15.sp, color = weatherBrown, maxLines = 1)
        }
    }
}

@Composable
internal fun WeatherScreen(ui: Desk, page: String) = key(page) {
    val now = page == "now"
    WebTitle(if (now) "天气与穿搭" else "天气与出行")
    val scroll = rememberScrollState()
    CompositionLocalProvider(LocalContentColor provides weatherInk) {
        Column(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xfffff5e8), Color(0xfffaf0e7))))
            .imePadding().verticalScroll(scroll).padding(start = 10.dp, end = 10.dp, top = 8.dp, bottom = 15.dp),
            verticalArrangement = Arrangement.spacedBy(11.dp)) {
            if (now) CurrentWeather(ui) else WeatherManual(ui, page == "plan", scroll)
        }
    }
}

@Composable
internal fun WeatherCard(body: @Composable ColumnScope.() -> Unit) {
    Surface(Modifier.fillMaxWidth(), shape = RoundedCornerShape(20.dp), color = Color(0xfffffaf4),
        contentColor = weatherInk, shadowElevation = 2.dp) {
        Column(Modifier.padding(horizontal = 12.dp, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(9.dp), content = body)
    }
}

@Composable
internal fun WeatherButton(label: String, modifier: Modifier = Modifier, primary: Boolean = false, click: () -> Unit) {
    val shape = RoundedCornerShape(24.dp)
    Text(label, modifier.clip(shape).background(if (primary) weatherBlue else Color(0xfffffaf4))
        .border(1.dp, if (primary) weatherBlue else Color(0xffe7cbb5), shape).clickable(onClick = click)
        .padding(horizontal = 11.dp, vertical = 6.dp), color = if (primary) Color.White else weatherInk,
        fontSize = 12.sp, lineHeight = 18.sp, fontWeight = FontWeight.Bold)
}

@Composable
internal fun WeatherCityBadge(name: String, manual: Boolean = false, enabled: Boolean = true, click: () -> Unit) {
    val shape = RoundedCornerShape(22.dp)
    Row(Modifier.heightIn(min = 44.dp).clip(shape).clickable(enabled = enabled, onClick = click)
        .padding(vertical = if (manual) 7.dp else 0.dp).background(Color(0xffe2eff3), shape)
        .border(1.dp, Color(0xffcce0e6), shape).padding(horizontal = 10.dp, vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
        Picture("/assets/decorations/m18-city-pin-original.webp", Modifier.size(15.dp, 17.dp))
        Text(name, Modifier.widthIn(max = 152.dp), color = Color(0xff305e72), fontWeight = FontWeight.Bold,
            fontSize = if (manual) 12.sp else 14.sp, lineHeight = 20.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (!manual) Icon(Icons.Rounded.KeyboardArrowDown, null, Modifier.size(16.dp), tint = weatherBlue)
        else if (enabled) Text(if (name == "设置城市") "›" else "更换 ›", fontSize = 12.sp, color = weatherBlue)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CurrentWeather(ui: Desk) {
    val defaultCity = ui.forecastCity()
    var city by rememberSaveable(defaultCity) { mutableStateOf(defaultCity) }
    var editor by rememberSaveable { mutableStateOf(false) }
    val state = currentWeatherState(ui, city)
    val hour = state.current
    val day = state.data
    fun choose(value: String) {
        val next = weatherCity(value)
        if (ui.canSaveWeatherCity()) {
            if (next != ui.home().lib("city")) {
                ui.save("settings", ui.home().libCopy().put("city", next))
                if (ui.home().lib("city") != next) return
            }
        } else ui.message("仅本次查看，家庭默认城市可由管理员修改")
        if (city == next) state.retry++
        city = next
        editor = false
    }
    Box(Modifier.fillMaxWidth().heightIn(min = 139.dp)) {
        Picture("/assets/decorations/m18-cottage-original.webp", Modifier.align(Alignment.CenterEnd).fillMaxWidth(.44f).height(139.dp))
        Column(Modifier.align(Alignment.CenterStart).padding(horizontal = 10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            WeatherCityBadge(city.ifEmpty { "选择城市" }) { editor = true }
            if (hour != null && day != null) {
                Column {
                    Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                        Row {
                            Text(hour.temp.degrees(), fontWeight = FontWeight.Black, color = Color(0xff315164),
                                fontSize = 39.sp, lineHeight = 46.sp, letterSpacing = (-2).sp)
                            Text("℃", Modifier.padding(top = 4.dp), fontWeight = FontWeight.Black, fontSize = 22.sp, color = Color(0xff315164))
                        }
                        Text(hour.sky, Modifier.padding(bottom = 4.dp).background(Color(0xc9fff7ee), RoundedCornerShape(8.dp)).padding(3.dp),
                            fontWeight = FontWeight.ExtraBold, fontSize = 16.sp, lineHeight = 20.sp)
                    }
                    val detail = Modifier.background(Color(0xb3fff7ed), RoundedCornerShape(6.dp)).padding(horizontal = 3.dp)
                    Text("今日 ${day.low.degrees()}° ~ ${day.high.degrees()}° · ${hour.precipitation}", detail, color = Color(0xff61636a), fontSize = 12.sp, lineHeight = 19.sp)
                    Text("${day.date} ${hour.time} ${if (hour == day.observation) "实况" else "预报"}${if (state.fresh) "" else " · 过期缓存"}",
                        detail, color = Color(0xff61636a), fontSize = 12.sp, lineHeight = 19.sp)
                }
            } else Text(when {
                city.isEmpty() -> "选个城市，看实时穿搭建议"
                state.loading -> "正在获取预报…"
                else -> "$city · 暂无预报"
            }, Modifier.fillMaxWidth(.62f), fontSize = 14.sp)
        }
    }
    if (editor) {
        var input by rememberSaveable { mutableStateOf(city) }
        AlertDialog(onDismissRequest = { editor = false }, title = { Text("当前城市") }, text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                LibField("城市或区县，如杭州市余杭区", input, 40) { input = it }
                Text(if (ui.canSaveWeatherCity()) "选择后将更新默认城市。" else "仅本次查看，家庭默认城市由管理员修改。", fontSize = 13.sp)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    weatherCities.forEach { WeatherButton(it) { choose(it) } }
                }
            }
        }, confirmButton = { TextButton({ choose(input) }, enabled = weatherCity(input).matches(weatherCityPattern)) { Text("使用这个城市") } },
            dismissButton = { TextButton({ editor = false }) { Text("取消") } })
    }
    if (city.isEmpty() || hour == null && !state.loading && city !in weatherCities) WeatherCard {
        Text("常用城市", fontSize = 18.sp, fontWeight = FontWeight.Bold)
        Text("点一下即可查看今日逐时预报和穿搭建议，也可以手动填写天气。", color = weatherBrown, fontSize = 13.sp)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (name in listOf("北京", "上海", "杭州", "广州", "深圳", "成都", "南京", "武汉", "重庆", "西安")) {
                val shape = RoundedCornerShape(24.dp)
                Text(name, Modifier.clip(shape).background(Color(0xfffffdf9)).border(1.dp, Color(0xffe3cfbc), shape)
                    .clickable { choose(name) }.padding(horizontal = 16.dp, vertical = 11.dp),
                    color = Color(0xff365564), fontWeight = FontWeight.Bold, fontSize = 14.sp, lineHeight = 22.sp)
            }
        }
    }
    if (city.isNotEmpty() && day != null && hour != null) {
        WeatherCard { WeatherHours(day, hour, state) }
        if (state.fresh) {
            val garments = ui.rows("garments")
            val settings = ui.home()
            val advice = remember(garments, settings, hour) { weatherAdvice(garments, settings, hour.temp, hour.wet) }
            ForecastAdvice(ui, advice, hour)
        } else Text("当前为过期缓存，请手动填写天气获取穿搭建议。", fontSize = 13.sp, color = weatherBrown)
    } else if (city.isNotEmpty() && !state.loading) {
        Text(state.issue.ifBlank { "暂时无法获取当前小时的天气，可手动填写或稍后重试。" }, fontSize = 13.sp, color = weatherBrown)
        WeatherButton("重新获取") { state.retry++ }
    }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        WeatherButton("手动填写天气") { ui.go("weather/manual") }
        WeatherButton("未来出行计划") { ui.go("weather/plan") }
    }
    Text("天气预报来自 ${day?.provider ?: "腾讯天气或 Open-Meteo"} · 使用地名或城市中心坐标，不读取设备定位。",
        fontSize = 12.sp, lineHeight = 18.sp, color = weatherBrown)
}

@Composable
private fun WeatherHours(day: WeatherDay, hour: WeatherHour, state: WeatherState) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text("逐时预报", Modifier.weight(1f), fontSize = 18.sp, lineHeight = 22.sp, fontWeight = FontWeight.Bold)
        Text(when { state.loading -> "正在获取…"; state.issue.isNotBlank() || !state.fresh -> "重新获取"; else -> "刷新预报" },
            Modifier.clickable(enabled = !state.loading) { state.retry++ }, color = weatherBlue, fontSize = 12.sp, lineHeight = 20.sp)
    }
    if (state.issue.isNotBlank()) Text(state.issue, color = weatherBrown, fontSize = 13.sp)
    val focus = hour.time.take(2)
    val index = day.hours.indexOfFirst { it.time.take(2) >= focus }.coerceAtLeast(0)
    val list = rememberLazyListState(index)
    LaunchedEffect(day.date, day.city, index) { list.scrollToItem(index) }
    LazyRow(Modifier.padding(bottom = 4.dp), state = list, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        items(day.hours, key = { it.time }) { h ->
            val current = h.time.take(2) == focus
            Surface(shape = RoundedCornerShape(14.dp), color = if (current) weatherBlue else Color(0xfff0f6f7),
                contentColor = if (current) Color.White else Color(0xff38657a)) {
                Column(Modifier.widthIn(min = 72.dp).padding(horizontal = 6.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(5.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(h.time, fontSize = 12.sp, lineHeight = 19.sp)
                    Text(h.sky, fontSize = 12.sp, lineHeight = 19.sp)
                    Text("${h.temp.degrees()}°", fontWeight = FontWeight.Bold, fontSize = 17.sp, lineHeight = 26.sp)
                    Text(h.precipitation, fontSize = 11.sp, lineHeight = 17.sp)
                }
            }
        }
    }
}
