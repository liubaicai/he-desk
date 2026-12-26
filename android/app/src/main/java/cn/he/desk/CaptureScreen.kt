package cn.he.desk

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.currentStateAsState
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import android.net.Uri

fun openBookScanner(ui: Desk) = ui.go("capture/books/scan")

fun openCapture(ui: Desk, kind: String, id: String, inventory: Boolean = false, slot: String = "photo") {
    val mode = if (inventory) "inventory" else "draft"
    ui.go("capture/$kind/$mode/${Uri.encode(id)}/$slot")
}

internal fun openCaptureReview(ui: Desk, kind: String, id: String, matches: Boolean = false, job: String = "") {
    val mode = if (matches && kind == "books") "matches" else "review"
    ui.go("capture/$kind/$mode/${Uri.encode(id)}/${Uri.encode(job)}")
}

@Composable
fun CaptureScreen(ui: Desk, path: String) {
    val route = path.split('/')
    val kind = route.first()
    val mode = route.getOrNull(1).orEmpty()
    val option = route.getOrNull(3).orEmpty()
    val inventory = mode == "inventory"
    val fresh = mode !in setOf("draft", "inventory", "review", "matches")
    val id = rememberSaveable(path) { if (fresh) newCaptureId() else Uri.decode(route.getOrNull(2).orEmpty()) }
    val source = if (inventory) kind else "drafts"
    val row = ui.rows(source).firstOrNull { it.optString("id") == id && (inventory || it.optString("kind") == kind) && !it.libArchived && !it.optBoolean("deleted") }
    val book = kind == "books"
    val title = if (inventory) "给衣物补拍" else if (book) "录入一本书" else "录入一件衣服"
    BackHandler { ui.back() }
    if (ui.readOnly || (!fresh && row == null)) {
        CapturePage(title) {
            Text(if (ui.readOnly) "当前资料只读，请检查同步状态。" else "这份资料已变化，请返回核对。")
            HouseButton("返回") { ui.back() }
        }
        return
    }
    key(path) {
        val initial = rememberSaveable { row?.toString() ?: JSONObject().put("id", id).put("kind", kind).apply {
            if (!book) put("childId", ui.childId.ifBlank { "home" })
            if (book && mode == "isbn") captureIsbn(route.getOrNull(2).orEmpty()).takeIf { it.isNotEmpty() }?.let { put("isbn", it) }
        }.toString() }
        val pending = ui.rows(captureQueue).firstOrNull { it.optString("id") == id } ?:
            ui.rows(phoneJobs).firstOrNull { ui.store.addresses().isEmpty() && it.lib("target") == id && it.lib("status") in setOf("queued", "running") }
        val slot = when {
            mode == "scan" && book -> "isbn"
            option in (if (book) bookPhotos else clothesPhotos) && mode in setOf("inventory", "draft") -> option
            else -> "photo"
        }
        val start = when (mode) { "manual", "review" -> "review"; "matches", "isbn" -> if (book) "matches" else "photos"; else -> "photos" }
        CaptureEditor(ui, title, JSONObject(initial), book, inventory, fresh, pending, start, slot,
            if (mode == "review") Uri.decode(option) else "")
    }
}

