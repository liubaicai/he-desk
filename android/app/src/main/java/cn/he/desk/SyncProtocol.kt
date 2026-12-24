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

    fun addresses(lan: String, remote: String, lanFirst: Boolean, auto: Boolean): List<String> {
        val ordered = if (lanFirst) listOf(lan, remote) else listOf(remote, lan)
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
        val account = session.optJSONObject("account") ?: throw IOException("请先登录家庭账号")
        val local = session.getString("mode") == "local"
        val home = if (local) "local-device" else account.optString("home", "")
        if (home.isBlank() || home == "null") throw IOException("请先建立或加入家庭")
        val instance = session.optString("instanceId", "").takeUnless { it.isBlank() || it == "null" }
        return JSONArray(listOf(if (local) "local" else "mail", instance ?: if (local) base else "",
            account.getString("id"), home, account.getString("role"))).toString()
    }

    fun revision(row: JSONObject?): Long = row?.optLong("_rev", if (row.optBoolean("demo")) 0L else 1L) ?: 0L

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
