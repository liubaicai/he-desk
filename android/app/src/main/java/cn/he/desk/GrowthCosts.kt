package cn.he.desk

import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import java.time.YearMonth
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

internal fun Desk.itemCostOrder(kind: String, item: JSONObject): JSONObject? {
    val orders = rows("purchases").filter { it.liveRecord }
    orders.find { p -> p.orderLines().any { it.lineKey == "$kind:${item.gId}" } }?.let { return it }
    if (kind != "books") return null
    val sets = rows("books").filter { b -> !b.optBoolean("deleted") && b.gText("format") == "set" &&
        b.gList("members").any { it.gText("bookId") == item.gId } }.map { it.gId }.toSet()
    return orders.find { p -> p.orderLines().any { it.gText("kind") == "books" && it.gId in sets } }
}

internal fun Desk.openItemCost(kind: String, item: JSONObject) {
    if (readOnly || kind !in listOf("books", "garments")) return
    val order = itemCostOrder(kind, item)
    val root = if (kind == "books") rows("books").find { it.liveRecord && it.gText("format") == "set" &&
        it.gList("members").any { m -> m.gText("bookId") == item.gId } } else null
    go(if (order != null) "costs/detail/${order.gId}" else "costs/new/$kind/${(root ?: item).gId}")
}

private fun Desk.standaloneCosts() = store.addresses().isEmpty() && store.session().length() == 0
internal fun Desk.canExportCosts(): Boolean {
    val profile = store.session()
    val role = profile.optJSONObject("account").gText("role")
    return !readOnly && (standaloneCosts() || role == "admin" || profile.gText("mode") == "local" && role.isEmpty())
}

private fun Desk.exportScope(): List<String> {
    val session = store.session()
    val account = session.optJSONObject("account")
    return listOf(session.gText("mode"), account.gText("id"), account.gText("home"), account.gText("role"))
}

internal fun costPhoto(order: JSONObject, inventory: Map<String, List<JSONObject>>): String {
    val line = order.orderLines().firstOrNull()
    return order.gText("photo").ifBlank {
        inventory[line.gText("kind")]?.find { it.gId == line?.gId }.gText("photo")
    }.ifBlank {
        if (order.optBoolean("demo")) when (order.gId) {
            "demo-purchase-1" -> "/assets/samples/garments/sample-garment-cardigan-blue-thumb.webp"
            "demo-purchase-2" -> "/assets/samples/books/sample-book-animal-friends-thumb.webp"
            "demo-purchase-3" -> "/assets/samples/garments/sample-garment-jacket-beige-thumb.webp"
            else -> ""
        } else ""
    }.ifBlank { "/assets/icons/${if (order.gText("category") == "图书") "book-closed" else "wallet"}-96x96.png" }
}

private val filterSaver = listSaver<CostFilter, String>(
    save = { listOf(it.category, it.from, it.to, it.type, it.query) },
    restore = { CostFilter(it[0], it[1], it[2], it[3], it[4]) }
)