internal fun normalizeEntry(row: JSONObject, book: Boolean, confirm: Boolean) {
    if (confirm) require(row.captureText("name").isNotBlank()) { if (book) "请填写书名" else "请填写衣物名称" }
    if (book) {
        val isbn = row.captureText("isbn")
        if (isbn.isNotBlank() && confirm) require(captureIsbn(isbn).isNotEmpty()) { "请核对 ISBN，或留空后再补" }
        if (captureIsbn(isbn).isNotEmpty()) row.put("isbn", captureIsbn(isbn))
        if (confirm) {
            if (row.captureText("format").isBlank()) row.put("format", "single")
            val min = row.captureText("minMonths").ifEmpty { "0" }.toIntOrNull()
            val max = row.captureText("maxMonths").ifEmpty { "216" }.toIntOrNull()
            require(min != null && max != null && min in 0..216 && max in min..216) { "请核对适读月龄，应在 0 到 216 之间" }
            if (row.captureText("format") == "set" && row.captureText("setCount").isNotBlank()) {
                val count = row.captureText("setCount").toIntOrNull()
                require(count != null && count in 1..999 && count >= (row.optJSONArray("members")?.length() ?: 0)) { "请核对套装总册数" }
            }
            row.optJSONObject("editorPurchase")?.let { p ->
                if (p.captureText("source") == "paid") require(p.captureText("amount").trim().matches(Regex("[0-9]{1,8}(?:[.][0-9]{1,2})?"))) { "金额最多保留两位小数" }
                if (p.captureText("source") != "none" && p.captureText("date").isNotBlank()) require(runCatching { LocalDate.parse(p.captureText("date")) }.isSuccess) { "请核对购买日期" }
            }
        }
        row.put("editorNameEntered", row.captureText("name").isNotBlank())
    } else {
        if (row.has("priceYuan")) {
            val price = row.remove("priceYuan").toString().trim()
            if (price.isBlank()) row.remove("price") else {
                require(price.matches(Regex("[0-9]{1,8}(?:[.][0-9]{1,2})?"))) { "金额最多保留两位小数" }
                row.put("price", price.toBigDecimal().movePointRight(2).longValueExact())
            }
        }
        for (key in listOf("lengthCm", "chestCm", "sleeveCm")) {
            val text = row.captureText(key)
            if (text.isBlank()) row.remove(key) else {
                val value = text.toDoubleOrNull()
                require(value != null && value in 1.0..200.0) { "尺寸请填写 1 到 200 厘米，或留空" }
                row.put(key, value)
            }
        }
        if (confirm) for ((key, value) in mapOf("category" to "上装", "fit" to "合身", "care" to "可穿", "season" to "四季")) {
            if (row.captureText(key).isBlank()) row.put(key, value)
        }
    }
}

