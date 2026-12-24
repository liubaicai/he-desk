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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate

internal data class ReminderStock(val fit: Int, val ready: Int, val dirty: Int, val minimum: Int)
internal data class LibraryReminder(
    val key: String, val title: String, val summary: String, val fingerprint: String, val ids: List<String>,
    val category: String, val type: String, val stock: ReminderStock? = null, val days: Int = 0
) {
    val explanation get() = when {
        type == "尺码" -> "来自「待复查」标记或上次核实日期。不根据孩子年龄自动猜尺码。"
        type == "洗护" -> "部分合身衣物待洗或晾晒，洗护完成后会重新计算。"
        key.startsWith("temporary-") -> "部分合身衣物当前不可穿，请检查洗护或收纳状态。"
        else -> "即使合身衣物都洗好，数量还是低于你设置的最低值。先清点衣柜，不会自动购买。"
    }
}

// Web reminder keys use the original category order. Changes unrelated to fit or
// inventory must not reopen a reminder, hence the two server condition revisions.
internal fun libraryReminders(garments: List<JSONObject>, prefs: JSONObject, today: String): List<LibraryReminder> {
    val categories = listOf("上装", "下装", "连体衣", "外套", "鞋袜", "帽子", "其他", "袜子")
    val minimum = prefs.optJSONObject("thresholds") ?: JSONObject().put("上装", 2).put("下装", 2).put("鞋袜", 2)
    val days = prefs.optInt("fitReviewDays", 0)
    val active = garments.filter { !it.libArchived && !it.optBoolean("deleted") && it.lib("lifecycle").ifBlank { "在用" } == "在用" }
    fun version(x: JSONObject, name: String): Long {
        val rev = x.optLong("_rev", 0L).coerceAtLeast(0L)
        return x.optLong(name, rev).takeIf { it in 0..rev } ?: rev
    }
    fun fingerprint(n: Int, entries: List<String>): String {
        val values = JSONArray().put(n)
        entries.sorted().forEach { values.put(it) }
        return "v2:$values"
    }
    return buildList {
        categories.forEachIndexed { index, category ->
            val rows = active.filter { it.lib("category") == category }
            val min = minimum.optInt(category, 0)
            val fit = rows.filter { it.lib("fit") == "合身" }
            val ready = fit.count { it.libWearable }
            if (min in 1..99 && ready < min) {
                val temporary = fit.size >= min
                val wash = fit.filter { it.lib("care") in listOf("待洗", "晾晒") }
                val affected = when {
                    !temporary -> rows
                    ready + wash.size >= min -> wash
                    else -> fit.filterNot { it.libWearable }
                }
                val entries = rows.map { x ->
                    val care = if (temporary || x.lib("fit") == "合身") x.lib("care") else ""
                    "${x.libId}:${x.lib("fit")}:$care:${version(x, "_alertInventoryRevision")}"
                }
                add(LibraryReminder(if (temporary) "temporary-$index" else "shortage-$index",
                    category + if (temporary) "暂时不够穿" else "库存不足", "合身 ${fit.size} 件 · 可穿 $ready 件 · 最低 $min 件",
                    fingerprint(min, entries), affected.map { it.libId }, category,
                    if (temporary && ready + wash.size >= min) "洗护" else "库存", ReminderStock(fit.size, ready, wash.size, min)))
            }
            val due = rows.filter { g ->
                val checked = g.lib("fitCheckedAt")
                g.lib("fit") == "待复查" || days > 0 && LibraryRules.validDate(checked) && LocalDate.parse(checked).plusDays(days.toLong()).toString() <= today
            }
            if (due.isNotEmpty()) {
                val entries = due.map { "${it.libId}:${it.lib("fit")}:${it.lib("fitCheckedAt")}:${version(it, "_alertFitRevision")}" }
                add(LibraryReminder("fit-$index", "${category}尺码待复查", "${due.size} 件需要确认尺码", fingerprint(days, entries),
                    due.map { it.libId }, category, "尺码", days = days))
            }
        }
    }.sortedBy { when { it.key.startsWith("temporary-") -> 0; it.type == "尺码" -> 1; else -> 2 } }
}

