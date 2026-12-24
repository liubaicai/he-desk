package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.math.BigDecimal
import java.text.NumberFormat
import java.time.YearMonth
import java.util.Locale
import kotlin.math.*
import org.json.JSONObject

internal val spendInk = HouseStyle.ink
internal val spendTeal = HouseStyle.sea
internal val spendTan = HouseStyle.muted
internal val spendPaper = HouseStyle.paper
private val cloth = Color(0xff5d9fbd)
private val book = Color(0xfff0ad8b)
internal fun Long?.cash(): String {
    if (this == null) return "价格待补"
    val number = NumberFormat.getNumberInstance(Locale.CHINA).apply { maximumFractionDigits = 2 }
    return (if (this < 0) "−¥" else "¥") + number.format(BigDecimal.valueOf(this, 2).abs())
}

@Composable
internal fun SpendText(text: String, size: Int = 14, color: Color = spendInk, bold: Boolean = false,
                      modifier: Modifier = Modifier, center: Boolean = false) {
    Text(text, modifier, color, style = HouseStyle.type(size, bold),
        textAlign = if (center) TextAlign.Center else TextAlign.Start)
}

@Composable
internal fun SpendButton(label: String, modifier: Modifier = Modifier, primary: Boolean = false,
                         size: Int = 15, height: Int = 40, enabled: Boolean = true,
                         icon: ImageVector? = null, action: () -> Unit) {
    val compact = height.dp <= HouseStyle.compact
    if (icon == null) HouseButton(label, modifier, primary, compact, enabled, action)
    else HouseAction(modifier, primary, compact, enabled, action) {
        Icon(icon, null, Modifier.size((size + 4).dp))
        Text(label, textAlign = TextAlign.Center)
    }
}

