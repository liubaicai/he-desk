package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import org.json.JSONObject
import java.util.UUID

private fun LibraryNav.duplicateGarment(x: JSONObject) {
    if (!writable || x.libArchived || x.retired) return
    val actor = ui.store.session().optJSONObject("account")?.libId.orEmpty().ifBlank { "local" }
    val pending = rows("drafts").find { it.lib("kind") == kind && it.lib("copiedFromGarment") == x.libId &&
        it.lib("copyActor") == actor && it.lib("childId") == child && item(kind, it.libId) == null }
    if (pending != null) return openCapture(ui, kind, pending.libId)
    val draft = JSONObject().put("id", UUID.randomUUID().toString()).put("kind", kind).put("childId", child)
        .put("copiedFromGarment", x.libId).put("copyActor", actor).put("created", LibraryRules.today()).put("updated", LibraryRules.today())
    for (k in listOf("name", "category", "color", "size", "season", "material", "weight", "pattern")) {
        if (x.lib(k).isNotBlank()) draft.put(k, x.lib(k))
    }
    save("drafts", draft, false)
    if (item("drafts", draft.libId) != null) openCapture(ui, kind, draft.libId)
}

@Composable private fun LibraryNav.GarmentHero(x: JSONObject) {
    var rear by rememberSaveable { mutableStateOf(false) }
    val slot = if (rear) "back" else "photo"
    val side = if (rear) "背面" else "正面"
    val image = x.wardrobeImage(rear)
    val fabricFront = if (rear) x.optJSONObject("modelVersion")?.backColorReference(x.wardrobeImage(), image) else null
    Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Brush.radialGradient(listOf(Color(0xFFFFF5E9), Color(0xFFF8E5CB))))) {
        Picture("/assets/decorations/m12-cabinet-original.webp", Modifier.align(Alignment.TopStart).fillMaxWidth(.16f).height(181.dp))
        Picture("/assets/decorations/m12-basket-original.webp", Modifier.align(Alignment.BottomEnd).size(37.dp, 79.dp))
        Row(Modifier.fillMaxWidth().padding(top = 7.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(.54f).padding(start = 40.dp).height(174.dp).border(4.dp, Color(0xFFD9AD79), RoundedCornerShape(10.dp)), contentAlignment = Alignment.Center) {
                Picture("/assets/decorations/m12-rail-original.webp", Modifier.align(Alignment.TopCenter).fillMaxWidth().height(24.dp))
                if (image.isNotBlank()) ItemPhoto(image, side, Modifier.fillMaxSize().padding(start = 6.dp, end = 6.dp, top = 22.dp, bottom = 5.dp), fabricFront)
                else Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(Icons.Rounded.PhotoCamera, null, tint = detailSea)
                    Text("暂无${side}照片", style = HouseStyle.type(13))
                    if (writable && !x.libArchived) TextButton({ openCapture(ui, kind, id, true, slot = slot) }) { Text("补拍$side") }
                }
            }
            Column(Modifier.weight(.46f).padding(horizontal = 9.dp, vertical = 8.dp)) {
                Picture("/assets/decorations/m12-name-rays-original.webp", Modifier.size(24.dp, 13.dp).align(Alignment.CenterHorizontally))
                Text(x.libName, style = HouseStyle.type(20, true), color = detailInk)
                Picture("/assets/decorations/m12-name-stroke-original.webp", Modifier.size(45.dp, 7.dp))
                Spacer(Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                    for (back in listOf(false, true)) HouseChip(if (back) "背面" else "正面", back == rear, Modifier.weight(1f)) { rear = back }
                }
                if (image.isNotBlank()) Text(if (rear && x.optJSONObject("modelVersion")?.optBoolean("inferBack") == true) "背面为推断示意" else "点按图片放大", Modifier.padding(top = HouseStyle.gap), color = detailInk, style = HouseStyle.type(12))
                if (x.retired) ItemTag(x.lib("lifecycle"), detailPeach, detailRust)
            }
        }
    }
}

