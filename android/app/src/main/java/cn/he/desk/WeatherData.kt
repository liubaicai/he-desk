package cn.he.desk

import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.io.InterruptedIOException
import java.net.URLEncoder
import java.net.UnknownHostException
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.concurrent.ExecutionException
import java.util.concurrent.SynchronousQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import javax.net.ssl.SSLException

internal val weatherZone = ZoneId.of("Asia/Shanghai")
internal const val weatherTTL = 20 * 60_000L
private const val staleLimit = 6 * 3600_000L
private val compactTime = DateTimeFormatter.ofPattern("yyyyMMddHHmm")
internal fun weatherTime(ms: Long) = LocalDateTime.ofInstant(Instant.ofEpochMilli(ms), weatherZone)
internal fun Double.degrees() = toString().removeSuffix(".0")

internal data class WeatherHour(val time: String, val temp: Double, val sky: String, val rain: Int? = null) {
    val wet get() = sky.any { it in "雨雪雷雹" }
    val forecastRain get() = when {
        listOf("大雨", "暴雨", "雷", "雹", "暴雪", "大雪").any { it in sky } -> "heavy"
        wet -> "light"
        (rain ?: 0) >= 60 -> "heavy"
        (rain ?: 0) >= 30 -> "light"
        sky != "天气未提供" -> "no"
        else -> "unknown"
    }
    val precipitation get() = rain?.let { "降水 $it%" } ?: "降水未知"
    val mark get() = when {
        '雷' in sky -> "⛈️"
        '雪' in sky -> "❄️"
        wet -> "🌧️"
        '晴' in sky -> "☀️"
        '雾' in sky || '霾' in sky -> "🌫️"
        '云' in sky || '阴' in sky -> "☁️"
        else -> ""
    }
    fun json() = JSONObject().put("time", time).put("temp", temp).put("sky", sky).put("rainChance", rain)
}

internal data class WeatherDay(
    val city: String, val date: String, val provider: String, val at: Long, val hours: List<WeatherHour>,
    val low: Double = hours.minOf { it.temp }, val high: Double = hours.maxOf { it.temp },
    val observation: WeatherHour? = null, val stale: Boolean = false
) {
    fun fresh(now: Long) = !stale && now - at in -60_000L until weatherTTL
    fun usable(now: Long) = now - at in -60_000L..staleLimit
    fun current(now: Long): WeatherHour? {
        val local = weatherTime(now)
        if (local.toLocalDate().toString() != date) return null
        val hour = local.toLocalTime().toString().take(2)
        return observation?.takeIf { it.time.startsWith(hour) && it.time <= local.toLocalTime().toString() }
            ?: hours.find { it.time == "$hour:00" }
    }
    fun encode() = JSONObject().put("city", city).put("date", date).put("provider", provider)
        .put("fetchedAt", Instant.ofEpochMilli(at).toString()).put("stale", stale)
        .put("hours", JSONArray(hours.map { it.json() })).put("observation", observation?.json())
        .put("low", low).put("high", high).toString()
}

private fun weatherLabel(code: Int) = when (code) {
    0, 1 -> "晴"
    2, 3 -> "多云或阴"
    45, 48 -> "有雾"
    51, 53, 55 -> "毛毛雨"
    56, 57, 66, 67 -> "冻雨"
    61, 63, 65, 80, 81, 82 -> "有雨"
    71, 73, 75, 77, 85, 86 -> "有雪"
    95, 96, 97, 99 -> "雷暴"
    else -> "天气未提供"
}

private fun Double.tempOrNull() = takeIf { it in -70.0..65.0 }
private val hourPattern = Regex("(?:[01]\\d|2[0-3]):00")
private fun JSONObject.asHour(): WeatherHour? {
    val temp = optDouble("temp").tempOrNull() ?: return null
    val sky = optString("sky").ifBlank { weatherLabel(optInt("code", -1)) }
    return WeatherHour(getString("time"), temp, sky, optInt("rainChance", -1).takeIf { it in 0..100 })
}

