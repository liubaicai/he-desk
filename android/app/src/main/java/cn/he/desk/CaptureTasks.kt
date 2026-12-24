package cn.he.desk

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.PhotoCamera
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalTime
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private val processing = setOf("queued", "running", "cancel_requested")
private val captureStatuses = mapOf("queued" to "排队中", "running" to "处理中", "cancel_requested" to "正在停止", "cancelled" to "已取消", "failed" to "失败", "succeeded" to "已完成", "needs_review" to "待确认")
private val captureModes = mapOf("check" to "照片核对", "both" to "识别与建模", "build" to "贴图建模", "book" to "图书识别", "recognize" to "衣物识别", "confirm" to "确认入库")
private fun jobName(job: JSONObject) = when {
    job.optString("type") == "template-input" -> "3D 素材"
    job.optBoolean("bookAI") -> "图书识别"
    job.optBoolean("build") || job.optString("type") == "garment-ai" -> "衣物贴图建模"
    job.optBoolean("recognize") -> "衣物识别"
    else -> "照片核对"
}

private fun stamp(value: String) = runCatching {
    OffsetDateTime.parse(value).atZoneSameInstant(ZoneId.of("Asia/Shanghai")).format(DateTimeFormatter.ofPattern("yyyy/MM/dd HH:mm"))
}.getOrDefault(value.replace('T', ' ').take(16))

private fun matchesState(status: String, filter: String) = when (filter) {
    "全部" -> true
    "运行中" -> status in processing
    "待确认" -> status == "needs_review"
    "已结束" -> status in setOf("cancelled", "succeeded")
    else -> captureStatuses[status] == filter
}

