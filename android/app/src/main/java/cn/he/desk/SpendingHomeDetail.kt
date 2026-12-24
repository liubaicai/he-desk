package cn.he.desk

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import java.util.UUID
import org.json.JSONObject

internal data class RefundBudget(val id: String, val name: String, val limit: Long)
internal fun refundBudgets(order: JSONObject, editing: JSONObject?): List<RefundBudget> {
    val other = order.refundRows().filter { it.gText("key") != editing.gText("key") }
    val remaining = (order.cents ?: 0L) - other.sumOf { it.cents ?: 0L }
    val lines = order.gList("lines")
    return buildList {
        if (lines.isEmpty() || editing?.isNull("lineId") == true) add(RefundBudget("", "整笔购买", remaining.coerceAtLeast(0L)))
        for (line in lines) {
            val used = other.filter { it.gText("lineId") == line.lineKey }.sumOf { it.cents ?: 0L }
            add(RefundBudget(line.lineKey, line.gText("name"), minOf(remaining, (line.cents ?: 0L) - used).coerceAtLeast(0L)))
        }
    }
}

private val refundColor = HouseStyle.danger

@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun PurchaseDetail(ui: Desk, order: JSONObject, focus: String, inventory: Map<String,List<JSONObject>>, edit: () -> Unit, back: () -> Unit) {
    WebAction("编辑",edit)
    val history = order.refundRows()
    val problem = order.refundIssue(history)
    val total = history.sumOf { it.cents ?: 0L }
    val gift = order.optBoolean("gift")
    val paid = order.cents.takeUnless { gift }
    val net = paid?.takeIf { problem == null }?.minus(total)
    val budgets = refundBudgets(order,null)
    val remaining = minOf(net ?: 0L,budgets.sumOf { it.limit })
    val lines = order.orderLines()
    val first = lines.firstOrNull()
    val book = inventory["books"]?.find { first.gText("kind") == "books" && first?.gId == it.gId }
    var panel by rememberSaveable { mutableStateOf(false) }
    var selected by rememberSaveable { mutableStateOf("") }
    var editing by rememberSaveable { mutableStateOf("") }
    var highlighted by rememberSaveable { mutableStateOf(focus) }
    var deleting by remember { mutableStateOf<JSONObject?>(null) }
    val scroll = remember { BringIntoViewRequester() }
    fun open(line: String = "", refund: String = "") { selected = line; editing = refund; panel = true }
    BackHandler(panel) { panel = false }
    Box(Modifier.fillMaxWidth().heightIn(min = 103.dp)) {
        Picture("/assets/decorations/m36-purchase-shelf-original.webp",Modifier.align(Alignment.BottomEnd).size(95.dp,53.dp))
        Row(Modifier.fillMaxWidth().align(Alignment.Center).padding(horizontal = 7.dp,vertical = 4.dp),verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(9.dp)) {
            val cover = costPhoto(order,inventory)
            GrowthPhoto(cover,Modifier.fillMaxWidth(.27f).height(82.dp).rotate(-6f).then(if (cover.startsWith("/assets/icons/"))
                Modifier.background(Color(0xfffaeee0),RoundedCornerShape(8.dp)).padding(19.dp) else Modifier))
            Column(Modifier.weight(1f).padding(end = 32.dp),verticalArrangement = Arrangement.spacedBy(5.dp)) {
                SpendText(order.gText("name"),20,spendInk,true)
                if (book.gText("format") == "set" && book.gText("setCount").isNotEmpty()) SpendText("${book.gText("setCount")} 册",13,spendTeal,true)
                SpendText("购买日期：${order.gText("date").costDate()}",13,spendTan)
                if (order.gText("channel").isNotEmpty()) SpendText("渠道：${order.gText("channel")}",12,spendTan)
            }
        }
    }
    SpendCard(gap = 4) {
        val price = when { gift -> "礼物"; paid != null -> paid.cash(); order.isNull("amount") -> "待补"; else -> "待核对" }
        SpendingTotals(listOf("实付" to price,"累计退款" to if (problem == null) total.cash() else "待核对",
            "净投入" to when { problem != null -> "待核对"; net == null -> "—"; else -> net.cash() }),detail = true)
        if (net != null) Row(verticalAlignment = Alignment.CenterVertically) {
            fun fmt(value: Long) = value.cash().removePrefix("¥").replace(",","")
            Picture("/assets/decorations/m36-purchase-books-original.webp",Modifier.size(53.dp,34.dp))
            SpendText("${fmt(paid)} − ${fmt(total)} = ${fmt(net)}",15,spendTeal,true,Modifier.weight(1f),true)
            Picture("/assets/decorations/m36-purchase-bearbook-original.webp",Modifier.size(57.dp,36.dp))
        }
        val meta = listOf(if (order.gText("beneficiary") == "shared") "家庭共享" else order.gText("beneficiaryName"),
            order.gText("discountNote"),order.gText("notes")).filter { it.isNotBlank() }
        if (meta.isNotEmpty()) SpendText(meta.joinToString(" · "),12,spendTan)
        if (order.gList("lines").isNotEmpty() && unallocated(order) > 0) SpendText("待分摊 ${unallocated(order).cash()}",13,spendTan)
    }
    lines.forEachIndexed { index,line ->
        val kind = line.gText("kind")
        val item = inventory[kind]?.find { it.gId == line.gId && !it.optBoolean("deleted") }
        val label = line.gText("name").ifBlank { item.gText("name").ifBlank { "原物品" } } + when {
            item == null -> " · 已移出库存"; !item.liveRecord -> " · 已归档"; else -> " ›"
        }
        SpendCard {
            Row(Modifier.fillMaxWidth().heightIn(min = HouseStyle.compact),verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                SpendText("关联物品",12,spendTan,true)
                SpendText((if (lines.size > 1) "${index+1}. " else "") + label,14,spendTeal,true,
                    Modifier.weight(1f).clickable(item != null) { ui.go("$kind/detail/${line.gId}") }.padding(vertical = 5.dp))
                if (order.has("lines")) SpendText(line.cents?.cash() ?: "待分摊",12,spendTan)
            }
            if (lines.size > 1 && problem == null && history.size < 100 && budgets.any { it.id == line.lineKey && it.limit > 0 }) {
                SpendButton("退此项",Modifier.align(Alignment.End)) { open(line.lineKey) }
            }
        }
    }
    SpendCard {
        PurchaseHeading("退款历史",Icons.Outlined.History)
        if (history.isEmpty()) SpendText("还没有退款。",14,spendTan,modifier = Modifier.fillMaxWidth().padding(HouseStyle.inset),center = true)
        history.sortedByDescending { it.gText("date") }.forEach { r ->
            val id = r.gText("key")
            val line = lines.find { it.lineKey == r.gText("lineId") }
            val active = id.isNotEmpty() && id == highlighted
            val note = listOf(line.gText("name"),r.gText("reason")).filter { it.isNotBlank() }.joinToString(" · ")
            val label = when { problem != null -> "历史退款"; r.cents == paid -> "全额退款"; else -> "部分退款" }
            val focusRow = remember { BringIntoViewRequester() }
            Column(Modifier.fillMaxWidth().bringIntoViewRequester(focusRow).background(if (active) Color(0xfffce6c9) else Color(0xfffdf1e9),RoundedCornerShape(HouseStyle.small)).padding(HouseStyle.gap),
                verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                SpendText("${r.gText("date").costDate()} · $label  ${r.cents?.cash() ?: "待核对"}",14,refundColor,true)
                if (note.isNotBlank()) SpendText(note,12,spendTan)
                if (id.matches(Regex("[a-zA-Z0-9_-]{1,64}"))) Row(Modifier.align(Alignment.End),horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    SpendButton("更正") { open(refund = id) }
                    SpendButton("删除") { deleting = r }
                }
            }
            LaunchedEffect(active) { if (active && !panel) focusRow.bringIntoView() }
        }
        if (problem != null) SpendText("退款有待核对，修正前不计入汇总。$problem",13,refundColor)
    }
    if (remaining > 0 && history.size < 100) HouseButton("＋ 添加退款   剩余可退 ${remaining.cash()}",Modifier.fillMaxWidth(),true) { open() }
    else SpendText(when {
        problem != null -> "请先核对历史退款，再添加退款。"
        gift -> "礼物不计入支出，不能退款。"
        paid == null -> "请先补记实付金额，不能对未知价格退款。"
        history.size >= 100 -> "每笔订单最多 100 次退款。"
        paid > total -> "请先分摊购买行金额，再记录对应退款。"
        else -> "没有剩余可退实付。"
    },14,refundColor,modifier = Modifier.fillMaxWidth().background(Color(0xfffbe8da),RoundedCornerShape(12.dp)).padding(10.dp))
    if (panel) key(editing,selected) {
        SpendCard(Modifier.bringIntoViewRequester(scroll)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                SpendText(if (editing.isBlank()) "添加退款" else "更正退款",17,spendInk,true,Modifier.weight(1f))
                SpendButton("关闭") { panel = false }
            }
            RefundEditor(ui,order,editing,selected) { highlighted = it; panel = false }
        }
        LaunchedEffect(Unit) { scroll.bringIntoView() }
    }
    PurchaseFold("更多操作",Icons.Outlined.Tune,true) {
        HouseButton("删除购买",compact = true) { deleting = order }
        SpendText("从统计中移除这笔购买及其所有退款，保留关联的库存与阅读记录。",13,spendTan)
    }
    SpendText(if (order.optBoolean("demo")) "演示数据" else "仅记录退款，不会向商家发起退款",12,spendTan,modifier = Modifier.fillMaxWidth(),center = true)
    deleting?.let { target ->
        val deleteOrder = target.has("id") && !target.has("key")
        val action = if (deleteOrder) "删除购买" else "删除退款"
        AlertDialog(onDismissRequest = { deleting = null },title = { Text("确认$action？") },
            text = { Text(if (deleteOrder) "删除「${target.gText("name")}」及其所有退款，保留关联的库存与阅读记录。" else "${target.gText("date")} · ${target.cents.cash()}") },
            confirmButton = { SpendButton(action) {
                deleting = null
                val before = ui.rows("purchases")
                if (deleteOrder) {
                    if (target.toString() != order.toString()) ui.message("订单已变化，请重新核对。")
                    else {
                        ui.remove("purchases",order.gId)
                        if (before !== ui.rows("purchases") && ui.rows("purchases").none { it.gId == order.gId }) back()
                    }
                } else if (history.none { it.toString() == target.toString() }) ui.message("退款已变化，请重新核对。")
                else {
                    ui.refund(order,target.gText("key"),null)
                    if (before !== ui.rows("purchases")) panel = false
                }
            } }, dismissButton = { SpendButton("取消") { deleting = null } })
    }
}