@Composable
internal fun LibraryNav.Reminders() {
    val today = LibraryRules.today()
    val clothes = rows()
    val alerts = libraryReminders(clothes, ui.home(), today)
    val saved = rows("reminders").associateBy { it.libId }
    val byId = clothes.associateBy { it.libId }
    val states = alerts.associate { it.key to it.status(saved[it.key], today) }
    var tab by rememberSaveable { mutableStateOf(if (id == "open" || (ui.route.trimEnd('/') == "garments/reminders" && "待处理" in states.values)) "待处理" else "全部") }
    var type by rememberSaveable { mutableStateOf("全部类型") }
    var typesExpanded by rememberSaveable { mutableStateOf(false) }
    var expanded by rememberSaveable { mutableStateOf<String?>(null) }
    var snoozeKey by rememberSaveable { mutableStateOf("") }
    var snoozeCondition by rememberSaveable { mutableStateOf("") }
    val visible = alerts.filter { (tab == "全部" || tab == states[it.key]) && (type == "全部类型" || type == it.type) }
    val current = if (expanded == "") null else visible.find { it.key == expanded }
        ?: visible.find { states[it.key] == "待处理" } ?: visible.firstOrNull()
    val canComplete = writable && current != null && states[current.key] == "待处理"
    fun update(alert: LibraryReminder, delay: Int? = null) {
        if (!writable) return
        val originalState = states[alert.key]
        // A sync may have changed the threshold or garment while the dialog was open.
        ui.refresh()
        val now = LibraryRules.today()
        val old = rows("reminders").find { it.libId == alert.key }
        val live = libraryReminders(rows(), ui.home(), now).find { it.key == alert.key }
        if (live == null || live.fingerprint != alert.fingerprint || live.status(old, now) != originalState) {
            ui.message("提醒已变化，已重新计算，请核对后再处理")
            return
        }
        if (delay == null) {
            if (old == null || originalState == "待处理") return
            ui.remove("reminders", alert.key)
        } else {
            if (originalState != "待处理" || delay !in listOf(0, 1, 3, 7)) return
            val until = if (delay > 0) LocalDate.parse(now).plusDays(delay.toLong()).toString() else ""
            val record = JSONObject().put("id", alert.key).put("fingerprint", alert.fingerprint)
                .put("state", if (delay == 0) "done" else "snoozed").put("until", until)
            if (old != null) record.put("_rev", old.optLong("_rev", 1L))
            save("reminders", record, false)
        }
        val refreshed = rows("reminders").find { it.libId == alert.key }
        if (alert.status(refreshed, now) != originalState) {
            expanded = null
            ui.message(when (delay) { null -> "已恢复待处理"; 0 -> "已标记；条件变化时会重新提醒"; else -> "已暂缓 $delay 天" })
        }
    }
    ReminderTabs(listOf("全部", "待处理", "已暂缓", "已处理"), tab) { tab = it; expanded = null }
    if (visible.isEmpty()) {
        val shape = RoundedCornerShape(16.dp)
        Column(Modifier.fillMaxWidth().heightIn(min = 148.dp).shadow(2.dp, shape).background(Color(0xFFFFFCF5))
            .border(1.dp, Color(0xFFECD7C3), shape).padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterVertically)) {
            Text("当前没有这类提醒", fontWeight = FontWeight.Bold, fontSize = 17.sp, color = reminderInk)
            Text("查看全部提醒", Modifier.clip(reminderPill).clickable { tab = "全部"; type = "全部类型"; typesExpanded = false; expanded = null }
                .padding(vertical = 7.dp).background(Color(0xFFFFF9F3), reminderPill).border(1.dp, Color(0xFFE7C8B1), reminderPill).padding(11.dp, 5.dp),
                fontSize = 12.sp, lineHeight = 20.sp, fontWeight = FontWeight.Bold, color = reminderInk)
        }
    }
    for (alert in visible) key(alert.key) {
        val status = states.getValue(alert.key)
        ReminderCard(alert, status, saved[alert.key]?.lib("until").orEmpty(), current?.key == alert.key,
            alert.ids.mapNotNull { byId[it] }, toggle = { expanded = if (current?.key == alert.key) "" else alert.key },
            action = {
                if (status == "待处理") { snoozeKey = alert.key; snoozeCondition = alert.fingerprint }
                else update(alert)
            })
    }
    if (canComplete && current != null) {
        ReminderButton("标记当前提醒已处理", Modifier.fillMaxWidth().semantics { contentDescription = "标记「${current.title}」已处理" },
            icon = Icons.Rounded.CheckCircleOutline, primary = true) { update(current, 0) }
    }
    Text((if (canComplete) "只处理「${current?.title}」。 " else "") + "ⓘ 处理后重新计算库存", Modifier.fillMaxWidth(),
        fontSize = 12.sp, color = Color(0xFF586773), textAlign = TextAlign.Center, lineHeight = 17.sp)
    ReminderDisclosure("按类型筛选 · $type", typesExpanded, true) { typesExpanded = !typesExpanded }
    if (typesExpanded) ReminderTabs(listOf("全部类型", "洗护", "尺码", "库存"), type) { type = it; expanded = null }
    if (writable && snoozeKey.isNotEmpty()) {
        val target = visible.find { it.key == snoozeKey && it.fingerprint == snoozeCondition && states[it.key] == "待处理" }
        if (target == null) LaunchedEffect(snoozeKey) {
            snoozeKey = ""
            ui.message("提醒已变化，已重新计算，请核对后再处理")
        } else AlertDialog(onDismissRequest = { snoozeKey = "" }, title = { Text("暂缓多久？") },
            text = { Text("同一提醒的依据变化时，会重新提醒。库存和洗护记录不会跟着修改。") },
            confirmButton = {
                Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    for (n in listOf(1, 3, 7)) ReminderButton("暂缓 $n 天", Modifier.fillMaxWidth(), primary = n == 1) {
                        snoozeKey = ""; update(target, n)
                    }
                }
            }, dismissButton = { TextButton({ snoozeKey = "" }) { Text("取消") } })
    }
}

