package cn.he.desk

import android.app.DatePickerDialog
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter

internal fun weatherStamp(ms: Long) = weatherTime(ms).format(DateTimeFormatter.ofPattern("yyyy/M/d HH:mm"))

@Composable
internal fun WeatherArt(index: Int, action: Boolean = false) {
    val side = when { action -> if (index == 0) 25.dp else 31.dp; index == 0 -> 43.dp; else -> 30.dp }
    val asset = if (action) "action-glyphs" else "outing"
    Box(Modifier.size(side).clipToBounds()) {
        Picture("/assets/decorations/m18-$asset-original.webp", Modifier.offset(y = -(side * index))
            .wrapContentSize(Alignment.TopStart, unbounded = true).size(side, side * (if (action) 2 else 5)))
    }
}

private val fieldShape = RoundedCornerShape(HouseStyle.control)

@Composable
private fun WeatherFieldButton(label: String, enabled: Boolean, click: () -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = HouseStyle.field).clip(fieldShape).background(HouseStyle.paper)
        .border(1.dp, HouseStyle.edge, fieldShape).clickable(enabled = enabled, onClick = click).padding(horizontal = HouseStyle.inset),
        verticalAlignment = Alignment.CenterVertically) {
        Text(label, Modifier.weight(1f), style = HouseStyle.type(15))
        Icon(Icons.Rounded.KeyboardArrowDown, null, Modifier.size(16.dp))
    }
}

@Composable
internal fun WeatherPicker(value: String, options: Map<String, String>, enabled: Boolean, choose: (String) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    Box {
        WeatherFieldButton(options[value] ?: value, enabled) { expanded = true }
        DropdownMenu(expanded && enabled, { expanded = false }, modifier = Modifier.heightIn(max = 360.dp)) {
            for ((key, label) in options) DropdownMenuItem({ Text(label) }, { expanded = false; choose(key) })
        }
    }
}