@Composable private fun LibraryNav.GarmentCare(x: JSONObject) {
    val care = x.lib("care")
    val next = when (care) { "可穿" -> "待洗"; "待洗" -> "晾晒"; else -> "可穿" }
    var undo by remember { mutableStateOf<Pair<String, String>?>(null) }
    LaunchedEffect(undo) { delay(6000); undo = null }
    ItemPaper {
        Row(Modifier.fillMaxWidth().padding(horizontal = HouseStyle.inset, vertical = HouseStyle.gap), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            Box(Modifier.size(43.dp).clipToBounds()) {
                Picture("/assets/decorations/m12-care-original.webp", Modifier.wrapContentHeight(Alignment.Top, unbounded = true).size(43.dp, 86.dp))
            }
            Column(Modifier.weight(1f)) {
                Text("洗护状态", style = HouseStyle.type(13))
                if (care == "可穿") ItemTag("✓ 可穿", Color(0xFFE0EACD), Color(0xFF315D36)) else ItemTag(care.ifBlank { "待确认" }, detailCream, detailInk)
            }
            if (writable && !x.retired) {
                val last = undo
                if (last != null && last.second == x.toString()) HouseButton("撤销", compact = true) {
                    undo = null
                    save(kind, x.libCopy().put("care", last.first), false)
                }
                else HouseAction(compact = true, onClick = {
                    val changed = x.libCopy().put("care", next)
                    save(kind, changed, false)
                    val latest = item()
                    if (latest?.lib("care") == next) undo = care to latest.toString()
                }) {
                    Text("改为$next"); Icon(Icons.Rounded.ChevronRight, null, Modifier.size(17.dp))
                }
            }
        }
    }
}

