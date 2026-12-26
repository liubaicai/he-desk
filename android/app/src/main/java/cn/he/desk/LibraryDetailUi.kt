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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import org.json.JSONObject

internal val detailInk = HouseStyle.ink
internal val detailSea = HouseStyle.sea
internal val detailPaper = HouseStyle.paper
internal val detailCream = HouseStyle.edge
internal val detailBlue = HouseStyle.tint
internal val detailPeach = Color(0xFFFCE6DB)
internal val detailRust = Color(0xFF984A37)
internal val JSONObject.retired get() = lib("lifecycle") in listOf("已送人", "已出售", "已退货")

@Composable internal fun ItemPaper(modifier: Modifier = Modifier, tint: Color = detailPaper, content: @Composable ColumnScope.() -> Unit) {
    CompositionLocalProvider(LocalContentColor provides detailInk) {
        HouseCard(modifier, tint, padding = 0.dp, gap = 0.dp, content = content)
    }
}

@Composable internal fun ItemTag(label: String, bg: Color = detailBlue, ink: Color = detailSea) {
    if (label.isNotBlank()) Text(label, Modifier.background(bg, RoundedCornerShape(HouseStyle.radius)).padding(horizontal = HouseStyle.gap, vertical = 3.dp),
        color = ink, style = HouseStyle.type(12, true))
}

@Composable internal fun ItemSummary(title: String, icon: ImageVector, hint: String = "", expanded: Boolean = false, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).heightIn(min = HouseStyle.action).padding(horizontal = HouseStyle.inset, vertical = 5.dp),
        horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(21.dp), tint = detailSea)
        Text(title, Modifier.weight(1f), style = HouseStyle.type(16, true), color = detailInk)
        if (hint.isNotBlank()) Box(Modifier.widthIn(max = 128.dp)) { ItemTag(hint) }
        Icon(if (expanded) Icons.Rounded.ExpandMore else Icons.Rounded.ChevronRight, null, tint = detailSea)
    }
}

@Composable internal fun ItemFold(title: String, icon: ImageVector, hint: String = "", initial: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    var expanded by rememberSaveable { mutableStateOf(initial) }
    ItemPaper {
        ItemSummary(title, icon, hint, expanded) { expanded = !expanded }
        if (expanded) Column(Modifier.padding(start = HouseStyle.inset, end = HouseStyle.inset, bottom = HouseStyle.inset), verticalArrangement = Arrangement.spacedBy(HouseStyle.gap), content = content)
    }
}

@Composable internal fun ItemSelect(label: String, value: String, values: List<String>, empty: String? = "全部", choose: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        Row(Modifier.fillMaxWidth().border(1.dp, detailCream, HouseStyle.shapes.small).clickable { open = true }
            .heightIn(min = HouseStyle.field).padding(horizontal = HouseStyle.inset, vertical = HouseStyle.gap),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            Text(label, style = HouseStyle.type(14, true))
            Text(value.ifBlank { empty.orEmpty() }, Modifier.weight(1f), color = detailSea, style = HouseStyle.type(15))
            Icon(Icons.Rounded.ExpandMore, null, tint = detailSea)
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            val choices = if (empty != null) listOf("") + values else values
            choices.distinct().forEach { v -> DropdownMenuItem(text = { Text(v.ifBlank { empty.orEmpty() }) },
                onClick = { choose(v); open = false }, trailingIcon = { if (value == v) Icon(Icons.Rounded.Check, null) }) }
        }
    }
}

@Composable internal fun ItemPhoto(path: String, label: String, modifier: Modifier, fabricFront: String? = null) {
    var zoom by rememberSaveable(path) { mutableStateOf(false) }
    Picture(path, modifier.clickable(onClickLabel = "放大$label") { zoom = true }, fabricFront)
    if (zoom) CaptureZoom(path, fabricFront) { zoom = false }
}

internal data class ItemPayment(val order: JSONObject?, val amount: Long?, val text: String)

internal fun LibraryNav.itemPayment(x: JSONObject): ItemPayment {
    if (!writable) return ItemPayment(null, null, "")
    val order = ui.itemCostOrder(kind, x) ?: return ItemPayment(null, null, when {
        !x.isNull("price") -> "${x.optLong("price").yuanLabel()} · 未计账"
        books -> "价格待补"
        else -> "未记账"
    })
    val lines = order.orderLines()
    val line = lines.find { it.lineKey == "$kind:${x.libId}" }
    val amount = if (line == null || order.optBoolean("gift")) null else line.cents ?: order.cents.takeIf { lines.size == 1 }
    return ItemPayment(order, amount, when {
        line == null && books -> "套装购买 · 不单独计账"
        order.optBoolean("gift") -> "礼物"
        amount != null -> amount.yuanLabel()
        order.cents != null -> if (x.libSet) "套装待分摊" else "单件待分摊"
        else -> "价格待补"
    })
}

@Composable internal fun LibraryNav.ItemArchive(x: JSONObject) {
    if (!writable || (books && x.libStock == "借出")) return
    LibRow {
        if (x.libArchived) HouseButton(if (books) "恢复到家中" else "恢复并复查尺码", primary = true) {
            val restored = x.libCopy().put("archived", false)
            restored.remove("archiveReason")
            if (books) restored.libStates("在家") else {
                if (restored.retired) restored.put("lifecycle", "在用").put("care", "收纳")
                restored.put("fit", "待复查").remove("fitCheckedAt")
            }
            save(kind, restored)
        }
        else LibConfirm(if (books) "归档图书" else "归档衣物", "将「${x.libName}」移入归档，历史记录保留。") {
            save(kind, x.libCopy().put("archived", true))
        }
        LibConfirm(if (books) "删除这册" else "删除衣物", "永久删除「${x.libName}」？此操作无法撤销。") {
            ui.remove(kind, x.libId)
            if (item(kind, x.libId) == null) pop()
        }
    }
}
