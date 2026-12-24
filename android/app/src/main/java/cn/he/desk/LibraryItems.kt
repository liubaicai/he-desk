package cn.he.desk

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.*
import org.json.JSONObject

internal class LibForm(val base: JSONObject, private val changes: MutableState<String>) {
    private val patch = JSONObject(changes.value)
    operator fun get(key: String) = if (patch.has(key)) patch.lib(key) else base.lib(key)
    operator fun set(key: String, value: String) { changes.value = patch.put(key, value).toString() }
    fun result(): JSONObject = base.libCopy().also { result -> patch.keys().forEach { result.put(it, patch.lib(it).trim()) } }
    @Composable fun field(key: String, label: String, limit: Int = 160, lines: Int = 1) {
        LibField(label, this[key], limit, lines) { this[key] = it }
    }
    @Composable fun pick(key: String, label: String, values: List<String>, empty: String = "未填写") {
        Text(label, style = MaterialTheme.typography.labelLarge)
        LibChoice(values, this[key], empty) { this[key] = it }
    }
}

@Composable
internal fun libForm(source: JSONObject): LibForm {
    val base = remember { source.libCopy() }
    return LibForm(base, rememberSaveable { mutableStateOf("{}") })
}

@Composable
internal fun LibraryNav.Detail() {
    val x = item() ?: return MissingItem()
    when {
        !books -> GarmentDetail(x)
        x.libSet -> SetDetail(x)
        else -> BookDetail(x)
    }
}

@Composable private fun LibraryNav.MissingItem() {
    LibPanel {
        Text(when {
            !books -> "这件衣物或草稿已不存在"
            page == "edit" -> "没有可编辑的图书"
            else -> "这条记录已移除，请返回列表。"
        }, style = MaterialTheme.typography.titleMedium)
        OutlinedButton({ open("items") }) { Text(if (books) "返回图书管理" else "回衣物列表") }
    }
}

