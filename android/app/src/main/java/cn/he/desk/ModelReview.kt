package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

private val modelInk = Color(0xff253f51)
private val modelSea = Color(0xff2c5c74)
private val modelMilk = Color(0xfffffcf5)
private val modelBorder = Color(0xffecd6bf)
private val modelTint = Color(0xffe9f3f7)
private val modelMuted = Color(0xff735941)
private val modelId = Regex("[A-Za-z0-9_-]{1,100}")
private val fabricColor = Regex("#[A-Fa-f0-9]{6}")
private val modelShape = RoundedCornerShape(14.dp)
private val checks = listOf("确认正面、侧面和背面的轮廓", "对照两张原图，检查颜色与覆盖范围", "观察是否有明显穿模或错位")
private val modelSides = listOf("photo", "back")

@Composable
private fun ReviewButton(label: String, modifier: Modifier = Modifier, selected: Boolean = false, enabled: Boolean = true,
                         compact: Boolean = false, click: () -> Unit) {
    val shape = RoundedCornerShape(24.dp)
    val tones = when {
        !enabled -> listOf(Color(0xffe7e6e1), Color(0xffe1e1dd))
        selected -> listOf(Color(0xff5394a7), Color(0xff2e738b))
        else -> listOf(Color(0xfffffcf4), Color(0xfffff8ef))
    }
    Box(modifier.heightIn(min = if (compact) 29.dp else 44.dp).clip(shape).background(Brush.verticalGradient(tones))
        .border(1.dp, if (selected && enabled) Color(0xff418397) else modelBorder, shape)
        .clickable(enabled = enabled, onClick = click).padding(horizontal = 11.dp, vertical = 4.dp), contentAlignment = Alignment.Center) {
        Text(label, fontWeight = FontWeight.Bold, fontSize = 12.sp, lineHeight = 17.sp,
            color = when { !enabled -> Color(0xff717578); selected -> Color.White; else -> modelInk })
    }
}

@Composable
private fun ReviewCard(title: String, body: @Composable ColumnScope.() -> Unit) {
    Surface(shape = modelShape, color = modelMilk, border = BorderStroke(1.dp, modelBorder), shadowElevation = 2.dp) {
        Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (title.isNotEmpty()) Text(title, fontWeight = FontWeight.Bold, fontSize = 18.sp, color = modelInk)
            body()
        }
    }
}

@Composable
private fun ReviewNote(text: String) {
    Text(text, Modifier.fillMaxWidth().background(Color(0xfffff1df), modelShape).border(1.dp, modelBorder, modelShape).padding(10.dp),
        fontSize = 13.sp, lineHeight = 19.sp, color = modelInk)
}

@Composable
private fun Swatch(value: String, modifier: Modifier = Modifier) {
    val tint = if (fabricColor.matches(value)) Color(android.graphics.Color.parseColor(value)) else Color.Transparent
    Box(modifier.size(22.dp).clip(CircleShape).background(tint).border(1.dp, Color(0xffaeac9a), CircleShape))
}

@Composable
private fun ReviewPicture(path: String, modifier: Modifier, caption: String) {
    var zoom by remember(path) { mutableStateOf(false) }
    if (path.isEmpty()) Box(modifier, contentAlignment = Alignment.Center) { Text("待补$caption", color = modelMuted, fontSize = 13.sp) }
    else {
        Picture(path, modifier.clickable(onClickLabel = "放大$caption") { zoom = true })
        if (zoom) CaptureZoom(path) { zoom = false }
    }
}

@Composable
private fun ReviewPair(paths: List<String>) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        paths.forEachIndexed { i, path ->
            ReviewPicture(path, Modifier.weight(1f).height(163.dp).clip(RoundedCornerShape(11.dp)).background(Color(0xfff9ead8)),
                if (i == 0) "正面" else "背面")
        }
    }
}

private fun JSONObject.modelStatus(current: String) = when {
    libId == current -> "当前使用"
    lib("status") == "approved" -> "历史版本"
    lib("status") == "held" -> "已保留旧版"
    else -> "待验收"
}

