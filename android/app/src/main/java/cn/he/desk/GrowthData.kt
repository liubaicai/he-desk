package cn.he.desk

import java.text.Normalizer
import java.time.LocalDate
import java.time.ZoneId
import org.json.JSONObject

internal val growthThemes = listOf("语言", "认知", "情绪", "感官", "生活", "艺术")
internal val costCategories = listOf("衣物", "图书")
internal fun houseDay() = LocalDate.now(ZoneId.of("Asia/Shanghai"))
internal fun String.isHouseDate() = length == 10 && runCatching { LocalDate.parse(this) }.isSuccess
internal fun JSONObject?.gText(field: String) = if (this == null || isNull(field)) "" else optString(field)
internal val JSONObject.gId get() = gText("id")
internal val JSONObject.liveRecord get() = !optBoolean("deleted") && !optBoolean("archived")
internal fun JSONObject.gList(field: String): List<JSONObject> {
    val array = optJSONArray(field) ?: return emptyList()
    return (0 until array.length()).mapNotNull { array.optJSONObject(it) }
}

internal data class GrowthEvent(val row: JSONObject, val reading: Boolean, val topic: String, val book: JSONObject?) {
    val tag = if (topic == "自然观察") "感官" else topic
    val date = row.gText("date").takeIf { it.isHouseDate() }.orEmpty()
    val title = row.gText("name").ifBlank { book.gText("name").ifBlank { "未命名记录" } }
    val photo = row.gText("photo").ifBlank { book.gText("photo") }
    val status = when {
        reading -> "接触过"
        row.gText("evidence") == "tried" -> "尝试过"
        else -> "家长观察"
    }
}

internal fun growthEvents(reading: List<JSONObject>, observations: List<JSONObject>, books: List<JSONObject>, child: String): List<GrowthEvent> {
    val inventory = books.associateBy { it.gId }
    fun forChild(rows: List<JSONObject>): List<JSONObject> {
        val mixed = rows.any { it.gText("childId").let { id -> id.isNotBlank() && id != child } }
        return rows.filter {
            it.liveRecord && it.gId.isNotEmpty() && (it.gText("childId") == child || !mixed && it.gText("childId").isEmpty())
        }.distinctBy { it.gId }
    }
    val reads = forChild(reading).map {
        val book = inventory[it.gText("bookId")]
        // An explicitly empty growthTheme opts out, even when the book has a theme.
        val topic = when {
            it.has("growthTheme") -> it.gText("growthTheme")
            it.has("tag") -> it.gText("tag")
            else -> book.gText("tag")
        }
        GrowthEvent(it, true, topic.takeIf { t -> t in growthThemes || t == "自然观察" }.orEmpty(), book)
    }
    val notes = forChild(observations).map {
        val tag = it.gText("tag")
        GrowthEvent(it, false, if (tag == "感官" && it.gText("observationFocus") == "自然观察") "自然观察" else tag, null)
    }
    return (reads + notes).sortedWith(compareByDescending<GrowthEvent> { it.date }.thenBy { it.row.gId })
}

internal fun parseYuan(input: String): Long? = input.trim().takeIf { it.matches(Regex("[0-9]{1,11}(?:\\.[0-9]{1,2})?")) }
    ?.toBigDecimal()?.movePointRight(2)?.longValueExact()
