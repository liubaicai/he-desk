package cn.he.desk

import org.json.JSONObject
import java.text.Collator
import java.util.Locale

internal data class WeatherAdvice(
    val target: String, val layer: Boolean, val wet: Boolean,
    val choices: Map<String, List<JSONObject>>
) {
    val missing get() = choices.filterValues { it.isEmpty() }.keys
    fun pieces(selected: Map<String, String> = emptyMap()) = choices.mapNotNull { (category, options) ->
        options.find { it.libId == selected[category] } ?: options.firstOrNull()
    }
}

internal fun weatherAdvice(garments: List<JSONObject>, settings: JSONObject, temp: Double, rain: Boolean,
                           outside: Boolean = true, minutes: Int = 60): WeatherAdvice {
    val wet = outside && rain
    val target = when {
        temp <= 16 && settings.lib("layerFeeling") != "偏热" -> "厚"
        temp >= 24 && settings.lib("layerFeeling") != "偏冷" -> "薄"
        else -> "适中"
    }
    val layer = outside && (wet || temp <= 17 || minutes >= 120 && temp <= 20)
    val child = settings.lib("childId").ifBlank { "home" }
    val available = garments.filter { it.libWearable && it.lib("assignedChildId").ifBlank { child } == child }
        .groupBy { it.lib("category") }
    fun score(g: JSONObject): Int {
        var points = if (g.lib("weight") == target) 4 else 0
        val seasonal = when (g.lib("season")) {
            "四季" -> true
            "春秋" -> temp > 10 && temp < 25
            "夏季" -> temp >= 23
            "秋冬" -> temp <= 17
            else -> false
        }
        if (seasonal) points += 2
        if (wet && g.libLine("name", "material", "notes").let { "雨" in it || "防水" in it }) {
            points += if (g.lib("category") in listOf("外套", "鞋袜")) 8 else 1
        }
        return points
    }
    val wanted = buildList {
        if ("连体衣" in available && ("上装" !in available || "下装" !in available)) add("连体衣")
        else addAll(listOf("上装", "下装"))
        if (layer) add("外套")
        if (outside) add("鞋袜")
    }
    val collation = Collator.getInstance(Locale.CHINA)
    val rank = compareByDescending<JSONObject> { score(it) }.thenComparator { a, b -> collation.compare(a.libName, b.libName) }
    return WeatherAdvice(target, layer, wet, wanted.associateWith { available[it].orEmpty().sortedWith(rank) })
}

internal fun Desk.savedWeather(plan: Boolean): JSONObject? {
    val today = LibraryRules.today()
    return rows("weather").find {
        val date = it.lib("date").ifBlank { it.lib("updated") }
        it.libId == (if (plan) "plan" else "home") && !it.libArchived && !it.optBoolean("deleted") &&
            it.optDouble("temp") in -70.0..65.0 && LibraryRules.validDate(date) &&
            (if (plan) date > today else date == today)
    }
}

internal fun Desk.manualAdvice(w: JSONObject) = weatherAdvice(rows("garments"), home(), w.getDouble("temp"),
    w.lib("rain") in listOf("light", "heavy"), w.lib("space") != "室内", w.optInt("minutes", 60))

internal fun todayWeatherOutfit(ui: Desk, forecast: WeatherHour? = null): List<JSONObject>? =
    ui.savedWeather(false)?.let { ui.manualAdvice(it).pieces() }
        ?: forecast?.let { weatherAdvice(ui.rows("garments"), ui.home(), it.temp, it.wet).pieces().takeIf { p -> p.isNotEmpty() } }