// Family responses and private cache entries share the same schema and validation.
internal fun weatherDay(data: JSONObject, city: String, date: String): WeatherDay {
    require(data.getString("city") == city && data.getString("date") == date)
    val at = Instant.parse(data.getString("fetchedAt")).toEpochMilli()
    val entries = data.getJSONArray("hours")
    require(entries.length() in 1..24)
    val hours = (0 until entries.length()).mapNotNull { entries.getJSONObject(it).asHour() }.sortedBy { it.time }
    require(hours.isNotEmpty() && hours.all { it.time.matches(hourPattern) } && hours.distinctBy { it.time }.size == hours.size)
    return WeatherDay(city, date, data.optString("provider", "Open-Meteo"), at, hours,
        data.optDouble("low").tempOrNull() ?: hours.minOf { it.temp },
        data.optDouble("high").tempOrNull() ?: hours.maxOf { it.temp },
        data.optJSONObject("observation")?.asHour(), data.optBoolean("stale"))
}

internal data class WeatherPlace(val province: String, val city: String, val county: String = "") {
    val label get() = listOf(province, city, county).filter { it.isNotBlank() }.distinct().joinToString(" ")
}

// Rounded centres from the family service, also usable if online city lookup is unavailable.
private val centres = linkedMapOf(
    "北京" to Triple("北京", 39.9, 116.4), "上海" to Triple("上海", 31.2, 121.5),
    "广州" to Triple("广东", 23.1, 113.3), "深圳" to Triple("广东", 22.5, 114.1),
    "杭州" to Triple("浙江", 30.3, 120.2), "成都" to Triple("四川", 30.7, 104.1),
    "南京" to Triple("江苏", 32.1, 118.8), "武汉" to Triple("湖北", 30.6, 114.3),
    "西安" to Triple("陕西", 34.3, 108.9), "重庆" to Triple("重庆", 29.6, 106.6),
    "天津" to Triple("天津", 39.1, 117.2), "苏州" to Triple("江苏", 31.3, 120.6)
)
internal val weatherCities = centres.keys.toList()
internal val weatherCityPattern = Regex("[一-鿿㐀-䶿·]{2,40}")
internal fun weatherCity(raw: String) = raw.trim().replace(Regex("[\\s·,，/]+"), "")
    .replace(Regex("^(.{2,})市$"), "$1")

private fun placeName(s: String) = s.replace(Regex("壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区|省|市"), "")
    .replace(Regex("^(.{2,})[区县]$"), "$1")

private class WeatherIssue(message: String) : IOException(message)
private class AmbiguousCity(message: String) : IOException(message)
internal fun weatherPlace(query: String, data: JSONObject): WeatherPlace? {
    val key = placeName(query)
    val options = data.keys().asSequence().mapNotNull { id ->
        val parts = data.optString(id).split(',').map { it.trim() }
        if (parts.size !in 2..3 || parts.any { it.isBlank() }) return@mapNotNull null
        val (p, c) = parts
        val d = parts.getOrNull(2).orEmpty()
        if (query.endsWith("区") && d.isEmpty()) return@mapNotNull null
        val leaf = d.ifBlank { c }
        if (listOf(leaf, p + leaf, c + leaf, p + c + leaf).none { placeName(it) == key }) return@mapNotNull null
        WeatherPlace(p, c, d)
    }.distinct().toList()
    if (options.size > 1) throw AmbiguousCity("地名重复，请补充省市，如 ${options.take(3).joinToString("、") { it.label }}")
    return options.singleOrNull()
}

