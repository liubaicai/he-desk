package cn.he.desk

import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException

class SyncHttpException(val code: Int, val body: String) : IOException(
    runCatching { JSONObject(body).getString("error").take(160) }.getOrDefault("服务返回 HTTP $code")
)

internal object SyncProtocol {
    val kinds = setOf("garments", "books", "reading", "editions", "purchases", "outfits", "wear",
        "observations", "drafts", "settings", "weather", "reminders", "wishlist")
    val id = Regex("[A-Za-z0-9_-]{1,100}")
    val asset = Regex("/api/(media/[a-f0-9-]{36}/(preview|source)|models/[\\w-]{1,100}/texture/[\\w-]{1,100}/(front|back))")

    // Missing keys mean an unconfigured install. Saved empty strings deliberately opt out.
    fun lanAddress(lan: String?, remote: String?): String =
        if (lan == null && remote == null) BuildConfig.DEFAULT_LAN else lan.orEmpty()

    fun addresses(lan: String?, remote: String?, lanFirst: Boolean, auto: Boolean): List<String> {
        val routes = listOf(lanAddress(lan, remote), remote.orEmpty())
        val ordered = if (lanFirst) routes else routes.asReversed()
        val bases = ordered.map(String::trim).filter(String::isNotEmpty).map {
            val url = it.toHttpUrlOrNull()
            require(url != null && url.username.isEmpty() && url.password.isEmpty() &&
                url.query == null && url.fragment == null && url.encodedPath == "/") { "请填写完整的 HTTP 或 HTTPS 站点地址" }
            url.toString().removeSuffix("/")
        }.distinct()
        return if (auto) bases else bases.take(1)
    }

    // Older local servers all call themselves local-device. Without a persistent
    // installation ID we cannot safely assume that a second origin is an alias.
    fun identity(session: JSONObject, base: String): String {
        val account = session.optJSONObject("account") ?: throw IOException("无法确认同步身份，请检查服务器连接")
        val local = session.getString("mode") == "local"
        val home = if (local) "local-device" else account.optString("home", "")
        if (home.isBlank() || home == "null") throw IOException("服务器未提供可同步的小屋")
        val instance = session.optString("instanceId", "").takeUnless { it.isBlank() || it == "null" }
        return JSONArray(listOf(if (local) "local" else "mail", instance ?: if (local) base else "",
            account.getString("id"), home, account.getString("role"))).toString()
    }

    fun revision(row: JSONObject?): Long = row?.optLong("_rev", if (row.optBoolean("demo")) 0L else 1L) ?: 0L

    // Android's JSONObject.NULL.equals(null) is true, but an absent field is a deletion.
    fun same(a: Any?, b: Any?): Boolean = when {
        a === b -> true
        a == null || b == null -> false
        a is JSONObject && b is JSONObject -> a.length() == b.length() &&
            a.keys().asSequence().all { b.has(it) && same(a.opt(it), b.opt(it)) }
        a is JSONArray && b is JSONArray -> a.length() == b.length() &&
            (0 until a.length()).all { same(a.opt(it), b.opt(it)) }
        a is Number && b is Number -> a.toString().toBigDecimal().compareTo(b.toString().toBigDecimal()) == 0
        else -> a == b
    }

    // Only independent fields can be combined. Treat nested values as indivisible,
    // and never replay a refund, profile patch, workflow transition or deletion here.
    private val independent = mapOf(
        "settings" to setOf("city", "household", "activity", "layerFeeling", "readingLanguage", "readingTheme",
            "readingBudget", "fitReviewDays", "thresholds"),
        "books" to setOf("name", "notes", "author", "publisher", "favorite"),
        "garments" to setOf("name", "notes", "brand", "favorite"),
        "observations" to setOf("name", "date", "notes", "evidence")
    )

    fun merge(op: SyncMutation, remote: JSONObject): JSONObject? {
        val local = op.payload ?: return null
        if (op.refund != null || local.has("_childPatch") || local.optString("id") != op.id ||
            remote.optString("id") != op.id || revision(remote) <= op.rev) return null
        val keys = (local.keys().asSequence() + remote.keys().asSequence()).toSet() - "_rev"
        val differences = keys.filterNot { same(local.opt(it), remote.opt(it)) }
        if (differences.isEmpty()) return remote
        val base = op.base ?: return null
        if (op.rev <= 0 || revision(base) != op.rev || base.optString("id") != op.id) return null
        val allowed = independent[op.kind] ?: return null
        val result = JSONObject(remote.toString())
        for (key in differences) {
            if (key !in allowed) return null
            if (same(base.opt(key), local.opt(key))) continue
            if (!same(base.opt(key), remote.opt(key))) return null
            if (local.has(key)) result.put(key, local.get(key)) else result.remove(key)
        }
        return result
    }

    fun refund(order: JSONObject, key: String, body: JSONObject?): JSONObject {
        require(key.matches(Regex("[A-Za-z0-9_-]{1,64}")))
        val current = order.optJSONArray("refunds") ?: JSONArray().apply {
            if (order.optLong("refund") > 0) put(JSONObject().put("key", "legacy").put("amount", order.getLong("refund"))
                .put("date", order.optString("refundDate")).put("lineId", JSONObject.NULL).put("reason", ""))
        }
        val next = JSONArray()
        for (i in 0 until current.length()) {
            val item = current.getJSONObject(i)
            if (item.getString("key") != key) next.put(item)
        }
        val exists = next.length() != current.length()
        if (body == null) require(exists) { "退款已删除" }
        else {
            body.put("intent", if (exists) "edit" else "new")
            if (!body.has("lineId")) body.put("lineId", JSONObject.NULL)
            body.put("reason", body.optString("reason").trim())
            next.put(JSONObject(body.toString()).apply { remove("intent"); put("key", key) })
        }
        return JSONObject(order.toString()).apply { remove("refund"); remove("refundDate"); put("refunds", next) }
    }

    fun photos(row: JSONObject, visit: (String) -> String) {
        fun fields(obj: JSONObject?, vararg slots: String) {
            if (obj == null) return
            for (slot in slots) {
                val value = obj.opt(slot) as? String ?: continue
                obj.put(slot, visit(value))
            }
        }
        val slots = arrayOf("photo", "back", "label", "copyrightPhoto", "tocPhoto", "boxPhoto", "cover", "bookOriginal")
        fields(row, *slots)
        fields(row.optJSONObject("editionSelection"), "cover")
        row.optJSONArray("items")?.let { items ->
            for (i in 0 until items.length()) fields(items.optJSONObject(i), *slots)
        }
    }
}