@Composable
private fun OutingRow(icon: Int, label: String, control: @Composable () -> Unit) {
    Row(Modifier.fillMaxWidth().background(HouseStyle.canvas, fieldShape).padding(horizontal = 4.dp, vertical = 2.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        if (icon == 5) Text("📅", Modifier.width(30.dp), textAlign = TextAlign.Center, style = HouseStyle.type(18)) else WeatherArt(icon)
        Text(label, Modifier.weight(.8f), style = HouseStyle.type(13, true))
        Box(Modifier.weight(1.65f)) { control() }
    }
}

@Composable
internal fun OutingFields(enabled: Boolean, period: String, space: String, minutes: String, activity: String, date: String,
                         onPeriod: (String) -> Unit, onSpace: (String) -> Unit, onMinutes: (String) -> Unit,
                         onActivity: (String) -> Unit, onDate: (String) -> Unit) {
    val context = LocalContext.current
    val durations = (listOf(15, 30, 45, 60, 90, 120, 180, 240, 360, 480, 720) + minutes.toInt()).distinct().sorted()
    val times = mapOf("morning" to "08:00—11:00", "afternoon" to "14:00—16:00", "evening" to "18:00—21:00", "all" to "任意时段")
    val activities = mapOf("日常" to "日常", "户外散步" to "公园散步", "公园玩耍" to "公园玩耍", "出游" to "出游")
    HouseCard(padding = HouseStyle.gap) {
        Row(Modifier.padding(start = 6.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            WeatherArt(0)
            Column {
                Text("出行条件", style = HouseStyle.type(20, true))
                Picture("/assets/decorations/m18-outing-stroke-original.webp", Modifier.size(77.dp, 8.dp))
            }
        }
        OutingRow(1, "目标时段") { WeatherPicker(period, times, enabled, onPeriod) }
        OutingRow(2, "室内 / 室外") {
            HouseActionRow {
                listOf("室内", "室外").forEach { option ->
                    HouseChip(option, space == option, actionCell(), enabled = enabled) { onSpace(option) }
                }
            }
        }
        OutingRow(3, "活动时长") {
            WeatherPicker(minutes, durations.associate { n -> n.toString() to when {
                n == 60 -> "约1小时"
                n % 60 == 0 -> "${n / 60}小时"
                else -> "${n}分钟"
            } }, enabled, onMinutes)
        }
        OutingRow(4, "活动") { WeatherPicker(activity, activities, enabled, onActivity) }
        OutingRow(5, "出行日期") {
            val d = LocalDate.parse(date)
            WeatherFieldButton("${d.year}年${d.monthValue}月${d.dayOfMonth}日", enabled) {
                DatePickerDialog(context, { _, year, month, day -> onDate(LocalDate.of(year, month + 1, day).toString()) },
                    d.year, d.monthValue - 1, d.dayOfMonth).apply {
                    datePicker.minDate = LocalDate.now(weatherZone).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli()
                }.show()
            }
        }
    }
}

@Composable
private fun ForecastGrid(hours: List<WeatherHour>) {
    val width = androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp - 48
    val columns = (width / (76 * androidx.compose.ui.platform.LocalDensity.current.fontScale)).toInt().coerceIn(1, 4)
    hours.chunked(columns).forEach { group ->
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            group.forEach { h ->
                Column(Modifier.weight(1f).background(HouseStyle.paper, RoundedCornerShape(HouseStyle.small)).padding(5.dp),
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(h.time, style = HouseStyle.type(12))
                    val art = if (h.sky == "晴") "sun" else "cloud"
                    Picture("/assets/decorations/decoration-$art.svg", Modifier.size(21.dp))
                    Text(h.sky, style = HouseStyle.type(12))
                    Text("${h.temp.forecastLabel()}°C", style = HouseStyle.type(13, true))
                    Text(h.precipitation.replace("降水", "降雨"), style = HouseStyle.type(12))
                }
            }
            repeat(columns - group.size) { Spacer(Modifier.weight(1f)) }
        }
    }
}

@Composable
internal fun OutingForecast(ui: Desk, city: String, date: String, period: String, openCity: () -> Unit,
                           use: (WeatherHour) -> Unit) = key(city, date, period) {
    // Only a tap may start an outing lookup. Never reuse a pending request after editing the destination.
    var query by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    val state = if (query) rememberWeather(ui, weatherCity(city), date) else null
    val day = state?.data
    HouseCard(color = HouseStyle.tint, padding = HouseStyle.gap) {
        Row(Modifier.fillMaxWidth().background(HouseStyle.paper, fieldShape).padding(horizontal = HouseStyle.gap),
            horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap), verticalAlignment = Alignment.CenterVertically) {
            WeatherButton("查看逐时预报", Modifier.padding(vertical = 6.dp)) {
                val today = LocalDate.now(weatherZone)
                error = when {
                    !weatherCity(city).matches(weatherCityPattern) -> "请先设置预报城市，或继续手填。"
                    LocalDate.parse(date) !in today..today.plusDays(6) -> "预报仅支持今天起七天内的日期，仍可手动填写。"
                    else -> ""
                }
                if (error.isNotEmpty()) {
                    if (!ui.readOnly && !weatherCity(city).matches(weatherCityPattern)) openCity()
                } else if (state == null) query = true else if (!state.loading) state.retry++
            }
            Text("${day?.provider ?: "天气预报"} · 未来 7 天可查", Modifier.weight(1f), style = HouseStyle.type(12), color = weatherBrown)
        }
        Text("只查询所选城市的地名或粗略中心坐标和日期，不读取定位。", style = HouseStyle.type(12), color = weatherBlue)
        if (error.isNotBlank()) Text(error, style = HouseStyle.type(12), color = weatherBrown)
        if (state != null) {
            if (state.loading) Text("正在读取逐时预报…", style = HouseStyle.type(12), color = weatherBlue)
            if (state.issue.isNotBlank()) Text(state.issue, style = HouseStyle.type(12), color = weatherBrown)
            if (day != null) {
                val targets = when (period) {
                    "morning" -> listOf(8, 9, 10, 11)
                    "afternoon" -> listOf(14, 15, 16)
                    "evening" -> listOf(18, 19, 20, 21)
                    else -> listOf(8, 11, 14, 18)
                }
                val shown = day.hours.filter { it.time.take(2).toInt() in targets }.ifEmpty { day.hours }.take(4)
                val prefix = if (state.fresh) "预报" else "预报已过期，请重新读取或手填"
                Text("$prefix · 获取于 ${weatherStamp(day.at)}。不会自动改动手填条件。", style = HouseStyle.type(12), color = weatherBlue)
                Text("${day.city} · ${day.date} · ${day.provider}", style = HouseStyle.type(12), color = weatherBlue)
                ForecastGrid(shown)
                if (shown.size < day.hours.size) {
                    var all by rememberSaveable { mutableStateOf(false) }
                    Text((if (all) "▾ " else "▸ ") + "查看这一天的逐时预报", Modifier.fillMaxWidth().clickable { all = !all }.padding(vertical = 10.dp), style = HouseStyle.type(14))
                    if (all) ForecastGrid(day.hours)
                }
                if (!ui.readOnly && state.fresh && !state.loading && state.issue.isBlank()) {
                    var choice by rememberSaveable(day.at) { mutableStateOf(shown.first().time) }
                    Text("带入哪个小时", color = weatherBlue, style = HouseStyle.type(12))
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                        Box(Modifier.weight(1f)) {
                            WeatherPicker(choice, day.hours.associate { it.time to "${it.time} · ${it.temp.forecastLabel()}°C" }, true) { choice = it }
                        }
                        WeatherButton("带入温度") {
                            if (day.fresh(System.currentTimeMillis())) day.hours.find { it.time == choice }?.let(use)
                            else error = "这次预报已过期，请重新读取或手填。已填写的条件不变。"
                        }
                    }
                }
            }
        }
    }
}