private fun encoded(text: String) = URLEncoder.encode(text, "UTF-8")
private fun lookup(city: String, get: (String) -> JSONObject): WeatherPlace {
    centres[city]?.let { return WeatherPlace(it.first, city) }
    val short = placeName(city.substringAfterLast('市').substringAfterLast('省'))
    val terms = listOf(short, short.takeLast(2)).distinct().filter { it.length >= 2 }
    for (q in terms) {
        val data = get("https://wis.qq.com/city/like?source=pc&city=${encoded(q)}").getJSONObject("data")
        weatherPlace(city, data)?.let { return it }
    }
    throw WeatherIssue("未找到该地名，请填写市或区县，如杭州市余杭区")
}

private fun JSONObject.children(key: String): List<JSONObject> {
    val obj = optJSONObject(key) ?: return emptyList()
    return obj.keys().asSequence().mapNotNull { obj.optJSONObject(it) }.toList()
}

internal fun tencentDay(data: JSONObject, city: String, date: String, at: Long): WeatherDay {
    val day = date.replace("-", "")
    fun hour(row: JSONObject): WeatherHour? {
        val stamp = row.optString("update_time")
        if (!stamp.startsWith(day) || stamp.length < 12) return null
        val time = LocalDateTime.parse(stamp.take(12), compactTime).toLocalTime().toString()
        val temp = row.optDouble("degree").tempOrNull() ?: return null
        return WeatherHour(time, temp, row.optString("weather").ifBlank { "天气未提供" })
    }
    val hours = data.children("forecast_1h").mapNotNull(::hour).filter { it.time.matches(hourPattern) }
        .distinctBy { it.time }.sortedBy { it.time }
    if (hours.isEmpty()) throw WeatherIssue("该日期暂无逐时预报")
    val daily = data.children("forecast_24h").find { it.optString("time") == date }
    return WeatherDay(city, date, "腾讯天气", at, hours,
        daily?.optDouble("min_degree")?.tempOrNull() ?: hours.minOf { it.temp },
        daily?.optDouble("max_degree")?.tempOrNull() ?: hours.maxOf { it.temp },
        data.optJSONObject("observe")?.let(::hour))
}

private fun tencent(city: String, date: String, now: Long, get: (String) -> JSONObject): WeatherDay {
    val (province, name, county) = lookup(city, get)
    val url = "https://wis.qq.com/weather/common?source=pc&weather_type=observe%7Cforecast_1h%7Cforecast_24h" +
        "&province=${encoded(province)}&city=${encoded(name)}&county=${encoded(county)}"
    return tencentDay(get(url).getJSONObject("data"), city, date, now)
}

private fun coordinates(city: String, get: (String) -> JSONObject): Pair<Double, Double> {
    centres[city]?.let { return it.second to it.third }
    val term = city.substringAfterLast('市').substringAfterLast('省')
    val hits = get("https://geocoding-api.open-meteo.com/v1/search?language=zh&countryCode=CN&count=20&name=${encoded(term)}")
        .optJSONArray("results") ?: throw WeatherIssue("未找到该城市")
    val candidates = (0 until hits.length()).map { hits.getJSONObject(it) }.filter { item ->
        val name = item.optString("name")
        val province = item.optString("admin1")
        val parent = item.optString("admin2")
        item.optString("country_code") == "CN" && item.optString("feature_code") in listOf("PPLC", "PPLA", "PPLA2", "PPLA3", "ADM2", "ADM3") &&
            listOf(name, province + name, parent + name, province + parent + name).any { placeName(it) == placeName(city) }
    }
    val match = candidates.singleOrNull() ?: throw WeatherIssue("未能确定城市，请补充省市")
    return match.getDouble("latitude") to match.getDouble("longitude")
}

