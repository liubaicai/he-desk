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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONObject

internal val detailInk = Color(0xFF473B33)
internal val detailSea = Color(0xFF275466)
internal val detailPaper = Color(0xFFFFF9F2)
internal val detailCream = Color(0xFFEEDBC9)
internal val detailBlue = Color(0xFFE2EFF3)
internal val detailPeach = Color(0xFFFCE6DB)
internal val detailRust = Color(0xFF984A37)
internal val JSONObject.retired get() = lib("lifecycle") in listOf("已送人", "已出售", "已退货")

@Composable internal fun ItemPaper(modifier: Modifier = Modifier, tint: Color = detailPaper, content: @Composable ColumnScope.() -> Unit) {
    Surface(modifier.fillMaxWidth(), shape = RoundedCornerShape(16.dp), color = tint, contentColor = detailInk,
        border = BorderStroke(1.dp, detailCream), shadowElevation = 2.dp) { Column(content = content) }
}

@Composable internal fun ItemTag(label: String, bg: Color = detailBlue, ink: Color = detailSea) {
    if (label.isNotBlank()) Text(label, Modifier.background(bg, RoundedCornerShape(16.dp)).padding(horizontal = 7.dp, vertical = 3.dp),
        color = ink, fontSize = 12.sp, lineHeight = 15.sp, fontWeight = FontWeight.SemiBold)
}

@Composable internal fun ItemSummary(title: String, icon: ImageVector, hint: String = "", expanded: Boolean = false, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).heightIn(min = 46.dp).padding(horizontal = 11.dp, vertical = 5.dp),
        horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(21.dp), tint = detailSea)
        Text(title, Modifier.weight(1f), fontWeight = FontWeight.Bold, fontSize = 15.sp, color = detailInk)
        if (hint.isNotBlank()) Box(Modifier.widthIn(max = 128.dp)) { ItemTag(hint) }
        Icon(if (expanded) Icons.Rounded.ExpandMore else Icons.Rounded.ChevronRight, null, tint = detailSea)
    }
}

@Composable internal fun ItemFold(title: String, icon: ImageVector, hint: String = "", initial: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    var expanded by rememberSaveable { mutableStateOf(initial) }
    ItemPaper {
        ItemSummary(title, icon, hint, expanded) { expanded = !expanded }
        if (expanded) Column(Modifier.padding(start = 12.dp, end = 12.dp, bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(7.dp), content = content)
    }
}

@Composable internal fun ItemSelect(label: String, value: String, values: List<String>, empty: String? = "全部", choose: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        Row(Modifier.fillMaxWidth().clickable { open = true }.heightIn(min = 45.dp).padding(vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(label, fontWeight = FontWeight.Medium)
            Text(value.ifBlank { empty.orEmpty() }, Modifier.weight(1f), color = detailSea)
            Icon(Icons.Rounded.ExpandMore, null, tint = detailSea)
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            val choices = if (empty != null) listOf("") + values else values
            choices.distinct().forEach { v -> DropdownMenuItem(text = { Text(v.ifBlank { empty.orEmpty() }) },
                onClick = { choose(v); open = false }, trailingIcon = { if (value == v) Icon(Icons.Rounded.Check, null) }) }
        }
    }
}

@Composable internal fun ItemPhoto(path: String, label: String, modifier: Modifier) {
    var zoom by rememberSaveable(path) { mutableStateOf(false) }
    Picture(path, modifier.clickable(onClickLabel = "放大$label") { zoom = true })
    if (zoom) CaptureZoom(path) { zoom = false }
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
        if (x.libArchived) Button({
            val restored = x.libCopy().put("archived", false)
            restored.remove("archiveReason")
            if (books) restored.libStates("在家") else {
                if (restored.retired) restored.put("lifecycle", "在用").put("care", "收纳")
                restored.put("fit", "待复查").remove("fitCheckedAt")
            }
            save(kind, restored)
        }) { Text(if (books) "恢复到家中" else "恢复并复查尺码") }
        else LibConfirm(if (books) "归档图书" else "归档衣物", "将「${x.libName}」移入归档，历史记录保留。") {
            save(kind, x.libCopy().put("archived", true))
        }
        LibConfirm(if (books) "删除这册" else "删除衣物", "永久删除「${x.libName}」？此操作无法撤销。") {
            ui.remove(kind, x.libId)
            if (item(kind, x.libId) == null) pop()
        }
    }
}
