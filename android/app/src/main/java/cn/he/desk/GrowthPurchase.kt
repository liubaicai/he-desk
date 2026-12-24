package cn.he.desk

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject

internal fun unallocated(row: JSONObject) = (row.cents ?: 0L) - row.orderLines().sumOf { it.cents ?: 0L }

// A purchase of an entire set also occupies the individual physical copies.
internal fun costCandidates(inventory: Map<String, List<JSONObject>>, orders: List<JSONObject>, editing: String): List<JSONObject> {
    val sets = inventory["books"].orEmpty().filter { !it.optBoolean("deleted") && it.gText("format") == "set" }
        .associate { b -> b.gId to b.gList("members").map { it.gText("bookId") } }
    val members = sets.values.flatten().toSet()
    val claimed = mutableSetOf<String>()
    for (order in orders) if (!order.optBoolean("deleted") && order.gId != editing) {
        for (line in order.orderLines()) {
            claimed += line.lineKey
            if (line.gText("kind") == "books") sets[line.gId]?.forEach { claimed += "books:$it" }
        }
    }
    return inventory.flatMap { (kind, rows) ->
        rows.filter { item -> item.liveRecord && "$kind:${item.gId}" !in claimed &&
            (kind != "books" || item.gId !in members && sets[item.gId].orEmpty().none { "books:$it" in claimed })
        }.map { item -> JSONObject().put("kind", kind).put("id", item.gId).put("name", item.gText("name").ifBlank { "未命名物品" })
            .put("category", if (kind == "books") "图书" else "衣物").put("demo", item.optBoolean("demo")) }
    }
}

private data class Allocation(val line: JSONObject, val value: String)
private val allocationsSaver = listSaver<List<Allocation>,String>(
    save = { list -> list.flatMap { listOf(it.line.toString(),it.value) } },
    restore = { list -> list.chunked(2).map { Allocation(JSONObject(it[0]),it[1]) } })
private val entryInk = Color(0xff382721)

@Composable
internal fun PurchaseHeading(label: String, icon: ImageVector, modifier: Modifier = Modifier) {
    Row(modifier,verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(7.dp)) {
        Icon(icon,null,Modifier.size(21.dp),Color(0xff9d5a2f))
        SpendText(label,15,entryInk,true)
    }
}

@Composable
internal fun PurchaseFold(label: String, icon: ImageVector, initial: Boolean, body: @Composable ColumnScope.() -> Unit) {
    var open by rememberSaveable { mutableStateOf(initial) }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(11.dp)).background(Color(0xfffae6d8))) {
        Row(Modifier.fillMaxWidth().heightIn(min = 45.dp).clickable { open = !open }.padding(horizontal = 10.dp),
            verticalAlignment = Alignment.CenterVertically) {
            PurchaseHeading(label,icon,Modifier.weight(1f))
            Icon(if (open) Icons.Outlined.KeyboardArrowUp else Icons.Outlined.KeyboardArrowDown,null,Modifier.size(19.dp),entryInk)
        }
        if (open) Column(Modifier.padding(9.dp),verticalArrangement = Arrangement.spacedBy(8.dp),content = body)
    }
}