private fun openMeteo(city: String, date: String, now: Long, get: (String) -> JSONObject): WeatherDay {
    val (lat, lon) = coordinates(city, get)
    val data = get("https://api.open-meteo.com/v1/forecast?latitude=$lat&longitude=$lon&timezone=Asia%2FShanghai" +
        "&start_date=$date&end_date=$date&hourly=temperature_2m,precipitation_probability,weather_code")
    require(data.getInt("utc_offset_seconds") == 28800 && data.getJSONObject("hourly_units").getString("temperature_2m") == "°C")
    val raw = data.getJSONObject("hourly")
    val times = raw.getJSONArray("time")
    require(times.length() in 1..24)
    val hours = JSONArray()
    for (i in 0 until times.length()) {
        val time = times.getString(i)
        require(time.startsWith("${date}T"))
        hours.put(JSONObject().put("time", time.substringAfter('T')).put("temp", raw.getJSONArray("temperature_2m").opt(i))
            .put("rainChance", raw.optJSONArray("precipitation_probability")?.opt(i)).put("code", raw.optJSONArray("weather_code")?.opt(i)))
    }
    return weatherDay(JSONObject().put("city", city).put("date", date).put("hours", hours)
        .put("fetchedAt", Instant.ofEpochMilli(now).toString()), city, date)
}

// No household headers, session cookies or automatic redirects on public requests.
private val weatherClient by lazy {
    OkHttpClient.Builder().callTimeout(5, TimeUnit.SECONDS).followRedirects(false).build()
}
private fun publicWeather(url: String): JSONObject {
    val request = Request.Builder().url(url).header("User-Agent", "HeDesk/1.0").build()
    return weatherClient.newCall(request).execute().use { response ->
        if (!response.isSuccessful) throw WeatherIssue("请求失败 HTTP ${response.code}")
        val body = response.peekBody(256 * 1024L).string()
        JSONObject(body)
    }
}

private fun weatherReason(e: Exception): String = when (e) {
    is WeatherIssue -> e.message.orEmpty()
    is SyncHttpException -> "HTTP ${e.code}"
    is UnknownHostException -> "域名解析失败，请检查网络"
    is InterruptedIOException -> "请求超时"
    is SSLException -> "安全连接失败，请核对设备时间"
    is IOException -> "网络连接失败"
    else -> "预报数据不完整或日期不匹配"
}

// The sync client has a long read timeout for media. Bound weather's wait without
// changing its credential handling or accumulating work behind a slow server.
private val familyRequests = ThreadPoolExecutor(0, 2, 30, TimeUnit.SECONDS, SynchronousQueue())
internal fun SyncStore.familyWeather(path: String): String {
    val pending = familyRequests.submit<String> { request(path) }
    return try {
        pending.get(6, TimeUnit.SECONDS)
    } catch (e: TimeoutException) {
        throw InterruptedIOException()
    } catch (e: ExecutionException) {
        throw e.cause as? Exception ?: e
    } finally {
        pending.cancel(true)
    }
}

internal fun loadWeather(city: String, date: String, now: Long, family: ((String) -> String)?,
                         get: (String) -> JSONObject = ::publicWeather): WeatherDay {
    if (!city.matches(weatherCityPattern)) throw WeatherIssue("请填写中文城市或区县名")
    val today = weatherTime(now).toLocalDate()
    if (LocalDate.parse(date) !in today..today.plusDays(6)) throw WeatherIssue("预报仅支持今天起七天内的日期")
    val errors = mutableListOf<String>()
    var stale: WeatherDay? = null
    fun attempt(label: String, query: () -> WeatherDay): WeatherDay? {
        try {
            val day = query()
            if (date == today.toString() && day.current(now) == null) throw WeatherIssue("缺少当前小时预报")
            if (day.fresh(now)) return day
            if (day.usable(now)) stale = day
            errors += "$label 预报已过期"
        } catch (e: AmbiguousCity) {
            throw e
        } catch (e: Exception) {
            errors += "$label ${weatherReason(e)}"
        }
        return null
    }
    if (family != null) attempt("家庭服务") {
        weatherDay(JSONObject(family("/api/weather/hourly?city=${encoded(city)}&date=$date")), city, date)
    }?.let { return it }
    return attempt("腾讯天气") { tencent(city, date, now, get) }
        ?: attempt("Open-Meteo") { openMeteo(city, date, now, get) }
        ?: stale ?: throw WeatherIssue(errors.joinToString(" · "))
}
