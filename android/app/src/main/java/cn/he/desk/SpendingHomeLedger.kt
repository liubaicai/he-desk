package cn.he.desk

import android.app.DatePickerDialog
import android.content.DialogInterface
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.time.LocalDate
import java.time.YearMonth
import kotlinx.coroutines.launch
import org.json.JSONObject

@Composable
internal fun SpendField(label: String, value: String, placeholder: String = "", limit: Int = 140,
                        number: Boolean = false, money: Boolean = false, multiline: Boolean = false,
                        large: Boolean = false, change: (String) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (label.isNotBlank()) SpendText(label,13,spendTan,true)
        val shape = RoundedCornerShape(10.dp)
        val ink = if (large) Color(0xff224c5b) else Color(0xff40342c)
        val size = if (large) 30 else 15
        Row(Modifier.fillMaxWidth().heightIn(min = if (multiline) 72.dp else if (large) 49.dp else 42.dp)
            .background(if (large) Color(0xffddecf0) else spendPaper,shape)
            .border(1.dp, if (large) Color.Transparent else Color(0xffe5d4c6),shape).padding(horizontal = 10.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically) {
            if (money) SpendText("¥ ",size,ink,true)
            BasicTextField(value, { if (it.length <= limit || it.length < value.length) change(it) },
                Modifier.weight(1f).semantics { contentDescription = label.ifBlank { if (money) "购买金额" else placeholder } },
                singleLine = !multiline, textStyle = TextStyle(ink, size.sp, if (large) FontWeight.Bold else FontWeight.Normal),
                keyboardOptions = KeyboardOptions(keyboardType = when { money -> KeyboardType.Decimal; number -> KeyboardType.Number; else -> KeyboardType.Text }),
                decorationBox = { inner -> Box { if (value.isEmpty()) SpendText(placeholder,size,ink.copy(alpha = .55f),large); inner() } })
        }
    }
}

@Composable
internal fun SpendSelect(label: String, value: String, options: List<String>, change: (String) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (label.isNotBlank()) SpendText(label,13,spendTan,true)
        Box {
            val shape = RoundedCornerShape(10.dp)
            Row(Modifier.fillMaxWidth().heightIn(min = 42.dp).clip(shape).background(spendPaper).border(1.dp, Color(0xffe5d4c6),shape)
                .clickable { expanded = true }.padding(horizontal = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                SpendText(value,14,spendInk,true,Modifier.weight(1f)); SpendText("⌄")
            }
            DropdownMenu(expanded, { expanded = false }) {
                options.forEach { option -> DropdownMenuItem({ SpendText(option) }, { change(option); expanded = false }) }
            }
        }
    }
}

@Composable
internal fun SpendMonth(label: String, value: String, change: (String) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    SpendText(label,13,spendTan,true)
    SpendButton(value.replace("-", "年") + "月  ▾", Modifier.fillMaxWidth(), size = 15, height = 42) { expanded = true }
    if (expanded) {
        var year by remember { mutableStateOf(value.take(4)) }
        AlertDialog(onDismissRequest = { expanded = false }, title = { SpendText(label,18,spendInk,true) }, text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    val y = year.toIntOrNull() ?: 0
                    SpendButton("‹", enabled = y > 1, size = 18) { year = (y-1).toString().padStart(4,'0') }
                    Box(Modifier.weight(1f).padding(horizontal = 5.dp)) { SpendField("", year, "年份",4,number = true) { year = it } }
                    SpendButton("›", enabled = y in 1..9998, size = 18) { year = (y+1).toString().padStart(4,'0') }
                }
                repeat(4) { row -> Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    repeat(3) { col ->
                        val month = row*3+col+1
                        val date = "$year-${month.toString().padStart(2,'0')}"
                        SpendButton("${month}月", Modifier.weight(1f), value == date, 14, 42,
                            year.length == 4 && (year.toIntOrNull() ?: 0) in 1..9999) { change(date); expanded = false }
                    }
                } }
            }
        }, confirmButton = { SpendButton("本月") { change(YearMonth.from(houseDay()).toString()); expanded = false } },
            dismissButton = { SpendButton("取消") { expanded = false } })
    }
}

internal fun String.costDate() = if (isHouseDate()) "${take(4)}年${substring(5,7).toInt()}月${takeLast(2).toInt()}日" else "日期待补"

