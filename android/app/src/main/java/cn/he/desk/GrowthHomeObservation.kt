@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package cn.he.desk

import android.app.DatePickerDialog
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*
import androidx.core.content.FileProvider
import kotlinx.coroutines.*
import org.json.JSONObject
import java.io.File
import java.time.LocalDate

@Composable private fun NotePanel(content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth().treePanel().padding(10.dp, 7.dp), verticalArrangement = Arrangement.spacedBy(5.dp), content = content)
}

@Composable private fun NoteHint() {
    Row(Modifier.fillMaxWidth().padding(4.dp,1.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
        Picture(treeArt("m32-observation-whale"), Modifier.width(49.dp).aspectRatio(142f/108f))
        TreeText("记录家长看到的瞬间，不作能力判断。", 12, Color(0xff346783), true,
            Modifier.weight(1f).background(Color(0xffdbe9eb), RoundedCornerShape(13.dp)).padding(9.dp,7.dp))
    }
}

@Composable internal fun GrowthObservation(ui: Desk, event: GrowthEvent?, editing: Boolean, preset: String, ordinal: Int?, outside: Boolean,
    push: (String) -> Unit, onDelete: () -> Unit, saved: (JSONObject) -> Unit) {
    var confirm by remember { mutableStateOf(false) }
    var generation by rememberSaveable { mutableIntStateOf(0) }
    // Several edits queued while offline can legitimately have the same revision.
    val base = rememberSaveable(generation) { event?.row?.toString().orEmpty() }
    val changed = event != null && base != event.row.toString()
    val child = rememberSaveable { ui.childId }
    Column(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xfff9e6d2), Color(0xfffff7ee), Color(0xfffff4e9), Color(0xfff8ebdb))))
        .verticalScroll(rememberScrollState())) {
        Box(Modifier.fillMaxWidth().height(36.dp).drawBehind {
            drawOval(Color(0xfff4ddc4), Offset(-size.width*.24f, size.height*.55f), Size(size.width*1.06f, size.height*1.4f))
            drawOval(Color(0xfff6dfc7), Offset(size.width*.48f, size.height*.55f), Size(size.width*.8f, size.height*1.4f))
        }) {
            Picture(treeArt("m32-observation-vine"), Modifier.align(Alignment.BottomStart).width(50.dp).wrapContentHeight(Alignment.Bottom, unbounded = true).height(84.dp))
            Picture(treeArt("m32-observation-shelf"), Modifier.align(Alignment.BottomEnd).width(144.dp).wrapContentHeight(Alignment.Bottom, unbounded = true).height(46.dp))
        }
        Column(Modifier.fillMaxWidth().padding(12.dp, 5.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            if (!editing && event != null) {
                if (outside) TreeText("这条观察不在刚才的时间线筛选中，返回会保留原筛选。", 12, treeBlue)
                NotePanel {
                    TreeText(event.title, 22, bold = true)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalArrangement = Arrangement.Center) {
                        TreeText(event.date.memoryDate(), 12, modifier = Modifier.padding(vertical = 12.dp))
                        if (event.topic in treeTopics) MemoryTopicLink(event.topic, push) else TreeText("未分类", 12)
                        TreeText(event.observationLabel, 12, bold = true, modifier = Modifier.padding(vertical = 12.dp))
                        if (ordinal != null) TreeText("同日记录 $ordinal", 11, modifier = Modifier.padding(vertical = 12.dp))
                    }
                    event.row.gText("notes").takeIf { it.isNotBlank() && it != event.title }?.let { TreeText(it, 15) }
                    if (event.photo.isNotBlank()) GrowthPhoto(event.photo, Modifier.fillMaxWidth().heightIn(min = 95.dp, max = 310.dp).semantics { contentDescription = "放大查看观察照片" })
                }
                NoteHint()
                TreeButton("编辑观察", Modifier.fillMaxWidth(), treeIcon("edit"), size = 17) { push("编辑观察/${event.row.gId}") }
            } else key(generation) {
                if (ordinal != null) TreeText("同日记录 $ordinal · 编辑原观察", 12, treeBlue)
                NoteEditor(ui, child, event, preset, changed, push, saved)
            }
            if (changed && editing) {
                TreeText("观察有新版本，请载入最新记录后重新核对。", 12)
                TreeButton("载入最新记录", primary = false) { generation++ }
            }
            if (event != null) {
                TreeButton("删除", Modifier.fillMaxWidth(), primary = false, size = 17, enabled = !editing || !changed) { confirm = true }
                if (confirm) AlertDialog(onDismissRequest = { confirm = false }, title = { Text("确认删除这条观察？") },
                    text = { Text(event.title) }, confirmButton = { Button({
                        confirm = false
                        val id = event.row.gId
                        val latest = ui.store.rows("observations").firstOrNull { it.gId == id && it.liveRecord }
                        if (ui.readOnly || ui.childId != child || latest == null || latest.toString() != event.row.toString()) {
                            ui.refresh(); ui.message("观察已更新或移除，请重新核对。")
                        } else {
                            ui.remove("observations", id)
                            if (ui.rows("observations").none { it.gId == id && it.liveRecord }) onDelete()
                        }
                    }) { Text("确认删除") } }, dismissButton = { TextButton({ confirm = false }) { Text("取消") } })
            }
            Spacer(Modifier.height(14.dp))
        }
    }
}

