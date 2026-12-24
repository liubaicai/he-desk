package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONArray
import org.json.JSONObject

private fun Desk.tryWeatherOutfit(pieces: List<JSONObject>) {
    runCatching {
        store.save("local_tryon", JSONObject().put("id", childId).put("date", LibraryRules.today())
            .put("items", JSONArray(pieces.map { it.libId })))
        refresh()
        go("tryon")
    }.onFailure { message(it.message ?: "未能打开试衣间") }
}

private fun WeatherAdvice.temperatureTip(temp: Double) = "按${temp.degrees()}°C 和家庭体感偏好，优先${target}款"
private fun WeatherAdvice.layerTip(manual: Boolean) = when {
    wet && manual -> "手填有降雨，先核对外套和鞋袜是否真的防水"
    wet -> "外出注意防水防滑"
    layer -> "考虑准备一件外套，方便增减"
    else -> "当前不额外叠加外套"
}

@Composable
internal fun ForecastAdvice(ui: Desk, advice: WeatherAdvice, hour: WeatherHour) = WeatherCard {
    val pieces = advice.pieces()
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text("穿搭建议", Modifier.weight(1f), fontSize = 18.sp, fontWeight = FontWeight.Bold)
        if (pieces.isNotEmpty()) WeatherButton("试穿这套") { ui.tryWeatherOutfit(pieces) }
    }
    val umbrella = if (!advice.wet && (hour.rain ?: 0) >= 50) "降水概率较高，建议带伞。" else ""
    Text("${advice.temperatureTip(hour.temp)}。${advice.layerTip(false)}。$umbrella",
        fontSize = 13.sp, lineHeight = 20.sp, color = weatherBrown)
    if (pieces.isNotEmpty()) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        pieces.forEach { piece ->
            Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).clickable { ui.go("garments/detail/${piece.libId}") },
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(3.dp)) {
                LibThumb(piece, false, Modifier.fillMaxWidth().aspectRatio(1f))
                Text(piece.lib("category"), fontSize = 12.sp, lineHeight = 19.sp, color = weatherBrown)
                Text(piece.libName, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, fontSize = 12.sp,
                    lineHeight = 18.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }
    }
    if (advice.missing.isNotEmpty()) Text("衣柜暂缺可穿的${advice.missing.joinToString("、")}",
        Modifier.clickable { ui.go("garments") }, fontSize = 13.sp, lineHeight = 20.sp, color = weatherBrown)
}

@Composable
internal fun ManualAdvice(ui: Desk, saved: JSONObject, changed: Boolean) = WeatherCard {
    val advice = remember(ui.rows("garments"), ui.home(), saved) { ui.manualAdvice(saved) }
    var replacements by rememberSaveable(saved.lib("recordedAt"), ui.childId) { mutableStateOf(hashMapOf<String, String>()) }
    var replacing by remember { mutableStateOf("") }
    var reasons by rememberSaveable { mutableStateOf(true) }
    val pieces = advice.pieces(replacements)
    val temp = saved.getDouble("temp")
    val space = saved.optString("space", "室外")
    val minutes = saved.optInt("minutes", 60)
    if (changed) Text("旧建议 · ${saved.lib("city")} · ${temp.degrees()}℃ · $space · ${minutes}分钟。条件已改，重新生成后可操作。",
        color = weatherBrown, fontSize = 12.sp, lineHeight = 18.sp)
    Text("从衣柜选这套", fontSize = 18.sp, fontWeight = FontWeight.Bold)
    pieces.forEach { piece ->
        val category = piece.lib("category")
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            LibThumb(piece, false, Modifier.size(56.dp, 62.dp))
            Column(Modifier.weight(1f)) {
                Text(piece.libName, fontWeight = FontWeight.Bold)
                Text("$category · ${piece.lib("weight").ifBlank { "厚薄待核实" }}", fontSize = 13.sp, color = weatherBrown)
            }
            if (!changed && advice.choices[category].orEmpty().size > 1) WeatherButton("换一件") { replacing = category }
        }
    }
    if (advice.missing.isNotEmpty()) Text("缺少可穿单品：${advice.missing.joinToString("、")} ›",
        Modifier.clickable { ui.go("garments") }, color = weatherBlue, fontSize = 13.sp)
    Text(if (reasons) "▾ 为什么这样搭" else "▸ 为什么这样搭", Modifier.fillMaxWidth().clickable { reasons = !reasons }.padding(vertical = 6.dp),
        fontWeight = FontWeight.Bold, fontSize = 15.sp)
    if (reasons) {
        val lines = buildList {
            add("$space · ${saved.lib("activity")} · $minutes 分钟")
            add(advice.temperatureTip(temp))
            add(advice.layerTip(true))
            if (pieces.any { it.lib("season").isBlank() }) add("有衣物未确认季节，出门前请核对。")
            if (pieces.any { it.lib("weight").isBlank() }) add("有衣物未填写厚薄，出门前可以看一眼实际衣料。")
        }
        Text(lines.joinToString("\n") { "• $it" }, color = weatherBrown, fontSize = 13.sp, lineHeight = 21.sp)
    }
    if (!changed && pieces.isNotEmpty()) {
        if (!ui.readOnly) WeatherSaveActions(ui, saved, pieces)
        WeatherButton("打开 3D 模板预览") { ui.tryWeatherOutfit(pieces) }
        if (replacing.isNotEmpty()) AlertDialog(onDismissRequest = { replacing = "" }, title = { Text("换一件$replacing") },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    for (g in advice.choices[replacing].orEmpty().filterNot { it in pieces }) {
                        LibItem(g, false, g.libLine("size", "weight", "season")) {
                            replacements = HashMap(replacements).apply { put(replacing, g.libId) }
                            replacing = ""
                        }
                    }
                }
            }, confirmButton = { TextButton({ replacing = "" }) { Text("关闭") } })
    }
}
