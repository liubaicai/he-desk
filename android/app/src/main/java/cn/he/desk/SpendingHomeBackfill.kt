package cn.he.desk

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

private data class BackfillItem(val order: JSONObject?, val kind: String, val item: JSONObject?) {
    val row = requireNotNull(order ?: item)
    val key = (if (order == null) kind else "purchases") + ":" + row.gId
    val name = row.gText("name").ifBlank { "未命名物品" }
    val amountMissing = order == null || !order.optBoolean("gift") && order.isNull("amount")
    val dateMissing = !order.gText("date").isHouseDate()
    val set = item.gText("format") == "set"
}

private data class BackfillValue(val selected: Boolean = false, val gift: Boolean = false, val amount: String = "", val date: String = "")
private val backfillSaver = listSaver<Map<String,BackfillValue>,String>(
    save = { rows -> rows.flatMap { (key,v) -> listOf(key,v.selected.toString(),v.gift.toString(),v.amount,v.date) } },
    restore = { rows -> rows.chunked(5).associate { it[0] to BackfillValue(it[1].toBoolean(),it[2].toBoolean(),it[3],it[4]) } })

private fun BackfillItem.updated(ui: Desk, input: BackfillValue): JSONObject? {
    val amount = if (input.gift || input.amount.isBlank()) null else requireNotNull(parseYuan(input.amount)) { "$name 的金额最多保留两位小数。" }
    if (amount == null && !input.gift && input.date.isEmpty()) return null
    require(input.date.isEmpty() || input.date.isHouseDate() && dateMissing) { "请核对 $name 的购买日期。" }
    require(amountMissing || amount == null && !input.gift) { "$name 的价格已补齐，请重新核对。" }
    val next = if (order != null) JSONObject(order.toString()) else {
        require(input.gift || amount != null) { "$name 新建购买需要实付金额或标记礼物。" }
        val link = JSONObject().put("kind",kind).put("id",row.gId).put("name",name.take(160)).put("amount",amount ?: JSONObject.NULL)
        JSONObject().put("purchaseEntry",1).put("id",UUID.randomUUID().toString()).put("name",name.take(140))
            .put("category",if (kind == "books") "图书" else "衣物").put("date","").put("channel","").put("notes","")
            .put("discountNote","").put("beneficiary","child").put("beneficiaryChildId",ui.childId)
            .put("beneficiaryName",ui.home().gText("nickname").ifBlank { "宝贝" }).put("lines",JSONArray().put(link))
            .put(if (kind == "books") "bookId" else "garmentId",row.gId)
    }
    if (input.gift || amount != null) next.put("amount",amount ?: JSONObject.NULL).put("source",if (input.gift) "礼物" else "购买").put("gift",input.gift)
    // Changing a linked order to a gift goes through the purchase editor validation on sync.
    if (input.gift && order?.optJSONArray("lines") != null) {
        next.put("purchaseEntry",1)
        for (field in listOf("beneficiary","date","channel","discountNote","notes")) if (next.isNull(field)) next.put(field,"")
    }
    if (input.date.isNotEmpty()) next.put("date",input.date)
    next.refundIssue()?.let { error(it) }
    return next
}