@Composable
internal fun SpendCard(modifier: Modifier = Modifier, color: Color = spendPaper, pad: Int? = null, gap: Int? = null,
                       content: @Composable ColumnScope.() -> Unit) {
    HouseCard(modifier, color, pad?.dp ?: HouseStyle.inset, gap?.dp ?: HouseStyle.gap, content)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun SpendingHome(orders: List<JSONObject>, inventory: Map<String, List<JSONObject>>, current: CostFilter,
                          period: String, month: String, year: String, setPeriod: (String, String, String) -> Unit,
                          setCategory: (String) -> Unit, ledger: (CostFilter) -> Unit, view: (JSONObject) -> Unit,
                          create: () -> Unit, missing: (Boolean) -> Unit) {
    val category = current.category
    val all = orders.filter { category.isEmpty() || it.gText("category") == category }
    val entries = costEntries(all, current)
    val paid = entries.filter { it.refund == null }.sumOf { it.amount ?: 0L }
    val net = entries.sumOf { it.amount ?: 0L }
    val clothes = entries.filter { it.order.gText("category") == "衣物" }.sumOf { it.amount ?: 0L }
    val purchases = all.filter { current.includes(it.gText("date")) }.sortedByDescending { it.gText("date").takeIf(String::isHouseDate).orEmpty() }
    val today = YearMonth.from(houseDay()).toString()
    val heading = when (period) {
        "累计" -> "累计"
        "按年" -> if (year == today.take(4)) "本年" else "$year 年"
        else -> if (month == today) "本月" else month.replace("-", " 年 ") + " 月"
    }
    Column(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xfffff9f2), Color(0xfff5e8d8))))
        .drawBehind {
            drawCircle(Color(0x66f8e4d7), 95.dp.toPx(), Offset(size.width - 20.dp.toPx(), 40.dp.toPx()))
            drawCircle(Color(0x66e5eef0), 100.dp.toPx(), Offset(15.dp.toPx(), size.height - 23.dp.toPx()))
        }
        .verticalScroll(rememberScrollState()).padding(horizontal = HouseStyle.page, vertical = HouseStyle.gap),
        verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
        FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            Box {
                var expanded by remember { mutableStateOf(false) }
                HouseAction(compact = true, onClick = { expanded = true }) {
                    Picture("/assets/icons/calendar-96x96.png", Modifier.size(16.dp))
                    val short = when (period) { "累计" -> "全部日期"; "按年" -> "${year}年"; else -> month.replace("-", "年") + "月" }
                    Text("$short ▾", textAlign = TextAlign.Center)
                }
                DropdownMenu(expanded, { expanded = false }, Modifier.width(202.dp), containerColor = spendPaper) {
                    var p by remember { mutableStateOf(period) }
                    var m by remember { mutableStateOf(month) }
                    var y by remember { mutableStateOf(year) }
                    Column(Modifier.padding(horizontal = HouseStyle.gap), verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                        SpendSelect("查看范围", p, listOf("按月", "按年", "累计")) { p = it }
                        SpendMonth("月份", m) { m = it }
                        SpendField("年份", y, limit = 4, number = true) { y = it }
                        val validYear = y.length == 4 && (y.toIntOrNull() ?: 0) in 1..9999
                        HouseButton("查看", Modifier.fillMaxWidth(), true, enabled = p != "按年" || validYear) {
                            setPeriod(p, m, if (validYear) y else year); expanded = false
                        }
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                (listOf("") + costCategories).forEach { value -> HouseChip(value.ifEmpty { "全部" }, category == value) { setCategory(value) } }
            }
        }
        SpendingHero(heading, paid, net)
        SpendingChart(net, clothes, category)
        Row(Modifier.fillMaxWidth().heightIn(min = 23.dp), verticalAlignment = Alignment.CenterVertically) {
            Picture("/assets/icons/wallet-96x96.png", Modifier.size(17.dp))
            SpendText("最近购买", 16, spendInk, true, Modifier.weight(1f).padding(start = 5.dp))
            HouseButton("全部流水 ›", compact = true) { ledger(current) }
        }
        if (purchases.isEmpty()) {
            val refunds = paid > net
            HouseCard {
                Column(Modifier.fillMaxWidth().heightIn(min = 130.dp), verticalArrangement = Arrangement.spacedBy(14.dp, Alignment.CenterVertically),
                    horizontalAlignment = Alignment.CenterHorizontally) {
                    SpendText(if (refunds) "这段时间没有购买，但有退款" else "本期没有购买", 16, spendInk, true, center = true)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                        if (refunds) SpendButton("查看本期退款", primary = true) { ledger(current.copy(type = "退款")) }
                        SpendButton("记一笔购买", action = create)
                    }
                }
            }
        } else Column(verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            purchases.take(3).forEach { order -> RecentPurchase(order, inventory, period == "按月") { view(order) } }
        }
        val unknown = all.count { !it.optBoolean("gift") && it.isNull("amount") }
        val gifts = all.count { it.optBoolean("gift") }
        HouseActionRow {
            listOf("◇ 待补价格 $unknown 件", "♧ 礼物 $gifts 件").forEachIndexed { i, label ->
                HouseButton(label, actionCell(), compact = true) {
                    if (i == 0) missing(false) else ledger(CostFilter(category, type = "礼物"))
                }
            }
        }
        SpendText("仅统计衣物和图书；待补价格和礼物为所选分类全期。", 12, spendTan, modifier = Modifier.fillMaxWidth(), center = true)
        val pending = purchases.filter { !it.optBoolean("gift") && it.gList("lines").isNotEmpty() && unallocated(it) > 0L }
        if (pending.isNotEmpty()) {
            var opened by rememberSaveable(current) { mutableStateOf(false) }
            SpendCard(color = Color(0xfffff4e8)) {
                SpendText("${if (opened) "▾" else "▸"} 待分摊 ${pending.sumOf(::unallocated).cash()} · ${pending.size} 笔", 13, spendTan,
                    true, Modifier.fillMaxWidth().clickable { opened = !opened }.padding(vertical = 5.dp))
                if (opened) {
                    SpendText("已计入所选范围实付，不另加花费。", 13, spendTan)
                    pending.take(8).forEach { row -> SpendText("•  ${row.gText("name")}   ${unallocated(row).cash()}", 13, spendTeal,
                        modifier = Modifier.fillMaxWidth().clickable { view(row) }.padding(5.dp)) }
                    if (pending.size > 8) SpendButton("查看全部流水") { ledger(current) }
                }
            }
        }
        val undated = all.filter { !it.optBoolean("gift") && !it.gText("date").isHouseDate() }.sumOf { it.cents ?: 0L }
        if (undated > 0) SpendCard(Modifier.clickable { missing(true) }, Color(0xfffff1df)) {
            SpendText("日期待补 ${undated.cash()}，只计累计。 核对日期  ›", 13, spendTan, true)
        }
        val invalid = all.count { !it.optBoolean("gift") && !it.isNull("amount") && it.cents == null } + all.count { it.refundIssue() != null }
        if (invalid > 0) SpendCard(Modifier.clickable { ledger(current) }, Color(0xfffff1df)) {
            SpendText("有 $invalid 项金额或退款待核对，异常金额未计入。  ›", 13, spendTan)
        }
        if (purchases.isNotEmpty()) HouseButton("记一笔购买", Modifier.fillMaxWidth(), true, onClick = create)
    }
}