@Composable
private fun RefundEditor(ui: Desk, order: JSONObject, refundKey: String, selected: String, done: (String) -> Unit) {
    val revision = rememberSaveable { order.optLong("_rev") }
    val editing = order.refundRows().find { it.gText("key") == refundKey }
    val key = rememberSaveable { refundKey.ifEmpty { UUID.randomUUID().toString() } }
    val budgets = refundBudgets(order,editing).filter { it.limit > 0 || editing != null && it.id == editing.gText("lineId") }
    if (budgets.isEmpty() || selected.isNotEmpty() && budgets.none { it.id == selected } || refundKey.isNotBlank() && editing == null) {
        SpendText("没有可退款的购买行，或该行已变化。请先核对实付或分摊。",14,refundColor)
        return
    }
    var lineId by rememberSaveable { mutableStateOf(if (editing != null) editing.gText("lineId") else selected.ifBlank { budgets.first().id }) }
    var date by rememberSaveable { mutableStateOf(editing.gText("date")) }
    var amount by rememberSaveable { mutableStateOf(editing?.cents.priceInput()) }
    var reason by rememberSaveable { mutableStateOf(editing.gText("reason")) }
    val labels = budgets.mapIndexed { i,b -> "${i+1}. ${b.name} · 可退 ${b.limit.cash()}" }
    val index = budgets.indexOfFirst { it.id == lineId }
    val max = budgets.getOrNull(index)?.limit ?: 0L
    SpendSelect("购买行",labels.getOrNull(index) ?: "请重新选择",labels) { lineId = budgets[labels.indexOf(it)].id }
    SpendField("退款金额（元）",amount,"0.00",14,money = true) { amount = it }
    SpendButton("退回剩余 ${max.cash()}",enabled = max > 0) { amount = max.priceInput() }
    SpendDate("实际退款日期",date,false) { date = it }
    SpendField("退款原因",reason,"例如：退回一本书（可留空）",200) { reason = it }
    HouseButton("保存退款",Modifier.fillMaxWidth(),true) {
        val value = parseYuan(amount)
        when {
            order.optLong("_rev") != revision -> ui.message("订单已更新，请返回核对后再操作。")
            value == null || value <= 0L || value > max -> ui.message("请输入大于零且不超过可退金额的数值。")
            !date.isHouseDate() -> ui.message("请核对实际退款日期。")
            else -> {
                val body = JSONObject().put("amount",value).put("date",date).put("reason",reason.trim())
                    .put("lineId",if (lineId.isEmpty()) JSONObject.NULL else lineId).put("intent",if (editing == null) "new" else "edit")
                val next = order.refundRows().filter { it.gText("key") != key } + JSONObject(body.toString()).put("key",key)
                val issue = order.refundIssue(next)
                if (issue != null) ui.message(issue) else {
                    val before = ui.rows("purchases")
                    ui.refund(order,key,body)
                    if (before !== ui.rows("purchases")) done(key)
                }
            }
        }
    }
}
