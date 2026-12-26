package cn.he.desk

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.text.Normalizer
import java.util.UUID

internal const val captureQueue = "local_capture_queue"
internal const val captureCache = "local_capture_jobs"
internal const val captureOptions = "local_capture_settings"
internal val bookPhotos = linkedMapOf("photo" to "封面", "copyrightPhoto" to "版权页", "tocPhoto" to "目录", "boxPhoto" to "套装外盒")
internal val clothesPhotos = linkedMapOf("photo" to "正面", "back" to "背面", "label" to "标签")
internal val bookFields = linkedMapOf("name" to "书名", "author" to "作者", "translator" to "译者", "publisher" to "出版社", "edition" to "版次", "language" to "语言", "medium" to "载体", "tag" to "标签", "position" to "位置", "minMonths" to "适读起始月龄", "maxMonths" to "适读上限月龄", "summary" to "简介", "toc" to "目录", "notes" to "备注")
internal val clothesFields = linkedMapOf("name" to "衣物名称", "color" to "颜色", "size" to "尺码", "material" to "材质", "pattern" to "图案", "lengthCm" to "衣长 cm", "chestCm" to "胸围 cm", "sleeveCm" to "袖长 cm", "notes" to "备注")
internal val clothesChoices = linkedMapOf("category" to listOf("上装", "下装", "连体衣", "外套", "鞋袜", "帽子", "袜子", "其他"), "season" to listOf("春秋", "夏季", "秋冬", "四季"), "weight" to listOf("薄", "适中", "厚"), "fit" to listOf("合身", "偏小", "待复查", "待长大"), "care" to listOf("可穿", "待洗", "晾晒", "收纳"))
internal fun JSONObject.captureText(k: String) = if (isNull(k)) "" else optString(k)

// The phone's vision request always includes previews. Family builds can recognize cutouts only.
internal class GarmentBuild(config: JSONObject?, phone: Boolean, inventory: Boolean) {
    private val previews = config?.optBoolean("intake") == true && (phone || !inventory)
    private val vision = config?.optBoolean("vision") == true && (!phone || previews)
    val redraw = vision && config?.optBoolean("image") == true
    val mode = if (previews && (redraw || !phone)) "both" else "build"
    val label = when {
        redraw -> "识别重绘并生成 3D"
        phone -> "仅在手机生成基础贴图"
        vision -> "识别并生成基础贴图"
        else -> "仅在小屋生成基础贴图"
    }
    val disclosure = buildString {
        if (redraw) append("先识图，再按原色和图案重绘。重绘图用于 3D 试穿和衣柜透明图。")
        else append(if (phone) "基础贴图只在手机抠图。要还原重绘，请在「外部服务」开启识图、拍照录入衣物时识图和生图。"
            else "基础贴图未重绘。请在小屋开启识图和生图以还原衣物。")
        val sendVision = vision && (!phone || redraw || !inventory)
        if (sendVision && previews) {
            if (phone && !redraw) append("点「仅识别衣物资料」时，")
            append("识图会发送所选照片预览，含背景和标签。")
        } else if (sendVision) append("识图会发送去背景的衣物图。")
        if (redraw) append(garmentImageDisclosure)
        if (sendVision) append("外部服务可能收费，请避开个人信息。")
        if (!inventory || phone) append("只拍正面时会推断背面。")
    }
}

internal const val garmentImageDisclosure = "生图服务会收到衣物抠图、版型与外观配色信息。重绘背面时还会参考正面成图的色号和纹理特征。"

internal fun JSONArray?.captureObjects(): List<JSONObject> = (0 until (this?.length() ?: 0)).mapNotNull { this?.optJSONObject(it) }
internal fun JSONObject.captureSubset(fields: Collection<String>) = JSONObject().also { result ->
    fields.forEach { if (has(it)) result.put(it, get(it)) }
}
internal fun captureIsbn(value: String): String {
    val digits = Normalizer.normalize(value, Normalizer.Form.NFKC).uppercase().replace(Regex("[-\\s]"), "")
    val base = when {
        digits.matches(Regex("(?:978[0-9]|979[1-9])[0-9]{9}")) -> digits.take(12)
        digits.matches(Regex("[0-9]{9}[0-9X]")) && digits.indices.sumOf { (10 - it) * (digits[it].digitToIntOrNull() ?: 10) } % 11 == 0 -> "978" + digits.take(9)
        else -> return ""
    }
    val sum = base.indices.sumOf { base[it].digitToInt() * (if (it % 2 == 0) 1 else 3) }
    val isbn = base + (10 - sum % 10) % 10
    return if (digits.length == 10 || digits == isbn) isbn else ""
}

