package cn.he.desk

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.*
import kotlinx.coroutines.*
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.OutputStream
import java.time.LocalDate
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

private val photoFields = setOf("photo","cover","front","back","label","copyrightPhoto","tocPhoto","boxPhoto","editionSelection","preview","original","image","images","thumbnail","avatar","modelVersion","_rev","bookOriginal")
private val mediaString = Regex("data:|blob:|/api/media/|/.*\\.(png|jpe?g|webp|gif|svg|avif|glb|gltf|heic)",RegexOption.IGNORE_CASE)
private fun reportField(value: Any?): Any = when(value) {
    is JSONObject -> JSONObject().also { obj -> value.keys().forEach { key -> if(key !in photoFields && !mediaString.containsMatchIn(key)) obj.put(key,reportField(value.opt(key))) } }
    is JSONArray -> JSONArray().also { arr -> for(i in 0 until value.length()) arr.put(reportField(value.opt(i))) }
    is String -> if(mediaString.containsMatchIn(value)) JSONObject.NULL else value
    else -> value ?: JSONObject.NULL
}
private fun csvCell(v:String): String {
    val safe = if(v.trimStart().firstOrNull() in listOf('=','+','-','@')) "'$v" else v
    return "\""+safe.replace("\"","\"\"")+"\""
}
private fun reportDate(text: String) = text.length == 10 && runCatching { LocalDate.parse(text).toString() == text }.getOrDefault(false)
private fun localImage(ui: Desk, path: String): File? {
    val directory = File(ui.context.filesDir,"photos")
    if(!path.startsWith(directory.absolutePath+"/")) return null
    return runCatching { ui.store.cacheFile(path) }.getOrNull()?.takeIf { it.isFile && it.canonicalFile.parentFile == directory.canonicalFile }
}

private data class ExportOptions(val format: String,val assets: String,val start: String,val end: String,val binding: String?, val remote: Boolean) {
    val ext get() = if(assets == "media") "zip" else format
    fun export(ui: Desk, stream: OutputStream) {
        val network = SyncNetwork(ui.context)
        check(ui.canManageFamily && network.auth.getString("binding",null) == binding && remote == ui.store.addresses().isNotEmpty()) { "小屋或权限已变化，请重新导出" }
        if(remote) {
            val connection = network.connect()
            val path = "/api/export?format=$format&assets=$assets&from=$start&to=$end"
            connection.open(path, "POST", ByteArray(0).toRequestBody()).use { res ->
                val mime = res.header("Content-Type").orEmpty()
                check(mime.contains(ext,true)) { "返回的文件类型不正确" }
                res.body!!.byteStream().use { it.copyTo(stream) }
            }
            return
        }
        val records = JSONObject()
        val media = linkedSetOf<File>()
        val csv = StringBuilder("\uFEFF记录类型,记录 ID,日期,名称,金额,内容（JSON）\r\n")
        var count = 0
        for(kind in SyncProtocol.kinds - setOf("drafts","settings")) {
            val list = JSONArray(); records.put(kind,list)
            for(row in ui.store.rows(kind)) {
                val day = row.lib("date").takeIf(::reportDate) ?: row.lib("created").take(10)
                if(row.optBoolean("deleted") || row.optBoolean("demo")) continue
                if((start.isNotBlank() || end.isNotBlank()) && (!reportDate(day) || day < start || end.isNotBlank() && day > end)) continue
                if(assets != "none") SyncProtocol.photos(JSONObject(row.toString())) { path -> localImage(ui,path)?.let { media.add(it) }; path }
                val clean = reportField(row) as JSONObject
                count++
                if(format == "csv") csv.append(listOf(kind,clean.lib("id"),day,clean.lib("name").ifBlank { clean.lib("title") },clean.lib("amount"),clean.toString()).joinToString(",",transform = ::csvCell)).append("\r\n")
                else list.put(clean)
            }
        }
        if(format == "csv") { stream.write(csv.toString().toByteArray()); return }
        val result = JSONObject().put("schema","he-desk-records-v1").put("exportedAt",java.time.Instant.now().toString()).put("restorable",false)
            .put("range",JSONObject().put("from",start).put("to",end).put("includesUndated",start.isEmpty() && end.isEmpty())).put("count",count).put("records",records)
        val names = media.mapIndexed { i,file -> "photos/${i+1}."+file.extension.lowercase().takeIf { it in listOf("jpeg","jpg","png","webp","heic") }.orEmpty().ifEmpty { "bin" } }
        if(assets != "none") result.put("assetManifest",JSONArray(media.mapIndexed { i,file -> JSONObject().put("id",i+1).put("bytes",file.length()).put("file",names[i]) }))
        val bytes = result.toString(2).toByteArray()
        if(assets != "media") stream.write(bytes) else {
            require(media.size <= 500 && media.sumOf { it.length() } <= 24L*1024*1024) { "照片超过 24 MiB 或 500 张，请缩小日期范围" }
            ZipOutputStream(stream).use { zip ->
                zip.putNextEntry(ZipEntry("records.json")); zip.write(bytes); zip.closeEntry()
                media.forEachIndexed { i,file -> zip.putNextEntry(ZipEntry(names[i])); file.inputStream().use { it.copyTo(zip) }; zip.closeEntry() }
            }
        }
    }
}

