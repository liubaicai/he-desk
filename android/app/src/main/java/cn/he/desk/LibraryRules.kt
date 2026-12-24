package cn.he.desk

import java.security.MessageDigest
import java.text.Normalizer
import java.time.LocalDate
import java.time.ZoneId
import java.util.Locale

internal object LibraryRules {
    val themes = listOf("语言", "认知", "情绪", "感官", "生活", "艺术")
    val categories = listOf("上装", "下装", "连体衣", "外套", "鞋袜", "袜子", "帽子", "其他")
    val fits = listOf("合身", "偏小", "待复查", "待长大")
    val care = listOf("可穿", "待洗", "晾晒", "收纳")
    val seasons = listOf("春秋", "夏季", "秋冬", "四季")
    val moods = listOf("很喜欢", "喜欢", "不喜欢", "暂不确定")
    val sources = listOf("自有", "借阅", "图书馆", "其他")
    fun today(): String = LocalDate.now(ZoneId.of("Asia/Shanghai")).toString()
    fun validDate(value: String) = value.length == 10 && runCatching { LocalDate.parse(value) }.isSuccess
    private fun width(value: String) = Normalizer.normalize(value, Normalizer.Form.NFKC)
    private val punctuation = Regex("[\\p{P}\\p{Z}\\s]+")
    fun norm(value: String) = width(value).lowercase(Locale.ROOT).replace(punctuation, "")

    // Convert ISBN-10 to its Bookland equivalent so editions compare across both formats.
    fun isbn(value: String): String {
        val code = width(value).uppercase(Locale.ROOT).filterNot { it == '-' || it.isWhitespace() }
        fun checksum(digits: String) = digits.mapIndexed { i, c -> (c - '0') * if (i % 2 == 0) 1 else 3 }.sum()
        if (code.length == 13 && code.all { it in '0'..'9' } &&
            (code.startsWith("978") || code.startsWith("979") && code[3] != '0') && checksum(code) % 10 == 0) return code
        if (!code.matches(Regex("[0-9]{9}[0-9X]"))) return ""
        if (code.mapIndexed { i, c -> (10 - i) * if (c == 'X') 10 else c - '0' }.sum() % 11 != 0) return ""
        val base = "978" + code.take(9)
        return base + ((10 - checksum(base) % 10) % 10)
    }

    fun wishId(name: String, author: String, code: String, edition: String): String {
        val identity = isbn(code).ifEmpty {
            if (edition.isNotBlank()) "catalog\u0000$edition"
            else listOf(norm(name), norm(author)).filter(String::isNotBlank).joinToString(":")
        }
        return "wish-" + MessageDigest.getInstance("SHA-256").digest(identity.toByteArray()).take(12)
            .joinToString("") { "%02x".format(Locale.ROOT, it) }
    }

    fun contents(raw: String) = raw.take(6000).split('\n', '；', ';').map {
        width(it).trim().replaceFirst(Regex("^\\d{1,3}(?:、\\s*|[.)]\\s+)"), "").trim()
    }.filter(String::isNotBlank).associateBy { it.lowercase(Locale.ROOT).replace(Regex("\\s+"), " ") }

    fun conflict(a: String, b: String) = a == b || a == "连体衣" && b in listOf("上装", "下装") ||
        b == "连体衣" && a in listOf("上装", "下装")
}
