package cn.he.desk

import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId

private const val profilePath = "/api/records/child/profile"
internal fun profileToday(): LocalDate = LocalDate.now(ZoneId.of("Asia/Shanghai"))

internal data class ProfileDimension(val key: String, val label: String, val range: ClosedFloatingPointRange<Double>) {
    val unit get() = if (key == "weight") "公斤" else "厘米"
}

internal val profileDimensions = listOf(
    ProfileDimension("height", "身高", 20.0..230.0), ProfileDimension("weight", "体重", 0.4..250.0),
    ProfileDimension("shoulder", "肩宽", 4.0..90.0), ProfileDimension("chest", "胸围", 15.0..200.0),
    ProfileDimension("foot", "脚长", 3.0..45.0)
)

internal fun profileHistory(home: JSONObject): List<JSONObject> {
    val history = home.optJSONArray("measurements") ?: return emptyList()
    return List(history.length()) { history.getJSONObject(it) }
}

internal fun profileChild(home: JSONObject) = home.optString("childId").ifBlank { "home" }

// Keep the shared settings revision unchanged until the queue receives the server acknowledgement.
internal data class ProfileEdit(val home: JSONObject, val patch: JSONObject)

internal fun profileEdit(home: JSONObject, input: JSONObject, today: LocalDate = profileToday()): ProfileEdit {
    val next = JSONObject(home.toString()).put("id", "home").put("childProfileManaged", true)
    val history = profileHistory(home)
    val action = input.getString("action")
    val patch = JSONObject().put("action", action).put("childId", profileChild(home))
    if (action == "profile") {
        val name = input.optString("nickname").trim()
        val birth = input.optString("birth").trim()
        val month = runCatching { YearMonth.parse(birth) }.getOrNull()
        val preset = input.optString("avatarPreset")
        require(name.isNotEmpty() && name.codePointCount(0, name.length) <= 24) { "请输入 1 至 24 个字符的昵称" }
        require(month != null && month.year in 1900..2199 && month <= YearMonth.from(today)) { "请按 2024-06 的格式填写出生月份，不能晚于本月" }
        require(preset in listOf("", "whale", "toddler")) { "请选择预设头像" }
        require(birth == home.optString("birth") || history.none { it.optString("date").take(7) < birth }) { "已有更早的测量，请先更正测量日期" }
        for ((key, value) in listOf("nickname" to name, "birth" to birth, "avatarPreset" to preset)) {
            patch.put(key, value)
            next.put(key, value)
        }
    } else {
        require(action == "measurement" || action == "measurement-revise")
        val id = input.getString("measurementId")
        require(id.matches(Regex("[a-zA-Z0-9_-]{12,64}"))) { "测量编号无效" }
        val revise = action == "measurement-revise"
        val index = history.indexOfFirst { it.optString("id") == id }
        require(revise == (index >= 0)) { "测量记录已变化，请重新打开" }
        require(revise || history.size < 2000) { "最多保存 2000 条测量" }
        val date = runCatching { LocalDate.parse(input.optString("date").trim()) }.getOrNull()
        require(date != null && date.year >= 0 && date <= today) { "请输入有效的测量日期，不能晚于今天" }
        require(date.toString().take(7) >= home.optString("birth")) { "测量日期不能早于出生月份" }
        patch.put("measurementId", id).put("date", date.toString())
        val row = JSONObject().put("id", id).put("date", date.toString())
        for (field in profileDimensions) {
            val raw = input.optString(field.key).trim()
            if (raw.isEmpty()) continue
            require(raw.matches(Regex("[0-9]{1,3}(\\.[0-9])?")) && raw.toDouble() in field.range) {
                "${field.label}范围为 ${field.range.start} 至 ${field.range.endInclusive} ${field.unit}，最多一位小数"
            }
            row.put(field.key, raw.toDouble())
            patch.put(field.key, raw.toDouble())
        }
        require(row.length() > 2) { "请至少填写一项测量值" }
        val rows = JSONArray()
        if (!revise) rows.put(row)
        history.forEachIndexed { i, item -> rows.put(if (i == index) row else item) }
        next.put("measurements", rows)
    }
    return ProfileEdit(next, patch)
}

internal fun mergeProfile(home: JSONObject, response: JSONObject): JSONObject {
    require(response.getString("id") == profileChild(home)) { "当前宝宝已变化，请重新同步" }
    return JSONObject(home.toString()).apply {
        put("id", "home")
        put("_rev", response.getLong("revision"))
        put("measurements", response.getJSONArray("history"))
        for (key in listOf("nickname", "birth", "avatarPreset", "height", "weight")) put(key, response.get(key))
    }
}

// Editor snapshots contain household preferences but omit the private measurement history.
internal fun pullProfile(connection: SyncNetwork.Connection, home: JSONObject): JSONObject =
    mergeProfile(home, JSONObject(connection.text(profilePath)))

internal fun pushProfile(connection: SyncNetwork.Connection, op: SyncMutation): JSONObject {
    val payload = requireNotNull(op.payload)
    val body = payload.getJSONObject("_childPatch").put("revision", op.rev)
    val response = JSONObject(connection.text(profilePath, "POST", body))
    require(response.getLong("revision") > 0)
    return mergeProfile(payload.getJSONObject("home"), response)
}