@Composable private fun DataBanner(title: String, hint: String, artwork: String, color: Color) {
    Row(Modifier.fillMaxWidth().background(color,RoundedCornerShape(HouseStyle.control)).padding(HouseStyle.gap),verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
        PrefIcon(if(artwork == "shelf") "download" else "database", 26.dp)
        Column(Modifier.weight(1f)) { Text(title, style = HouseStyle.type(18, true)); PrefSmall(hint) }
        PrefArt("m45-export-$artwork-original",Modifier.size(78.dp,42.dp))
    }
}

@Composable internal fun SettingsExport(ui: Desk) {
    val scope = rememberCoroutineScope()
    var format by rememberSaveable { mutableStateOf("json") }
    var assets by rememberSaveable { mutableStateOf("none") }
    var range by rememberSaveable { mutableStateOf("all") }
    var first by rememberSaveable { mutableStateOf("") }
    var last by rememberSaveable { mutableStateOf("") }
    var progress by remember { mutableStateOf("") }
    var recent by rememberSaveable { mutableStateOf("") }
    var requested by remember { mutableStateOf<ExportOptions?>(null) }
    val connected = ui.store.addresses().isNotEmpty()
    val start = when(range) { "month" -> profileToday().withDayOfMonth(1).toString(); "custom" -> first; else -> "" }
    val end = when(range) { "month" -> profileToday().toString(); "custom" -> last; else -> "" }
    val mime = when { assets == "media" -> "application/zip"; format == "json" -> "application/json"; else -> "text/csv" }
    val saveAs = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument(mime)) { uri ->
        val job = requested
        if(uri == null || job == null) { requested = null; progress = "已取消导出" }
        else scope.launch {
            progress = "正在生成…"
            try {
                withContext(Dispatchers.IO) { checkNotNull(ui.context.contentResolver.openOutputStream(uri,"wt")) { "无法写入所选位置" }.use { job.export(ui,it) } }
                recent = "${profileToday()} · ${job.ext.uppercase()} · 已导出"; progress = "文件已保存到所选位置。"
            } catch(e: Exception) { progress = e.message ?: "导出失败，请检查存储空间和连接" }
            finally { requested = null }
        }
    }
    PrefPage(ui,"数据导出与备份") {
        PrefCard {
            DataBanner("导出家庭数据","将小屋记录保存为本地文件","shelf",prefIce)
            Row(Modifier.fillMaxWidth(),verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                Text("导出格式",Modifier.weight(1f)); listOf("json","csv").forEach { typ ->
                    HouseChip(typ.uppercase(), format == typ, Modifier.weight(1f)) { format = typ; assets = "none" }
                }
            }
            if(format == "json") PrefSelect("附加内容",mapOf("none" to "不附加","list" to "照片清单","media" to "照片包（ZIP）"),assets) { assets = it }
            PrefSelect("日期范围",mapOf("all" to "全部时间","month" to "本月至今","custom" to "自定义日期"),range) { range = it }
            if(range == "custom") {
                PrefInput("开始日期 · YYYY-MM-DD",first) { first = it.take(10) }
                PrefInput("结束日期 · YYYY-MM-DD",last) { last = it.take(10) }
            }
            PrefSmall("当前选项  " + (if(range == "all") "全部时间" else "${start.ifBlank { "不限" }} 至 ${end.ifBlank { "不限" }}") + " · ${format.uppercase()} 记录" + when(assets) { "media" -> "与照片包"; "list" -> "与照片清单"; else -> "，不含照片。" })
            PrefButton("↓ 生成并下载",requested == null) {
                if((start.isNotBlank() && !reportDate(start)) || (end.isNotBlank() && !reportDate(end)) || end.isNotBlank() && start > end) progress = "请检查日期范围"
                else {
                    val options = ExportOptions(format,assets,start,end,SyncNetwork(ui.context).auth.getString("binding",null),connected)
                    requested = options
                    runCatching { saveAs.launch("he-desk-records-${profileToday()}.${options.ext}") }.onFailure { requested = null; progress = "无法打开系统保存窗口" }
                }
            }
            if(progress.isNotBlank()) Text(progress,color = prefSea)
            PrefSmall(if(connected) "导出家庭服务已同步的记录和所选照片。指定日期时，只导出所选记录关联的现有照片。" else "本机导出只包含当前设备的记录和关联的本机照片，未同步的其他设备资料不会包含在内。")
            PrefSmall("照片包最多 24 MiB、500 张。文件含私密资料，不含模型和账号，不能用于恢复整库。")
            if(connected && ui.store.pending() > 0) PrefLink("有待同步记录，前往同步","database") { ui.go("sync") }
        }
        PrefCard {
            DataBanner("最近导出","请妥善保管导出的文件","recent",Color(0xfffae8d5))
            Text(recent.ifBlank { "本页还没有导出。服务器不保留报告文件，也不生成共享链接。" }, style = HouseStyle.type(14))
        }
        PrefCard {
            DataBanner("最近备份与恢复","整库快照由服务器管理","restore",prefPeach)
            PrefFold("查看恢复流程","database") { PrefSmall("请在隔离环境中核对整库备份的版本、数据范围和已删除资料，验证无误后再恢复。") }
        }
    }
}