@Composable
private fun CaptureEditor(ui: Desk, title: String, initial: JSONObject, book: Boolean, inventory: Boolean, fresh: Boolean,
                          pending: JSONObject?, start: String, firstSlot: String, jobId: String) {
    val id = initial.getString("id")
    val source = if (inventory) "garments" else "drafts"
    var text by rememberSaveable { mutableStateOf(initial.toString()) }
    val row = remember(text) { JSONObject(text) }
    var dirty by rememberSaveable { mutableStateOf(false) }
    var leave by rememberSaveable { mutableStateOf(false) }
    var confirm by rememberSaveable { mutableStateOf(false) }
    var original by rememberSaveable { mutableStateOf(false) }
    var lookup by rememberSaveable { mutableStateOf(false) }
    var slot by rememberSaveable { mutableStateOf(firstSlot) }
    var history by rememberSaveable { mutableStateOf(listOf(start)) }
    val screen = history.last()
    var importing by remember { mutableStateOf(false) }
    var automatic by rememberSaveable { mutableStateOf(false) }
    var autoPhoto by remember { mutableStateOf("") }
    var countdown by remember { mutableIntStateOf(0) }
    fun show(page: String) {
        autoPhoto = ""
        history = if (page in history) history.take(history.indexOf(page) + 1) else history + page
    }
    val phone = ui.store.addresses().isEmpty()
    var config by remember(phone) { mutableStateOf(if (phone) null else ui.store.rows(captureOptions).firstOrNull()) }
    var online by remember { mutableStateOf(false) }
    var review by remember(phone) { mutableStateOf<JSONObject?>(null) }
    var loadingReview by remember(phone, jobId) { mutableStateOf(!fresh && !inventory && (phone || !book && jobId.isNotBlank())) }
    val preview = review?.let { job -> job.optJSONObject("model")?.takeIf {
        !book && job.lib("status") == "needs_review" && job.libId == it.libId &&
            it.optBoolean("available") && it.optBoolean("texture") && it.lib("category").isNotBlank()
    } }
    var skippedPreview by rememberSaveable { mutableStateOf("") }
    val samePhotos = (if (book) bookPhotos else clothesPhotos).keys.all { initial.captureText(it) == row.captureText(it) }
    val phoneCover = review?.takeIf { phone && book && samePhotos && it.lib("coverStatus") == "redrawn" && it.lib("status") == "needs_review" && it.lib("cover").isNotBlank() }
    val restored = if (book) phoneCover?.lib("cover") ?: row.lib("photo").takeIf { row.lib("bookOriginal").isNotBlank() }.orEmpty() else ""
    val captured = phoneCover?.lib("bookSource") ?: row.lib("bookOriginal")
    val compare = restored.isNotBlank() && captured.isNotBlank() && restored != captured
    val attached = preview != null && skippedPreview != preview.libId && samePhotos && preview.lib("category") == row.lib("category")
    fun change(key: String, value: String) {
        val next = JSONObject(text)
        if (key == "isbn" && listOf("chosenFrom", "editionId", "wishlistId").any { next.captureText(it).isNotBlank() } && captureIsbn(value) != captureIsbn(next.captureText("isbn"))) {
            ui.message("这份草稿已关联书目，请核对来源后再修改 ISBN")
            return
        }
        when {
            value.isEmpty() && key != "priceYuan" -> next.remove(key)
            key == "editorPurchase" -> next.put(key, JSONObject(value))
            key == "members" -> next.put(key, JSONArray(value))
            key == "exclude" -> next.put(key, value.toBoolean())
            else -> next.put(key, value)
        }
        if (book && key == "photo") {
            if (value == initial.captureText("photo") && initial.has("bookOriginal")) next.put("bookOriginal", initial.getString("bookOriginal"))
            else next.remove("bookOriginal")
            original = false
        }
        if (if (book) key in bookPhotos else key in clothesPhotos) {
            autoPhoto = if (automatic && value.isNotBlank() && value != initial.captureText(key)) next.toString() else ""
        }
        text = next.toString()
        dirty = true
    }
    LaunchedEffect(id, phone) {
        runCatching {
            withContext(Dispatchers.IO) {
                if (phone) PhoneAiSettings(ui.context).status()
                else JSONObject(ui.store.request("/api/garment-ai/status")).put("id", "status").also { ui.store.save(captureOptions, it) }
            }
        }.onSuccess { config = it; online = true }
            .onFailure { if (phone) ui.message(captureFailure(it)) }
    }
    LaunchedEffect(id, phone, jobId) {
        if (!fresh && !inventory && (phone || !book && !ui.store.isPending(source, id))) runCatching {
            withContext(Dispatchers.IO) {
                if (phone) return@withContext ui.store.rows(phoneJobs).firstOrNull {
                    (jobId.isBlank() || it.libId == jobId) && it.lib("target") == id && it.lib("kind") == "drafts" &&
                        (it.lib("status") == "needs_review" || book && it.lib("status") == "failed" && it.lib("coverStatus") == "failed")
                }?.phoneDetail(initial)
                val found = JSONArray(ui.store.request("/api/jobs")).captureObjects().firstOrNull {
                    (jobId.isBlank() || it.optString("id") == jobId) &&
                    it.optString("target") == id && it.optString("kind") == "drafts" &&
                        (it.optString("status") in setOf("needs_review", "failed", "succeeded") && it.optBoolean("recognize") ||
                            it.optString("status") == "needs_review" && it.optBoolean("build"))
                }
                found?.let { JSONObject(ui.store.request("/api/jobs/${it.getString("id")}")) }
            }
        }.onSuccess { job ->
            if (job?.optBoolean("inputsCurrent") == true && !job.optBoolean("addedDraftPhoto")) {
                review = job
                val category = job.optJSONObject("model")?.captureText("category").orEmpty()
                if (!book && category.isNotEmpty() && JSONObject(text).lib("category").isEmpty()) text = JSONObject(text).put("category", category).toString()
            }
        }
        loadingReview = false
    }
    // Plain manual entries have no server-side publication, wish or purchase to commit.
    val manual = !inventory && (!attached || phone) && !row.has("wishlistId") && (!row.has("bookOriginal") || phone) && !row.has("editionSelection") &&
        row.optJSONObject("editorPurchase")?.optString("source", "none").let { it == null || it == "none" } &&
        (!book || ui.rows("books").none { existing ->
            !existing.libArchived && (existing.libName.trim() == row.libName.trim() ||
                captureIsbn(row.lib("isbn")).let { it.isNotEmpty() && it == captureIsbn(existing.lib("isbn")) })
        })
    fun save(mode: String) {
        if (importing) return
        autoPhoto = ""
        runCatching {
            require(phone == ui.store.addresses().isEmpty()) { "连接设置已变化，请重新核对" }
            val latest = ui.store.rows(source).firstOrNull { it.optString("id") == id }
            require(if (fresh) latest == null else latest != null && latest.optInt("_rev") == initial.optInt("_rev") && latest.captureText("androidCaptureId") == initial.captureText("androidCaptureId")) { "内容已同步更新，请重新打开核对" }
            require(ui.store.rows(captureQueue).none { it.optString("id") == id }) { "请先在任务中心处理待提交内容" }
            val data = JSONObject(text)
            val admission = mode == "confirm"
            require(!admission || !loadingReview) { "正在读取任务，请稍候" }
            if (compare && original && (mode == "save" || admission && phone)) {
                data.put("photo", captured).remove("bookOriginal")
            }
            if (!inventory) normalizeEntry(data, book, admission)
            if (admission && manual) {
                val collection = if (book) "books" else "garments"
                require(ui.store.rows(collection).none { it.libId == id }) { "已入库，请直接查看" }
                val entry = manualEntry(data, book, ui.childId)
                val version = if (attached) preview!!.libId else phoneCover?.libId?.takeUnless { original }
                if (phone) ui.store.admitPhoneEntry(collection, entry, initial.takeUnless { fresh }, version)
                else {
                    ui.store.save(collection, entry)
                    if (!fresh) ui.store.remove("drafts", id)
                }
                ui.refresh()
                ui.go(collection)
                return
            }
            // A linked purchase or a duplicate requires the family confirmation endpoint.
            if (admission && phoneCover != null && !original) {
                require(ui.store.rows(phoneJobs).any { it.libId == phoneCover.libId && it.lib("status") == "needs_review" && it.lib("cover") == restored } && ui.store.cacheFile(restored).isFile) { "重绘封面已变化，请重新核对" }
                data.put("photo", restored)
            }
            val keep = admission && (!dirty || attached) && !fresh && !ui.store.isPending(source, id) && (if (book) bookPhotos else clothesPhotos).keys.all { initial.captureText(it) == data.captureText(it) }
            require(!admission || !attached || keep) { "请等待照片同步完成后再确认贴图" }
            if (!keep) {
                if (mode != "save" || phoneCover == null || original) data.put("androidCaptureId", newCaptureId())
                data.put("updated", LocalDate.now().toString())
                ui.store.save(source, data)
            }
            if (phone && !admission && mode != "save") {
                ui.store.enqueuePhoneCapture(data, inventory, mode, config?.lib("revision").orEmpty())
            } else if (mode != "save") {
                val expected = initial.optInt("_rev", 0) + if (keep) 0 else ui.store.pendingCount(source, id).coerceAtLeast(1)
                val task = JSONObject().put("id", id).put("mode", mode).put("intent", newCaptureId()).put("inventory", inventory)
                    .put("stamp", data.captureText("androidCaptureId")).put("expectedRev", expected).put("revision", config?.optString("revision"))
                    .put("regenerate", !fresh).put("lookup", lookup).put("name", data.captureText("name"))
                if (admission) {
                    task.put("fields", data).put("original", original && compare && phoneCover == null).put("child", ui.childId.ifBlank { "home" })
                    if (attached && keep) task.put("previewJob", preview!!.getString("id"))
                }
                ui.store.save(captureQueue, task)
            }
            ui.store.schedule()
            ui.refresh()
            if (mode == "save") { ui.message(if (inventory) "照片已保存" else "已保存草稿"); ui.back() }
            else { ui.message(if (phone && !admission) "已加入手机任务" else "已加入任务中心，连接家庭服务后提交"); ui.back(); ui.go("tasks/jobs") }
        }.onFailure { ui.message(captureFailure(it)) }
    }
    BackHandler {
        autoPhoto = ""
        when {
            importing -> ui.message("正在导入照片")
            history.size > 1 -> history = history.dropLast(1)
            dirty -> leave = true
            else -> ui.back()
        }
    }
    if (leave) AlertDialog(onDismissRequest = { leave = false }, title = { Text("保留本次修改？") },
        confirmButton = { TextButton({ leave = false; save("save") }) { Text(if (inventory) "保存照片" else "保存草稿") } },
        dismissButton = { TextButton({ ui.back() }) { Text("放弃修改") } })
    if (confirm) AlertDialog(onDismissRequest = { confirm = false }, title = { Text(if (book) "确认加入书架" else "确认加入衣柜") },
        text = { Text(row.captureText("name") + when {
            attached && phone -> "\n试穿和衣柜使用这版透明贴图。本机保留实拍照片，以后连接家庭服务时只同步照片和资料。"
            attached -> "\n验收并启用当前贴图。入库后服务器会用透明贴图替换照片，清理未被引用的原图和标签。"
            compare -> if (original) "\n书架和详情将使用实拍封面。" else "\n书架和详情将使用重绘封面。请核对书名、作者和插画。"
            book -> "\n确认后会移除草稿，并更新关联的想读记录。"
            else -> "\n仅保存照片和资料，不发布模型。"
        } + if (manual) "\n立即保存到本机，连接家庭服务后同步。" else "\n关联操作将在联网后提交。") },
        confirmButton = { HouseButton("确认入库", primary = true, compact = true) { confirm = false; save("confirm") } },
        dismissButton = { TextButton({ confirm = false }) { Text("返回核对") } })
    if (pending != null) {
        CapturePage(title) {
            CaptureCard { CaptureLabel(if (pending.optBoolean("phone")) pending.lib("step") else pending.captureText("error").ifEmpty { "这份资料已有待提交任务" }) }
            CaptureButton("查看任务", Modifier.fillMaxWidth(), true) { ui.go("tasks/jobs") }
        }
        return
    }
    val hasPhotos = (if (book) bookPhotos else clothesPhotos).keys.any { row.captureText(it).isNotEmpty() }
    val hasFront = row.captureText("photo").isNotEmpty()
    val recognize = config?.optBoolean(if (book) "vision" else "intake") == true
    val redrawBook = book && recognize && hasFront && config?.optBoolean("image") == true
    val build = !book && config != null && hasFront && (phone || !inventory || row.captureText("back").isNotEmpty())
    val plan = GarmentBuild(config, phone, inventory)
    val buildMode = if (book) { if (phone && redrawBook) "book-cover" else "book" } else plan.mode
    val disclosure = when {
        phone && config == null -> "正在读取本机 AI 配置。如读取失败，请在外部服务中重新配置。"
        book && recognize -> "识图会发送所选图书照片预览（含背景）。" + (if (redrawBook) "生图会收到正封面预览和书目信息，重绘后请核对文字。" else if (hasFront) "生图未开启，只识别书目。" else "未选正封面，只识别书目。") + "请避开个人信息，服务可能收费。"
        phone && book -> "本机可手动录入，或在「外部服务」开启识图。"
        config == null -> "连接小屋后可读取 AI 设置。可离线保存草稿或提交照片核对。"
        book -> "小屋尚未开启图书识图。"
        else -> plan.disclosure
    }
    val lifecycle by LocalLifecycleOwner.current.lifecycle.currentStateAsState()
    val canAuto = if (book) redrawBook && slot != "isbn" else plan.redraw && build
    val autoReady = lifecycle == Lifecycle.State.RESUMED && automatic && canAuto && online && autoPhoto == text && screen == "photos" && !inventory && !importing && !leave
    LaunchedEffect(autoReady, autoPhoto, slot, buildMode) {
        countdown = 0
        if (autoReady) {
            for (n in 8 downTo 1) { countdown = n; delay(1000) }
            countdown = 0
            save(buildMode)
        }
    }
    if (!inventory && !importing) WebAction("存草稿") { save("save") }
    key(screen) {
        when (screen) {
            "matches" -> CapturePage("确认书目版本") {
                CaptureBookSearch(ui, row, ::change) { edition ->
                    val updated = edition.toString()
                    if (text != updated) { text = updated; dirty = true }
                    show("review")
                }
            }
            "review" -> CapturePage(if (book) "确认图书信息" else "确认这件衣服") {
                if (loadingReview) CaptureNote(if (book) "正在读取书目和封面…" else "正在读取任务和贴图…")
                else if (!book && jobId.isNotBlank() && review == null) CaptureNote("未读取到匹配的任务。直接保存只会加入照片和资料，请返回任务中心核对。")
                if (preview != null && samePhotos) CaptureCard {
                    CapturePreview(ui, id, preview)
                    CaptureToggle("试穿和衣柜使用此透明贴图", attached) {
                        skippedPreview = if (it) "" else preview.libId
                        if (it) change("category", preview.getString("category"))
                    }
                    if (!attached) CaptureNote(if (row.lib("category") != preview.lib("category")) "类别与版型不符。勾选将恢复为${preview.lib("category")}，否则仅保存照片。" else "本次入库只保存照片和资料。")
                } else if (compare) {
                    CompareBookCovers(captured, restored, original, { original = it; dirty = true }) { slot = "photo"; show("photos") }
                } else CaptureHero(row, book) { slot = it; show("photos") }
                if (preview != null && !samePhotos) CaptureNote("照片已更换，请重新建模。")
                if (samePhotos && review?.lib("coverStatus") == "failed") CaptureNote("封面重绘未完成。本次将使用实拍封面，也可以回任务中心重试。")
                if (samePhotos) review?.optJSONObject("suggestions")?.let { CaptureSuggestions(it, ::change, book) }
                CaptureFields(row, book, ::change, { slot = it; show("photos") }, { show("matches") })
                if (!book && build) CaptureCard {
                    CaptureNote(disclosure)
                    CaptureButton((if (attached) "重新" else "") + plan.label, Modifier.fillMaxWidth()) { save(buildMode) }
                }
                CaptureButton(when { book -> "确认加入书架"; attached -> "确认 3D 并入库"; else -> "✓  确认保存" }, Modifier.fillMaxWidth(), true,
                    enabled = !loadingReview && row.captureText("name").isNotBlank()) { confirm = true }
                CaptureNote(if (book) "确认后才会加入书架。" else "确认后才会加入衣柜。", Modifier.fillMaxWidth(), center = true)
            }
            else -> CapturePage(title) {
                CapturePhotos(ui, book, row, slot, { autoPhoto = ""; slot = it }, { show("review") }, { importing = it }, ::change)
                if (book) {
                    if (slot == "isbn") CaptureCard { CaptureISBN(row, ::change); CaptureNote("扫码在本机完成，条码照片不会保存。") }
                    if (slot != "isbn") CaptureCard {
                        if (recognize && config?.optBoolean("image") == true) CaptureToggle("拍好后自动识别书目并重绘封面", automatic, online && !importing) {
                            automatic = it
                            autoPhoto = if (it && hasFront) text else ""
                        }
                        CaptureNote(disclosure)
                        if (countdown > 0) CaptureNote("$countdown 秒后自动提交，取消勾选可停止。", color = capBlue)
                        if (hasPhotos && recognize && !phone) CaptureToggle("同时用 ISBN 查询 Open Library", lookup) { lookup = it }
                        if (hasPhotos && recognize) CaptureButton(if (redrawBook) "识别书目并重绘封面" else "仅识别书目信息", Modifier.fillMaxWidth(), true, enabled = !importing) {
                            save(buildMode)
                        }
                    }
                    CaptureButton("查找书目 →", Modifier.fillMaxWidth(), !recognize || !hasPhotos || slot == "isbn", enabled = !importing) { show("matches") }
                    if (hasPhotos) CaptureButton("存草稿并核对照片", Modifier.fillMaxWidth(), enabled = !importing) { save("check") }
                    CaptureNote("ⓘ 无 ISBN 也能手动录入", Modifier.fillMaxWidth(), center = true)
                    CaptureNote("照片随草稿保存。扫码在设备上完成。", Modifier.fillMaxWidth(), center = true)
                } else {
                    CaptureCard {
                        if (!inventory && plan.redraw) CaptureToggle("拍好后自动识别、重绘并生成 3D", automatic, online && !importing) {
                            automatic = it
                            autoPhoto = if (it && hasFront) text else ""
                        }
                        CaptureNote(disclosure)
                        if (phone && !dirty && !importing) TextButton({ ui.go("settings/services") }) { Text("本机 AI 设置") }
                        if (config != null && !online) CaptureNote("使用上次设置，联网后若设置发生变化将等待重新核对。")
                        if (countdown > 0) CaptureNote("$countdown 秒后自动提交，取消勾选可停止。", color = capBlue)
                    }
                    if (inventory) {
                        CaptureButton("保存补拍", Modifier.fillMaxWidth(), true, enabled = !importing) { save("save") }
                        if (build) CaptureButton(plan.label, Modifier.fillMaxWidth(), enabled = !importing) { save(buildMode) }
                        else CaptureNote(if (phone) "拍摄正面后可生成贴图。" else "连接小屋并补齐正背面照片后可生成贴图。")
                    } else {
                        val mode = when { build -> buildMode; recognize && hasPhotos -> "recognize"; else -> "check" }
                        val label = when (mode) { "both", "build" -> plan.label; "recognize" -> "仅识别衣物资料"; else -> "开始核对照片" }
                        CaptureButton(label, Modifier.fillMaxWidth(), true, enabled = hasPhotos && !importing) { save(mode) }
                        if (build && recognize) CaptureButton("仅识别衣物资料", Modifier.fillMaxWidth(), enabled = !importing) { save("recognize") }
                        if (mode != "check") CaptureButton("仅核对照片", Modifier.fillMaxWidth(), enabled = !importing) { save("check") }
                        CaptureButton("手动录入 ›", Modifier.fillMaxWidth(), enabled = !importing) { show("review") }
                    }
                    CaptureNote(if (inventory) "ⓘ 补拍会更新衣物照片。" else if (phone) "本机入库会保留实拍照片，贴图仅供这台手机使用。" else "ⓘ 草稿暂存照片。确认 3D 入库后使用透明图，清理未被共用的拍摄原图。")
                }
                if (!dirty && !inventory && !importing && ui.rows("drafts").any { it.captureText("kind") == initial.captureText("kind") }) {
                    CaptureButton("继续上次的草稿", Modifier.fillMaxWidth()) { ui.go("tasks/drafts") }
                }
            }
        }
    }
}

@Composable internal fun CaptureToggle(label: String, checked: Boolean, enabled: Boolean = true, set: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(enabled = enabled) { set(!checked) }.heightIn(min = HouseStyle.action), verticalAlignment = Alignment.CenterVertically) {
        Checkbox(checked, null, enabled = enabled, modifier = Modifier.size(28.dp), colors = CheckboxDefaults.colors(checkedColor = capBlue))
        Spacer(Modifier.width(HouseStyle.gap))
        CaptureLabel(label)
    }
}