@Composable
fun TasksScreen(ui: Desk, page: String = "") {
    if (page.startsWith("drafts")) {
        CaptureDrafts(ui, page.substringAfter('/', ""))
        return
    }
    var selected by rememberSaveable { mutableStateOf(page.substringAfter("job/", "")) }
    var filter by rememberSaveable { mutableStateOf("全部") }
    var type by rememberSaveable { mutableStateOf("") }
    var synced by remember { mutableStateOf("") }
    var reload by remember { mutableIntStateOf(0) }
    var remote by remember { mutableStateOf<List<JSONObject>?>(null) }
    var issue by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var limit by rememberSaveable { mutableIntStateOf(20) }
    val queued = if (ui.readOnly) emptyList() else ui.rows(captureQueue)
    val cache = ui.rows(captureCache)
    val jobs = remote ?: cache
    val localCount = queued.size
    BackHandler { if (selected.isEmpty() || page.startsWith("job/")) ui.back() else selected = "" }
    LaunchedEffect(reload, localCount, selected) {
        if (selected.isNotEmpty()) return@LaunchedEffect
        loading = true
        try {
            var first = true
            var previous = jobs
            do {
                val result = withContext(Dispatchers.IO) {
                    if (first) ui.store.sync()
                    JSONArray(ui.store.request("/api/jobs")).captureObjects()
                }
                val completed = result.any { job -> job.optBoolean("bookAI") && job.optString("status") == "succeeded" && previous.any { old -> old.optString("id") == job.optString("id") && old.optString("status") in processing } }
                if (completed) withContext(Dispatchers.IO) { ui.store.sync() }
                previous = result
                first = false
                remote = result
                synced = LocalTime.now().format(DateTimeFormatter.ofPattern("HH:mm"))
                issue = ""
                loading = false
                ui.refresh()
                if (result.none { it.optString("status") in processing }) break
                delay(4500)
            } while (true)
        } catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { issue = captureFailure(e) }
        finally { loading = false }
    }
    if (selected.isNotEmpty()) {
        key(selected) { CaptureJobDetail(ui, selected) { if (page.startsWith("job/")) ui.go("tasks/jobs") else selected = "" } }
        return
    }
    WebAction(if (loading) "同步中" else "刷新") { if (!loading) reload++ }
    CapturePage("任务中心") {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Picture("/assets/decorations/m47-brand-original.webp", Modifier.width(112.dp).height(38.dp))
            Spacer(Modifier.weight(1f))
            Picture("/assets/decorations/m47-task-shelf-original.webp", Modifier.fillMaxWidth(.86f).height(38.dp))
        }
        if (synced.isNotBlank()) CaptureNote("最近同步 $synced", Modifier.align(Alignment.End))
        if (issue.isNotEmpty()) CaptureNote("暂未刷新，显示本机内容。$issue", color = MaterialTheme.colorScheme.error)
        if (loading) LinearProgressIndicator(Modifier.fillMaxWidth())
        val scoped = jobs.filter { type.isBlank() || it.optString("type") == type }
        val local = queued.filter { type.isBlank() || type == (if (it.optBoolean("inventory")) "garment-ai" else "photo-check") }
        fun localStatus(task: JSONObject) = when { task.has("token") -> "needs_review"; task.has("error") -> "failed"; else -> "queued" }
        Row(Modifier.fillMaxWidth().background(Color(0xfffbefe4), RoundedCornerShape(15.dp)).border(1.dp, capEdge, RoundedCornerShape(15.dp)).padding(3.dp)) {
            for (label in listOf("全部", "运行中", "待确认", "失败", "已结束")) {
                val n = scoped.count { matchesState(it.optString("status"), label) } + local.count { matchesState(localStatus(it), label) }
                val active = filter == label
                Row(Modifier.weight(1f).clip(RoundedCornerShape(14.dp)).background(if (active) capBlue else Color.Transparent)
                    .clickable { filter = label; limit = 20 }.heightIn(min = 44.dp), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                    Text(label, color = if (active) Color.White else capBrown, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    Text(" $n", color = if (active) Color.White else capBrown, fontSize = 10.sp)
                }
            }
        }
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            for ((key, label) in mapOf("" to "全部类型", "photo-check" to "照片核对", "template-input" to "3D 素材", "garment-ai" to "衣物贴图")) {
                CaptureButton(label, primary = type == key, small = true) { type = key; limit = 20 }
            }
        }
        val waiting = local.filter { matchesState(localStatus(it), filter) }
        for (task in waiting) key(task.getString("intent")) { QueuedCapture(ui, task) { reload++ } }
        val filtered = scoped.filter { matchesState(it.optString("status"), filter) }
        for (job in filtered.take(limit)) {
            val target = job.optString("target")
            val item = ui.rows(job.getString("kind")).firstOrNull { it.optString("id") == target }
            val name = item?.captureText("name").orEmpty().ifBlank { "家庭素材" }
            val status = job.optString("status")
            val thumbnail = item?.captureText("photo").orEmpty().takeIf { status != "cancelled" && job.optBoolean("currentThumbnail", true) }.orEmpty()
            val intent = when (status) { "needs_review" -> "去确认"; "failed" -> "查看问题"; "succeeded" -> "查看结果"; in processing -> "查看进度"; else -> "查看详情" }
            CaptureCard(Modifier.clickable { selected = job.getString("id") }, padding = 8) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                    Box(Modifier.size(50.dp, 60.dp).background(Color(0xfffaefe2), RoundedCornerShape(9.dp)), contentAlignment = Alignment.Center) {
                        if (thumbnail.isNotBlank()) Picture(thumbnail, Modifier.fillMaxSize()) else Icon(Icons.Outlined.PhotoCamera, null, tint = capBrown)
                    }
                    Column(Modifier.weight(1f)) {
                        CaptureLabel("${jobName(job)}  ·  $name")
                        CaptureNote(job.captureText("step"))
                        if (status == "running") LinearProgressIndicator(Modifier.fillMaxWidth())
                        CaptureNote(stamp(job.captureText("updated")))
                    }
                    Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        CaptureNote(captureStatuses[status] ?: status, Modifier.background(if (status == "succeeded") Color(0xffe4efcf) else capTint, RoundedCornerShape(14.dp)).padding(5.dp), capInk)
                        CaptureNote("$intent ›", Modifier.background(capBlue, RoundedCornerShape(14.dp)).padding(horizontal = 7.dp, vertical = 4.dp), Color.White)
                    }
                }
            }
        }
        if (filtered.size > limit) TextButton({ limit += 20 }) { Text("查看更多") }
        if (!loading && waiting.isEmpty() && filtered.isEmpty()) CaptureCard {
            Picture("/assets/ui/ui-state-empty-tasks-480x360.png", Modifier.fillMaxWidth().height(75.dp))
            CaptureLabel("这里没有对应的任务", Modifier.align(Alignment.CenterHorizontally))
            if (type.isNotEmpty() || filter != "全部") CaptureButton("查看全部任务", Modifier.align(Alignment.CenterHorizontally)) { filter = "全部"; type = "" }
            else if (!ui.readOnly) CaptureNewActions(ui)
        }
        CaptureNote("离开页面后，任务仍会继续。", Modifier.fillMaxWidth(), center = true)
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally), modifier = Modifier.fillMaxWidth()) {
            Picture("/assets/decorations/m47-footer-whale-original.webp", Modifier.size(91.dp, 35.dp))
            CaptureNote("只显示当前小屋允许查看的任务。", color = capBlue)
        }
        if (!ui.readOnly) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
            TextButton({ ui.go("tasks/drafts") }) { Text("录入草稿箱") }
            TextButton({ ui.go("settings/garment-ai") }) { Text("AI 设置") }
        }
    }
}