private fun localPhotos(ui: Desk): List<JSONObject> {
    val photos = linkedMapOf<String,JSONObject>()
    for(kind in SyncProtocol.kinds - "settings") for(row in ui.store.rows(kind)) {
        if(row.optBoolean("deleted")) continue
        SyncProtocol.photos(JSONObject(row.toString())) { path ->
            if(localImage(ui,path) != null || path.startsWith("/api/media/") && SyncProtocol.asset.matches(path)) {
                val photo = photos.getOrPut(path) { JSONObject().put("preview",path).put("owners",JSONArray()) }
                photo.getJSONArray("owners").put(JSONObject().put("kind",kind).put("id",row.lib("id")).put("name",row.lib("name").ifBlank { row.lib("title") }))
            }
            path
        }
    }
    return photos.values.toList()
}

@Composable internal fun SettingsPhotos(ui: Desk) {
    val scope = rememberCoroutineScope()
    val account = ui.accountInfo
    val connected = ui.store.addresses().isNotEmpty()
    val owner = JSONArray().put(account?.lib("id") ?: JSONObject.NULL).put(if(ui.localFamily) JSONObject.NULL else account?.lib("home") ?: JSONObject.NULL).toString()
    val headers = mapOf("x-he-cleanup-scope" to owner)
    var photos by remember(owner) { mutableStateOf(emptyList<JSONObject>()) }
    var manage by remember(owner) { mutableStateOf(false) }
    var chosen by remember(owner) { mutableStateOf(emptySet<String>()) }
    var current by rememberSaveable { mutableStateOf("全部") }
    var confirm by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var revision by remember { mutableIntStateOf(0) }
    var limit by remember { mutableIntStateOf(24) }
    val garments = ui.rows("garments").filter { it.optJSONObject("modelVersion") != null && !it.optBoolean("deleted") }
    LaunchedEffect(owner,revision,connected) {
        busy = true; error = ""; chosen = emptySet(); photos = emptyList()
        try { photos = withContext(Dispatchers.IO) { if(connected) JSONArray(ui.store.request("/api/media",headers = headers)).records() else localPhotos(ui) } }
        catch(e: Exception) { error = e.message ?: "照片列表读取失败" }
        finally { busy = false }
    }
    val selected = photos.filter { it.lib("id") in chosen }
    if(connected) WebAction(if(manage) "完成" else "管理") {
        if(!busy) { manage = !manage; chosen = emptySet(); current = "照片" }
    }
    PrefPage(ui,"照片与模型") {
        Row(Modifier.fillMaxWidth().houseCard(Color(0xfff9e7d3)),verticalAlignment = Alignment.CenterVertically) {
            PrefArt("m46-hero-whale-original",Modifier.size(74.dp,67.dp))
            Column(Modifier.weight(1f)) { Text("本小屋的珍贵资料", style = HouseStyle.type(16, true)); PrefSmall("${photos.size} 张照片 / ${garments.size + 1} 个模型") }
            PrefArt("m46-hero-cottage-original",Modifier.size(53.dp,60.dp))
        }
        Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            for(label in listOf("全部","照片","宝宝模型","衣物模型")) HouseChip(label, current == label) { current = label }
        }
        if(error.isNotBlank()) Text(error,color = HouseStyle.danger)
        if(busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        if(current == "全部" || current == "照片") PrefCard(HouseStyle.gap) {
            PrefHeading("照片 · ${photos.size} 张","photo")
            PrefSmall(if(connected) "原图与预览分开保存。旧录入只有缩略图，不会被当作原图。" else "本机显示关联的照片。可在原记录中更换照片，连接服务后可管理家庭原图。")
            if(manage) {
                PrefButton("清理选中的 ${chosen.size} 张照片",chosen.isNotEmpty() && !busy && ui.store.pending() == 0) { confirm = true }
                if(ui.store.pending() != 0) PrefLink("请先同步本机变更","database") { ui.go("sync") }
            }
            photos.take(limit).chunked(2).forEach { cells ->
                Row(horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                    for(photo in cells) {
                        val id = photo.lib("id")
                        val owners = photo.optJSONArray("owners").records()
                        val ref = owners.firstOrNull()
                        val kind = ref?.lib("kind").orEmpty()
                        val display = ref?.lib("name").orEmpty().ifEmpty { if(ref == null) "未关联照片" else "关联记录" }
                        val fields = ref?.optJSONArray("fields")?.toString().orEmpty()
                        val label = when { kind == "books" -> "封面原图"; "back" in fields -> "背面原图"; "label" in fields -> "标签原图"; kind == "garments" -> "正面原图"; else -> "照片" }
                        val shape = RoundedCornerShape(HouseStyle.small)
                        Row(Modifier.weight(1f).background(if(id in chosen) prefIce else prefPaper,shape).border(1.dp,prefLine,shape)
                            .clickable {
                                if(manage) {
                                    if(id in chosen) chosen = chosen - id else if(chosen.size < 12) chosen = chosen + id else ui.message("每批最多选择 12 张")
                                } else if(kind in listOf("books","garments")) ui.go("$kind/detail/${ref?.lib("id")}") else ui.message(display)
                            }.padding(5.dp),verticalAlignment = Alignment.CenterVertically) {
                            Picture(photo.lib("preview"),Modifier.weight(1f).height(77.dp))
                            Column(Modifier.weight(1f)) {
                                Text(label, style = HouseStyle.type(12, true))
                                Text(display,maxLines = 2, style = HouseStyle.type(12))
                                PrefSmall(if(id in chosen) "✓ 已选择" else if(ref == null) "未关联" else "已关联")
                            }
                        }
                    }
                    if(cells.size == 1) Spacer(Modifier.weight(1f))
                }
            }
            if(photos.size > limit) HouseButton("加载更多", compact = true) { limit += 24 }
            HouseButton("刷新照片", compact = true, enabled = !busy) { revision++ }
        }
        if(current == "全部" || current == "宝宝模型") PrefCard {
            PrefHeading("宝宝模型","identity")
            PrefSmall(if (BuildConfig.PERSONAL_AVATAR) "宝宝底模 · V4.3 微笑版 · 内置资源，不参与照片清理。"
                else "通用宝宝底模 · atelier-v3 · 内置资源，不参与照片清理。")
        }
        if(current == "全部" || current == "衣物模型") PrefCard {
            PrefHeading("衣物模型","photo")
            PrefSmall("内置模板不参与照片清理。家庭专属模型可在对应衣物中查看。")
            garments.forEach { g -> PrefLink(g.lib("name").ifBlank { "查看衣物模型" }) { ui.go("model/${g.lib("id")}") } }
        }
        PrefCard {
            PrefHeading("清理与备份","database")
            PrefSmall("清理会解除素材引用，停止依赖该原图的未完成任务，不会删除内置模板。请提前备份。")
            PrefLink("查看素材任务","draft") { ui.go("tasks/jobs") }; PrefLink("导出与备份","download") { ui.go("settings/data") }
        }
    }
    if(confirm && manage && selected.isNotEmpty()) {
        val refs = selected.flatMap { it.optJSONArray("owners").records() }
        val tasks = selected.flatMap { it.optJSONArray("cleanupTasks").records() }.distinctBy { it.lib("id") }
        PrefConfirm("永久清理 ${selected.size} 张家庭原图？", "将解除 ${refs.size} 处引用并停止 ${tasks.size} 个任务。无法撤销。\n" + refs.joinToString("、") { it.lib("name") }.take(200),{ confirm = false }) {
            confirm = false; busy = true
            val body = JSONObject().put("photos",JSONArray(selected.map { JSONObject().put("id",it.lib("id")).put("version",it.lib("version")) }))
            scope.launch {
                try {
                    withContext(Dispatchers.IO) {
                        check(ui.canManageFamily && ui.store.pending() == 0) { "请先核对权限及本机未同步变更" }
                        ui.store.request("/api/media/batch-remove","POST",body,headers)
                    }
                    ui.message("家庭照片已清理，正在同步引用")
                    ui.store.sync(); ui.refresh()
                } catch(e: Exception) { ui.message(e.message ?: "请重新核对清理结果") }
                finally { chosen = emptySet(); manage = false; busy = false; revision++ }
            }
        }
    }
}