@Composable
private fun SpendingHero(heading: String, paid: Long, net: Long) {
    val amount = net.cash()
    BoxWithConstraints(Modifier.fillMaxWidth().heightIn(min = 104.dp).clip(RoundedCornerShape(18.dp))
        .background(Brush.horizontalGradient(listOf(Color(0xfffff1df), Color(0xfff9ddca))))) {
        Canvas(Modifier.fillMaxWidth().height(27.dp).align(Alignment.BottomCenter)) {
            val sx = size.width / 400f
            val sy = size.height / 44f
            fun wave(color: Color, y: Int, vararg segments: Int) {
                val path = Path().apply {
                    moveTo(0f, y * sy)
                    for (i in segments.indices step 4) quadraticTo(segments[i] * sx, segments[i+1] * sy, segments[i+2] * sx, segments[i+3] * sy)
                    lineTo(size.width, size.height); lineTo(0f, size.height); close()
                }
                drawPath(path, color)
            }
            wave(Color(0xffc6e1e3), 34, 30,12,63,23, 96,34,133,28, 182,42,223,20, 264,-2,304,19, 360,29,400,6)
            wave(Color(0xff79bbcb), 39, 44,39,61,34, 78,29,110,35, 144,44,194,30, 244,16,284,34, 318,39,339,27, 360,15,400,26)
        }
        Picture("/assets/backgrounds/bg-spending-whale-wave.webp", Modifier.align(Alignment.BottomEnd)
            .width((maxWidth * .56f).coerceAtMost(245.dp)).aspectRatio(494f/230)
            .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }.drawWithContent {
                drawContent(); drawRect(Brush.horizontalGradient(listOf(Color.Transparent, Color.Black), endX = size.width * .23f), blendMode = BlendMode.DstIn)
            })
        val font = when { amount.length >= 16 -> 20f; amount.length >= 12 -> 24f; else -> ((maxWidth.value+24)*.098f).coerceIn(26f,42f) }
        Column(Modifier.padding(start = 10.dp, end = 10.dp, top = 10.dp, bottom = 13.dp)
            .background(Brush.horizontalGradient(listOf(Color(0xfffff0e4), Color(0xeefff0e4), Color(0x00fff0e4))))
            .padding(horizontal = 8.dp)) {
            SpendText("${heading}净投入", 17, Color(0xff1d4057), true)
            Row {
                Text(amount, color = Color(0xff275971), fontSize = font.sp, lineHeight = (font*1.05f).sp, fontWeight = FontWeight.Bold, letterSpacing = 0.sp)
                if (net > 0 && amount.length <= 8) Picture("/assets/decorations/m05-net-original-rays.webp", Modifier.padding(start = 4.dp).size(17.dp,18.dp))
            }
            SpendText("实付 ${paid.cash()}  −  退款 ${(paid-net).cash()}", 12, spendTan)
        }
    }
}

