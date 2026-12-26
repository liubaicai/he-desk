package cn.he.desk

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import org.json.JSONObject

@Composable internal fun CaptureNewActions(ui: Desk, type: String = "") {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap, Alignment.CenterHorizontally)) {
        if (type != "books") CaptureButton("录入衣物", Modifier.widthIn(min = 101.dp), true) { ui.go("capture/garments") }
        if (type != "garments") CaptureButton("录入图书", Modifier.widthIn(min = 101.dp), type == "books") { ui.go("capture/books") }
    }
}

@Composable internal fun CaptureDrafts(ui: Desk, initial: String) {
    val all = ui.rows("drafts").filter { it.lib("kind") in setOf("garments", "books", "garmentedit") && !it.libArchived && !it.optBoolean("deleted") }
        .sortedByDescending { it.lib("updated").ifBlank { it.lib("created") } }
    var type by rememberSaveable { mutableStateOf(initial.takeIf { it in listOf("garments", "books") }.orEmpty()) }
    var manage by rememberSaveable { mutableStateOf(false) }
    val visible = all.filter { type.isBlank() || (it.lib("kind") == "books") == (type == "books") }
    val confirmed = ui.rows("garments").filterNot { it.libArchived || it.optBoolean("deleted") }.mapTo(mutableSetOf()) { it.libId }
    if (!ui.readOnly && all.isNotEmpty()) WebAction(if (manage) "完成" else "管理") { manage = !manage }
    CapturePage("录入草稿箱") {
        if (ui.readOnly) {
            CaptureLabel("当前角色不能查看录入草稿")
            CaptureButton("查看已入库衣物") { ui.go("garments") }
            return@CapturePage
        }
        HouseActionRow {
            CaptureButton("全部", actionCell(), type.isBlank(), small = true) { type = "" }
            CaptureButton("衣物", actionCell(), type == "garments", Icons.Outlined.Checkroom, small = true) { type = "garments" }
            CaptureButton("图书", actionCell(), type == "books", Icons.Outlined.MenuBook, small = true) { type = "books" }
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
            Icon(Icons.Outlined.Visibility, null, Modifier.size(19.dp), tint = capBrown)
            Column {
                CaptureLabel(if (visible.any { it.libId in confirmed }) "已入库的衣物可以直接查看。" else "未确认的草稿，还不会入库。", color = capBrown)
                CaptureNote(if (type.isBlank()) "${all.size} 份已保存草稿" else "${visible.size} 份 · 全部 ${all.size} 份", color = capBlue)
            }
        }
        if (manage && all.isNotEmpty()) CaptureNote("仅处理当前显示的草稿。丢弃前会单独确认，不会删除衣物或图书。")
        if (visible.isEmpty()) CaptureCard {
            Spacer(Modifier.height(19.dp))
            CaptureLabel(if (all.isEmpty()) "这里还没有可查看的草稿" else "当前类型没有草稿", Modifier.align(Alignment.CenterHorizontally))
            if (all.isEmpty()) CaptureNewActions(ui, type)
            else CaptureButton("查看全部草稿", Modifier.align(Alignment.CenterHorizontally), true) { type = "" }
            Spacer(Modifier.height(19.dp))
        }
        val queued = ui.rows(captureQueue).mapTo(mutableSetOf()) { it.libId }
        for (draft in visible) key(draft.libId) {
            DraftCard(ui, draft, manage, draft.libId in confirmed && draft.lib("kind") == "garments", draft.libId in queued)
        }
        var more by rememberSaveable { mutableStateOf(false) }
        CaptureCard(Modifier.clickable { more = !more }, capTint, HouseStyle.gap) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Icon(Icons.Outlined.Spa, null, Modifier.size(18.dp), tint = capBlue)
                CaptureNote("草稿会保留到你确认或主动清理。", Modifier.weight(1f), capBlue)
                Picture("/assets/decorations/prop-house-lamp-thumb.webp", Modifier.size(31.dp))
                Icon(if (more) Icons.Outlined.KeyboardArrowUp else Icons.Outlined.KeyboardArrowDown, null, tint = capBlue)
            }
            if (more) CaptureNote("草稿先保存在本机，连接家庭服务后同步。丢弃草稿不会删除已入库物品。")
        }
        if (all.isNotEmpty()) CaptureFold("拍照录入", "选择衣物或图书") { CaptureNewActions(ui) }
        HouseButton("查看素材任务", Modifier.align(Alignment.CenterHorizontally), compact = true) { ui.go("tasks/jobs") }
    }
}