@Composable
private fun QueuedCapture(ui: Desk, task: JSONObject, refresh: () -> Unit) {
    val id = task.getString("id")
    val problem = task.captureText("error")
    var cancel by remember { mutableStateOf(false) }
    if (cancel) AlertDialog(onDismissRequest = { cancel = false }, title = { Text("停止本机补交？") }, text = { Text("仍会保存草稿。已发出的请求可能已经执行，请联网后核对。") },
        confirmButton = { TextButton({ ui.remove(captureQueue, id); cancel = false }) { Text("停止补交") } }, dismissButton = { TextButton({ cancel = false }) { Text("返回") } })
    CaptureCard {
        Column {
            CaptureLabel("${captureModes[task.getString("mode")]} · ${task.captureText("name").ifBlank { "待提交" }}")
            CaptureNote(problem.ifEmpty { "等待照片上传和资料同步，联网后自动提交。" })
            if (ui.readOnly) return@Column
            if (task.has("token")) {
                Text("书架已有《${task.captureText("duplicateName")}》，请确认是否为另一册。")
                Button({
                    val next = JSONObject(task.toString()).put("duplicate", task.getString("token"))
                    next.remove("token"); next.remove("error")
                    ui.save(captureQueue, next); ui.store.schedule(); refresh()
                }) { Text("确认登记为另一册") }
            }
            Row {
                if (!task.has("token")) TextButton({
                    if (problem.isNotEmpty()) ui.save(captureQueue, JSONObject(task.toString()).apply { remove("error") })
                    ui.store.schedule(); refresh()
                }) { Text("重新提交") }
                TextButton({ cancel = true }) { Text("停止补交") }
            }
        }
    }
}

