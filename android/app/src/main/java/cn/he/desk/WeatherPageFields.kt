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
        OutingRow(5, "出行日期") {
            val d = LocalDate.parse(date)
            WeatherFieldButton("${d.year}年${d.monthValue}月${d.dayOfMonth}日", enabled) {
                DatePickerDialog(context, { _, year, month, day -> onDate(LocalDate.of(year, month + 1, day).toString()) },
                    d.year, d.monthValue - 1, d.dayOfMonth).apply {
                    datePicker.minDate = LocalDate.now(weatherZone).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli()
                }.show()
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
    }
}

@Composable
private fun ForecastGrid(hours: List<WeatherHour>, selectedTime: String, onSelect: (WeatherHour) -> Unit) {
    val width = androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp - 48
    val columns = (width / (72 * androidx.compose.ui.platform.LocalDensity.current.fontScale)).toInt().coerceIn(2, 4)
    hours.chunked(columns).forEach { group ->
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            group.forEach { h ->
                val active = selectedTime.isNotEmpty() && h.time.take(2) == selectedTime.take(2)
                val shape = RoundedCornerShape(HouseStyle.small)
                Column(Modifier.weight(1f).clip(shape)
                    .background(if (active) weatherBlue else HouseStyle.paper, shape)
                    .clickable { onSelect(h) }
                    .padding(horizontal = 3.dp, vertical = 5.dp),
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    val fg = if (active) androidx.compose.ui.graphics.Color.White else weatherInk
                    Text(h.time, style = HouseStyle.type(11), color = fg)
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                        val art = if (h.sky == "晴") "sun" else "cloud"
                        Picture("/assets/decorations/decoration-$art.svg", Modifier.size(15.dp))
                        Text(h.sky, style = HouseStyle.type(11), color = fg, maxLines = 1)
                    }
                    Text("${h.temp.forecastLabel()}°C", style = HouseStyle.type(14, true), color = fg)
                    if (h.rain != null) Text("降雨 ${h.rain}%", style = HouseStyle.type(11), color = fg)
                }
            }
            repeat(columns - group.size) { Spacer(Modifier.weight(1f)) }
        }
    }
}

internal fun defaultOutingHour(day: WeatherDay, period: String, now: Long): WeatherHour {
    val targets = when (period) {
        "morning" -> listOf(8, 9, 10, 11)
        "afternoon" -> listOf(14, 15, 16)
        "evening" -> listOf(18, 19, 20, 21)
        else -> emptyList()
    }
    val current = day.current(now)
    if (targets.isEmpty()) {
        return current
            ?: day.hours.find { it.time.take(2).toIntOrNull() in 12..14 }
            ?: day.hours.first()
    }
    val currentHour = current?.time?.take(2)?.toIntOrNull()
    if (current != null && currentHour in targets) {
        return day.hours.find { it.time.take(2).toIntOrNull() == currentHour } ?: current
    }
    return day.hours.firstOrNull { it.time.take(2).toIntOrNull() in targets } ?: day.hours.first()
}

internal fun compactOutingHours(day: WeatherDay, period: String, selectedTime: String, now: Long): List<WeatherHour> {
    if (day.hours.size <= 4) return day.hours
    val targets = when (period) {
        "morning" -> listOf(8, 9, 10, 11)
        "afternoon" -> listOf(14, 15, 16, 17)
        "evening" -> listOf(18, 19, 20, 21)
        else -> {
            val cur = day.current(now)?.time?.take(2)?.toIntOrNull()
            if (cur != null) listOf(cur, 11, 14, 18, 8, 21).distinct() else listOf(8, 11, 14, 18)
        }
    }
    val picked = targets.mapNotNull { t -> day.hours.find { it.time.take(2).toIntOrNull() == t } }.take(4).toMutableList()
    val selected = day.hours.find { selectedTime.isNotEmpty() && it.time.take(2) == selectedTime.take(2) }
    if (selected != null && selected !in picked) {
        if (picked.size >= 4) picked[picked.lastIndex] = selected else picked.add(selected)
    }
    for (h in day.hours) {
        if (picked.size >= 4) break
        if (h !in picked) picked.add(h)
    }
    return picked.take(4).sortedBy { it.time }
}

@Composable
internal fun OutingForecast(state: WeatherState?, cityValid: Boolean, dateValid: Boolean, date: String, period: String,
                            selectedTime: String, openCity: () -> Unit, onHour: (WeatherDay, WeatherHour) -> Unit) {
    val day = state?.data
    var expanded by rememberSaveable(day?.city.orEmpty(), date) { mutableStateOf(false) }
    val notify by rememberUpdatedState(onHour)
    LaunchedEffect(day?.at, day?.city, day?.date, period) {
        if (day != null) {
            notify(day, defaultOutingHour(day, period, state!!.now))
        }
    }
    HouseCard(color = HouseStyle.tint, padding = 8.dp) {
        Row(Modifier.fillMaxWidth().background(HouseStyle.paper, fieldShape).padding(horizontal = 8.dp, vertical = 3.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f).padding(vertical = 2.dp)) {
                Text("逐时预报", style = HouseStyle.type(14, true))
                if (day != null) Text("${day.city} · ${day.date}", style = HouseStyle.type(11), color = weatherBrown)
            }
            if (day != null && day.hours.size > 4) {
                Text(if (expanded) "收起 ▴" else "展开全部 ▾",
                    Modifier.clip(RoundedCornerShape(8.dp)).clickable { expanded = !expanded }.padding(horizontal = 6.dp, vertical = 6.dp),
                    style = HouseStyle.type(12, true), color = weatherBlue)
            }
            when {
                !cityValid -> WeatherButton("设置城市") { openCity() }
                !dateValid -> Text("仅支持7天内", style = HouseStyle.type(12), color = weatherBrown)
                state != null -> HouseButton(
                    when {
                        state.loading -> "加载中…"
                        state.issue.isNotBlank() -> "重试"
                        else -> "刷新"
                    }, compact = true, enabled = !state.loading
                ) { state.retry++ }
            }
        }
        if (state != null) {
            if (state.loading && day == null) Text("正在加载逐时预报…", style = HouseStyle.type(12), color = weatherBlue)
            if (state.issue.isNotBlank()) Text(state.issue, style = HouseStyle.type(12), color = weatherBrown)
            if (day != null) {
                val shown = if (expanded) day.hours else compactOutingHours(day, period, selectedTime, state.now)
                ForecastGrid(shown, selectedTime) { h -> notify(day, h) }
            }
        }
    }
}