internal fun Long?.priceInput() = this?.let { java.math.BigDecimal.valueOf(it, 2).toPlainString() }.orEmpty()
internal fun Long?.yuanLabel() = if (this == null) "价格待补" else "¥${priceInput()}"
internal val JSONObject.cents get() = (opt("amount") as? Number)?.let { n ->
    n.toLong().takeIf { it in 0L..9007199254740991L && it.toDouble() == n.toDouble() }
}
internal val JSONObject.lineKey get() = gText("kind") + ":" + gId
internal fun JSONObject.orderLines(): List<JSONObject> {
    if (optJSONArray("lines") != null) return gList("lines")
    return listOf("book", "garment").mapNotNull { k ->
        gText(k + "Id").takeIf { it.isNotEmpty() }?.let {
            JSONObject().put("kind", k + "s").put("id", it).put("name", gText("name")).put("amount", JSONObject.NULL)
        }
    }
}
internal fun JSONObject.refundRows(): List<JSONObject> {
    val array = optJSONArray("refunds")
    if (array != null) return List(array.length()) { array.optJSONObject(it) ?: JSONObject() }
    if (isNull("refund") || opt("refund") == 0 || opt("refund") == 0L) return emptyList()
    return listOf(JSONObject().put("key", "legacy").put("amount", opt("refund"))
        .put("date", gText("refundDate")).put("lineId", JSONObject.NULL))
}
internal fun JSONObject.refundIssue(rows: List<JSONObject> = refundRows()): String? {
    if (rows.isEmpty()) return null
    val paid = cents
    if (optBoolean("gift") || paid == null) return "已有退款，请保留订单实付。"
    if (rows.size > 100) return "每笔订单最多 100 次退款。"
    val keys = mutableSetOf<String>()
    val used = mutableMapOf<String, Long>()
    var total = 0L
    val lines = gList("lines").associateBy { it.lineKey }
    for (r in rows) {
        val key = r.gText("key")
        val amount = r.cents ?: 0L
        if (!key.matches(Regex("[a-zA-Z0-9_-]{1,64}")) || !keys.add(key) || amount <= 0 || !r.gText("date").isHouseDate() || !r.has("lineId")) return "请核对退款金额和实际日期。"
        total += amount
        if (total > paid) return "累计退款不能超过订单实付。"
        if (!r.isNull("lineId")) {
            val id = r.gText("lineId")
            val sum = used.getOrDefault(id, 0L) + amount
            if (sum > (lines[id]?.cents ?: 0L)) return "请保留原物品，退款不能超过物品分摊金额。"
            used[id] = sum
        }
    }
    return null
}

internal data class CostFilter(val category: String = "", val from: String = "", val to: String = "", val type: String = "全部", val query: String = "") {
    val valid get() = (from.isEmpty() || from.isHouseDate()) && (to.isEmpty() || to.isHouseDate() && from <= to)
    fun includes(date: String) = from.isEmpty() && to.isEmpty() || date.isHouseDate() && date >= from && (to.isEmpty() || date <= to)
}
internal data class CostEntry(val order: JSONObject, val date: String, val type: String, val amount: Long?, val refund: JSONObject? = null)
internal fun costEntries(orders: List<JSONObject>, filter: CostFilter): List<CostEntry> {
    if (!filter.valid) return emptyList()
    fun normalized(s: String) = Normalizer.normalize(s, Normalizer.Form.NFKC).trim().lowercase()
    val search = normalized(filter.query)
    val result = mutableListOf<CostEntry>()
    for (p in orders) {
        val category = p.gText("category")
        if (!p.liveRecord || category !in costCategories || filter.category.isNotBlank() && category != filter.category) continue
        if (search.isNotEmpty() && (listOf(p.gText("name"), p.gText("channel")) + p.orderLines().map { it.gText("name") }).none { normalized(it).contains(search) }) continue
        fun add(date: String, type: String, value: Long?, refund: JSONObject? = null) {
            if (filter.includes(date) && (filter.type == "全部" || type == filter.type || filter.type == "付款" && type == "价格待补")) {
                result.add(CostEntry(p, date.takeIf { it.isHouseDate() }.orEmpty(), type, value, refund))
            }
        }
        val gift = p.optBoolean("gift")
        add(p.gText("date"), if (gift) "礼物" else if (p.cents == null) "价格待补" else "付款", if (gift) null else p.cents)
        val refunds = p.refundRows()
        if (p.refundIssue(refunds) == null) refunds.forEach { add(it.gText("date"), "退款", -(it.cents ?: 0L), it) }
    }
    return result.sortedWith(compareByDescending<CostEntry> { it.date }.thenByDescending { it.refund != null }
        .thenBy { it.order.gId }.thenBy { it.refund.gText("key") })
}