internal fun captureJob(row: JSONObject, task: JSONObject, revision: String): JSONObject {
    val mode = task.getString("mode")
    val saved = task.getBoolean("inventory")
    val body = JSONObject().put("target", row.getString("id")).put("kind", if (saved) "garments" else "drafts")
        .put("type", if (saved) "garment-ai" else "photo-check")
    if (mode == "check") return body
    require(revision.isNotBlank() && task.getString("revision") == revision) { "AI 设置已变更，请核对后重新提交" }
    body.put("revision", revision)
    if (!saved) body.put("draftRev", row.getInt("_rev"))
    if (mode == "book") body.put("bookAI", true).put("lookup", task.optBoolean("lookup"))
    else if (!saved) body.put("recognize", mode == "recognize" || mode == "both").put("build", mode == "build" || mode == "both")
    // Only explicit regenerations may supersede a previously reviewed version.
    if (task.optBoolean("regenerate") && !task.optBoolean("attempted")) body.put("regenerate", true)
    return body
}

internal fun captureConfirmation(row: JSONObject, task: JSONObject): JSONObject {
    val fields = task.getJSONObject("fields")
    if (row.optString("kind") == "books") {
        val result = JSONObject().put("revision", row.getInt("_rev"))
            .put("fields", fields.captureSubset(bookFields.keys + listOf("isbn", "format", "setCount", "readingStatus", "inventoryStatus", "exclude")))
            .put("members", fields.optJSONArray("members") ?: JSONArray()).put("useOriginal", task.optBoolean("original"))
        fields.optJSONObject("editorPurchase")?.let { result.put("purchase", it) }
        if (task.has("duplicate")) result.put("duplicate", task.getString("duplicate"))
        return result
    }
    val body = fields.captureSubset(clothesFields.keys + clothesChoices.keys + "price")
        .put("id", row.getString("id")).put("_rev", 0).put("assignedChildId", row.captureText("childId").ifEmpty { task.getString("child") })
    for (key in clothesPhotos.keys) if (row.captureText(key).isNotEmpty()) body.put(key, row.getString(key))
    if (task.has("previewJob")) body.put("previewJob", task.getString("previewJob")).put("previewDraftRev", row.getInt("_rev"))
    return body
}

internal fun manualEntry(data: JSONObject, book: Boolean, childId: String): JSONObject {
    val key = data.getString("id")
    if (!book) return data.captureSubset(clothesFields.keys + clothesChoices.keys + clothesPhotos.keys + "price")
        .put("assignedChildId", data.lib("childId").ifBlank { childId }).put("id", key)
    return data.captureSubset(bookFields.keys + bookPhotos.keys + listOf("format", "isbn", "members", "setCount", "exclude"))
        .put("id", key).libStates(data.libStock, data.libReading)
}

internal fun captureMatches(task: JSONObject, row: JSONObject): Boolean =
    row.optString("id") == task.getString("id") && !row.optBoolean("deleted") && !row.optBoolean("archived") &&
        row.optInt("_rev") == task.getInt("expectedRev") && row.captureText("androidCaptureId") == task.captureText("stamp")

internal fun captureFailure(error: Throwable): String {
    if (error is SyncHttpException) return runCatching { JSONObject(error.body).getString("error") }.getOrNull() ?: "服务器返回 ${error.code}"
    return error.message ?: "暂时无法连接小屋"
}