@Composable
fun CostsScreen(ui: Desk, exportRequest: Int = 0) {
    if (ui.readOnly) {
        Page("花费账本") { Text("只有小屋管理员和编辑成员可以查看购买与退款。") }
        return
    }
    val orders = ui.rows("purchases").filter { it.liveRecord && it.gText("category") in costCategories }
    val inventory = mapOf("books" to ui.rows("books"), "garments" to ui.rows("garments"))
    val linked = ui.route.startsWith("costs/new/")
    val detail = ui.route.startsWith("costs/detail/")
    val seed = if (linked) costCandidates(inventory, ui.rows("purchases"), "").find {
        ui.route == "costs/new/${it.gText("kind")}/${it.gId}"
    } else null
    val initial = when { linked -> "记一笔购买"; detail -> "购买详情"; else -> "花费账本" }
    var stack by rememberSaveable { mutableStateOf(arrayListOf(initial)) }
    var period by rememberSaveable { mutableStateOf("按月") }
    var month by rememberSaveable { mutableStateOf(YearMonth.from(houseDay()).toString()) }
    var year by rememberSaveable { mutableStateOf(month.take(4)) }
    var category by rememberSaveable { mutableStateOf("") }
    var filter by rememberSaveable(stateSaver = filterSaver) { mutableStateOf(CostFilter()) }
    var id by rememberSaveable { mutableStateOf(if (detail) ui.route.substringAfter("costs/detail/") else "") }
    var focus by rememberSaveable { mutableStateOf("") }
    var handled by rememberSaveable { mutableIntStateOf(exportRequest) }
    val order = orders.find { it.gId == id }
    val page = stack.last()
    val holder = rememberSaveableStateHolder()
    val token = "${stack.size}:$page"
    fun push(title: String) { stack = ArrayList(stack + title) }
    fun back() {
        holder.removeState(token)
        if (stack.size > 1) stack = ArrayList(stack.dropLast(1)) else ui.back()
    }
    fun view(row: JSONObject, refundKey: String = "") { id = row.gId; focus = refundKey; push("购买详情") }
    fun create() { id = ""; push("记一笔购买") }
    fun created(row: JSONObject) {
        holder.removeState(token)
        id = row.gId
        focus = ""
        stack = ArrayList(stack.dropLast(1) + "购买详情")
    }
    val current = when (period) {
        "按月" -> CostFilter(category, "$month-01", YearMonth.parse(month).atEndOfMonth().toString())
        "按年" -> CostFilter(category, "$year-01-01", "$year-12-31")
        else -> CostFilter(category)
    }
    fun ledger(f: CostFilter) { filter = f; push("购买与退款") }
    LaunchedEffect(exportRequest) {
        if (exportRequest > handled && page == "花费账本" && ui.canExportCosts()) ledger(current)
        handled = exportRequest
    }
    BackHandler(stack.size > 1) { back() }
    val fromLedger = "购买与退款" in stack
    val selected = if (fromLedger) filter.category else category
    WebTitle(if (page == "编辑购买" || page == "记一笔购买") "记录一笔购买" else page)
    holder.SaveableStateProvider(token) {
        when (page) {
            "花费账本" -> SpendingHome(orders, inventory, current, period, month, year,
                { p, m, y -> period = p; month = m; year = y }, { category = it }, ::ledger,
                { view(it) }, ::create, { push(if (it) "补购买日期" else "补充价格") })
            "购买与退款" -> SpendingLedger(ui, orders, inventory, filter, { filter = it }, ::view, ::create, { push("补充价格") })
            else -> Column(Modifier.fillMaxSize().background(Color(0xfffff5ec)).verticalScroll(rememberScrollState())
                .padding(horizontal = if (page == "购买详情") 9.dp else 12.dp, vertical = 8.dp).imePadding(),
                verticalArrangement = Arrangement.spacedBy(9.dp)) {
                when (page) {
                    "补充价格", "补购买日期" -> SpendingBackfill(ui, orders, inventory, selected, page == "补购买日期",
                        fromLedger && filter != CostFilter(selected), { view(it) }, { id = it.gId; push("编辑购买") }, ::back)
                    "记一笔购买" -> if (linked && seed == null) Text("物品已记账、归档或属于套装，请返回库存核对。")
                        else PurchaseEditor(ui, null, inventory, seed, selected, ::back, ::created)
                    else -> if (order == null) SpendCard {
                        val inQueue = stack.any { it == "补充价格" || it == "补购买日期" }
                        Column(Modifier.fillMaxWidth().heightIn(min = 142.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(14.dp,Alignment.CenterVertically)) {
                            SpendText("没有这笔购买记录",17,spendInk,true)
                            SpendButton(if (inQueue) "返回待补记录" else "查看流水",height = 44) {
                                if (inQueue || fromLedger) back() else {
                                    holder.removeState(token)
                                    filter = current
                                    stack = ArrayList(stack.dropLast(1) + "购买与退款")
                                }
                            }
                        }
                    }
                        else if (page == "编辑购买") PurchaseEditor(ui, order, inventory, null, selected, ::back)
                        else PurchaseDetail(ui, order, focus, inventory, { push("编辑购买") }, ::back)
                }
            }
        }
    }
}

// Match the server's signed cents and CSV formula escaping for an unbound offline installation.
private fun localLedgerCsv(entries: List<CostEntry>): String = buildString {
    fun row(vararg fields: Any?) {
        append(fields.joinToString(",") { field ->
            val value = field?.toString().orEmpty()
            val prefix = if (field is String && Regex("^(?:[\\s\uFEFF]*[=+@-]|[\\t\\r\\n])").containsMatchIn(value)) "'" else ""
            "\"$prefix${value.replace("\"", "\"\"")}\""
        }).append("\r\n")
    }
    append('\uFEFF')
    row("流水 ID", "购买 ID", "实际日期", "类型", "分类", "物品", "渠道", "带符号金额（分）", "数据")
    for (e in entries) {
        val order = e.order
        val type = when (e.type) {
            "付款" -> "payment"
            "礼物" -> "gift"
            "退款" -> e.refund.gText("key").let { if (it == "legacy") "refund" else "refund:$it" }
            else -> "unknown"
        }
        row("${order.gId}:$type", order.gId, e.date, e.type, order.gText("category"), order.gText("name"),
            order.gText("channel"), e.amount, if (order.optBoolean("demo")) "示例" else "实际")
    }
}

