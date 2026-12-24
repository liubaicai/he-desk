package cn.he.desk

import org.json.JSONObject

internal fun tonightBook(books: List<JSONObject>, logs: List<JSONObject>, child: String, day: String): Pair<JSONObject?, Int> {
    val ready = books.filter { it.liveRecord && !it.optBoolean("exclude") && !it.libSet && it.libStock == "在家" }.associateBy { it.libId }
    val ambiguous = logs.any { it.lib("childId").ifBlank { child } != child }
    val matched = logs.filter { row ->
        val book = ready[row.lib("bookId")] ?: return@filter false
        val isbn = row.lib("isbn").trim()
        row.liveRecord && row.libId.isNotEmpty() && row.lib("date") <= day && row.lib("editionId").isEmpty() &&
            row.lib("source") in listOf("", "自有", "owned") &&
            (row.lib("childId") == child || row.lib("childId").isEmpty() && !ambiguous) &&
            (isbn.isEmpty() || LibraryRules.isbn(isbn).let { it.isNotBlank() && it == LibraryRules.isbn(book.lib("isbn")) })
    }.distinctBy { it.libId }.sortedWith(compareByDescending<JSONObject> {it.lib("date")}.thenBy {it.libId})
    val selected = ready[matched.firstOrNull()?.lib("bookId")] ?: ready.values.firstOrNull()
    return selected to matched.count { it.lib("bookId") == selected?.libId }
}

internal fun homeReminders(ui: Desk, day: String): String {
    val garments = ui.rows("garments").filter { it.lib("assignedChildId").ifBlank { ui.childId } == ui.childId }
    val saved = ui.rows("reminders").filter { it.liveRecord }.associateBy { it.libId }
    val pending = libraryReminders(garments, ui.home(), day).filter { alert ->
        val old = saved[alert.key]?.takeIf { it.lib("fingerprint") == alert.fingerprint }
        old == null || !(old.lib("state") == "done" || old.lib("state") == "snoozed" && old.lib("until") > day)
    }
    val sizes = pending.filter { it.key.startsWith("fit-") }.flatMap { it.ids }.distinct().size
    val clothes = garments.associateBy { it.libId }
    val laundry = pending.filter { it.key.startsWith("temporary-") && it.ids.isNotEmpty() && it.ids.all { id -> clothes[id]?.lib("care") in listOf("待洗", "晾晒") } }
    val stock = pending.count { !it.key.startsWith("fit-") && it !in laundry }
    val wash = laundry.flatMap { it.ids }.mapNotNull { clothes[it] }
    return buildList {
        for (care in listOf("待洗", "晾晒")) {
            val group = wash.filter { it.lib("care") == care }
            val name = group.map { it.lib("category") }.distinct().singleOrNull() ?: "衣物"
            if (group.isNotEmpty()) add("${group.size} 件$name" + if (care == "晾晒") "正在晾晒" else care)
        }
        if (sizes > 0) add("$sizes 件尺码待确认")
        if (stock > 0) add("$stock 类库存待核对")
    }.joinToString(" · ").ifEmpty { "暂无待处理提醒" }
}