private fun LibraryReminder.status(saved: JSONObject?, today: String): String = when {
    saved == null || saved.lib("fingerprint") != fingerprint -> "待处理"
    saved.lib("state") == "done" -> "已处理"
    saved.lib("state") == "snoozed" && saved.lib("until") > today -> "已暂缓"
    else -> "待处理"
}

private val reminderInk = Color(0xFF234B60)
private val reminderPill = RoundedCornerShape(50)
private val reminderBlue = Brush.verticalGradient(listOf(Color(0xFF548FA6), Color(0xFF3C758C)))

@Composable private fun ReminderTabs(labels: List<String>, active: String, choose: (String) -> Unit) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 3.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        for (label in labels) {
            val chosen = active == label
            val fill = if (chosen) Modifier.background(reminderBlue) else Modifier.background(Color(0xFFF9EEE2))
            Box(Modifier.weight(1f).heightIn(min = 44.dp).shadow(1.dp, reminderPill).then(fill)
                .border(1.dp, if (chosen) Color(0xFF57899B) else Color(0xFFF1DFCD), reminderPill)
                .semantics { selected = chosen }.clickable { choose(label) }.padding(2.dp), contentAlignment = Alignment.Center) {
                Text(label, color = if (chosen) Color.White else Color(0xFF294553), fontWeight = FontWeight.Bold,
                    fontSize = if (labels.first() == "全部类型") 12.sp else 15.sp, textAlign = TextAlign.Center, lineHeight = 18.sp)
            }
        }
    }
}

@Composable private fun ReminderButton(label: String, modifier: Modifier = Modifier, icon: ImageVector? = null,
    primary: Boolean = false, warning: Boolean = false, click: () -> Unit) {
    val ink = when { primary -> Color.White; warning -> Color(0xFF8F463D); else -> Color(0xFF245A6F) }
    val fill = if (primary) Modifier.background(Brush.linearGradient(listOf(Color(0xFF5C99AE), Color(0xFF326B83))))
        else Modifier.background(if (warning) Color(0xFFFFF1EB) else Color(0xFFE7F2F5))
    val edge = when { primary -> Color(0xFF54889D); warning -> Color(0xFFEDC5B7); else -> Color(0xFFBAD5DF) }
    Row(modifier.heightIn(min = if (primary) 49.dp else 44.dp).clip(reminderPill).then(fill)
        .border(1.dp, edge, reminderPill).clickable(onClick = click).padding(7.dp, 5.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp, Alignment.CenterHorizontally)) {
        if (icon != null) Icon(icon, null, Modifier.size(if (primary) 27.dp else 19.dp), tint = ink)
        Text(label, fontSize = if (primary) 20.sp else 14.sp, color = ink, fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.Center)
    }
}

