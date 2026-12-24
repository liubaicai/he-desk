package cn.he.desk

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp

internal data class BookFilters(val month: String = "", val theme: String = "", val language: String = "", val budget: String = "") {
    val invalidMonth get() = month.isNotEmpty() && (month.toIntOrNull() ?: -1) !in 0..216
    val invalidBudget get() = budget.isNotEmpty() && !budget.matches(Regex("[0-9]{1,7}(\\.[0-9]{1,2})?"))
    fun summary(withPrice: Boolean) = listOfNotNull(
        month.takeIf { it.isNotEmpty() }?.let { "$it 个月" }, theme.ifEmpty { null }, language.ifEmpty { null },
        budget.takeIf { withPrice && it.isNotEmpty() }?.let { "$it 元以内" }
    ).joinToString(" · ")

    companion object {
        val saver = listSaver<BookFilters, String>(save = { listOf(it.month, it.theme, it.language, it.budget) },
            restore = { BookFilters(it[0], it[1], it[2], it[3]) })
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable private fun FilterChoices(title: String, empty: String, choices: List<String>, value: String, change: (String) -> Unit) {
    val focus = LocalFocusManager.current
    Text(title, style = HouseStyle.typography.titleSmall)
    FlowRow(Modifier.fillMaxWidth().selectableGroup(), horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap),
        verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
        for (item in listOf("") + choices) HouseChip(item.ifEmpty { empty }, value == item) {
            focus.clearFocus()
            change(item)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable private fun BookFilterSheet(current: BookFilters, withPrice: Boolean, age: String,
    close: () -> Unit, apply: (BookFilters) -> Unit) {
    var draft by rememberSaveable(stateSaver = BookFilters.saver) { mutableStateOf(current) }
    val focus = LocalFocusManager.current
    val invalid = draft.invalidMonth || (withPrice && draft.invalidBudget)
    ModalBottomSheet(onDismissRequest = close, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = HouseStyle.paper) {
        Column(Modifier.fillMaxWidth().imePadding().padding(horizontal = 20.dp).padding(bottom = HouseStyle.inset),
            verticalArrangement = Arrangement.spacedBy(HouseStyle.section)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text("筛选推荐", Modifier.weight(1f), style = HouseStyle.typography.titleLarge)
                IconButton(onClick = close) { Icon(Icons.Rounded.Close, "取消筛选") }
            }
            Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                Row(horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                    OutlinedTextField(draft.month, { draft = draft.copy(month = it.trim()) }, Modifier.weight(1f),
                        label = { Text("月龄") }, placeholder = { Text("不限") }, suffix = { Text("个月") },
                        singleLine = true, shape = HouseStyle.shapes.small, isError = draft.invalidMonth,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = if (withPrice) ImeAction.Next else ImeAction.Done))
                    if (withPrice) OutlinedTextField(draft.budget, { draft = draft.copy(budget = it.trim()) }, Modifier.weight(1f),
                        label = { Text("预算上限") }, placeholder = { Text("不限") }, suffix = { Text("元") },
                        singleLine = true, shape = HouseStyle.shapes.small, isError = draft.invalidBudget,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Done))
                }
                if (draft.invalidMonth) Text("请输入 0–216 之间的整月数", color = HouseStyle.danger, style = HouseStyle.typography.bodySmall)
                if (withPrice && draft.invalidBudget) Text("预算最多 7 位整数、2 位小数", color = HouseStyle.danger, style = HouseStyle.typography.bodySmall)
                if (age.isNotEmpty() && draft.month != age) TextButton(onClick = { draft = draft.copy(month = age) }) { Text("使用宝宝月龄（$age 个月）") }
                Spacer(Modifier.height(4.dp))
                FilterChoices("主题", "全部", kidsThemes, draft.theme) { draft = draft.copy(theme = it) }
                Spacer(Modifier.height(4.dp))
                FilterChoices("语言", "不限", listOf("中文", "英文", "双语", "其他"), draft.language) { draft = draft.copy(language = it) }
                Spacer(Modifier.height(4.dp))
            }
            HouseActionRow {
                HouseButton("重置", actionCell()) {
                    focus.clearFocus()
                    draft = BookFilters(budget = if (withPrice) "" else current.budget)
                }
                HouseButton("应用筛选", actionCell(2f), primary = true, enabled = !invalid) { apply(draft) }
            }
        }
    }
}

@Composable internal fun BookFilterBar(section: String, filters: BookFilters, age: String,
    query: String, search: (String) -> Unit, change: (BookFilters) -> Unit) {
    var show by rememberSaveable { mutableStateOf(false) }
    val focus = LocalFocusManager.current
    val discover = section == "发现新书"
    val withPrice = section != "家里选一本"
    val summary = filters.summary(withPrice)
    Column(verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            if (discover) BoxWithConstraints(Modifier.weight(1f)) {
                val narrow = maxWidth < 210.dp * LocalDensity.current.fontScale
                BookSearch(if (narrow) "书名或 ISBN" else "书名、作者、主题或 ISBN", query, search)
            }
            else BookText(summary.ifEmpty { if (withPrice) "已登记的馆外书目" else "从家中藏书里选" },
                14, color = bookMuted, modifier = Modifier.weight(1f))
            HouseAction(onClick = { focus.clearFocus(); show = true }) {
                Icon(Icons.Rounded.Tune, null, Modifier.size(18.dp))
                Text("筛选")
            }
        }
        if (discover && summary.isNotEmpty()) {
            BookText(summary, 13, true, bookBlue, Modifier.padding(horizontal = 4.dp))
        }
    }
    if (show) BookFilterSheet(filters, withPrice, age, close = { show = false }) { change(it); show = false }
}
