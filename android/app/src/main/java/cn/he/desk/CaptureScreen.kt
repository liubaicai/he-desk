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
            Text(if (ui.readOnly) "当前账号只能查看，请联系家庭管理员。" else "这份资料已变化，请返回核对。")
            OutlinedButton({ ui.back() }) { Text("返回") }
        }
        return
    }
    key(path) {
        val initial = rememberSaveable { row?.toString() ?: JSONObject().put("id", id).put("kind", kind).apply {
            if (!book) put("childId", ui.childId.ifBlank { "home" })
            if (book && mode == "isbn") captureIsbn(route.getOrNull(2).orEmpty()).takeIf { it.isNotEmpty() }?.let { put("isbn", it) }
        }.toString() }
        val pending = ui.rows(captureQueue).firstOrNull { it.optString("id") == id }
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
    var config by remember { mutableStateOf(ui.store.rows(captureOptions).firstOrNull()) }
    var online by remember { mutableStateOf(false) }
    var review by remember { mutableStateOf<JSONObject?>(null) }
    val preview = review?.optJSONObject("model")
    var usePreview by rememberSaveable { mutableStateOf(false) }
    val attached = usePreview && preview != null && clothesPhotos.keys.all { initial.captureText(it) == row.captureText(it) }
    val samePhotos = clothesPhotos.keys.all { initial.captureText(it) == row.captureText(it) }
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
        if (!book && key in clothesPhotos) {
            usePreview = false
            autoPhoto = if (automatic && value.isNotBlank() && value != initial.captureText(key)) next.toString() else ""
        }
        if (key == "category" && value != review?.optJSONObject("model")?.captureText("category")) usePreview = false
        text = next.toString()
        dirty = true
    }
    LaunchedEffect(id) {
        runCatching {
            withContext(Dispatchers.IO) {
                JSONObject(ui.store.request("/api/garment-ai/status")).put("id", "status").also { ui.store.save(captureOptions, it) }
            }
        }.onSuccess { config = it; online = true }
        if (!fresh && !inventory && !book && !ui.store.isPending(source, id)) runCatching {
            withContext(Dispatchers.IO) {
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
                if (category.isNotEmpty() && row.captureText("category").isEmpty() && !dirty) text = JSONObject(text).put("category", category).toString()
            }
        }
    }
    // Plain manual entries have no server-side publication, wish or purchase to commit.
    val manual = !inventory && !attached && !row.has("wishlistId") && !row.has("bookOriginal") && !row.has("editionSelection") &&
        row.optJSONObject("editorPurchase")?.optString("source", "none").let { it == null || it == "none" } &&
        (!book || ui.rows("books").none { existing ->
            !existing.libArchived && (existing.libName.trim() == row.libName.trim() ||
                captureIsbn(row.lib("isbn")).let { it.isNotEmpty() && it == captureIsbn(existing.lib("isbn")) })
        })
    fun save(mode: String) {
        if (importing) return
        autoPhoto = ""
        runCatching {
            val latest = ui.store.rows(source).firstOrNull { it.optString("id") == id }
            require(if (fresh) latest == null else latest != null && latest.optInt("_rev") == initial.optInt("_rev") && latest.captureText("androidCaptureId") == initial.captureText("androidCaptureId")) { "内容已同步更新，请重新打开核对" }
            require(ui.store.rows(captureQueue).none { it.optString("id") == id }) { "请先在任务中心处理待提交内容" }
            val data = JSONObject(text)
            val admission = mode == "confirm"
            if (!inventory) normalizeEntry(data, book, admission)
            if (admission && manual) {
                val collection = if (book) "books" else "garments"
                require(ui.store.rows(collection).none { it.libId == id }) { "已入库，请直接查看" }
                val entry = manualEntry(data, book, ui.childId)
                ui.store.save(collection, entry)
                if (!fresh) ui.store.remove("drafts", id)
                ui.refresh()
                ui.go(collection)
                return
            }
            val keep = admission && (!dirty || attached) && !fresh && !ui.store.isPending(source, id) && (if (book) bookPhotos else clothesPhotos).keys.all { initial.captureText(it) == data.captureText(it) }
            require(!admission || !attached || keep) { "请等待照片同步完成后再确认贴图" }
            if (!keep) {
                data.put("androidCaptureId", newCaptureId()).put("updated", LocalDate.now().toString())
                ui.store.save(source, data)
            }
            if (mode != "save") {
                val expected = initial.optInt("_rev", 0) + if (keep) 0 else ui.store.pendingCount(source, id).coerceAtLeast(1)
                val task = JSONObject().put("id", id).put("mode", mode).put("intent", newCaptureId()).put("inventory", inventory)
                    .put("stamp", data.captureText("androidCaptureId")).put("expectedRev", expected).put("revision", config?.optString("revision"))
                    .put("regenerate", !fresh).put("lookup", lookup).put("name", data.captureText("name"))
                if (admission) {
                    task.put("fields", data).put("original", original).put("child", ui.childId.ifBlank { "home" })
                    if (attached && keep) task.put("previewJob", preview!!.getString("id"))
                }
                ui.store.save(captureQueue, task)
            }
            ui.store.schedule()
            ui.refresh()
            if (mode == "save") { ui.message(if (inventory) "照片已保存" else "已保存草稿"); ui.back() }
            else { ui.message("已加入任务中心，联网后提交"); ui.back(); ui.go("tasks/jobs") }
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
            attached -> "\n验收并启用当前贴图。入库后服务器会用透明贴图替换照片，清理未被引用的原图和标签。"
            book -> "\n确认后会移除草稿，并更新关联的想读记录。"
            else -> "\n仅保存照片和资料，不发布模型。"
        } + if (manual) "\n立即保存到本机，连接家庭服务后同步。" else "\n关联操作将在联网后提交。") },
        confirmButton = { Button({ confirm = false; save("confirm") }) { Text("确认入库") } },
        dismissButton = { TextButton({ confirm = false }) { Text("返回核对") } })
    if (pending != null) {
        CapturePage(title) {
            CaptureCard { CaptureLabel(pending.captureText("error").ifEmpty { "这份资料已有待提交任务" }) }
            CaptureButton("查看任务", Modifier.fillMaxWidth(), true) { ui.go("tasks/jobs") }
        }
        return
    }
    val hasPhotos = (if (book) bookPhotos else clothesPhotos).keys.any { row.captureText(it).isNotEmpty() }
    val hasFront = row.captureText("photo").isNotEmpty()
    val recognize = config?.optBoolean(if (book) "vision" else "intake") == true
    val build = !book && config != null && hasFront && (!inventory || row.captureText("back").isNotEmpty())
    val buildMode = if (!inventory && recognize) "both" else "build"
    val disclosure = when {
        config == null -> "连接小屋后可读取 AI 设置。可离线保存草稿或提交照片核对。"
        book && recognize -> "识图会发送所选照片预览。启用生图时还会发送封面和书目信息。请避开隐私，可能收费。"
        book -> "小屋尚未开启图书识图。"
        config?.optBoolean("image") == true || recognize -> "识图会外发所选正背面和标签预览（含背景）。建模会外发衣物抠图，可能收费。请避开人脸和个人信息。"
        else -> "小屋本地生成贴图，可只拍正面，补拍背面更准确。"
    }
    val lifecycle by LocalLifecycleOwner.current.lifecycle.currentStateAsState()
    val autoReady = lifecycle == Lifecycle.State.RESUMED && automatic && build && online && autoPhoto == text && screen == "photos" && !inventory && !importing && !leave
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
                if (preview != null && samePhotos) CaptureCard {
                    CapturePreview(ui, id, preview)
                    CaptureToggle("入库时启用此贴图", attached) {
                        usePreview = it
                        if (it) change("category", preview.getString("category"))
                    }
                } else CaptureHero(row, book) { slot = it; show("photos") }
                if (preview != null && !samePhotos) CaptureNote("照片已更换，请重新建模。")
                if (samePhotos) review?.optJSONObject("suggestions")?.let { CaptureSuggestions(it, ::change) }
                if (book && row.captureText("bookOriginal").isNotBlank()) CaptureCard {
                    Picture(row.getString("bookOriginal"), Modifier.height(115.dp).fillMaxWidth())
                    CaptureToggle("改用实拍封面", original) { original = it }
                    CaptureNote("请核对生成封面的书名、作者和插画。")
                }
                CaptureFields(row, book, ::change, { slot = it; show("photos") }, { show("matches") })
                if (!book && build) CaptureCard {
                    CaptureNote(disclosure)
                    CaptureButton(if (recognize) "识别并生成 3D" else "生成 3D 贴图", Modifier.fillMaxWidth(), tint = true) { save(buildMode) }
                }
                CaptureButton(if (book) "确认加入书架" else "✓  确认保存", Modifier.fillMaxWidth(), true,
                    enabled = row.captureText("name").isNotBlank()) { confirm = true }
                CaptureNote(if (book) "确认后才会加入书架。" else "确认后才会加入衣柜。", Modifier.fillMaxWidth(), center = true)
            }
            else -> CapturePage(title) {
                CapturePhotos(ui, book, row, slot, { autoPhoto = ""; slot = it }, { show("review") }, { importing = it }, ::change)
                if (book) {
                    if (slot == "isbn") CaptureCard { CaptureISBN(row, ::change); CaptureNote("扫码在本机完成，条码照片不会保存。") }
                    if (hasPhotos && recognize && slot != "isbn") CaptureCard {
                        CaptureToggle("AI 识别图书", automatic) { automatic = it }
                        CaptureNote(disclosure)
                        if (automatic) CaptureToggle("同时用 ISBN 查询 Open Library", lookup) { lookup = it }
                    }
                    val ai = automatic && hasPhotos && recognize && slot != "isbn"
                    CaptureButton(if (ai) "识别图书与封面 →" else "查找书目 →", Modifier.fillMaxWidth(), true, enabled = !importing) {
                        if (ai) save("book") else show("matches")
                    }
                    if (hasPhotos) CaptureButton("存草稿并核对照片", Modifier.fillMaxWidth(), enabled = !importing) { save("check") }
                    CaptureNote("ⓘ 无 ISBN 也能手动录入", Modifier.fillMaxWidth(), center = true)
                    CaptureNote("照片随草稿保存。扫码在设备上完成。", Modifier.fillMaxWidth(), center = true)
                } else {
                    CaptureCard(padding = 10) {
                        if (!inventory) CaptureToggle("拍好后自动生成 3D", automatic, online && !importing) {
                            automatic = it
                            autoPhoto = if (it && hasFront) text else ""
                        }
                        CaptureNote(disclosure)
                        if (config != null && !online) CaptureNote("使用上次设置，联网后若设置发生变化将等待重新核对。")
                        if (countdown > 0) CaptureNote("$countdown 秒后自动提交，取消勾选可停止。", color = capBlue)
                    }
                    if (inventory) {
                        CaptureButton("保存补拍", Modifier.fillMaxWidth(), true, enabled = !importing) { save("save") }
                        if (build) CaptureButton("生成 3D 贴图", Modifier.fillMaxWidth(), enabled = !importing) { save("build") }
                        else CaptureNote("连接小屋并补齐正背面照片后可生成贴图。")
                    } else {
                        val mode = when { build -> buildMode; recognize && hasPhotos -> "recognize"; else -> "check" }
                        val label = when (mode) { "both" -> "立即识别并生成 3D"; "build" -> "立即生成 3D"; "recognize" -> "识别衣物资料"; else -> "开始核对照片" }
                        CaptureButton(label, Modifier.fillMaxWidth(), true, enabled = hasPhotos && !importing) { save(mode) }
                        if (build && recognize) CaptureButton("仅识别衣物资料", Modifier.fillMaxWidth(), enabled = !importing) { save("recognize") }
                        if (mode != "check") CaptureButton("仅核对照片", Modifier.fillMaxWidth(), enabled = !importing) { save("check") }
                        TextButton({ show("review") }, Modifier.fillMaxWidth(), enabled = !importing) { Text("手动录入 ›") }
                    }
                    CaptureNote(if (inventory) "ⓘ 补拍会更新衣物照片。" else "ⓘ 草稿暂存照片。确认 3D 入库后使用透明图，清理未被共用的拍摄原图。")
                }
                if (!dirty && !inventory && !importing && ui.rows("drafts").any { it.captureText("kind") == initial.captureText("kind") }) {
                    TextButton({ ui.go("tasks/drafts") }, Modifier.fillMaxWidth()) { Text("继续上次的草稿") }
                }
            }
        }
    }
}

@Composable internal fun CaptureToggle(label: String, checked: Boolean, enabled: Boolean = true, set: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(enabled = enabled) { set(!checked) }, verticalAlignment = Alignment.CenterVertically) {
        Checkbox(checked, null, enabled = enabled, modifier = Modifier.size(28.dp), colors = CheckboxDefaults.colors(checkedColor = capBlue))
        Spacer(Modifier.width(6.dp))
        CaptureLabel(label, color = capBrown)
    }
}