private fun submitConfirmation(store: SyncStore, task: JSONObject, row: JSONObject) {
    val id = task.getString("id")
    val body = captureConfirmation(row, task)
    if (row.getString("kind") == "books") {
        val reply = JSONObject(store.request("/api/books/drafts/$id/confirm", "POST", body))
        check(reply.getJSONObject("book").getString("id") == id) { "未收到图书入库确认" }
    } else {
        val headers = mapOf("x-he-garment-intent" to task.getString("intent"))
        val path = "/api/records/garments/$id"
        // Manual intake PUT does not replay. Read its owner-bound receipt after a lost response.
        val prior = if (task.optBoolean("attempted") && !task.has("previewJob")) JSONObject(store.request(path, headers = headers)).optJSONObject("garment") else null
        if (prior == null && !task.has("previewJob")) {
            val snapshot = JSONObject(store.request("/api/records/drafts/$id")).optJSONObject("draft")
            require(snapshot != null && captureMatches(task, snapshot)) { "小屋中的衣物草稿已变化，请重新核对" }
        }
        val reply = prior ?: JSONObject(store.request(path, "PUT", body, headers + ("if-match" to "\"0\"")))
        check(reply.getString("id") == id && (!task.has("previewJob") || reply.optJSONObject("modelVersion")?.optString("id") == task.getString("previewJob"))) { "请核对衣物入库结果" }
        if (!task.has("previewJob") && !store.isPending("drafts", id)) store.remove("drafts", id)
    }
}

// A sync snapshot may already have dropped a committed draft after a lost HTTP reply.
// Use read-only receipts in that case. Never recreate the draft to retry a write.
private fun readCaptureReceipt(store: SyncStore, task: JSONObject) {
    val id = task.getString("id")
    val row = task.getJSONObject("submittedDraft")
    val record = if (row.getString("kind") == "books") {
        val input = captureConfirmation(row, task)
        JSONObject(store.request("/api/books/drafts/$id/receipt", "POST", input)).optJSONObject("book")
    } else {
        val headers = mapOf("x-he-garment-intent" to task.getString("intent"))
        JSONObject(store.request("/api/records/garments/$id", headers = headers)).optJSONObject("garment")
    }
    require(record?.captureText("id") == id) { "未能核对入库回执，请检查书架或衣柜" }
}

/** Called by the same sync pass that replaced local photos with media URLs, before pulling records. */
suspend fun submitCaptures(store: SyncStore): Unit = withContext(Dispatchers.IO) {
    var transient: IOException? = null
    for (task in store.rows(captureQueue)) {
        if (task.has("error")) continue
        val id = task.getString("id")
        val source = if (task.optBoolean("inventory")) "garments" else "drafts"
        if (store.isPending(source, id)) continue
        fun current() = store.rows(captureQueue).any { it.optString("intent") == task.getString("intent") }
        try {
            val row = store.rows(source).firstOrNull { it.optString("id") == id }
            val confirm = task.getString("mode") == "confirm"
            if (row == null && confirm && task.has("submittedDraft")) {
                readCaptureReceipt(store, task)
                if (current()) store.remove(captureQueue, id)
                continue
            }
            require(row != null && captureMatches(task, row)) { "资料已变化，请重新打开核对" }
            // Existing garment jobs and simple photo checks have no draftRev parameter.
            // Verify the remote snapshot before sending any images for processing.
            if (!confirm && (source == "garments" || task.getString("mode") == "check")) {
                val remote = JSONObject(store.request("/api/records/$source/$id")).getJSONObject(source.dropLast(1))
                require(captureMatches(task, remote)) { "小屋中的照片已变化，请重新核对" }
            }
            val revision = if (confirm || task.getString("mode") == "check") "" else JSONObject(store.request("/api/garment-ai/status")).getString("revision")
            if (!current() || store.isPending(source, id)) continue
            val marked = JSONObject(task.toString()).put("attempted", true)
            if (confirm) marked.put("submittedDraft", row)
            store.save(captureQueue, marked)
            if (confirm) submitConfirmation(store, task, row)
            else {
                val job = JSONObject(store.request("/api/jobs", "POST", captureJob(row, task, revision)))
                require(job.getString("target") == id)
                store.save(captureCache, job)
            }
            if (current()) store.remove(captureQueue, id)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (e is IOException && (e !is SyncHttpException || e.code >= 500 || e.code == 429)) {
                transient = e
                continue
            }
            if (e is SyncHttpException) {
                val reason = runCatching { JSONObject(e.body) }.getOrNull()
                if (reason?.optString("reason") == "duplicate") task.put("token", reason.getString("token")).put("duplicateName", reason.optString("name"))
            }
            if (current()) store.save(captureQueue, task.put("error", captureFailure(e)))
        }
    }
    transient?.let { throw it }
    Unit
}

internal fun newCaptureId() = UUID.randomUUID().toString()