@Composable
private fun CaptureJobDetail(ui: Desk, id: String, close: () -> Unit) {
    val scope = rememberCoroutineScope()
    var job by remember { mutableStateOf(ui.rows(captureCache).firstOrNull { it.optString("id") == id }) }
    var version by remember { mutableStateOf<JSONObject?>(null) }
    var models by remember { mutableStateOf<JSONObject?>(null) }
    var error by remember { mutableStateOf("") }
    var tick by remember { mutableIntStateOf(0) }
    var busy by remember { mutableStateOf(false) }
    LaunchedEffect(tick) {
        error = ""
        runCatching {
            do {
                val detail = withContext(Dispatchers.IO) { JSONObject(ui.store.request("/api/jobs/$id")) }
                job = detail
                if (detail.optString("status") !in processing) {
                    withContext(Dispatchers.IO) {
                        ui.store.save(captureCache, detail)
                        if (detail.optBoolean("bookAI") && detail.optString("status") == "succeeded") ui.store.sync()
                    }
                    ui.refresh()
                    if (detail.optString("type") == "garment-ai" && detail.optBoolean("targetAvailable")) {
                        val data = withContext(Dispatchers.IO) { JSONObject(ui.store.request("/api/models/${detail.getString("target")}")) }
                        models = data
                        version = data.optJSONArray("versions").captureObjects().firstOrNull { it.optString("id") == id }
                    }
                    break
                }
                delay(4000)
            } while (true)
        }.onFailure { error = captureFailure(it) }
    }
    fun act(action: String) {
        val target = job?.getString("target") ?: return
        busy = true
        scope.launch {
            runCatching {
                withContext(Dispatchers.IO) {
                    if (action == "activate" || action == "keep") {
                        val payload = JSONObject().put("version", id).put("reviewed", true).put("expected", models?.opt("active") ?: JSONObject.NULL)
                        ui.store.request("/api/models/$target/$action", "POST", payload)
                        ui.store.sync()
                    } else ui.store.request("/api/jobs/$id/$action", "POST", JSONObject())
                }
                tick++
            }.onFailure { error = captureFailure(it) }
            busy = false
        }
    }
    WebAction("全部任务", close)
    var zoom by remember { mutableStateOf("") }
    if (zoom.isNotBlank()) CaptureZoom(zoom) { zoom = "" }
    CapturePage("处理任务") {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            CaptureNote(job?.let { "更新于 ${stamp(it.captureText("updated"))}" } ?: "正在读取任务…", Modifier.weight(1f))
            CaptureButton("刷新状态", small = true, enabled = !busy) { tick++ }
        }
        if (error.isNotBlank()) {
            Text(error, color = MaterialTheme.colorScheme.error)
        }
        val detail = job ?: return@CapturePage
        val status = detail.captureText("status")
        val target = detail.captureText("target")
        val type = detail.captureText("type")
        if (status.isBlank() || target.isBlank() || type.isBlank()) {
            CaptureNote("本机缓存的任务信息不完整，请连接家庭服务后刷新状态。")
            return@CapturePage
        }
        val model = detail.optJSONObject("model") ?: version
        val current = detail.optBoolean("inputsCurrent") && detail.optBoolean("targetAvailable")
        val ready = current && status in listOf("needs_review", "succeeded")
        val draftKind = detail.captureText("draftKind")
        val state = captureStatuses[status] ?: status
        CaptureCard {
            Row(Modifier.fillMaxWidth().background(capTint, RoundedCornerShape(12.dp)).padding(11.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Outlined.PhotoCamera, null, tint = capBlue)
                CaptureLabel(jobName(detail), Modifier.weight(1f).padding(start = 7.dp))
                CaptureNote(state, color = capBlue)
            }
            CaptureLabel("原素材")
            val pins = detail.optJSONArray("pins").captureObjects()
            if (status == "cancelled" || pins.isEmpty()) CaptureNote(if (status == "cancelled") "任务已停止，此处不再展示原素材。" else "此任务暂无可展示的照片。")
            else Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                pins.forEach { pin -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    val path = pin.captureText("preview")
                    Picture(path, Modifier.size(103.dp).clickable { zoom = path })
                    CaptureNote(pin.captureText("label"))
                } }
            }
            if (detail.captureText("base").isNotBlank()) CaptureNote("固定宝宝底模  ${detail.captureText("base")}")
        }
        val events = detail.optJSONArray("events").captureObjects()
        val recent = events.drop(events.indexOfLast { it.lib("status") == "queued" }.coerceAtLeast(0))
        val found = status in setOf("succeeded", "needs_review") || recent.any { it.lib("status") in setOf("succeeded", "needs_review") }
        val waiting = if (status in setOf("cancelled", "cancel_requested", "failed")) "未完成" else "未开始"
        val steps = listOf(
            "加入本地队列" to if (status == "queued") "排队中" else "已完成",
            "核对原图" to when { found -> "已完成"; status == "running" -> "处理中"; recent.any { it.lib("status") == "running" } -> state; else -> waiting },
            (if (detail.optBoolean("recognize")) "识别衣物字段" else "检查素材结果") to when { found -> "已完成"; status == "running" -> "等待核对"; else -> waiting },
            "人工确认" to when (status) { "succeeded" -> "已完成"; "needs_review" -> "待确认"; else -> waiting }
        )
        CaptureCard {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Outlined.Schedule, null, tint = capBlue)
                CaptureLabel("  任务处理阶段")
            }
            for ((name, text) in steps) Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(if (text == "已完成") "✓" else "○", color = capBlue, modifier = Modifier.width(23.dp))
                Text(name, Modifier.weight(1f), color = capInk)
                CaptureNote(text)
            }
            if (events.isNotEmpty()) CaptureFold("查看处理记录", "${events.size} 条") {
                for (event in events) CaptureNote(stamp(event.lib("at")) + "  " + event.lib("step"))
            }
        }
        CaptureCard {
            CaptureLabel("处理结果")
            Text(detail.captureText("step"), color = capInk)
            if (status in processing || busy) LinearProgressIndicator(Modifier.fillMaxWidth())
            CaptureNote(when {
                !detail.optBoolean("targetAvailable") -> "原记录已不可用，不能继续填写或发布此任务。"
                status in processing -> "任务正在处理，完成后可回来查看。"
                status == "failed" -> "本次没有得到可确认的结果，可以核对资料后重试。"
                detail.optBoolean("bookAI") -> "请核对书目信息和封面。"
                !current -> "本次结果仅供查阅，不再对应当前记录。"
                detail.optBoolean("build") -> "请核对 3D 和衣物信息，确认后一起入库。"
                detail.optBoolean("recognize") -> "识别建议供参考，请逐项核对后保存。"
                else -> "请核对照片和资料。"
            })
        }
        if (ready && model != null && model.optBoolean("texture")) CaptureCard { CapturePreview(ui, target, model) }
        if (ready && !ui.readOnly) detail.optJSONObject("suggestions")?.let { CaptureSuggestions(it) }
        if (detail.optBoolean("targetAvailable") && draftKind in listOf("books", "garments") && !ui.readOnly) {
            val label = when {
                draftKind == "books" -> "继续确认书目"
                ready && detail.optBoolean("build") -> "查看 3D 并确认入库"
                ready && detail.optBoolean("recognize") -> "核对识别字段"
                else -> "继续手动填写"
            }
            CaptureButton(label, Modifier.fillMaxWidth(), true) {
                openCaptureReview(ui, draftKind, target, draftKind == "books" && !detail.optBoolean("bookAI"), id)
            }
            CaptureButton("补拍或重新识别", Modifier.fillMaxWidth()) { openCapture(ui, draftKind, target) }
        }
        if (detail.optBoolean("canManage") && !busy && !ui.readOnly) {
            if (status == "failed") CaptureButton("重试任务", Modifier.fillMaxWidth(), true) { act("retry") }
            if (status in listOf("queued", "running") || status == "needs_review" && detail.optBoolean("build")) CaptureButton("取消任务", Modifier.fillMaxWidth()) { act("cancel") }
            if (current && status == "needs_review" && !detail.optBoolean("build") && type != "garment-ai") CaptureButton("确认素材核对完成", Modifier.fillMaxWidth()) { act("confirm") }
            if (type == "garment-ai" && status == "needs_review" && version != null && current) {
                CaptureButton("验收并启用贴图", Modifier.fillMaxWidth(), true) { act("activate") }
                CaptureButton("保留原版本", Modifier.fillMaxWidth()) { act("keep") }
            }
        }
        if (ui.rows("garments").any { it.libId == target }) {
            if (!ui.readOnly) CaptureButton(if (type == "template-input") "查看并配置模板" else "查看 3D 贴图版本", Modifier.fillMaxWidth()) {
                ui.go(when (type) {
                    "garment-ai" -> "model/$target/version/$id"
                    "template-input" -> "model/$target/configure"
                    else -> "model/$target"
                })
            }
            CaptureButton("查看试穿", Modifier.fillMaxWidth()) { ui.go("tryon/$target") }
        }
        if (ui.rows("books").any { it.libId == target }) CaptureButton("查看图书", Modifier.fillMaxWidth()) { ui.go("books/detail/$target") }
    }
}