@Composable private fun ReminderDisclosure(label: String, expanded: Boolean, center: Boolean = false, click: () -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(onClick = click), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = if (center) Arrangement.Center else Arrangement.Start) {
        Icon(if (expanded) Icons.Rounded.ArrowDropDown else Icons.Rounded.ArrowRight, null, Modifier.size(19.dp), tint = reminderInk)
        Text(label, color = Color(0xFF38596A), fontSize = 12.sp)
    }
}

@Composable private fun ReminderArt(alert: LibraryReminder) {
    val original = when {
        alert.type == "洗护" && alert.category == "鞋袜" -> "sock"
        alert.type == "尺码" && alert.category == "上装" -> "shirt"
        alert.type == "库存" && alert.category == "鞋袜" && alert.stock?.ready == 0 -> "boots"
        else -> null
    }
    if (original != null) Picture("/assets/decorations/m19-reminder-$original-original.webp", Modifier.size(47.dp, 44.dp))
    else {
        val example = when {
            alert.type == "尺码" -> "cardigan-blue"
            alert.type == "洗护" -> "socks-cream"
            alert.category == "鞋袜" -> "shoes-mary-jane"
            else -> "sweater-oat"
        }
        Picture("/assets/samples/garments/sample-garment-$example-thumb.webp", Modifier.size(47.dp, 44.dp)
            .background(Brush.verticalGradient(listOf(Color(0xFFF9E6D8), Color(0xFFEFD6C2))), RoundedCornerShape(13.dp)).padding(2.dp))
    }
}

@Composable private fun LaundryBasket(reference: Boolean, modifier: Modifier) {
    if (reference) {
        Picture("/assets/decorations/m19-laundry-basket-original.webp", modifier.aspectRatio(363f / 359f))
        return
    }
    BoxWithConstraints(modifier.height(115.dp)) {
        val width = maxWidth
        val rim = RoundedCornerShape(22.dp, 22.dp, 27.dp, 27.dp)
        Spacer(Modifier.offset(width * .08f, 25.dp).fillMaxWidth(.79f).height(78.dp).shadow(4.dp, rim)
            .background(Color(0xFFF1CBA2)).drawBehind {
                var x = -12.dp.toPx()
                while (x < size.width) {
                    drawLine(Color(0xFFCA986C), Offset(x, 0f), Offset(x + 12.dp.toPx(), size.height), 3.dp.toPx())
                    x += 11.dp.toPx()
                }
                for (i in 0..9) {
                    val y = i * 8.dp.toPx()
                    drawLine(Color(0x49AE794D), Offset(0f, y), Offset(size.width, y), 2.dp.toPx())
                }
            }.border(4.dp, Color(0xFFCB9566), rim))
        Spacer(Modifier.offset(width * .06f, 25.dp).fillMaxWidth(.83f).height(25.dp)
            .background(Color(0xFF9B674D), reminderPill).border(5.dp, Color(0xFFE8B887), reminderPill))
        Spacer(Modifier.offset(width * .17f, 28.dp).fillMaxWidth(.31f).height(59.dp).rotate(12f)
            .shadow(3.dp, RoundedCornerShape(7.dp)).background(Color(0xFFE7DED0)).drawBehind {
                for (i in listOf(16, 24, 43, 51)) {
                    val y = i.dp.toPx()
                    drawLine(Color(0xFF9BB4C6), Offset(0f, y), Offset(size.width, y), 4.dp.toPx())
                }
            })
        Picture("/assets/samples/garments/sample-garment-socks-cream-thumb.webp", Modifier.align(Alignment.BottomEnd)
            .offset(width * .06f, 5.dp).fillMaxWidth(.65f).height(70.dp).rotate(-11f))
    }
}

@Composable private fun EvidenceText(value: String, stock: Boolean = false) {
    val content = buildAnnotatedString {
        append(value)
        if (stock) Regex("[0-9]+").findAll(value).forEach {
            addStyle(SpanStyle(color = if (value.startsWith("ⓘ")) Color(0xFFAC4B40) else Color(0xFF23576A),
                fontSize = 16.sp, fontWeight = FontWeight.ExtraBold), it.range.first, it.range.last + 1)
        }
    }
    Text(content, Modifier.fillMaxWidth().background(Color(0xFFF7E9DD), RoundedCornerShape(12.dp)).padding(8.dp, 6.dp),
        fontSize = 13.sp, lineHeight = 18.sp, color = Color(0xFF314C59))
}

@Composable private fun EvidenceNote(value: String) {
    Text(value, fontSize = 11.sp, lineHeight = 15.sp, color = Color(0xFF6E5D53))
}