@Composable private fun DraftCard(ui: Desk, draft: JSONObject, manage: Boolean, saved: Boolean, queued: Boolean) {
    val kind = draft.lib("kind")
    val edit = kind == "garmentedit"
    val book = kind == "books"
    val id = draft.libId
    val match = book && (draft.optBoolean("editionNeedsReview") || draft.lib("isbn").isNotBlank() && draft.lib("editionId").isBlank())
    val missing = !book && !edit && draft.lib("photo").isNotBlank() && draft.lib("back").isBlank()
    val photos = (if (book) bookPhotos else clothesPhotos).filterKeys { draft.lib(it).isNotBlank() }
    val phone = ui.store.addresses().isEmpty()
    val task = if (phone) ui.rows(phoneJobs).firstOrNull { it.lib("target") == id && it.lib("status") in setOf("queued", "running", "needs_review", "failed") && it.phoneDetail(draft).optBoolean("inputsCurrent") } else null
    val storage = if (phone) "本机已保存" else if (ui.store.isPending("drafts", id)) "本机已保存 · 待同步" else "已保存"
    val status = when { queued -> "待提交"; task != null -> when (task.lib("status")) { "needs_review" -> "待确认"; "failed" -> "处理失败"; else -> "手机处理中" }; saved -> "已入库 · 保留草稿"; match -> "待选择版本"; missing -> "待补背面"; else -> "未提交" }
    val primary = when { queued || task != null -> "查看任务"; saved -> "查看原衣物"; match -> "查看候选"; missing -> "继续拍照"; book -> "继续录入"; else -> "继续确认" }
    val name = draft.lib("name").ifBlank { "未命名草稿" }
    var discard by remember { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    if (discard && !queued) AlertDialog(onDismissRequest = { discard = false }, title = { Text("丢弃这份草稿？") },
        text = { Text("$name\n同步后其他设备也会移除此草稿，不会删除已入库物品。") },
        confirmButton = { TextButton({ discard = false; ui.remove("drafts", id) }) { Text("丢弃") } },
        dismissButton = { TextButton({ discard = false }) { Text("保留") } })
    CaptureCard(padding = HouseStyle.gap) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            Row(Modifier.weight(.84f), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                for (slot in if (book) listOf("photo") else listOf("photo", "back")) {
                    val photo = draft.lib(slot)
                    Box(Modifier.weight(1f).height(104.dp).background(Color(0xfffaeddf), RoundedCornerShape(9.dp)), contentAlignment = Alignment.Center) {
                        if (photo.isNotBlank()) Picture(photo, Modifier.fillMaxSize())
                        else CaptureNote(if (book) "未补封面" else "未补${clothesPhotos[slot]}", center = true)
                    }
                }
            }
            Column(Modifier.weight(1.16f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    CaptureLabel(name, Modifier.weight(1f))
                    if (!queued && !manage) IconButton({ menu = !menu }, Modifier.size(33.dp)) { Icon(Icons.Outlined.MoreHoriz, "管理草稿 $name", tint = capBrown) }
                }
                CaptureNote(status, Modifier.background(if (match || missing) Color(0xfffbe6d8) else capTint, RoundedCornerShape(10.dp)).padding(horizontal = 6.dp, vertical = 2.dp), capBlue)
                val label = when { edit -> "已有衣物的编辑草稿"; book -> "图书"; else -> "衣物" }
                CaptureNote("$label · " + draft.lib("updated").ifBlank { draft.lib("created").ifBlank { "更新时间未记录" } }.replace('T', ' ').take(16))
                CaptureNote("$storage · " + if (photos.isEmpty()) "还未添加照片" else "${photos.size} 张照片（${photos.values.joinToString("、")}）")
                CaptureButton("$primary ›", primary = true, small = true) {
                    when {
                        queued -> ui.go("tasks/jobs")
                        task != null -> ui.go("tasks/job/${task.libId}")
                        saved -> ui.go("garments/detail/$id")
                        edit -> ui.go("garments/edit/${draft.lib("garmentId")}")
                        missing -> openCapture(ui, kind, id, slot = "back")
                        else -> openCaptureReview(ui, kind, id, match)
                    }
                }
                if (!queued && (manage || menu)) Row {
                    if (!saved) TextButton({
                        when {
                            edit -> openCapture(ui, "garments", draft.lib("garmentId"), true)
                            missing -> openCaptureReview(ui, kind, id)
                            else -> openCapture(ui, kind, id)
                        }
                    }) { Text(if (missing) "查看草稿" else "补拍") }
                    TextButton({ discard = true }) { Text("丢弃", color = MaterialTheme.colorScheme.error) }
                }
            }
        }
    }
}