@Composable private fun NoteSelector(icon: String, title: String, text: String, bg: Color, click: () -> Unit) {
    NotePanel {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Picture(icon, Modifier.size(19.dp))
            TreeText(title,14,bold = true,modifier = Modifier.width(56.dp))
            Row(Modifier.weight(1f).background(bg, RoundedCornerShape(12.dp)).clickable(role = Role.Button, onClick = click)
                .heightIn(min = 44.dp).padding(horizontal = 9.dp), verticalAlignment = Alignment.CenterVertically) {
                TreeText(text, 14, bold = true, modifier = Modifier.weight(1f))
                Picture(treeIcon("chevron-down"), Modifier.size(14.dp))
            }
        }
    }
}

@Composable private fun NoteEditor(ui: Desk, child: String, event: GrowthEvent?, preset: String, changed: Boolean,
    push: (String) -> Unit, saved: (JSONObject) -> Unit) {
    val row = event?.row
    var date by rememberSaveable { mutableStateOf(event?.date?.ifBlank { houseDay().toString() } ?: houseDay().toString()) }
    var name by rememberSaveable { mutableStateOf(if (row.gText("notes").isNotBlank()) row.gText("name") else "") }
    var notes by rememberSaveable { mutableStateOf(row.gText("notes").ifEmpty { row.gText("name") }) }
    var topic by rememberSaveable { mutableStateOf(event?.topic ?: preset) }
    var evidence by rememberSaveable { mutableStateOf(when (row.gText("evidence")) { "tried" -> "尝试过"; "observed" -> "观察到"; else -> "" }) }
    var photo by rememberSaveable { mutableStateOf(row.gText("photo")) }
    var remove by rememberSaveable { mutableStateOf(false) }
    var pending by rememberSaveable { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var more by rememberSaveable { mutableStateOf(false) }
    var pick by rememberSaveable { mutableStateOf(false) }
    var choose by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    fun receive(file: File, uri: android.net.Uri? = null) {
        scope.launch {
            loading = true
            try {
                photo = withContext(Dispatchers.IO) {
                    try {
                        if (uri != null) {
                            require(uri.scheme == "content")
                            context.contentResolver.openInputStream(uri)!!.use { input ->
                                file.outputStream().use { output ->
                                    val buffer = ByteArray(32768)
                                    var total = 0
                                    while (true) {
                                        val read = input.read(buffer)
                                        if (read < 0) break
                                        total += read
                                        require(total <= 40 * 1024 * 1024)
                                        output.write(buffer, 0, read)
                                    }
                                }
                            }
                        }
                        importCapture(context, file, false)
                    } finally { file.delete() }
                }
                pick = false; remove = false
            } catch (e: CancellationException) { throw e }
            catch (_: Exception) { ui.message("无法读取这张照片，请重新选择。") } finally { loading = false }
        }
    }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) runCatching { receive(File.createTempFile("observation", ".tmp", context.cacheDir), uri) }
            .onFailure { ui.message("无法导入照片，请检查存储空间。") }
    }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { accepted ->
        val file = File(pending)
        pending = ""
        if (file.parentFile == File(context.filesDir, "photos") && file.name.startsWith("observation-")) {
            if (accepted) receive(file) else file.delete()
        }
    }
    NoteSelector(treeIcon("calendar"), "日期", date.memoryDate(), Color(0xfff0e7dc)) {
        val d = if (date.isHouseDate()) LocalDate.parse(date) else houseDay()
        DatePickerDialog(context, { _, y, m, day -> date = LocalDate.of(y,m+1,day).toString() }, d.year,d.monthValue-1,d.dayOfMonth).show()
    }
    Box {
        NoteSelector(leafArt, "主题", topic.ifBlank { "请选择主题" }, Color(0xffdfeaf0)) { choose = true }
        DropdownMenu(choose, { choose = false }, containerColor = Color(0xfffffaf4)) {
            treeTopics.forEach { item -> DropdownMenuItem({ TreeText(item, 15, bold = item == topic) }, { topic = item; choose = false }) }
        }
    }
    NotePanel {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Picture(treeArt("m32-status-flag"), Modifier.size(19.dp)); TreeText("记录状态", 14, bold = true, modifier = Modifier.widthIn(min = 62.dp))
            listOf("尝试过", "观察到").forEach { title ->
                val selected = evidence == title
                Row(Modifier.weight(1f).treePanel(if (selected) Color(0xff447f94) else Color(0xfff8eee2), Color(0xffebdbc9),21,0)
                    .heightIn(min = 44.dp).semantics { this.selected = selected }.clickable(role = Role.RadioButton) { evidence = title },
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally)) {
                    if (title == "尝试过") TreeText("✓",14,if (selected) Color.White else treeBrown,true) else Picture(treeArt("m32-status-binocular"), Modifier.size(17.dp))
                    TreeText(title,13,if (selected) Color.White else treeBrown,true)
                }
            }
        }
    }
    NotePanel {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Picture(treeIcon("edit"), Modifier.size(19.dp)); TreeText("生活事件", 14, bold = true); TreeText("（发生了什么）",11)
        }
        Box(Modifier.fillMaxWidth().treePanel(Color(0xfffbf2e9), Color(0xffebddcf), 11,0).heightIn(min = 73.dp).padding(8.dp,5.dp)) {
            if (notes.isEmpty()) TreeText("写下刚刚发生的一件小事…", 16, Color(0xff767676),true)
            BasicTextField(notes, { if (it.length <= maxOf(200, row.gText("notes").length, row.gText("name").length)) notes = it },
                Modifier.fillMaxWidth().padding(bottom = 14.dp).semantics { contentDescription = "生活事件" }, minLines = 2,
                textStyle = TextStyle(color = treeBrown, fontSize = 16.sp, lineHeight = 22.sp, fontWeight = FontWeight.Medium))
            TreeText("${notes.length} / 200",10,modifier = Modifier.align(Alignment.BottomEnd))
        }
    }
    NotePanel {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Picture(treeIcon("camera"), Modifier.size(19.dp)); TreeText("照片", 14, bold = true); TreeText("（可选）",11)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Box(Modifier.size(86.dp,63.dp).background(Color(0xfff1e7d9), RoundedCornerShape(9.dp)), contentAlignment = Alignment.Center) {
                if (photo.isBlank() || remove) TreeText("没有照片",11) else GrowthPhoto(photo,Modifier.fillMaxSize().semantics { contentDescription = "放大查看当前观察照片" })
            }
            Column(Modifier.size(80.dp,63.dp).drawBehind {
                drawRoundRect(Color(0xffbdad98),cornerRadius = CornerRadius(10.dp.toPx()),style = Stroke(width = 1.dp.toPx(),pathEffect = PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(),2.dp.toPx()))))
            }.clickable(enabled = !loading) { pick = !pick }, horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                TreeText("＋",24,height = 27); TreeText(if (photo.isBlank()) "添加照片" else "更换照片",11,bold = true)
            }
        }
        if (pick) Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            TreeButton("拍照", Modifier.weight(1f), treeIcon("camera"), false, 13, enabled = !loading) {
                runCatching {
                    val folder = File(context.filesDir, "photos").apply { mkdirs() }
                    val file = File.createTempFile("observation-", ".jpg", folder)
                    pending = file.path
                    camera.launch(FileProvider.getUriForFile(context, "${context.packageName}.files", file))
                }.onFailure { ui.message("无法启动相机，请检查设备设置。") }
            }
            TreeButton("从相册选", Modifier.weight(1f), treeIcon("add"), false, 13, enabled = !loading) {
                runCatching { picker.launch("image/*") }.onFailure { ui.message("无法打开相册。") }
            }
        }
        if (photo != row.gText("photo")) TreeButton("撤回这张新照片", primary = false, size = 12) { photo = row.gText("photo"); remove = false }
        if (row.gText("photo").isNotEmpty()) Row(Modifier.clickable { remove = !remove }.heightIn(min = 44.dp), verticalAlignment = Alignment.CenterVertically) {
            Checkbox(remove, null); TreeText(" 本次不保留照片", 12)
        }
    }
    Column(Modifier.fillMaxWidth().treePanel().padding(4.dp)) {
        Row(Modifier.fillMaxWidth().background(Color(0xfffaede0),RoundedCornerShape(9.dp)).clickable { more = !more }.heightIn(min = 44.dp).padding(horizontal = 9.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
            Picture(treeIcon("book-open"), Modifier.size(21.dp)); TreeText("关联主题与更多备注",14,bold = true,modifier = Modifier.weight(1f))
            Picture(treeIcon("chevron-down"), Modifier.size(16.dp))
        }
        if (more) Column(Modifier.padding(7.dp,5.dp)) {
            if (topic in treeTopics) MemoryTopicLink(topic,push) else TreeText("选好主题后将出现在相应成长节点。",12)
            OutlinedTextField(name, { if (it.length <= 100 || it.length < name.length) name = it }, Modifier.fillMaxWidth(), singleLine = true,
                label = { Text("短标题／备注（选填）") }, placeholder = { Text("不填时使用生活事件的开头") })
        }
    }
    NoteHint()
    if (err.isNotEmpty()) TreeText(err, 12, modifier = Modifier.background(Color(0xffffeddb), RoundedCornerShape(7.dp)).padding(8.dp,4.dp))
    TreeButton(if (loading) "照片处理中…" else "保存观察", Modifier.fillMaxWidth(), treeIcon("save"), size = 17, enabled = !loading && !changed) {
        val title = name.trim().ifBlank { notes.trim().substringBefore('\n').take(100).dropLastWhile { it.isHighSurrogate() } }
        val latest = row?.let { original -> ui.store.rows("observations").firstOrNull { it.gId == original.gId && it.liveRecord } }
        when {
            ui.readOnly || ui.childId != child -> err = "观察已移除或不可编辑"
            title.isBlank() || topic !in treeTopics || evidence.isBlank() || !date.isHouseDate() -> err = "请填写生活事件、日期、主题与记录状态。"
            notes.trim().length > 200 && notes.trim() != row.gText("notes").trim() -> err = "生活事件请缩短到 200 字以内。"
            row?.toString() != latest?.toString() -> { ui.refresh(); err = "观察有新版本，请重新核对。" }
            else -> {
                val next = row?.let { JSONObject(it.toString()) } ?: JSONObject().put("childId", child)
                next.put("name", title).put("notes", notes.trim()).put("date", date).put("photo", if (remove) "" else photo)
                    .put("evidence", if (evidence == "尝试过") "tried" else "observed")
                    .put("tag", if (topic == "自然观察") "感官" else topic)
                if (topic == "自然观察") next.put("observationFocus", topic) else next.remove("observationFocus")
                val before = ui.rows("observations")
                ui.save("observations", next)
                if (ui.rows("observations") !== before && ui.rows("observations").any { it.gId == next.gId && it.liveRecord }) {
                    ui.message("观察已保存"); saved(next)
                } else err = "未能确认保存，输入和已选照片仍保留。可以重试。"
            }
        }
    }
}
