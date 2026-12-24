package cn.he.desk

import org.json.JSONObject
import java.text.Normalizer

internal data class WardrobeFilter(
    val keyword: String = "", val season: String = "", val filter: String = "",
    val bay: String = "", val alert: String = ""
) {
    fun route(): String = if (this == WardrobeFilter()) "" else JSONObject()
        .put("q", keyword).put("season", season).put("filter", filter).put("bay", bay).put("alert", alert).toString()
}

internal fun wardrobeFilter(id: String): WardrobeFilter {
    if (!id.startsWith('{')) return WardrobeFilter(bay = id.takeIf { it in wardrobeBays }.orEmpty())
    val args = runCatching { JSONObject(id) }.getOrNull() ?: return WardrobeFilter()
    return WardrobeFilter(args.lib("q"), args.lib("season"), args.lib("filter"), args.lib("bay"), args.lib("alert"))
}

internal val wardrobeBays = linkedMapOf("上装" to 6, "裤裙" to 6, "鞋袜" to 4, "配饰" to 4)
internal fun wardrobeBay(x: JSONObject): String = when (x.lib("category")) {
    "上装", "外套", "连体衣" -> "上装"
    "下装" -> "裤裙"
    "鞋袜", "袜子" -> "鞋袜"
    else -> "配饰"
}

private fun normalized(value: String) = Normalizer.normalize(value, Normalizer.Form.NFKC).trim().lowercase()
private val searchParts = Regex("""(\d{2,3})\s*(?:cm|厘米)(?=\s|$)|\S+""")
private val garmentSize = Regex("""(\d{2,3})(?:\s*(?:cm|厘米)|\s*/\s*\d{2,3}\s*[abcy]?)?""")
private val searchFields = listOf("name", "size", "category", "pattern", "material", "color")

// Parse once per query. A height such as 90 cm also matches 90/52A, but not 190 cm.
private class GarmentSearch(query: String) {
    private val parts = searchParts.findAll(normalized(query.take(140))).toList()
    private val tests = parts.map { match ->
        val height = match.groupValues[1]
        val re = when {
            height.isNotEmpty() -> Regex("""(?:^|[^0-9])$height\s*(?:cm|厘米)(?![0-9])""")
            parts.size > 1 && match.value.all { it in '0'..'9' } -> Regex("""(?:^|[^0-9])${match.value}(?:$|[^0-9])""")
            else -> null
        }
        val test: (List<String>) -> Boolean = { fields ->
            (height.isNotEmpty() && garmentSize.matchEntire(fields[1])?.groupValues?.get(1) == height) ||
                fields.any { re?.containsMatchIn(it) ?: it.contains(match.value) }
        }
        test
    }
    fun accepts(x: JSONObject): Boolean {
        if (tests.isEmpty()) return true
        val fields = searchFields.map { normalized(x.lib(it)) }
        return tests.all { it(fields) }
    }
}

private val searches = object : LinkedHashMap<String, GarmentSearch>(4, .75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, GarmentSearch>?) = size > 4
}
internal fun wardrobeMatches(x: JSONObject, keyword: String, bay: String): Boolean {
    if (bay.isNotEmpty() && wardrobeBay(x) != bay) return false
    if (keyword.isBlank()) return true
    return synchronized(searches) { searches.getOrPut(keyword) { GarmentSearch(keyword) } }.accepts(x)
}