@Composable internal fun LibraryNav.GarmentDetail(x: JSONObject) {
    val edit = writable && !x.libArchived
    val fit = x.lib("fit").ifBlank { "待复查" }
    val wear = rows("wear").count { id in it.libIds() }
    val outfits = rows("outfits").count { id in it.libIds() }
    val payment = itemPayment(x)
    var dialog by rememberSaveable { mutableStateOf("") }
    var more by rememberSaveable { mutableStateOf(x.retired) }
    if (edit) WebAction("编辑") { open("edit", id) }
    GarmentHero(x)
    if (x.libArchived) {
        Text("已归档 · ${x.libLine("category", "archiveReason", "archivedOn", "size", "fit", "care")}")
        ItemPaper { ItemSummary("查看穿着记录", Icons.Rounded.Assignment, "${wear}次") { open("wearHistory", id) } }
        if (x.lib("label").isNotBlank()) ItemPhoto(x.lib("label"), "标签", Modifier.fillMaxWidth().height(94.dp))
        ItemArchive(x)
        return
    }
    ItemPaper {
        Row(Modifier.fillMaxWidth().heightIn(min = HouseStyle.action).padding(horizontal = HouseStyle.gap), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Rounded.Straighten, null, Modifier.size(19.dp), tint = detailSea)
            Text("尺码 ${x.lib("size").ifBlank { "待补" }}", Modifier.widthIn(max = 88.dp), style = HouseStyle.type(14, true))
            Text("·"); Icon(Icons.Rounded.Checkroom, null, Modifier.size(19.dp), tint = detailSea)
            Text(fit, Modifier.clickable(enabled = edit && !x.retired) { dialog = "合身复查" }.padding(vertical = HouseStyle.inset), style = HouseStyle.type(14, true))
            Text("·"); Icon(Icons.Rounded.Spa, null, Modifier.size(19.dp), tint = detailSea)
            Text(x.lib("season").ifBlank { "待确认" }, style = HouseStyle.type(14, true))
        }
    }
    GarmentCare(x)
    val version = x.optJSONObject("modelVersion")
    val categorized = x.lib("category") in LibraryRules.categories && x.lib("category") != "其他"
    val model = version != null || x.lib("model").isNotBlank() || x.lib("template").isNotBlank() || categorized
    ItemPaper(tint = detailBlue) {
        Row(Modifier.fillMaxWidth().clickable { ui.go("model/$id") }.padding(horizontal = HouseStyle.inset, vertical = HouseStyle.gap), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            Icon(Icons.Rounded.ViewInAr, null, tint = detailSea)
            Column(Modifier.weight(1f)) {
                Text(when { version != null -> "3D衣物已就绪"; model -> "3D模板可预览"; else -> "3D衣物验收" }, style = HouseStyle.type(16, true), color = detailSea)
                Text(when { version != null -> "已启用 ${version.lib("tag")}"; model -> "模板示意，不是照片建模"; else -> "不改变衣物的可穿状态" }, color = detailSea, style = HouseStyle.type(13))
            }
            Picture("/assets/decorations/prop-wood-pedestal.webp", Modifier.size(52.dp, 32.dp).align(Alignment.Bottom))
            Icon(Icons.Rounded.ChevronRight, null, tint = detailSea)
        }
    }
    if (writable) ItemPaper {
        Row(Modifier.fillMaxWidth().clickable { ui.openItemCost(kind, x) }.heightIn(min = HouseStyle.action).padding(horizontal = HouseStyle.inset),
            horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Rounded.ShoppingCart, null, Modifier.size(20.dp), tint = detailSea)
            Text("购买摘要", style = HouseStyle.type(16, true))
            Text(listOf(payment.text, payment.order?.lib("date").orEmpty()).filter(String::isNotBlank).joinToString(" · "), color = detailRust, style = HouseStyle.type(13), modifier = Modifier.weight(1f))
            if (payment.order == null) Text("登记", color = detailSea, style = HouseStyle.type(13, true))
        }
    }
    ItemPaper {
        ItemSummary("穿着记录", Icons.Rounded.Assignment, "${wear}次") { open("wearHistory", id) }
        HorizontalDivider(color = detailCream)
        ItemSummary("所属搭配", Icons.Rounded.Checkroom, "${outfits}套") { open("outfits", id) }
        HorizontalDivider(color = detailCream)
        ItemSummary("更多管理", Icons.Rounded.Settings, expanded = more) { more = !more }
        if (more) Column(Modifier.padding(horizontal = HouseStyle.inset), verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            Text(x.libLine("category", "color", "material", "pattern", "weight", "fitCheckedAt", "notes"))
            for ((k, title) in mapOf("lengthCm" to "衣长", "chestCm" to "胸宽", "sleeveCm" to "袖长")) if (x.lib(k).isNotBlank()) Text("$title ${x.lib(k)} cm")
            if (x.lib("label").isNotBlank()) ItemPhoto(x.lib("label"), "标签", Modifier.fillMaxWidth().height(94.dp))
            if (edit) {
                LibRow {
                    if (!x.retired) TextButton({ dialog = "修改洗护" }) { Text("修改洗护") }
                    TextButton({ dialog = "衣物去向" }) { Text("变更去向") }
                    if (!x.retired) TextButton({ open("wear", "new:$id") }) { Text("记一次穿着") }
                }
                LibRow {
                    if (!x.retired) TextButton({ duplicateGarment(x) }) { Text("复制资料录入下一件") }
                    TextButton({ openCapture(ui, kind, id, true, slot = if (x.lib("photo").isBlank()) "photo" else "back") }) { Text("补拍照片") }
                }
                ItemArchive(x)
            }
        }
    }
    val canDress = x.libWearable && categorized
    val canTry = x.lib("lifecycle").ifBlank { "在用" } == "在用" && (canDress || model && x.lib("care") in listOf("", "可穿") && x.lib("fit") in listOf("", "合身"))
    if (x.retired) HouseButton("在收藏箱查看") { open("archive") }
    if (!canDress) {
        Text(when { x.retired -> "这件衣物已退出在用库存，不参与试穿和搭配。"; canTry -> "可试穿，搭配前请核对状态"; !categorized -> "类别待确认，暂不能用于搭配"; else -> "暂不能用于试穿和搭配 · ${x.libLine("fit", "care")}" })
        if (edit && !x.retired) HouseButton("核对衣物状态") { open("edit", id) }
    }
    if (canTry) HouseActionRow {
        HouseAction(actionCell(), primary = true, onClick = { ui.go("tryon/$id") }) { Icon(Icons.Rounded.Checkroom, null); Text("去试穿") }
        if (edit && canDress) HouseAction(actionCell(), onClick = { open("outfit", "new:$id") }) { Icon(Icons.Rounded.Layers, null); Text("加入搭配") }
    }
    if (edit && dialog.isNotBlank()) AlertDialog(onDismissRequest = { dialog = "" }, title = { Text(dialog) }, text = {
        Column {
            if (dialog == "衣物去向") {
                Text("送人、出售或退货后不再推荐试穿。购买和历史仍保留，退款请在购买记录中另记。改回在用时会先设为待复查和收纳。")
                for (state in listOf("在用", "已送人", "已出售", "已退货")) TextButton({
                    val changed = x.libCopy().put("lifecycle", state)
                    if (state == "在用" && x.retired) changed.put("fit", "待复查").put("care", "收纳").remove("fitCheckedAt")
                    save(kind, changed, false); dialog = ""
                }, enabled = state != x.lib("lifecycle").ifBlank { "在用" }) { Text(state) }
            } else CareActions(x)
        }
    }, confirmButton = { TextButton({ dialog = "" }) { Text("完成") } })
}