@OptIn(ExperimentalLayoutApi::class)
@Composable private fun LibraryNav.ReminderCard(alert: LibraryReminder, status: String, until: String, expanded: Boolean,
    related: List<JSONObject>, toggle: () -> Unit, action: () -> Unit) {
    val laundry = alert.type == "洗护"
    val sizing = alert.type == "尺码"
    val pending = status == "待处理"
    val compact = laundry && pending && related.isNotEmpty()
    val waiting = laundry && related.isNotEmpty() && related.all { it.lib("care") == "待洗" }
    val stats = alert.stock
    val badge = when {
        sizing -> "尺码"
        waiting -> "待洗影响"
        laundry -> "洗护影响"
        alert.key.startsWith("temporary-") -> "暂不可穿"
        else -> "库存短缺"
    }
    val summary = when {
        stats == null -> alert.summary
        laundry -> "${alert.category} · 待洗或晾晒 ${stats.dirty} 件"
        else -> "可穿 ${stats.ready} 件 · 最低 ${stats.minimum} 件"
    }
    val shape = RoundedCornerShape(19.dp)
    val edge = when { !expanded -> Color(0xFFF2DDCC); laundry -> Color(0xFFF3C8BE); else -> Color(0xFFEDCFC0) }
    var showRelated by rememberSaveable(alert.key) { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth().shadow(if (expanded) 4.dp else 2.dp, shape)
        .background(Brush.linearGradient(listOf(Color(0xFFFBEFE4), Color(0xFFFCF5EE))))
        .border(if (expanded) 2.dp else 1.dp, edge, shape).padding(horizontal = 11.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(7.dp)) {
        Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(onClick = toggle).semantics { stateDescription = status },
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            ReminderArt(alert)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(if (laundry) "暂时不够穿" else alert.title, fontSize = 18.sp, lineHeight = 22.sp,
                        fontWeight = FontWeight.Black, color = reminderInk)
                    Text(badge, Modifier.background(if (sizing) Color(0xFFC9E0E7) else Color(0xFFF6D6CB), reminderPill).padding(7.dp, 2.dp),
                        color = if (sizing) Color(0xFF356A80) else Color(0xFF8C4039), fontSize = 12.sp, lineHeight = 15.sp, fontWeight = FontWeight.Bold)
                }
                if (!(expanded && laundry)) Text(summary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, lineHeight = 17.sp, color = Color(0xFF526472))
            }
            Icon(if (expanded) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore, null, Modifier.size(24.dp), tint = reminderInk)
        }
        if (expanded) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                if (laundry) LaundryBasket(alert.category == "鞋袜" && related.any { it.lib("care") == "待洗" }, Modifier.weight(.75f))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    if (stats != null) {
                        val dirty = if (stats.dirty > 0) "${stats.dirty} 件${if (waiting) "待洗" else "待洗或晾晒"}，" else ""
                        EvidenceText("${alert.category}共 ${stats.fit} 件合身，${dirty}可穿 ${stats.ready} 件", stock = true)
                        EvidenceText("ⓘ 低于设置的 ${stats.minimum} 件", stock = true)
                    } else EvidenceText(alert.summary + if (alert.days > 0) " · 复查间隔 ${alert.days} 天" else "")
                    if (!compact) EvidenceNote(alert.explanation + when (status) {
                        "已暂缓" -> " · 下次复查 $until"
                        "已处理" -> " · 本次已处理"
                        else -> ""
                    })
                }
            }
            if (related.isNotEmpty()) {
                HorizontalDivider(color = Color(0xFFF0DED0))
                ReminderDisclosure("相关衣物 ${related.size} 件", showRelated) { showRelated = !showRelated }
                if (showRelated) {
                    if (compact) EvidenceNote(alert.explanation)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        related.forEach { item -> ReminderButton(item.libName) { open("detail", item.libId) } }
                    }
                }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                ReminderButton(if (sizing) "检查相关衣物" else "查看相关衣物", Modifier.weight(1.4f), Icons.Rounded.Checkroom) {
                    open("items", WardrobeFilter(alert = alert.key).route())
                }
                if (writable) ReminderButton(if (pending) "暂缓" else "恢复待处理", Modifier.weight(1f),
                    icon = if (pending) Icons.Rounded.PauseCircleOutline else null, warning = pending, click = action)
            }
        }
    }
}