@Composable
internal fun LibraryNav.ItemEditor() {
    val wish = page == "wishEdit"
    val catalog = page == "catalogEdit"
    val type = when { wish -> "wishlist"; catalog -> "editions"; else -> kind }
    if (!writable) return Text("当前为只读模式")
    val old = if (id.isBlank()) null else item(type) ?: return MissingItem()
    if (old?.libArchived == true) return Text("这条记录已归档，恢复后再编辑。")
    if (!books) return GarmentEditor(old)
    val start = old?.libCopy() ?: JSONObject()
    if (type == "books") start.libStates()
    val form = libForm(start)
    val original = form.base
    var set by rememberSaveable { mutableStateOf(original.libSet) }
    var excluded by rememberSaveable { mutableStateOf(original.optBoolean("exclude")) }
    var price by rememberSaveable { mutableStateOf(if (original.isNull("referencePrice")) "" else original.optLong("referencePrice").priceInput()) }
    if (wish || catalog) {
        if (original.lib("photo").isNotBlank()) LibThumb(original, books, Modifier.fillMaxWidth().height(155.dp))
        LibPanel {
            form.field("isbn", "ISBN（可留空）", 36)
            if (catalog && old == null) CatalogLookup(form)
            form.field("name", "书名 *")
            form.field("author", "作者")
            form.pick("tag", "成长主题", LibraryRules.themes)
            form.field("edition", "版次", 120)
            if (!wish) {
                form.field("translator", "译者")
                form.field("publisher", "出版社")
                form.pick("language", "语言", listOf("中文", "英文", "双语", "其他"))
                form.pick("medium", "形式", listOf("精装绘本", "平装", "纸板书", "翻翻书", "其他"))
                form.field("minMonths", "适龄起点（月）", 3)
                form.field("maxMonths", "适龄上限（月）", 3)
                form.field("summary", "简介", 3000, 2)
                form.field("toc", "目录（每行一项）", 6000, 3)
                LibField("参考价（元）", price, 10) { price = it }
            }
            form.field("notes", "备注", if (wish) 600 else 3000, 2)
        }
    } else BookEditorFields(form, set, { set = it }, excluded, { excluded = it })
    val code = LibraryRules.isbn(form["isbn"])
    if (code.isNotBlank()) {
        val copies = rows().count { it.libId != id && LibraryRules.isbn(it.lib("isbn")) == code }
        if (copies > 0) Text("家中已有 $copies 份同版 ISBN，请核对是否需要再次登记。")
    }
    Button(onClick = {
        val row = form.result()
        if (row.lib("name").isBlank()) return@Button ui.message("请先填写名称")
        if (old != null && (original.optInt("_rev") != old.optInt("_rev") || start.toString() != original.toString())) return@Button ui.message("原记录有更新，请返回核对")
        if (row.lib("isbn").isNotBlank() && code.isBlank()) return@Button ui.message("ISBN 校验未通过，可留空")
        row.put("isbn", code)
        for (key in listOf("minMonths", "maxMonths", "setCount")) {
            if (row.lib(key).isBlank()) row.remove(key) else {
                val num = row.lib(key).toIntOrNull()
                val range = if (key == "setCount") 1..999 else 0..216
                if (num == null || num !in range) return@Button ui.message("月龄应为 0–216，册数应为 1–999")
                row.put(key, num)
            }
        }
        if (row.optInt("minMonths", 0) > row.optInt("maxMonths", 216)) return@Button ui.message("适龄上限应不小于起点")
        if (wish) {
            if (old == null) {
                val key = LibraryRules.wishId(row.libName, row.lib("author"), code, "")
                if (item(type, key) != null) return@Button ui.message("已在想读清单中")
                row.put("id", key).put("status", "想读")
            } else if (original.lib("isbn") != code && original.lib("editionId").isNotBlank()) return@Button ui.message("已关联馆外书目，请另建想读心愿")
        } else if (catalog) {
            if (old != null && code != original.lib("isbn")) return@Button ui.message("变更 ISBN 请另建书目")
            if (old == null && code.isNotBlank()) {
                if (item(type, "edition-$code") != null) return@Button ui.message("馆外书目已有这版 ISBN")
                row.put("id", "edition-$code")
            }
            if (price.isBlank()) row.remove("referencePrice") else {
                if (!Regex("[0-9]{1,7}(\\.[0-9]{1,2})?").matches(price)) return@Button ui.message("参考价最多两位小数")
                row.put("referencePrice", price.toBigDecimal().movePointRight(2).toLong())
            }
            if (row.lib("lookupIsbn") != code) row.remove("evidenceToken")
            row.remove("lookupIsbn")
        } else {
            if (set && row.optInt("setCount", 999) < row.libArray("members").size) return@Button ui.message("总册数不能少于已登记册目")
            if (!set && old == null) row.remove("setCount")
            row.libStates().put("format", if (set) "set" else "single").put("exclude", excluded)
        }
        save(type, row)
    }, modifier = Modifier.fillMaxWidth()) { Text(if (type == "books" && old != null) "✓  保存修改" else "保存") }
    if (type == "books" && old != null) Text("不会重建购买或阅读记录", style = MaterialTheme.typography.bodySmall)
}

@Composable
private fun LibraryNav.CatalogLookup(form: LibForm) {
    val scope = rememberCoroutineScope()
    var loading by remember { mutableStateOf(false) }
    var answer by remember { mutableStateOf<JSONObject?>(null) }
    val code = LibraryRules.isbn(form["isbn"])
    Text("点查询会通过家庭服务向 Open Library 发送 ISBN。", style = MaterialTheme.typography.bodySmall)
    OutlinedButton(enabled = !loading && code.isNotBlank(), onClick = {
        loading = true
        scope.launch {
            try {
                val response = withContext(Dispatchers.IO) { JSONObject(ui.store.request("/api/catalog/lookup", "POST", JSONObject().put("isbn", code))) }
                if (response.optString("status") == "found") answer = response
                else ui.message(if (response.optString("status") == "disabled") "服务端未开启查询，可手动登记" else "未查到书目，可手动登记")
            } catch (e: CancellationException) { throw e }
            catch (e: Exception) { ui.message(e.message ?: "查询失败") }
            finally { loading = false }
        }
    }) { Text(if (loading) "查询中…" else "查询 ISBN") }
    val hit = answer?.optJSONObject("book")
    if (hit != null && hit.lib("isbn") == code) OutlinedButton({
        for (k in listOf("name", "author", "publisher", "edition", "language", "summary")) if (form[k].isBlank() && hit.lib(k).isNotBlank()) form[k] = hit.lib(k)
        form["evidenceToken"] = answer?.lib("evidenceToken").orEmpty()
        form["lookupIsbn"] = code
        answer = null
    }) { Text("用「${hit.libName}」补充空白字段") }
}