@Composable
internal fun LedgerExport(ui: Desk, filter: CostFilter, entries: List<CostEntry>) {
    if (!ui.canExportCosts()) return
    val resolver = LocalContext.current.contentResolver
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var payload by remember { mutableStateOf<Pair<List<String>, String>?>(null) }
    val save = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        val receipt = payload
        payload = null
        if (uri == null || receipt == null) busy = false
        else if (!ui.canExportCosts() || receipt.first != ui.exportScope()) {
            busy = false
            ui.message("小屋会话已变更，请重新确认导出范围。")
        }
        else scope.launch {
            try {
                withContext(Dispatchers.IO) { checkNotNull(resolver.openOutputStream(uri, "wt")).bufferedWriter(Charsets.UTF_8).use { it.write(receipt.second) } }
                ui.message("流水已保存")
            } catch (_: Exception) { ui.message("无法写入所选文件。") } finally { busy = false }
        }
    }
    SpendButton(if (busy) "正在导出…" else "导出 CSV", enabled = !busy && filter.valid, size = 15, height = 44) {
        if (!ui.canExportCosts()) return@SpendButton
        val params = Uri.Builder().appendQueryParameter("scope", "transactions").appendQueryParameter("format", "csv")
            .appendQueryParameter("from", filter.from).appendQueryParameter("to", filter.to).appendQueryParameter("category", filter.category)
            .appendQueryParameter("type", when (filter.type) { "付款" -> "payment"; "退款" -> "refund"; "礼物" -> "gift"; else -> "all" })
            .appendQueryParameter("q", filter.query.trim()).build().encodedQuery
        busy = true
        val local = ui.standaloneCosts()
        val identity = ui.exportScope()
        scope.launch {
            try {
                val data = withContext(Dispatchers.IO) {
                    if (local) localLedgerCsv(entries) else ui.store.request("/api/export?$params", "POST", JSONObject())
                }
                check(data.substringBefore('\n').contains("流水 ID") && ui.canExportCosts() && identity == ui.exportScope()) { "请核对导出权限后重试。" }
                payload = identity to data
                save.launch("小鲸成长屋-流水-${houseDay()}.csv")
            } catch (e: Exception) { busy = false; payload = null; ui.message(e.message ?: "导出失败，请检查网络和权限。") }
        }
    }
}
