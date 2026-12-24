package cn.he.desk

import androidx.activity.compose.BackHandler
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
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject

@Composable internal fun LibraryNav.SetDetail(set: JSONObject) {
    WebTitle("套装详情")
    val members = set.libArray("members")
    val validMembers = set.isNull("members") || set.optJSONArray("members")?.length() == members.size
    val canEdit = writable && !set.libArchived && validMembers
    var manage by rememberSaveable { mutableStateOf(false) }
    val editing = manage && canEdit
    val copies = rows(kind, true).filterNot { it.libSet }.associateBy { it.libId }
    val assigned = rows().filter { it.libSet && it.libId != set.libId }.flatMap { it.libArray("members") }
        .map { it.lib("bookId") }.filter(String::isNotBlank).toSet()
    if (!validMembers) Text("部分册目格式有误，请先核对原记录。为保留现有资料，暂不能更改册目。", color = detailRust)
    val total = set.optInt("setCount").takeIf { it in 1..999 }
    val missing = total?.let { (it - members.size).coerceAtLeast(0) } ?: 0
    val named = members.count { it.lib("name").isNotBlank() }
    val linked = members.count { copies[it.lib("bookId")]?.libArchived == false }
    val logs = detailReadings().groupBy { it.lib("bookId") }
    val pay = itemPayment(set)
    var slot by rememberSaveable(set.toString()) { mutableIntStateOf(-1) }
    if (canEdit) WebAction(if (editing) "完成" else "管理册目") { manage = !manage; slot = -1 }
    BackHandler(editing) { if (slot >= 0) slot = -1 else manage = false }
    fun commit(list: List<JSONObject>): Boolean {
        if (!canEdit || item()?.toString() != set.toString()) {
            ui.message("套装已有变化，请重新核对册目")
            return false
        }
        val before = ui.rows(kind)
        save(kind, set.libCopy().put("members", JSONArray(list)), false)
        return ui.rows(kind) !== before
    }
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Brush.verticalGradient(listOf(Color(0xFFF7DDC4), Color(0xFFDAB38E)))).border(4.dp, Color(0xFFEFC09A), RoundedCornerShape(16.dp))) {
            Picture("/assets/decorations/prop-pothos-thumb.webp", Modifier.align(Alignment.TopEnd).width(76.dp))
            Picture("/assets/backgrounds/bg-book-set-original-deck.webp", Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(14.dp))
            Row(Modifier.fillMaxWidth().padding(start = 10.dp, end = 10.dp, top = 11.dp, bottom = 16.dp), horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.Bottom) {
                if (set.lib("photo").isNotEmpty()) ItemPhoto(set.lib("photo"), "套装", Modifier.weight(1.75f).height(130.dp))
                else LibThumb(set, true, Modifier.weight(1.75f).height(130.dp))
                members.take(3).forEachIndexed { i, m ->
                    LibThumb(copies[m.lib("bookId")] ?: m, true, Modifier.weight(.71f).height(91.dp).rotate((i - 1) * 5f))
                }
                if (missing > 0) Box(Modifier.weight(.44f).height(88.dp).background(detailPaper, RoundedCornerShape(6.dp)), contentAlignment = Alignment.Center) { Text("?", style = HouseStyle.type(24)) }
            }
        }
        Column(Modifier.fillMaxWidth(.92f).background(Color(0xFFF9E7D4), RoundedCornerShape(18.dp)).padding(7.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(set.libName, color = detailSea, style = HouseStyle.type(20, true), textAlign = TextAlign.Center)
            Text((total?.let { "共 $it 册 · " } ?: "") + "登记册名 $named 册 · 已关联藏书 $linked 册", style = HouseStyle.type(13))
            val pending = (total ?: members.size) - named
            val issues = listOfNotNull(if (total == null) "总册数待核实" else null, if (pending > 0) "待补 $pending 册" else null,
                if (linked < members.size) "待核对关联 ${members.size - linked} 册" else null)
            if (issues.isNotEmpty()) Text(issues.joinToString(" · "), color = detailRust, style = HouseStyle.type(13))
        }
    }
    if (writable) ItemPaper(tint = detailPeach) {
        Row(Modifier.fillMaxWidth().padding(HouseStyle.inset), horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Rounded.ShoppingCart, null, tint = detailRust)
            Text("整套${if (pay.amount != null) "实付" else "费用"} ${pay.text}", Modifier.weight(1f), color = detailRust, style = HouseStyle.type(15, true))
            Text("拆册不新增支出", style = HouseStyle.type(12))
        }
    }
    @Composable fun memberForm(index: Int) {
        val target = members.getOrNull(index)
        val choices = copies.values.filter { b -> !b.libArchived && b.libId !in assigned && (!b.optBoolean("demo") || set.optBoolean("demo")) && members.none { it.lib("bookId") == b.libId } }
        key(set.toString(), index) {
            var query by rememberSaveable { mutableStateOf("") }
            var chosen by rememberSaveable { mutableStateOf("") }
            var name by rememberSaveable { mutableStateOf("") }
            var summary by rememberSaveable { mutableStateOf("") }
            var confirm by remember { mutableStateOf(false) }
            val copy = choices.find { it.libId == chosen }
            val title = if (target != null) target.lib("name").ifBlank { copy?.libName.orEmpty() } else copy?.libName ?: name.trim()
            fun submit() {
                if (target != null && target.lib("bookId").isNotBlank()) return ui.message("该册目已有副本，请先解除关联")
                if ((target != null || chosen.isNotBlank()) && (copy == null || item(kind, chosen)?.toString() != copy.toString())) return ui.message("请重新核对要关联的单册")
                if (title.isBlank() || title.length > 160) return ui.message("请填写册目名称，最多 160 字")
                if (target == null && members.any { it.lib("bookId").isEmpty() && LibraryRules.norm(it.libName) == LibraryRules.norm(title) }) return ui.message("已有同名册目，请先在原位置核对或关联")
                val member = (target?.libCopy() ?: JSONObject()).put("name", title).put("bookId", copy?.libId ?: JSONObject.NULL)
                if (target == null && summary.isNotBlank()) member.put("summary", summary.trim())
                if (commit(members.toMutableList().apply { if (target == null) add(member) else this[index] = member })) {
                    slot = -1; query = ""; name = ""; summary = ""; chosen = ""
                }
            }
            LibPanel {
                Text(if (target == null) "补充一个册目" else "关联第${index + 1}册 · ${target.libName}", style = HouseStyle.type(16, true))
                LibField("搜索已有单册", query, 140) { query = it; chosen = "" }
                if (assigned.isNotEmpty()) Text("已在其他在用套装的单册需先解除原关联。", style = HouseStyle.type(13))
                fun label(x: JSONObject) = "${x.libName} · ${x.libLine("edition", "isbn", "position")} · ${x.libId}"
                val visible = choices.filter { it.libMatches(query) || it.libId.contains(query, true) }
                ItemSelect("关联已有单册", copy?.let { label(it) }.orEmpty(), visible.map { label(it) }, if (target == null) "先记录册名，不关联实物" else "请选择已有单册") { value ->
                    chosen = visible.find { label(it) == value }?.libId.orEmpty()
                }
                if (target == null) {
                    if (copy == null) LibField("册目书名", name, 160) { name = it }
                    LibField("简介（选填）", summary, 400, 2) { summary = it }
                    Text("只登记册目或关联已有单册，不会新增支出。")
                } else Text("保留原册目名称、简介与顺序，不增加库存或支出。")
                HouseButton(if (target == null) "保存册目" else "确认关联", Modifier.fillMaxWidth(), primary = true) {
                    if (target != null && copy != null && LibraryRules.norm(title) != LibraryRules.norm(copy.libName)) confirm = true else submit()
                }
                if (target != null) TextButton({ slot = -1 }) { Text("取消本次关联") }
            }
            if (confirm && copy != null) AlertDialog(onDismissRequest = { confirm = false }, title = { Text("请核对不同的书名") },
                text = { Text("将「${copy.libName}」关联到「$title」，保留原册目名称。") },
                confirmButton = { TextButton({ confirm = false; submit() }) { Text("确认关联") } },
                dismissButton = { TextButton({ confirm = false }) { Text("取消") } })
        }
    }
    members.forEachIndexed { i, member -> key(i, member.toString()) {
        val linkedId = member.lib("bookId")
        val copy = copies[linkedId]
        val name = member.lib("name").ifBlank { copy?.libName ?: "未命名册目" }
        val count = copy?.takeUnless { it.libArchived }?.copyReads(logs[linkedId].orEmpty())?.size ?: 0
        val state = when {
            copy == null -> if (linkedId.isEmpty()) "已登记册名 · 未关联" else "原关联副本已移除"
            copy.libArchived -> "关联副本已归档"
            copy.libReading == "常读" -> "常读"
            count > 0 -> "读过"
            else -> copy.libReading.ifBlank { "未标记" }
        }
        var show by rememberSaveable { mutableStateOf(false) }
        val code = LibraryRules.isbn(copy?.lib("isbn").orEmpty())
        val duplicate = copies.values.any { it.libId != linkedId && (LibraryRules.norm(it.libName) == LibraryRules.norm(name) || code.isNotBlank() && LibraryRules.isbn(it.lib("isbn")) == code) }
        ItemPaper {
            Row(Modifier.fillMaxWidth().clickable { if (copy != null) open("detail", linkedId) else show = !show }.padding(8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                LibThumb(copy ?: member, true, Modifier.size(55.dp, 64.dp))
                Column(Modifier.weight(1f)) {
                    Text(name, style = HouseStyle.type(16, true))
                    LibRow { ItemTag(state); if (count > 0) ItemTag("本册共读 $count 次") }
                }
                Icon(if (show) Icons.Rounded.ExpandMore else Icons.Rounded.ChevronRight, null)
            }
            if (show || copy != null && member.lib("summary").isNotBlank()) Text(member.lib("summary").ifBlank { "暂无册目简介。未核实子册版本或持有状态。" }, Modifier.padding(9.dp))
            if (copy != null && copy.libName != name) Text("关联藏书 · ${copy.libName}", Modifier.padding(horizontal = 9.dp))
            if (duplicate || editing && copy != null && !copy.libArchived) LibRow {
                if (duplicate) TextButton({ open("check", code.ifBlank { name }) }) { Text("核对重复线索") }
                if (editing && copy != null && !copy.libArchived) TextButton({ open("reading", "new:$linkedId") }) { Text("补录共读") }
            }
            if (editing) LibRow {
                if (linkedId.isNotBlank()) TextButton({
                    commit(members.toMutableList().apply { this[i] = member.libCopy().put("name", name).put("bookId", JSONObject.NULL) })
                }) { Text("解除关联") }
                else TextButton({ slot = i }) { Text("关联到该册") }
                LibConfirm("删除册目", "移除「$name」？单册和共读历史仍保留。") { commit(members.filterIndexed { index, _ -> index != i }) }
            }
        }
        if (editing && slot == i && linkedId.isBlank()) memberForm(i)
    } }
    repeat(missing.coerceAtMost(3)) { i ->
        ItemPaper { Text("第${members.size + i + 1}册 待补充 · 册目未齐，查重结果可能不完整", Modifier.fillMaxWidth().clickable(enabled = canEdit) { manage = true; slot = -1 }.padding(HouseStyle.inset), color = detailRust, style = HouseStyle.type(13)) }
    }
    if (missing > 3) Text("另有 ${missing - 3} 册待补充。")
    if (editing) {
        if (slot < 0) {
            if (members.size < minOf(99, total ?: 99)) memberForm(-1)
            else Text("套装册目已满。可在已有册目位置点「关联到该册」，或先调整总册数。")
        }
        HouseButton("编辑套装信息") { open("edit", id) }
    } else if (canEdit) HouseButton("⊕ 补充或关联单册", Modifier.fillMaxWidth(), primary = true) { manage = true; slot = -1 }
    if (canEdit || pay.order != null) HouseButton(if (pay.order != null) "查看整套购买" else "登记整套购买", Modifier.fillMaxWidth()) { ui.openItemCost(kind, set) }
    if (writable) ItemFold("金额分析分摊 · 可选", Icons.Rounded.PieChart) {
        if (pay.amount != null && total != null) Text("按 $total 册均分，平均约 ${((pay.amount + total / 2) / total).yuanLabel()} / 册。仅为实付估算，不会写入单册、账本或退款。")
        else Text("需要填写总册数和实付金额后才能估算。不产生新的账目。")
    }
    BookInfo(set)
    LibRow {
        HouseButton("内容比较", compact = true) { open("compare", "books:$id") }
        if (canEdit) HouseButton("加入想读", compact = true) { addWish(set, catalog = false) }
    }
    if (canEdit && set.libStock == "借出") ItemFold("登记归还", Icons.Rounded.MenuBook) { BookLoan(set) }
    ItemArchive(set)
}