private fun enhancementLabel(enabled: (String) -> Boolean) = mapOf("vision" to "识图", "image" to "图像生成")
    .filterKeys(enabled).values.joinToString("、")

@Composable
private fun ReviewConfigure(ui: Desk, garment: JSONObject, data: JSONObject?, options: Map<String, String>, chosen: JSONObject?,
                            base: String, editable: Boolean, busy: Boolean, submit: (String, JSONObject) -> Unit) {
    val photos = modelSides.map { garment.lib(it) }
    val sources = photos.all { it.startsWith("/api/media/") }
    val checked = data?.optBoolean("checked") == true
    ReviewCard("原始正背照片") {
        ReviewPair(photos)
        val notice = when {
            data == null -> "本机照片预览，连接小屋后可核对原图。"
            checked -> "已核对当前两张原图"
            else -> "需核对两张私有原图。旧缩略图不可作为原图。"
        }
        Text("$notice · $base", color = modelMuted, fontSize = 12.sp, lineHeight = 18.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            if (!ui.readOnly) ReviewButton("补拍照片", enabled = !busy) {
                openCapture(ui, "garments", garment.libId, inventory = true, slot = if (photos.first().isBlank()) "photo" else "back")
            }
            if (editable && sources && !checked) ReviewButton("核对正背原图", selected = true, enabled = !busy) { submit("template-input", JSONObject()) }
            if (data == null && ui.usable().any { it.libId == garment.libId }) ReviewButton("到试穿查看本机预览", enabled = !busy) {
                ui.go("tryon/${garment.libId}")
            }
        }
    }
    if (!editable || options.isEmpty()) {
        if (data != null) ReviewNote(if (options.isEmpty()) "衣物类别没有已验证的 3D 模板，仍可二维试穿。" else "仅编辑成员可以配置模板。")
        return
    }
    if (sources) ReviewCard("从照片生成 3D 贴图") {
        Text("自动抠图、选择版型并提取主色。请将单件衣物平铺拍摄，正背面朝向一致，避免拍入人物。", fontSize = 14.sp)
        val external = enhancementLabel { data?.optJSONObject("enhancement")?.optBoolean(it) == true }
        Text(if (external.isBlank()) "仅在小屋本地处理，不发送图片到外部。" else "已启用外部$external，将发送去背景的正背面图片，服务商可能收费。",
            color = modelMuted, fontSize = 12.sp, lineHeight = 18.sp)
        ReviewButton("生成正背贴图", Modifier.fillMaxWidth(), selected = true, enabled = !busy) { submit("garment-ai", JSONObject()) }
    }
    ReviewCard("选择版型和布料颜色") {
        var template by rememberSaveable(chosen?.libId) { mutableStateOf(chosen?.lib("template")?.takeIf { it in options } ?: options.keys.first()) }
        var color by rememberSaveable(chosen?.libId) { mutableStateOf(chosen?.lib("color")?.takeIf { fabricColor.matches(it) } ?: "#6990ad") }
        var menu by remember { mutableStateOf(false) }
        Text("标准版型", fontWeight = FontWeight.Bold, fontSize = 13.sp)
        Box {
            Text("${options[template].orEmpty()}  ▾", Modifier.fillMaxWidth().border(1.dp, modelBorder, modelShape)
                .clickable { menu = true }.padding(11.dp))
            DropdownMenu(menu, { menu = false }) {
                options.forEach { (id, label) -> DropdownMenuItem({ Text(label) }, { template = id; menu = false }) }
            }
        }
        OutlinedTextField(color, { color = it.take(7) }, Modifier.fillMaxWidth(), label = { Text("布料颜色") },
            leadingIcon = { Swatch(color) }, isError = !fabricColor.matches(color), singleLine = true)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
            listOf("#6990ad", "#eab6bb", "#eee5d1", "#a3a3a0", "#b8c396", "#473f3e").forEach { value ->
                Swatch(value, Modifier.clickable(onClickLabel = value) { color = value }.padding(4.dp))
            }
        }
        Text("手动配置会创建纯色模板版本，不使用照片贴图。", color = modelMuted, fontSize = 13.sp)
        ReviewButton("保存待验收版本", Modifier.fillMaxWidth(), selected = true,
            enabled = checked && !busy && template in options && fabricColor.matches(color)) {
            submit("prepare", JSONObject().put("template", template).put("color", color))
        }
    }
}