@Composable
private fun PurchaseHero(category: String, line: JSONObject?, item: JSONObject?, count: Int, select: () -> Unit) {
    val shape = RoundedCornerShape(17.dp)
    Box(Modifier.fillMaxWidth().heightIn(min = 92.dp).clip(shape).background(Color(0xfffff8ef)).border(4.dp,Color(0xfff7dfcd),shape)) {
        Picture("/assets/decorations/m35-ground-original.webp",Modifier.align(Alignment.BottomEnd).width(106.dp).height(32.dp))
        Row(Modifier.fillMaxWidth().align(Alignment.Center).padding(horizontal = 12.dp,vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val photo = item.gText("photo")
            val cover = Modifier.fillMaxWidth(.29f).height(74.dp).rotate(-6f).clip(RoundedCornerShape(8.dp))
            if (photo.isNotBlank()) GrowthPhoto(photo,cover) else Picture("/assets/icons/${if (line.gText("kind") == "garments") "wallet" else "book-set"}-96x96.png",
                cover.background(Color(0xfff7e7d8)).padding(17.dp))
            Column(Modifier.weight(1f),verticalArrangement = Arrangement.spacedBy(4.dp)) {
                SpendText(if (line == null) "未关联库存" else "已关联$category",11,spendInk,true,
                    Modifier.background(Color(0xffe3edf0),RoundedCornerShape(16.dp)).padding(horizontal = 8.dp,vertical = 2.dp))
                val extra = when { count > 1 -> " 等 $count 件"; item.gText("format") == "set" && item.gText("setCount").isNotEmpty() -> " · 共${item.gText("setCount")}册"; else -> "" }
                SpendText(line.gText("name").ifBlank { "选择一件或多件物品" } + extra,16,entryInk,true)
            }
            SpendButton(if (line == null) "选择 ›" else "更换 ›",height = 44,action = select)
        }
    }
}

@Composable
internal fun PurchaseEditor(ui: Desk, order: JSONObject?, inventory: Map<String, List<JSONObject>>, seed: JSONObject?,
                            initialCategory: String, done: () -> Unit, saved: (JSONObject) -> Unit = { done() }) {
    val snapshot = rememberSaveable { order?.toString().orEmpty() }
    val old = remember { snapshot.takeIf { it.isNotBlank() }?.let { JSONObject(it) } }
    val child = rememberSaveable { ui.childId }
    val nickname = rememberSaveable { ui.home().gText("nickname").ifBlank { "宝贝" } }
    val priorChild = old.gText("beneficiary") == "child"
    val childName = if (priorChild) old.gText("beneficiaryName").ifBlank { nickname } else nickname
    val original = old?.orderLines() ?: listOfNotNull(seed)
    var category by rememberSaveable { mutableStateOf((old ?: seed).gText("category").ifBlank { initialCategory.ifBlank { "衣物" } }) }
    var name by rememberSaveable { mutableStateOf(old.gText("name")) }
    var source by rememberSaveable { mutableStateOf(when { old?.optBoolean("gift") == true -> "礼物"; old != null && old.cents == null -> "价格未知"; else -> "购买" }) }
    var amount by rememberSaveable { mutableStateOf(old?.cents.priceInput()) }
    var date by rememberSaveable { mutableStateOf(old.gText("date").takeIf { it.isHouseDate() }.orEmpty()) }
    var channel by rememberSaveable { mutableStateOf(old.gText("channel")) }
    var discount by rememberSaveable { mutableStateOf(old.gText("discountNote")) }
    var notes by rememberSaveable { mutableStateOf(old.gText("notes")) }
    var beneficiary by rememberSaveable { mutableStateOf(when { old == null -> "shared"; else -> old.gText("beneficiary") }) }
    var lines by rememberSaveable(stateSaver = allocationsSaver) { mutableStateOf(original.map { Allocation(it,it.cents.priceInput()) }) }
    var search by rememberSaveable { mutableStateOf("") }
    var selecting by rememberSaveable { mutableStateOf(false) }
    var switching by remember { mutableStateOf("") }
    var discard by remember { mutableStateOf(false) }
    val initialFields = rememberSaveable { listOf(category,name,source,amount,date,channel,discount,notes,beneficiary).toCollection(ArrayList()) }
    val dirty = initialFields != listOf(category,name,source,amount,date,channel,discount,notes,beneficiary) ||
        lines.map { it.line.lineKey to it.value } != original.map { it.lineKey to it.cents.priceInput() }
    BackHandler(dirty) { discard = true }
    if (discard) AlertDialog(onDismissRequest = { discard = false },title = { Text("这笔购买有未保存的改动，要离开吗？") },
        confirmButton = { SpendButton("离开",action = done) },dismissButton = { SpendButton("继续填写") { discard = false } })
    if (switching.isNotBlank()) AlertDialog(onDismissRequest = { switching = "" },title = { Text("切换类别将移除当前已选物品，继续吗？") },
        confirmButton = { SpendButton("切换类别") { category = switching; lines = emptyList(); switching = "" } },
        dismissButton = { SpendButton("取消") { switching = "" } })
    val paid = if (source == "购买") parseYuan(amount) else null
    val assigned = if (paid == null) 0L else lines.sumOf { parseYuan(it.value) ?: 0L }
    val options = costCandidates(inventory,ui.rows("purchases"),old.gText("id")).associateBy { it.lineKey }
    val refunds = old?.refundRows().orEmpty()
    val oldLinks = old?.orderLines().orEmpty().associateBy { it.lineKey }
    val first = lines.firstOrNull()?.line
    val item = inventory[first.gText("kind")]?.find { it.gId == first?.gId }
    PurchaseHero(category,first,item,lines.size) { selecting = !selecting }
    if (selecting) SpendCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            SpendText("选择关联物品",16,entryInk,true,Modifier.weight(1f)); SpendButton("完成") { selecting = false }
        }
        SpendSelect("账本类别",category,costCategories) {
            when {
                it == category -> Unit
                refunds.isNotEmpty() -> ui.message("有退款的购买不能变更类别。")
                lines.isNotEmpty() -> switching = it
                else -> category = it
            }
        }
        SpendField("搜索库存",search,"名称、ISBN 或尺码",120) { search = it }
        val kind = if (category == "衣物") "garments" else "books"
        val matches = (inventory[kind].orEmpty().filter { it.liveRecord || "$kind:${it.gId}" in oldLinks } +
            oldLinks.values.filter { it.gText("kind") == kind }).distinctBy { it.gId }.filter { obj ->
                listOf("name","isbn","size","category").any { obj.gText(it).contains(search.trim(),true) }
            }.sortedByDescending { "$kind:${it.gId}" in oldLinks }
        if (matches.isEmpty()) SpendText("没有符合条件的库存物品，可以先记一笔。",12,spendTan)
        Column(Modifier.heightIn(max = 175.dp).verticalScroll(rememberScrollState())) {
            matches.forEach { obj ->
                val key = "$kind:${obj.gId}"
                val choice = oldLinks[key] ?: options[key]
                val checked = lines.any { it.line.lineKey == key }
                fun toggle() {
                    when {
                        checked && refunds.any { it.gText("lineId") == key } -> ui.message("该物品已有退款，请先更正退款。")
                        checked -> lines = lines.filterNot { it.line.lineKey == key }
                        choice == null -> Unit
                        lines.size >= 24 -> ui.message("最多关联 24 件物品。")
                        else -> lines = lines + Allocation(choice,choice.cents.priceInput())
                    }
                }
                Row(Modifier.fillMaxWidth().heightIn(min = 41.dp).clickable(checked || choice != null) { toggle() },verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked,{ toggle() },Modifier.size(28.dp),enabled = checked || choice != null)
                    val extra = if (obj.gText("format") == "set") " · 共${obj.gText("setCount")}册" else ""
                    SpendText(obj.gText("name") + extra,14,if (choice == null) spendTan else spendInk,modifier = Modifier.weight(1f))
                    if (choice == null) SpendText("已记账或属于套装",11,spendTan)
                    else if (!obj.liveRecord) SpendText("已归档",11,spendTan)
                }
                HorizontalDivider(color = Color(0xfff0e6da))
            }
        }
    }
    Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
        PurchaseHeading("付款类型",Icons.Outlined.AccountBalanceWallet,Modifier.padding(start = 6.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("购买","礼物","价格未知").forEachIndexed { i, type ->
                val active = type == source
                val shape = RoundedCornerShape(11.dp)
                Row(Modifier.weight(1f).heightIn(min = 44.dp).clip(shape).background(if (active) Color(0xffe4eef0) else Color(0xfffbf0e7))
                    .border(if (active) 2.dp else 1.dp,if (active) Color(0xff40748b) else Color(0xffe8d3c1),shape)
                    .clickable { if (refunds.isNotEmpty() && type != "购买") ui.message("已有退款，请先更正退款。") else source = type },
                    verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(4.dp,Alignment.CenterHorizontally)) {
                    Icon(listOf(Icons.Outlined.CheckCircle,Icons.Outlined.CardGiftcard,Icons.AutoMirrored.Outlined.HelpOutline)[i],null,Modifier.size(19.dp),
                        listOf(Color(0xff577e8b),Color(0xffb66b54),Color(0xff7c7a76))[i])
                    SpendText(if (i == 0) "实付" else type,15,if (active) spendInk else entryInk,true)
                }
            }
        }
    }
    SpendCard(pad = 7,gap = 4) {
        PurchaseHeading("购买金额",Icons.Outlined.MonetizationOn)
        if (source == "购买") SpendField("",amount,"0.00",14,money = true,large = true) { amount = it }
        else SpendText(if (source == "礼物") "礼物不计入支出。" else "价格留空，不计入支出。",14,spendTan,modifier = Modifier.padding(6.dp))
    }
    val originalPrice = JSONObject().put("amount",item?.opt("price")).cents
    if (seed != null && first?.lineKey == seed.lineKey && lines.size == 1 && category == "衣物" && originalPrice != null && source == "购买") {
        Row(Modifier.fillMaxWidth(),verticalAlignment = Alignment.CenterVertically) {
            SpendText("原衣物价格备注 ${originalPrice.cash()} · 未计账",13,spendTan,modifier = Modifier.weight(1f))
            SpendButton("带入金额",height = 44,enabled = amount.isBlank()) { amount = originalPrice.priceInput() }
        }
    }
    SpendDate("购买日期",date) { date = it }
    PurchaseFold("渠道与折扣备注",Icons.Outlined.Storefront,original.isEmpty() && old.gText("name").isBlank()) {
        SpendField("购买名称",name,"例如：小熊绘本套装") { name = it }
        SpendField("购买渠道",channel,"例如：淘宝、书店",100) { channel = it }
        SpendField("折扣备注",discount,"例如：满减、订单折扣",300) { discount = it }
        val choices = buildMap { if (old != null) put("","原记录未填写"); put("shared","家庭共享"); put("child",childName) }
        SpendSelect("受益归属",choices[beneficiary].orEmpty(),choices.values.toList()) { selected -> beneficiary = choices.entries.first { it.value == selected }.key }
        SpendField("其他备注",notes,limit = 500,multiline = true) { notes = it }
    }
    PurchaseFold("多物品金额分配",Icons.Outlined.Inventory2,false) {
        SpendText("分摊不产生额外流水。金额留空就先不分给这一件。",13,spendTan)
        SpendText(when {
            lines.isEmpty() -> "先选择要关联的库存物品。"
            source != "购买" -> "此付款类型不分配金额。"
            lines.any { it.value.isNotBlank() && parseYuan(it.value) == null } -> "有一项分摊金额格式不正确。"
            paid == null -> "填好实付后就能看到待分摊金额。"
            paid < assigned -> "分摊合计不能超过实付。"
            paid == assigned -> "已全部分摊。"
            else -> "待分摊 ${(paid-assigned).cash()}"
        },13,spendTan,true)
        if (paid != null && lines.isNotEmpty()) SpendButton(if (lines.size == 1) "全额分摊给这件物品" else "平均分摊实付") {
            lines = lines.mapIndexed { index,line -> line.copy(value = (paid / lines.size + if (index < paid % lines.size) 1L else 0L).priceInput()) }
        }
        if (source == "购买") lines.forEachIndexed { index,link ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                SpendText(link.line.gText("name"),13,spendTan,modifier = Modifier.weight(1.6f))
                Box(Modifier.weight(1f)) { SpendField("",link.value,"待分摊",14,money = true) { text ->
                    lines = lines.mapIndexed { i,l -> if (i == index) l.copy(value = text) else l }
                } }
            }
        }
    }
    if (refunds.isNotEmpty()) SpendText("已有退款 ${refunds.sumOf { it.cents ?: 0L }.cash()}，实付不得低于已退金额。",13,spendTan)
    Row(Modifier.fillMaxWidth().background(Color(0xfffbe6de),RoundedCornerShape(16.dp)).padding(horizontal = 9.dp,vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Picture("/assets/decorations/m35-tip-original.webp",Modifier.width(77.dp).height(49.dp))
        SpendText("•   套装只记一笔，子册不重复计费。\n•   未知价格可暂不填写。",13,Color(0xff633d31))
    }
    SpendButton("保存购买记录",Modifier.fillMaxWidth(),true,20,47,icon = Icons.Outlined.Save) {
        val title = name.trim().ifBlank { first.gText("name") }
        val error = when {
            old?.optLong("_rev") != order?.optLong("_rev") -> "订单已在其他地方更新，请返回重新打开。"
            title.isBlank() || title.length > 140 -> "请选一个物品，或在渠道与折扣备注里填写购买名称（最多 140 字）。"
            date.isNotBlank() && !date.isHouseDate() -> "请核对购买日期。"
            paid == null && source == "购买" -> "请输入非负金额，最多两位小数。"
            paid != null && lines.any { it.value.isNotBlank() && parseYuan(it.value) == null } -> "请核对每件物品的分摊金额。"
            paid != null && assigned > paid -> "分摊合计不能超过实付。"
            lines.any { a -> a.line.lineKey !in oldLinks && a.line.lineKey !in options } -> "有物品已归档或已记账，请重新选择。"
            beneficiary == "child" && !priorChild && child != ui.childId -> "孩子资料已变化，请重新打开。"
            else -> null
        }
        if (error != null) ui.message(error)
        else {
            val row = old?.let { JSONObject(it.toString()) } ?: JSONObject()
            val linked = JSONArray()
            lines.forEach { (line,value) ->
                val allocation = if (paid != null) parseYuan(value) else null
                linked.put(JSONObject().put("kind",line.gText("kind")).put("id",line.gId).put("name",line.gText("name").take(160)).put("amount",allocation ?: JSONObject.NULL))
            }
            row.put("purchaseEntry",1).put("name",title).put("category",category).put("source",source)
                .put("gift",source == "礼物").put("amount",paid ?: JSONObject.NULL).put("date",date)
                .put("channel",channel.trim()).put("discountNote",discount.trim()).put("notes",notes.trim()).put("lines",linked)
            for (kind in listOf("book","garment")) row.put(kind + "Id",lines.find { it.line.gText("kind") == kind + "s" }?.line?.gId ?: JSONObject.NULL)
            row.put("beneficiary",beneficiary)
            if (beneficiary == "child") row.put("beneficiaryChildId",if (priorChild) old.gText("beneficiaryChildId") else child).put("beneficiaryName",childName)
            else row.put("beneficiaryChildId",JSONObject.NULL).put("beneficiaryName","")
            val issue = row.refundIssue()
            if (issue != null) ui.message(issue) else {
                val before = ui.rows("purchases")
                ui.save("purchases",row)
                if (ui.rows("purchases") !== before && ui.rows("purchases").any { it.gId == row.gId }) saved(row)
            }
        }
    }
    Box(Modifier.fillMaxWidth().heightIn(min = 32.dp)) {
        Picture("/assets/decorations/m35-footer-cloud-left-original.webp",Modifier.align(Alignment.BottomStart).size(76.dp,25.dp))
        Picture("/assets/decorations/m35-footer-cloud-right-original.webp",Modifier.align(Alignment.BottomEnd).size(76.dp,25.dp))
        SpendText(if (old?.optBoolean("demo") == true) "演示数据" else "仅保存在当前小屋",12,spendTan,modifier = Modifier.align(Alignment.TopCenter))
    }
}