@Composable
private fun SpendingChart(net: Long, clothes: Long, category: String) {
    val books = net - clothes
    val signed = clothes < 0 || books < 0
    val ring = net > 0 && category.isEmpty() && !signed
    val ratio = if (ring) clothes.toDouble()/net else 0.0
    val pct = (ratio * 100).roundToInt()
    val compact = net.cash().length <= 5
    val stacked = max(clothes.cash().length, books.cash().length) >= 10 || LocalDensity.current.fontScale > 1.1f
    @Composable fun legend(modifier: Modifier) {
        Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            if (ring && !compact) SpendText("净投入  ${net.cash()}", 14, spendInk, true)
            costCategories.filter { category.isEmpty() || category == it }.forEach { name ->
                val first = name == "衣物"
                val value = (if (first) clothes else books).cash()
                Row(Modifier.fillMaxWidth().heightIn(min = 32.dp).background(if (signed) Color(0xfffff0e8) else Color.Transparent, RoundedCornerShape(7.dp))
                    .padding(horizontal = 4.dp, vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(12.dp).background(if (first) cloth else book, RoundedCornerShape(3.dp)))
                    Column(Modifier.weight(1f).padding(start = 8.dp)) {
                        SpendText(name + if (ring) " ${if (first) pct else 100-pct}%" else "", 14)
                        if (value.length >= 16) SpendText(value, 16, spendInk, true)
                    }
                    if (value.length < 16) SpendText(value, 17, spendInk, true)
                }
            }
        }
    }
    @Composable fun chart() {
        val labels = pct in 18..82
        Box(Modifier.size(107.dp), contentAlignment = Alignment.Center) {
            Canvas(Modifier.fillMaxSize()) {
                drawCircle(book); drawArc(cloth, -90f, (ratio*360).toFloat(), true)
                drawCircle(spendPaper, size.width * if (labels) .29f else .335f)
            }
            if (labels) for (i in 0..1) {
                val angle = (ratio+i)*Math.PI
                SpendText("${if (i == 0) pct else 100-pct}%", 10, spendInk, true, Modifier.offset((42*sin(angle)).dp, (-42*cos(angle)).dp))
            }
            SpendText(if (compact) net.cash() else "合计", 15, spendInk, true)
        }
    }
    SpendCard(pad = 8, gap = 10) {
        if (ring && !stacked) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Box(Modifier.fillMaxWidth(.44f), contentAlignment = Alignment.Center) { chart() }
            legend(Modifier.weight(1f))
        } else {
            if (ring) Box(Modifier.fillMaxWidth(), Alignment.Center) { chart() }
            else SpendText(when { signed -> "退款使部分净支出为负，按金额展示。"; net == 0L -> "本期净投入为零。"; else -> "所选分类净投入" }, 12, spendTan)
            legend(Modifier.fillMaxWidth())
        }
    }
}

@Composable
private fun RecentPurchase(row: JSONObject, inventory: Map<String, List<JSONObject>>, monthly: Boolean, click: () -> Unit) {
    val amount = if (row.optBoolean("gift")) "礼物" else row.cents.cash()
    val refunds = row.refundRows()
    val refund = if (refunds.isNotEmpty() && row.refundIssue(refunds) == null) refunds.sumOf { it.cents ?: 0L }.cash() else ""
    val stacked = max(amount.length, refund.length) >= 9 || LocalDensity.current.fontScale > 1.1f
    val photo = costPhoto(row, inventory)
    val date = row.gText("date").let { if (!it.isHouseDate()) "日期待补" else if (monthly) it.drop(5) else it }
    @Composable fun money() {
        Column(horizontalAlignment = Alignment.End) {
            SpendText(amount,15,spendInk,true)
            if (refund.isNotBlank()) SpendText("已退款 $refund",10,Color(0xff4a644a), modifier = Modifier.background(Color(0xffe9ecdc),RoundedCornerShape(10.dp)).padding(horizontal=4.dp))
        }
    }
    Column(Modifier.fillMaxWidth().houseCard().clickable(onClick = click)
        .padding(horizontal = HouseStyle.inset, vertical = HouseStyle.gap), horizontalAlignment = Alignment.End) {
        Row(Modifier.heightIn(min = 38.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
            Picture(photo, Modifier.size(46.dp,37.dp).clip(RoundedCornerShape(6.dp)).background(Color(0xfff0e3d7)).padding(if (photo.startsWith("/assets/icons")) 7.dp else 0.dp))
            Column(Modifier.weight(1f)) {
                SpendText(row.gText("name"),14,spendInk,true)
                SpendText(date,12,spendTan)
            }
            if (!stacked) money()
        }
        if (stacked) money()
    }
}