@Composable
private fun ReviewStage(model: JSONObject, label: String, ready: Boolean, setReady: (Boolean) -> Unit) {
    var solo by rememberSaveable { mutableStateOf(false) }
    var angle by rememberSaveable { mutableIntStateOf(0) }
    var poseRequest by remember { mutableIntStateOf(0) }
    var reported by remember { mutableStateOf("") }
    Column(Modifier.fillMaxWidth().clip(modelShape).background(modelMilk).border(1.dp, modelBorder, modelShape)) {
        Row(Modifier.fillMaxWidth().background(Color(0xfffff7e7)).padding(4.dp), horizontalArrangement = Arrangement.spacedBy(5.dp, Alignment.CenterHorizontally),
            verticalAlignment = Alignment.CenterVertically) {
            ReviewButton(if (solo) "穿在宝宝身上" else "仅看衣物", compact = true) { solo = !solo }
            Text(if (solo) "衣物单独" else "穿到宝宝身上", Modifier.background(Color(0xff2f6c89), CircleShape).padding(horizontal = 10.dp, vertical = 4.dp),
                color = Color.White, fontSize = 11.sp, lineHeight = 16.sp)
        }
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            Box(Modifier.fillMaxWidth().height(((maxWidth + 26.dp) * .87f).coerceIn(255.dp, 360.dp))) {
                ImageRoom()
                BabyStage(listOf(model), Modifier.fillMaxSize(), angle = angle, isolated = solo, onReady = setReady, poseRequest = poseRequest)
                Text(label, Modifier.padding(8.dp).background(modelTint, CircleShape).padding(horizontal = 8.dp, vertical = 4.dp),
                    fontSize = 10.sp, lineHeight = 14.sp, color = modelSea)
                Row(Modifier.align(Alignment.BottomStart).padding(8.dp).background(Color(0xfafff9e9), CircleShape).padding(5.dp)) {
                    listOf("正面", "侧面", "背面").forEachIndexed { i, name ->
                        val active = angle == i * 90
                        Text(name, Modifier.clip(CircleShape).background(if (active) Color(0xffdfeff3) else Color.Transparent)
                            .clickable { angle = i * 90; poseRequest++; reported = name }.padding(horizontal = 18.dp, vertical = 8.dp),
                            color = if (active) modelSea else modelMuted, fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(horizontal = 7.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("旋转检查模板外观，不判断实际合身。", Modifier.weight(1f), color = modelMuted, fontSize = 11.sp, lineHeight = 16.sp)
            Text(if (ready) "已打开 3D" else "3D 未就绪", Modifier.border(1.dp, modelBorder, CircleShape).padding(horizontal = 10.dp, vertical = 5.dp),
                fontWeight = FontWeight.Bold, color = modelInk, fontSize = 12.sp, lineHeight = 17.sp)
        }
        if (reported.isNotEmpty()) Text("已切换视角：$reported", Modifier.padding(5.dp), fontSize = 13.sp, color = modelSea)
    }
}

@Composable
private fun BoxScope.ImageRoom() {
    androidx.compose.foundation.Image(coil.compose.rememberAsyncImagePainter(resourceSource(androidx.compose.ui.platform.LocalContext.current,
        "/assets/backgrounds/bg-nursery-room-mobile.webp")), null, Modifier.matchParentSize(), contentScale = androidx.compose.ui.layout.ContentScale.Crop)
}

@Composable
private fun ReviewReferences(garment: JSONObject, base: String) {
    val tint = Modifier.fillMaxWidth().background(Color(0xfff2f8fb), modelShape).border(1.dp, Color(0xffe0edf3), modelShape)
    Row(tint.padding(8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        Column(Modifier.weight(1f)) {
            Text("适配宝宝模型", color = modelSea, fontSize = 14.sp, fontWeight = FontWeight.Bold)
            Text("$base · 模板只作示意", color = modelSea, fontSize = 10.sp, lineHeight = 15.sp)
        }
        modelSides.forEachIndexed { i, key ->
            val path = garment.lib(key)
            if (path.isNotBlank()) Column(Modifier.width(63.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                val label = if (i == 0) "正面原图" else "背面原图"
                ReviewPicture(path, Modifier.fillMaxWidth().height(43.dp), label)
                Text(label, color = modelSea, fontSize = 10.sp, lineHeight = 15.sp)
            }
        }
    }
    var open by rememberSaveable { mutableStateOf(true) }
    Column(tint.clickable { open = !open }.padding(8.dp)) {
        Text((if (open) "▾ " else "▸ ") + "验收检查项", color = modelSea, fontWeight = FontWeight.Bold, fontSize = 14.sp)
        if (open) checks.forEach { Text(" •   $it", color = modelSea, fontSize = 11.sp, lineHeight = 16.sp) }
    }
}

@Composable
private fun ReviewVersion(ui: Desk, garment: JSONObject, chosen: JSONObject, active: JSONObject?, base: String, template: String,
                          editable: Boolean, busy: Boolean, connected: Boolean, submit: (String, JSONObject) -> Unit) {
    val current = active?.libId.orEmpty()
    val tag = chosen.lib("tag")
    val color = chosen.lib("color")
    val available = chosen.optBoolean("available") && template.isNotBlank() && fabricColor.matches(color)
    val textured = available && chosen.optBoolean("texture") && modelId.matches(chosen.libId) && modelId.matches(garment.libId)
    val model = remember(chosen) { chosen.libCopy().put("garment", garment.libId) }
    val textures = listOf("front", "back").map { "/api/models/${garment.libId}/texture/${chosen.libId}/$it" }
    var retry by remember { mutableIntStateOf(0) }
    var error by remember { mutableStateOf("") }
    var loaded by remember { mutableStateOf(false) }
    var ready by remember { mutableStateOf(false) }
    var reviewed by remember { mutableStateOf(false) }
    if (textured) LaunchedEffect(retry, connected) {
        error = ""
        try {
            withContext(Dispatchers.IO) {
                for (path in textures) if (!ui.store.cacheFile(path).isFile) {
                    check(connected) { "这版贴图还没有缓存，请连接小屋重试。" }
                    ui.store.download(path)
                }
            }
            loaded = true
        } catch (e: CancellationException) { throw e }
        catch (e: Exception) { error = captureFailure(e) }
    }
    Row(Modifier.fillMaxWidth().background(modelTint, modelShape).border(1.dp, Color(0xffcfe1e8), modelShape).padding(7.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
        Text("$tag · ${template.ifBlank { "不可用模板" }}", Modifier.weight(1f), fontWeight = FontWeight.Bold)
        Swatch(color)
        Text(chosen.modelStatus(current), fontSize = 12.sp, color = modelSea)
    }
    when {
        !available || chosen.optBoolean("texture") && !textured -> {
            ReviewNote(chosen.lib("issue").ifBlank { "衣物版本与当前底模不兼容" } + "。保持二维示意。")
            ReviewPair(modelSides.map { garment.lib(it) })
        }
        error.isNotEmpty() -> {
            ReviewNote(error)
            ReviewButton("重试加载") { retry++ }
        }
        textured && !loaded -> LinearProgressIndicator(Modifier.fillMaxWidth())
        else -> {
            ReviewStage(model, if (textured) "可旋转 3D · 照片贴图" else "可旋转 3D · 模板示意", ready) {
                ready = it
                if (!it) reviewed = false
            }
            if (textured) ReviewCard("正背面贴图") {
                ReviewPair(textures)
                Text("识别类别 · ${chosen.lib("category")}　主色 · $color", fontSize = 14.sp)
                val flags = chosen.optJSONArray("enhanced")?.strings().orEmpty()
                val source = if (flags.isEmpty()) "本地处理" else "外部增强 · ${enhancementLabel { it in flags }}"
                Text("$source · 轮廓为近似示意，无法判断合身程度。", color = modelMuted, fontSize = 13.sp, lineHeight = 19.sp)
                if (chosen.optBoolean("inferBack")) ReviewNote("背面由系统推断，请仔细核对。")
                chosen.optJSONArray("warnings")?.strings()?.forEach { ReviewNote(it) }
            }
        }
    }
    ReviewReferences(garment, base)
    ReviewCard("当前与预览版本") {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("当前使用" to active, "正在查看" to chosen).forEach { (name, version) ->
                Column(Modifier.weight(1f).background(Color(0xfff5eee0), RoundedCornerShape(9.dp)).padding(7.dp)) {
                    Text(name, fontSize = 12.sp, lineHeight = 18.sp)
                    Text(if (version == null) "尚未启用" else "${version.lib("tag")} · ${version.lib("color")}",
                        fontSize = 12.sp, lineHeight = 18.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
        Text("预览不会改变试穿。模板省略衣物真实细节，颜色只是示意。", color = modelMuted, fontSize = 13.sp, lineHeight = 19.sp)
    }
    if (available && chosen.libId == current) ReviewButton("到试穿查看当前版本", selected = true, enabled = !busy) {
        ui.go("tryon/${garment.libId}")
    } else if (available && editable) ReviewCard("") {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Checkbox(reviewed, { reviewed = it }, enabled = ready && !busy)
            Text("我已查看模板正面、侧面和背面", fontSize = 14.sp)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            ReviewButton("保留旧版", Modifier.weight(1f), enabled = !busy) { submit("keep", JSONObject().put("version", chosen.libId)) }
            ReviewButton("确认启用", Modifier.weight(1f), selected = true, enabled = ready && reviewed && !busy) {
                submit("activate", JSONObject().put("version", chosen.libId).put("reviewed", true))
            }
        }
    }
}

@Composable
internal fun ModelReview(ui: Desk, page: String) {
    WebTitle("3D 衣物验收")
    val id = page.substringBefore('/')
    val garment = ui.rows("garments").firstOrNull { it.libId == id && !it.libArchived && !it.optBoolean("deleted") }
    if (garment == null) {
        ReviewNote("衣物不存在或已归档")
        return
    }
    val catalog = remember { JSONObject(resourceBytes(ui.context, STAGE_DIR + "manifest.json").decodeToString()).getJSONObject("templates") }
    val remote = ui.store.addresses().isNotEmpty() && modelId.matches(id)
    val scope = rememberCoroutineScope()
    val scroll = rememberScrollState()
    var data by remember { mutableStateOf<JSONObject?>(null) }
    var reload by remember { mutableIntStateOf(0) }
    var loading by remember { mutableStateOf(remote) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var requested by rememberSaveable { mutableStateOf(page.substringAfter("/version/", "")) }
    var mode by rememberSaveable { mutableStateOf(if (page.endsWith("/configure")) "configure" else "") }
    LaunchedEffect(remote, reload) {
        if (!remote) return@LaunchedEffect
        loading = true
        error = ""
        try {
            data = withContext(Dispatchers.IO) {
                check(ui.store.pendingCount("garments", id) == 0) { "衣物有本机修改，请先同步后再验收。" }
                JSONObject(ui.store.request("/api/models/$id"))
            }
        } catch (e: CancellationException) { throw e }
        catch (e: Exception) { data = null; error = captureFailure(e) }
        finally { loading = false }
    }
    val server = data
    val local = garment.optJSONObject("modelVersion")
    val versions = server?.optJSONArray("versions")?.captureObjects() ?: listOfNotNull(local)
    val current = if (server == null) local?.libId.orEmpty() else server.lib("active")
    val active = versions.firstOrNull { it.libId == current }
    val chosen = if (requested.isNotBlank()) versions.firstOrNull { it.libId == requested } else active ?: versions.firstOrNull()
    val configuring = mode == "configure" || (mode.isEmpty() && chosen == null && requested.isBlank())
    val editable = server?.optBoolean("canWrite") == true && !ui.readOnly
    val base = server?.lib("base").orEmpty().ifBlank { local?.lib("base").orEmpty().ifBlank { "atelier-v3" } }
    val options = buildMap<String, String> {
        server?.optJSONArray("options")?.let { rows ->
            for (i in 0 until rows.length()) rows.optJSONArray(i)?.let { put(it.optString(0), it.optString(1)) }
        }
    }
    fun select(version: String, next: String) {
        mode = next
        requested = version
        scope.launch { scroll.scrollTo(0) }
    }
    fun submit(action: String, payload: JSONObject) {
        if (busy || loading || !editable || server == null || ui.readOnly) return
        busy = true
        error = ""
        val job = action == "template-input" || action == "garment-ai"
        val path = if (job) "/api/jobs" else "/api/models/$id/$action"
        if (job) payload.put("type", action).put("kind", "garments").put("target", id).put("regenerate", true)
            .put("revision", server.optJSONObject("enhancement")?.opt("revision") ?: JSONObject.NULL)
        if (action == "activate") payload.put("expected", server.opt("active") ?: JSONObject.NULL)
        scope.launch {
            try {
                val result = withContext(Dispatchers.IO) {
                    check(ui.store.pendingCount("garments", id) == 0) { "衣物有本机修改，请先同步后再验收。" }
                    JSONObject(ui.store.request(path, "POST", payload))
                }
                if (job) ui.go("tasks/job/${result.getString("id")}") else {
                    if (action == "activate" || action == "keep") {
                        try { ui.store.sync(); ui.refresh() }
                        catch (e: CancellationException) { throw e }
                        catch (e: Exception) { ui.message("服务器已保存，请稍后同步本机。") }
                    }
                    select(if (action == "prepare") result.getString("id") else result.lib("active"), "view")
                    if (action == "activate") ui.message("已启用，试穿将使用此版本")
                    if (action == "keep") ui.message("当前试穿保持不变")
                    loading = true
                    reload++
                }
            } catch (e: CancellationException) { throw e }
            catch (e: Exception) { error = captureFailure(e); scroll.scrollTo(0) }
            finally { busy = false }
        }
    }
    Column(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xfff8f5ef), Color(0xfff4faff), Color(0xffe0eef2))))
        .verticalScroll(scroll).padding(horizontal = 12.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
        Row(Modifier.fillMaxWidth().background(modelTint, modelShape).padding(8.dp), horizontalArrangement = Arrangement.spacedBy(9.dp),
            verticalAlignment = Alignment.CenterVertically) {
            ReviewPicture(garment.lib("photo"), Modifier.size(68.dp, 52.dp), "正面")
            Column(Modifier.weight(1f)) {
                Text(garment.libName, color = modelInk, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Text("同一套宝宝骨架 · 模板适配", color = modelMuted, fontSize = 12.sp, lineHeight = 17.sp)
            }
            Text(if (active != null) "当前 ${active.lib("tag")}" else "尚未启用", color = modelSea, fontSize = 11.sp)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            ReviewButton("配置模板", selected = configuring, enabled = !busy) { select(requested, "configure") }
            ReviewButton("版本对照", selected = !configuring, enabled = !busy) { select(requested, "view") }
        }
        if (loading || busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        if (error.isNotEmpty()) {
            ReviewNote(error)
            ReviewButton("重新读取", enabled = !busy && !loading) { reload++ }
        }
        if (configuring) ReviewConfigure(ui, garment, server, options, chosen, base, editable, busy || loading, ::submit)
        else if (chosen == null) {
            if (!loading) ReviewNote("找不到该衣物版本，当前试穿不受影响。")
            if (server == null) ReviewPair(modelSides.map { garment.lib(it) })
        }
        else key(chosen.libId, current) {
            val key = chosen.lib("template")
            val label = catalog.optJSONObject(key)?.let { options[key] ?: it.lib("name") }.orEmpty()
            ReviewVersion(ui, garment, chosen, active, base, label, editable, busy || loading, server != null, ::submit)
        }
        if (versions.isNotEmpty()) ReviewCard("版本记录") {
            versions.forEach { v ->
                val suffix = if (v.optBoolean("available")) "" else " · 不可用"
                ReviewButton("${v.lib("tag")} · ${v.modelStatus(current)}$suffix", Modifier.fillMaxWidth(),
                    selected = chosen?.libId == v.libId, enabled = !busy) { select(v.libId, "view") }
            }
        }
        Spacer(Modifier.height(9.dp))
    }
}