@Composable
internal fun SpendDate(label: String, value: String, optional: Boolean = true, change: (String) -> Unit) {
    val context = LocalContext.current
    Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).clip(RoundedCornerShape(11.dp)).background(spendPaper).clickable {
        val d = if (value.isHouseDate()) LocalDate.parse(value) else houseDay()
        DatePickerDialog(context, { _, y, m, day -> change(LocalDate.of(y,m+1,day).toString()) },d.year,d.monthValue-1,d.dayOfMonth).apply {
            if (optional) setButton(DialogInterface.BUTTON_NEUTRAL,"清空") { _, _ -> change("") }
        }.show()
    }.padding(horizontal = 8.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(7.dp)) {
        Picture("/assets/icons/calendar-96x96.png",Modifier.size(19.dp))
        SpendText(label,14,Color(0xff362722),true,Modifier.weight(.43f))
        Row(Modifier.weight(.75f).background(Color(0xffe8eef0),RoundedCornerShape(8.dp)).padding(horizontal = 8.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically) {
            SpendText(value.costDate(),14,Color(0xff44565e),true,Modifier.weight(1f)); SpendText("›",17)
        }
    }
}

@Composable
internal fun SpendingTotals(values: List<Pair<String,String>>, detail: Boolean = false) {
    val longest = values.maxOf { it.second.length }
    val stacked = longest >= (if (detail) 9 else 8) || LocalDensity.current.fontScale > 1.1f
    val colors = if (detail) listOf(Color(0xff433124),Color(0xffb44944),spendTeal) else listOf(spendTeal,Color(0xffc46456),spendTeal)
    val cards = listOf(Color(0xfff9eddb),Color(0xfffae7de),Color(0xffe2eff2))
    if (stacked) Column(Modifier.padding(horizontal = 12.dp)) {
        values.forEachIndexed { index,(label,amount) ->
            if (!detail && index > 0) HorizontalDivider(color = Color(0xffeae0d3))
            Row(Modifier.fillMaxWidth().padding(vertical = 3.dp).background(if (detail) cards[index] else Color.Transparent,
                RoundedCornerShape(12.dp)).padding(6.dp),verticalAlignment = Alignment.CenterVertically) {
                SpendText(label,14,spendInk,true,Modifier.widthIn(min = 66.dp)); SpendText(amount,18,colors[index],true)
            }
        }
    } else Row(Modifier.fillMaxWidth().heightIn(min = 66.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(if (detail) 8.dp else 0.dp)) {
        if (!detail && longest <= 5) Picture("/assets/decorations/m34-summary-bear-original.webp",Modifier.width(62.dp).height(65.dp))
        values.forEachIndexed { index,(label,amount) ->
            if (!detail && index > 0) Box(Modifier.width(1.dp).height(46.dp).background(Color(0xffeae0d3)))
            Column(Modifier.weight(1f).background(if (detail) cards[index] else Color.Transparent,RoundedCornerShape(12.dp))
                .padding(vertical = 5.dp),horizontalAlignment = Alignment.CenterHorizontally) {
                SpendText(label,14,if (detail) colors[index] else spendInk,true)
                val size = when { longest > 5 -> 17; detail && longest <= 4 -> 29; else -> 22 }
                SpendText(amount,size,colors[index],true)
            }
        }
    }
}

@Composable
private fun LedgerRange(filter: CostFilter, set: (CostFilter) -> Unit) {
    val selected = if (filter.from.endsWith("-01") && filter.from.isHouseDate() &&
        YearMonth.parse(filter.from.take(7)).atEndOfMonth().toString() == filter.to) filter.from.take(7) else ""
    val text = when {
        selected.isNotBlank() -> "${selected.take(4)}年${selected.takeLast(2).toInt()}月"
        filter.from.isNotBlank() && filter.to.isNotBlank() -> "${filter.from} 至 ${filter.to}"
        filter.from.isNotBlank() -> "自 ${filter.from}"
        filter.to.isNotBlank() -> "至 ${filter.to}"
        else -> "全部日期"
    }
    var opened by remember { mutableStateOf(false) }
    Box {
        Row(Modifier.heightIn(min = 44.dp).clip(RoundedCornerShape(50)).background(Color(0xffe7edef))
            .clickable { opened = true }.padding(horizontal = 17.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Picture("/assets/icons/calendar-96x96.png",Modifier.size(17.dp)); SpendText("$text  ⌄",17,Color(0xff2c5667),true)
        }
        DropdownMenu(opened,{ opened = false },Modifier.width(300.dp)) {
            var month by remember { mutableStateOf(selected.ifBlank { YearMonth.from(houseDay()).toString() }) }
            var range by remember { mutableStateOf(filter) }
            Column(Modifier.padding(horizontal = 10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                SpendMonth("按月查看",month) { month = it }
                SpendButton("查看所选月份",Modifier.fillMaxWidth(),height = 42) {
                    set(filter.copy(from = "$month-01",to = YearMonth.parse(month).atEndOfMonth().toString())); opened = false
                }
                SpendDate("起始日",range.from) { range = range.copy(from = it) }
                SpendDate("截止日",range.to) { range = range.copy(to = it) }
                if (!range.valid) SpendText("日期范围无效，请重新选择。",12,Color(0xffa5493b))
                SpendButton("查看日期范围",Modifier.fillMaxWidth(),height = 42,enabled = range.valid) { set(range); opened = false }
                SpendButton("全部日期") { set(filter.copy(from = "",to = "")); opened = false }
            }
        }
    }
}

@Composable
internal fun SpendingLedger(ui: Desk, orders: List<JSONObject>, inventory: Map<String,List<JSONObject>>, filter: CostFilter,
                            set: (CostFilter) -> Unit, view: (JSONObject,String) -> Unit, create: () -> Unit, missing: () -> Unit) {
    val entries = costEntries(orders, filter)
    val paid = entries.filter { it.refund == null }.sumOf { it.amount ?: 0L }
    val net = entries.sumOf { it.amount ?: 0L }
    val years = entries.mapNotNull { it.date.takeIf(String::isHouseDate)?.take(4) }.distinct().size > 1
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current
    var search by rememberSaveable(filter.query) { mutableStateOf(filter.query) }
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("") }
    fun submit() { focus.clearFocus(); set(filter.copy(query = search.trim())) }
    Column(Modifier.fillMaxSize().background(Color(0xfffdf4eb)).imePadding()) {
        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 12.dp,vertical = 7.dp),
            verticalArrangement = Arrangement.spacedBy(7.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            LedgerRange(filter,set)
            SpendCard(pad = 0) { SpendingTotals(listOf("实付" to paid.cash(),"退款" to (paid-net).cash(),"净投入" to net.cash())) }
            if (entries.any { it.refund != null && it.order.gText("date").isHouseDate() && !filter.includes(it.order.gText("date")) })
                SpendText("本结果中有退款的原付款不在所选日期内。净投入只按当前筛选计算。",12,spendTan)
            Column(Modifier.fillMaxWidth().background(Color(0xfffff9f1),RoundedCornerShape(17.dp)).padding(9.dp),
                verticalArrangement = Arrangement.spacedBy(9.dp)) {
                Row(Modifier.fillMaxWidth().heightIn(min = 46.dp).background(Color(0xfff7f2eb),RoundedCornerShape(50))
                    .border(1.dp,Color(0xffe5dace),RoundedCornerShape(50)), verticalAlignment = Alignment.CenterVertically) {
                    Picture("/assets/icons/search-96x96.png",Modifier.size(43.dp).semantics { contentDescription = "搜索" }.clickable { submit() }.padding(13.dp))
                    BasicTextField(search,{ if (it.length <= 140) search = it },Modifier.weight(1f).semantics { contentDescription = "搜索物品或渠道" },singleLine = true,
                        textStyle = TextStyle(color = spendInk,fontSize = 16.sp),keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                        keyboardActions = KeyboardActions(onSearch = { submit() }),decorationBox = { inner ->
                            Box { if (search.isEmpty()) SpendText("搜索物品或渠道（如：绘本、淘宝）",15,Color(0xff817d79)); inner() }
                        })
                    if (search.isNotEmpty()) SpendText("×",20,modifier = Modifier.clickable { search = ""; submit() }.padding(horizontal = 10.dp))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                    listOf("全部","衣物","图书","礼物").forEach { label ->
                        val gift = filter.type == "礼物"
                        val active = when (label) { "礼物" -> gift; "全部" -> !gift && filter.category.isEmpty(); else -> filter.category == label }
                        Box(Modifier.weight(1f).heightIn(min = 38.dp).clip(RoundedCornerShape(50))
                            .background(if (active) spendTeal else Color(0xfff3e8dc)).clickable {
                                set(when (label) {
                                    "全部" -> filter.copy(category = "",type = if (gift) "全部" else filter.type)
                                    "礼物" -> filter.copy(type = if (gift) "全部" else "礼物")
                                    else -> filter.copy(category = label)
                                })
                            },Alignment.Center) { SpendText(label,14,if (active) Color.White else Color(0xff6c5b4a),true) }
                    }
                }
                Row(Modifier.fillMaxWidth().heightIn(min = 44.dp),horizontalArrangement = Arrangement.spacedBy(5.dp,Alignment.CenterHorizontally),
                    verticalAlignment = Alignment.CenterVertically) {
                    listOf("全部","付款","退款").forEach { type ->
                        val active = type == filter.type
                        SpendText(if (type == "全部") "全部流水" else "只看$type",11,if (active) spendTeal else spendTan,true,
                            Modifier.clip(RoundedCornerShape(50)).background(if (active) Color(0xffe8eff0) else Color.Transparent)
                                .clickable { set(filter.copy(type = type)) }.padding(8.dp))
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                    SpendButton(if (busy) "刷新中…" else "刷新流水",height = 44,enabled = !busy) {
                        busy = true
                        scope.launch {
                            try {
                                status = if (ui.store.addresses().isEmpty()) "已更新本机流水。" else ui.store.sync()
                                ui.refresh()
                            } catch (_: Exception) { status = "没能读取最新流水，仍显示上次结果。可再试一次。" }
                            finally { busy = false }
                        }
                    }
                    if (status.isNotEmpty()) SpendText(status,11,spendTan,modifier = Modifier.weight(1f))
                }
            }
            val (unknown, regular) = entries.partition { it.type == "价格待补" }
            listOf(regular,unknown).forEachIndexed { i, rows ->
                if (rows.isNotEmpty()) SpendCard(gap = 0) {
                    if (i == 1) Row(verticalAlignment = Alignment.CenterVertically) {
                        SpendText("◇ 价格待补",14,spendTan,true,Modifier.weight(1f)); SpendButton("批量补充",action = missing)
                    }
                    var count by rememberSaveable(filter) { mutableIntStateOf(30) }
                    rows.take(count).forEachIndexed { n, e ->
                        if (n > 0) HorizontalDivider(color = Color(0xffeee5dc))
                        LedgerEntry(e,years,inventory) { view(e.order,e.refund.gText("key")) }
                    }
                    if (rows.size > count) SpendButton("显示更多") { count += 30 }
                }
            }
            if (entries.isEmpty()) Column(Modifier.fillMaxWidth().background(spendPaper,RoundedCornerShape(15.dp)).padding(vertical = 20.dp),
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SpendText("没有符合条件的购买流水",17,spendInk,true)
                SpendButton("清空筛选") { search = ""; set(CostFilter()) }
            }
            if (ui.canExportCosts()) {
                SpendText("导出家庭记录",11,spendTan,true,Modifier.clickable { ui.go("settings/data") }.padding(7.dp))
                if (ui.store.addresses().isNotEmpty() && ui.store.pending() > 0) SpendText("请先同步本机更改，CSV 仅含服务端已同步流水。",12,spendTan)
            }
            Spacer(Modifier.height(36.dp))
        }
        Box(Modifier.fillMaxWidth().background(spendPaper)) {
            Picture("/assets/decorations/m34-open-book-original.webp",Modifier.align(Alignment.TopEnd).offset(y = (-35).dp).size(98.dp,37.dp))
            Row(Modifier.padding(horizontal = 12.dp,vertical = 9.dp),horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                SpendButton("＋ 新增购买",Modifier.weight(1f),true,18,44,action = create)
                LedgerExport(ui,filter,entries)
            }
        }
    }
}

@Composable
private fun LedgerEntry(entry: CostEntry, years: Boolean, inventory: Map<String,List<JSONObject>>, open: () -> Unit) {
    val p = entry.order
    val date = entry.date.takeIf(String::isHouseDate)?.let { LocalDate.parse(it) }
    val refund = entry.refund != null
    val amount = entry.amount?.cash().orEmpty()
    val stacked = amount.length >= 9 || LocalDensity.current.fontScale > 1.1f
    val photo = costPhoto(p,inventory)
    val color = if (refund) Color(0xffbc6457) else spendTeal
    Column(Modifier.fillMaxWidth().clickable(onClick = open).padding(vertical = 7.dp), horizontalAlignment = Alignment.End) {
        Row(Modifier.fillMaxWidth().heightIn(min = 52.dp),horizontalArrangement = Arrangement.spacedBy(7.dp),verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.width(56.dp)) {
                if (years && date != null) SpendText("${date.year}年",10,spendTan)
                SpendText(if (date == null) "日期待补" else "${date.monthValue}月${date.dayOfMonth}日",12,spendInk,true)
                if (date != null) SpendText("周${"日一二三四五六"[date.dayOfWeek.value%7]}",10,spendTan)
            }
            Picture(photo,Modifier.size(47.dp,43.dp).clip(RoundedCornerShape(9.dp)).background(Color(0xfff6e9da)).padding(if (photo.startsWith("/assets/icons/")) 10.dp else 0.dp))
            Column(Modifier.weight(1f)) {
                SpendText(p.gText("name").ifBlank { "未命名物品" },14,spendInk,true)
                SpendText(if (entry.type == "价格待补") "价格未知，不计入合计" else entry.type,11,color,true,
                    Modifier.background(color.copy(alpha = .12f),RoundedCornerShape(13.dp)).padding(horizontal = 7.dp,vertical = 1.dp))
                val line = if (refund) p.orderLines().find { it.lineKey == entry.refund.gText("lineId") }.gText("name") else ""
                for (info in listOf(line,p.gText("channel")).filter { it.isNotBlank() }) SpendText(info,10,spendTan)
            }
            if (amount.isNotEmpty() && !stacked) SpendText(amount,16,color,true)
            SpendText("›",18,spendTan)
        }
        if (stacked && amount.isNotEmpty()) SpendText(amount,16,color,true)
    }
}
