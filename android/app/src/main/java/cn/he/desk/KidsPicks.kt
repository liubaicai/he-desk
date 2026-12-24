package cn.he.desk

import org.json.JSONObject
import java.math.BigDecimal
import java.net.URLEncoder

internal val kidsThemes = LibraryRules.themes + listOf("自然", "睡前", "综合")
internal data class KidsFilter(
    val months: Int? = null, val theme: String = "", val language: String = "",
    val cents: BigDecimal? = null, val text: String = "", val collection: String = ""
)

internal val JSONObject.kidsSource: String get() = when (lib("source")) {
    "cn" -> "简体精选"
    "moe" -> "婴幼儿优良书单"
    "nlpi" -> "圆梦绘本"
    else -> catalogSource
}

internal fun JSONObject.kidsAges(): List<IntRange> {
    if (lib("ranges").isNotBlank()) return lib("ranges").split(',').map {
        it.substringBefore('-').toInt()..it.substringAfter('-').toInt()
    }
    if (isNull("minMonths") && isNull("maxMonths")) return emptyList()
    return listOf(optInt("minMonths", 0)..optInt("maxMonths", 216))
}

// Build these keys once per snapshot. A matching title alone never proves the edition.
internal class KidsEntry(val book: JSONObject, val local: Boolean = false) {
    val code = book.shelfIsbn
    val title = LibraryRules.norm(book.libName)
    val author = LibraryRules.norm(book.lib("author"))
    val original = LibraryRules.norm(book.lib("original"))
    val tag = book.lib("tag")
    val ages = book.kidsAges()
    val search = listOf(title, original, author, code, LibraryRules.norm(book.libLine("publisher", "translator", "tag", "topic", "award"))).joinToString(" ")
    val key = if (local) "edition:${book.libId}" else book.libId
}

internal data class KidsPick(val entry: KidsEntry, val reason: String, val score: Int, val overlap: Boolean)

private class KidsMatches(rows: List<JSONObject>) {
    val codes = rows.map { it.shelfIsbn }.filter(String::isNotEmpty).toSet()
    private val titles = rows.groupBy { LibraryRules.norm(it.libName) }
    fun sameName(entry: KidsEntry): Boolean = entry.title in titles || entry.original.isNotBlank() && entry.original in titles
    fun contains(entry: KidsEntry): Boolean {
        if (entry.code in codes) return true
        return sequenceOf(entry.title, entry.original).filter { it.isNotBlank() }.any { title ->
            titles[title]?.any { b ->
                val sameAuthor = entry.author.isNotEmpty() && entry.author != "原书目未署名" && entry.author == LibraryRules.norm(b.lib("author"))
                (entry.code.isEmpty() || b.shelfIsbn.isEmpty()) && sameAuthor
            } == true
        }
    }
}

internal fun kidsWished(b: JSONObject, wishes: List<JSONObject>) = wishes.any {
    val code = b.shelfIsbn
    if (code.isNotBlank() && it.shelfIsbn.isNotBlank()) code == it.shelfIsbn
    else LibraryRules.norm(b.libName) == LibraryRules.norm(it.libName) && LibraryRules.norm(b.lib("author")) == LibraryRules.norm(it.lib("author"))
}

internal fun rankKids(
    entries: List<KidsEntry>, owned: List<JSONObject>, wishes: List<JSONObject>,
    liked: Set<String>, hidden: Set<String>, filters: KidsFilter, day: String
): List<KidsPick> {
    val term = LibraryRules.isbn(filters.text).ifBlank { LibraryRules.norm(filters.text) }
    val stock = KidsMatches(owned + owned.filter { it.libSet }.flatMap { it.libArray("members") })
    val paid = KidsMatches(wishes.filter { it.lib("status") == "已购买" || it.lib("ownedId").isNotBlank() })
    val subjects = owned.map { it.lib("tag") }.filter { it in kidsThemes }.toSet()
    val excludedCodes = entries.filter { it.local && it.book.optBoolean("exclude") }.map { it.code }.filter(String::isNotBlank).toSet()
    val result = mutableListOf<KidsPick>()
    val seenCodes = mutableSetOf<String>()
    for (entry in entries) {
        val b = entry.book
        val tag = entry.tag
        if (entry.key in hidden || b.optBoolean("exclude") || entry.code in excludedCodes || stock.contains(entry) || paid.contains(entry)) continue
        if (filters.collection.isNotBlank() && when (filters.collection) {
                "award" -> b.lib("award").isBlank()
                "gap" -> tag !in kidsThemes || tag == "综合" || tag in subjects
                else -> entry.local || b.lib("source") != filters.collection
            }) continue
        if (term.isNotBlank() && term !in entry.search) continue
        if (filters.language.isNotBlank() && b.lib("language") != filters.language) continue
        if (filters.theme.isNotBlank() && filters.theme != tag) continue
        val age = filters.months
        val band = entry.ages.firstOrNull { age == null || age in it }
        if (age != null && band == null && (!entry.local || entry.ages.isNotEmpty())) continue
        val price = b.optLong("referencePrice", -1)
        if (filters.cents != null && price >= 0 && price.toBigDecimal() > filters.cents) continue
        if (entry.code.isNotEmpty() && !seenCodes.add(entry.code)) continue
        val overlap = stock.sameName(entry)
        val gap = subjects.isNotEmpty() && tag in kidsThemes && tag != "综合" && tag !in subjects
        val focused = age != null && band != null && band.last - band.first < 60
        val why = when {
            overlap -> "家里有同名书，建议先核对版本"
            tag in liked -> "宝宝喜欢读${tag}类书，再试一本同主题的"
            gap -> "书架上还没有标为「${tag}」的书"
            age != null && band == null -> "未填写适读年龄，请先核对"
            age != null && focused -> "${age} 个月在建议共读年龄内"
            b.lib("award").isNotBlank() -> b.lib("award")
            b.lib("tip").isNotBlank() -> b.lib("tip")
            entry.local -> "来自你登记的馆外书目"
            b.lib("source") == "moe" -> "入选婴幼儿优良图书书单"
            else -> b.lib("topic").ifBlank { "一起读一篇原创绘本" }
        }
        var score = when { entry.local -> 18; b.lib("source") == "cn" -> 16; b.lib("source") == "moe" -> 10; else -> 0 }
        if (tag in liked) score += 18
        if (focused) score += 10
        if (gap) score += 9
        if (filters.cents != null && price >= 0) score += 60
        if (overlap) score -= 45
        if (age != null && band == null) score -= 28
        if (term.isNotBlank() && term in listOf(entry.title, entry.original, entry.code)) score += 100
        result.add(KidsPick(entry, why, score, overlap))
    }
    // Stable within each day, so returning from details keeps the same page.
    return result.sortedWith(compareByDescending<KidsPick> { it.score }.thenBy { (it.entry.key + day).hashCode() * 0x9E3779B9.toInt() })
}

// Do not send household data, ages or preferences in outbound queries.
internal fun kidsLinks(b: JSONObject): Map<String, String> {
    val q = URLEncoder.encode(b.shelfIsbn.ifBlank { b.libName }, "UTF-8").replace("+", "%20")
    return linkedMapOf("豆瓣读书" to "https://search.douban.com/book/subject_search?search_text=$q",
        "京东" to "https://search.jd.com/Search?keyword=$q&enc=utf-8",
        "当当" to "https://search.dangdang.com/?key=$q",
        "淘宝" to "https://s.taobao.com/search?q=$q")
}