@Composable
internal fun SpendingBackfill(ui: Desk, orders: List<JSONObject>, inventory: Map<String,List<JSONObject>>, category: String,
                              datesOnly: Boolean, wider: Boolean, view: (JSONObject) -> Unit, edit: (JSONObject) -> Unit, back: () -> Unit) {
    val existing = orders.filter { category.isEmpty() || it.gText("category") == category }.map { order ->
        val line = order.orderLines().firstOrNull()
        val kind = line.gText("kind")
        BackfillItem(order,kind,inventory[kind]?.find { it.gId == line?.gId })
    }.filter { if (datesOnly) it.dateMissing && !it.row.optBoolean("gift") && (it.row.cents ?: 0L) > 0 else it.dateMissing || it.amountMissing }
    val missing = if (datesOnly) emptyList() else costCandidates(inventory,ui.rows("purchases"),"").filter {
        !it.optBoolean("demo") && (category.isEmpty() || it.gText("category") == category)
    }.mapNotNull { candidate ->
        val kind = candidate.gText("kind")
        inventory[kind]?.find { it.gId == candidate.gId }?.let { BackfillItem(null,kind,it) }
    }
    val (prices,dates) = existing.partition { it.amountMissing }
    val rows = prices + dates + missing
    val groups = rows.groupBy { it.name.trim().lowercase() }
    var data by rememberSaveable(stateSaver = backfillSaver) {
        val first = (prices + dates).firstOrNull()?.takeIf { !datesOnly && !wider && groups[it.name.trim().lowercase()]?.size == 1 }
        mutableStateOf(if (first == null) emptyMap() else mapOf(first.key to BackfillValue(true)))
    }
    var confirm by remember { mutableStateOf<List<Pair<BackfillItem,JSONObject>>>(emptyList()) }
    var discard by remember { mutableStateOf(false) }
    val dirty = data.values.any { it.gift || it.amount.isNotEmpty() || it.date.isNotEmpty() }
    BackHandler(dirty) { discard = true }
    if (discard) AlertDialog(onDismissRequest = { discard = false },title = { Text("放弃未保存的修改？") },
        confirmButton = { SpendButton("离开",action = back) }, dismissButton = { SpendButton("继续填写") { discard = false } })
    fun save(changes: List<Pair<BackfillItem,JSONObject>>) {
        confirm = emptyList()
        runCatching {
            check(!ui.readOnly) { "当前角色不能修改账目。" }
            val latest = ui.store.rows("purchases")
            val fresh = if (changes.any { it.first.order == null }) mapOf("books" to ui.store.rows("books"),
                "garments" to ui.store.rows("garments")) else emptyMap()
            val available = costCandidates(fresh,latest,"").map { it.lineKey }.toSet()
            changes.forEach { (entry,_) ->
                val valid = if (entry.order == null) entry.key in available && fresh[entry.kind]?.find {
                    it.gId == entry.row.gId && !it.optBoolean("demo")
                }?.toString() == entry.row.toString() else latest.find { it.gId == entry.row.gId }?.toString() == entry.row.toString()
                check(valid) { "${entry.name} 已变化，请返回后重新核对。" }
            }
            ui.store.saveCostBatch(changes.map { it.second })
            data = data - changes.map { it.first.key }.toSet()
            ui.refresh()
            ui.message("已保存 ${changes.size} 条")
        }.onFailure { ui.message(it.message ?: "保存失败，请稍后重试。") }
    }
    if (confirm.isNotEmpty()) AlertDialog(onDismissRequest = { confirm = emptyList() },
        title = { Text("为 ${confirm.count { it.first.order == null }} 件尚无购买记录的物品新建账目？") },
        text = { Text("已有购买只更新原记录。") },confirmButton = { SpendButton("确认新建",primary = true) { save(confirm) } },
        dismissButton = { SpendButton("取消") { confirm = emptyList() } })
    val scope = when {
        datesOnly -> "日期待补的实付只计入累计。\n只显示已有实付金额但没有购买日期的${category.ifBlank { "衣物和图书" }}。保存只补日期，不改金额或新建账目。"
        wider -> "未知价格不会按 0 元计算。\n这里只按分类筛选待补记录，不沿用流水的日期、搜索词与流水类型。请勾选要补充的记录。"
        else -> "未知价格不会按 0 元计算。"
    }
    SpendText("ⓘ   $scope",15,Color(0xff31566b),true,Modifier.fillMaxWidth().background(Color(0xffdcecf2),RoundedCornerShape(16.dp)).padding(11.dp))
    if (rows.isEmpty()) SpendCard {
        Column(Modifier.fillMaxWidth().padding(vertical = 26.dp),horizontalAlignment = Alignment.CenterHorizontally,verticalArrangement = Arrangement.spacedBy(12.dp)) {
            SpendText(if (datesOnly) "没有待补日期的实付款" else "没有待补的价格或购买日期",17,spendInk,true)
            SpendButton("返回花费账本",height = 44,action = back)
        }
    }
    listOf("" to prices,"购买日期待补" to dates,"没有购买记录" to missing).forEach { (section,items) ->
        if (items.isNotEmpty() && section.isNotBlank()) SpendText("$section  ${items.size}",15,spendInk,true,Modifier.padding(top = 7.dp))
        var count by rememberSaveable(section) { mutableIntStateOf(24) }
        items.take(count).forEach { entry -> key(entry.key) {
            val same = groups.getValue(entry.name.trim().lowercase())
            val position = entry.item.gText("position").trim()
            val hint = when {
                same.size == 1 -> ""
                position.isNotEmpty() && same.count { it.item.gText("position").trim() == position } == 1 -> "现位置：$position"
                else -> "同名记录 ${same.indexOf(entry)+1}"
            }
            val value = data[entry.key] ?: BackfillValue()
            fun update(next: BackfillValue) { data = data + (entry.key to next) }
            SpendCard(color = Color(0xfffffcf9),pad = 10) {
                Row(Modifier.fillMaxWidth().heightIn(min = 111.dp).height(IntrinsicSize.Min),verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    val photo = entry.item.gText("photo").ifBlank { entry.row.gText("photo") }.ifBlank {
                        "/assets/icons/${if (entry.kind == "books" || entry.row.gText("category") == "图书") "book-closed" else "nav-wardrobe-outline"}-96x96.png"
                    }
                    Box(Modifier.width(84.dp).fillMaxHeight().clickable { update(value.copy(selected = !value.selected)) }) {
                        Picture(photo,Modifier.align(Alignment.TopCenter).padding(top = 20.dp).size(84.dp))
                        Checkbox(value.selected,{ update(value.copy(selected = it)) },Modifier.size(24.dp).semantics { contentDescription = "选择 ${entry.name} $hint" })
                    }
                    Box(Modifier.fillMaxHeight().width(1.dp).background(Color(0xfff0e1d6)))
                    Column(Modifier.weight(1f),verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                            SpendText(entry.name,16,spendInk,true,Modifier.weight(1f))
                            SpendText("查看详情 ›",11,spendInk,true,Modifier.clip(RoundedCornerShape(11.dp)).background(Color(0xffe4eff3)).clickable {
                                if (entry.item?.liveRecord == true) ui.go("${entry.kind}/detail/${entry.item.gId}") else entry.order?.let(view)
                            }.padding(horizontal = 7.dp,vertical = 14.dp))
                        }
                        if (hint.isNotBlank()) SpendText(hint,11,spendTan)
                        if (!entry.amountMissing) SpendText((if (entry.row.optBoolean("gift")) "礼物" else "已实付 ${entry.row.cents.cash()}") + " · 只补日期",12,spendTan)
                        if (entry.order == null) SpendText("尚无购买记录，保存前会确认新建。",11,Color(0xff776f69))
                        if (entry.set && entry.order != null && !datesOnly) {
                            SpendText("整套购买，进入主记录补充。",12,spendTeal,true,Modifier.clickable { edit(entry.order) }.padding(vertical = 5.dp))
                            SpendText("ⓘ 不对套装子册重复计费。",11,spendTan)
                        }
                        if (value.selected) {
                            if (entry.amountMissing) {
                                if (!value.gift) SpendField("",value.amount,"请输入实付",14,money = true) { update(value.copy(amount = it)) }
                                Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                                    SpendButton(if (value.gift) "已标礼物" else "标记礼物",Modifier.weight(1f),value.gift,11,40) { update(value.copy(gift = !value.gift)) }
                                    SpendButton("暂不填写",Modifier.weight(1f),size = 11,height = 40) { update(BackfillValue()) }
                                }
                            }
                            if (entry.dateMissing) SpendDate("购买日期",value.date) { update(value.copy(date = it)) }
                        }
                    }
                }
            }
        } }
        if (items.size > count) SpendButton("显示更多") { count += 24 }
    }
    Row(verticalAlignment = Alignment.CenterVertically) {
        SpendText("⟳  只更新对应购买记录。",14,spendInk,true,Modifier.weight(1f,false).background(Color(0xfff5e9de),RoundedCornerShape(12.dp)).padding(9.dp))
        Spacer(Modifier.weight(.1f)); Picture("/assets/backgrounds/m37-tail-original.webp",Modifier.size(89.dp,50.dp))
    }
    if (rows.isNotEmpty()) SpendButton(if (datesOnly) "保存所选日期" else "保存所选价格",Modifier.fillMaxWidth(),true,19,47) {
        runCatching {
            val changes = rows.mapNotNull { entry ->
                val input = data[entry.key]?.takeIf { it.selected } ?: return@mapNotNull null
                entry.updated(ui,input)?.let { entry to it }
            }
            require(changes.isNotEmpty()) { if (datesOnly) "请选择并填写至少一条实际购买日期。" else "请选择并填写至少一条价格、礼物或实际购买日期。" }
            require(changes.size <= 24) { "每次最多保存 24 条，请减少所选项目。" }
            if (changes.any { it.first.order == null }) confirm = changes else save(changes)
        }.onFailure { ui.message(it.message ?: "请检查填写内容。") }
    }
}
