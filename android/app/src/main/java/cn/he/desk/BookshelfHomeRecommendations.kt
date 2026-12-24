package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.unit.dp
import java.time.YearMonth
import java.time.temporal.ChronoUnit

@Composable private fun Evidence(icon:String,title:String,body:String,tone:Color) {
    Row(Modifier.fillMaxWidth().background(tone,RoundedCornerShape(11.dp)).padding(7.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(5.dp)) {
        if(icon.isNotBlank()) Picture("/assets/$icon.svg",Modifier.size(16.dp)) else BookText("ⓘ",14,color=bookBlue)
        BookText(title,13,true,modifier=Modifier.weight(.38f));BookText(body,13,modifier=Modifier.weight(.62f))
    }
}

@Composable internal fun LibraryNav.BookRecommendations() {
    val settings=ui.home()
    val age=runCatching { ChronoUnit.MONTHS.between(YearMonth.parse(settings.lib("birth")),YearMonth.parse(LibraryRules.today().take(7))) }.getOrNull()?.takeIf { it in 0L..216L }?.toString().orEmpty()
    var section by rememberSaveable { mutableStateOf(if(id=="discover") "发现新书" else "家里选一本") }
    val discover=section!="家里选一本"
    var filters by rememberSaveable(stateSaver=BookFilters.saver) {
        mutableStateOf(BookFilters(age,settings.lib("readingTheme"),settings.lib("readingLanguage"),settings.lib("readingBudget").removeSuffix(".0")))
    }
    var query by rememberSaveable { mutableStateOf("") }
    val focus=LocalFocusManager.current
    HouseTabs(listOf("家里选一本","发现新书","已登记"),section) {
        focus.clearFocus(); section=it
    }
    BookFilterBar(section, filters, age, query, { query=it }) { filters=it }
    val (usedMonth, usedTheme, usedLanguage, usedBudget) = filters
    val cents=usedBudget.toBigDecimalOrNull()?.movePointRight(2)
    val months=usedMonth.toIntOrNull()
    if(section=="发现新书") return KidsDiscovery(KidsFilter(months,usedTheme,usedLanguage,cents,query.trim())) {
        query=""; filters=BookFilters()
    }
    val owned=rows();val catalog=rows("editions");val reading=shelfReading()
    val source=if(discover) catalog else owned
    val stock=owned.map { it.shelfIsbn }.filter(String::isNotEmpty).toSet()
    val filtered=source.filter { b -> !b.optBoolean("exclude") && (usedTheme.isBlank() || b.lib("tag")==usedTheme) &&
        (usedLanguage.isBlank() || b.lib("language")==usedLanguage) && (months==null || months in b.optInt("minMonths",0)..b.optInt("maxMonths",216)) &&
        (!discover || b.shelfIsbn !in stock && (cents==null || b.isNull("referencePrice") || b.optLong("referencePrice").toBigDecimal()<=cents)) }
    val picks=if(discover) filtered.sortedBy { it.isNull("referencePrice") }.map { ShelfPick(it,emptyList(),"") } else reading.picks(filtered)
    if(picks.isEmpty()) BookCard {
        Column(Modifier.fillMaxWidth().padding(vertical=25.dp),verticalArrangement=Arrangement.spacedBy(10.dp),horizontalAlignment=Alignment.CenterHorizontally) {
            BookText(if(discover) "还没有符合条件的馆外书目" else "没有符合筛选的可用图书",17,true)
            if(discover) BookText("可改筛选或按 ISBN 查找。外部目录不影响家中轮读。",center=true)
            else BookButton("不限月龄、主题和语言"){filters=BookFilters(budget=usedBudget)}
        }
    } else key(discover,usedMonth,usedTheme,usedLanguage,usedBudget) {
        LibPages(picks,12) { pageRows ->
            for(pick in pageRows) key(pick.book.libId) {
                val b=pick.book
                val close=if(discover) owned.filterNot { it.libSet }.firstOrNull { LibraryRules.norm(it.libName)==LibraryRules.norm(b.libName) }
                    ?:owned.firstOrNull { !it.libSet && b.lib("tag").isNotBlank() && it.lib("tag")==b.lib("tag") } else null
                val ref="editions:${b.libId}"
                BookCard {
                    Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(9.dp)) {
                        val cover=Modifier.weight(1f).aspectRatio(.98f).shadow(4.dp,RoundedCornerShape(10.dp)).background(Color(0xFFDED1B2)).clickable { open(if(discover) "catalog" else "detail",b.libId) }
                        if(b.lib("photo").isBlank()) BookCover(b,cover) else Picture(b.lib("photo"),cover)
                        Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(5.dp)) {
                            BookText(b.bookTitle,20,true)
                            BookText(b.lib("language").ifBlank { if(discover) "馆外书目" else "家中藏书" },12,color=bookMuted,modifier=Modifier.background(Color(0xFFF9E5D4),RoundedCornerShape(12.dp)).padding(5.dp))
                            if(b.lib("tag").isNotEmpty()) BookText("主题 ${b.lib("tag")}",13,color=bookBlue)
                            Picture("/assets/decorations/decoration-sprout.svg",Modifier.size(24.dp).align(Alignment.End))
                        }
                    }
                    val reason=if(discover) listOf(usedTheme,usedLanguage,if(months!=null) b.ageText else "").filter(String::isNotBlank).joinToString(" · ").ifEmpty { "来自已登记馆外书目，供选书时核对" }
                        else if(pick.last.isBlank()) "暂无可确认的共读日期，换一本试试" else "优先轮读较久未读的版本 · 上次 ${pick.last}"
                    Evidence("decorations/decoration-heart","推荐理由",reason,Color(0xFFFBEDE4))
                    if(discover) {
                        val ours=LibraryRules.contents(close?.lib("toc").orEmpty());val theirs=LibraryRules.contents(b.lib("toc"))
                        val more=(theirs.keys-ours.keys).take(2).joinToString("、"){theirs.getValue(it)}
                        Evidence("icons/book-open","与家中藏书区别",if(ours.isNotEmpty() && more.isNotEmpty()) "本次目录多录了「$more」，实际内容待核实" else "资料不足，不能判断是否互补。",Color(0xFFE8EEEA))
                        Evidence("","可能重叠",if(close==null) "本机未查到相近线索，不代表确认没有" else "家中已有${close.bookTitle}，未证实内容重复",Color(0xFFF6EDDD))
                    } else Evidence("icons/book-open","可用副本","${pick.copies.size} 册在家 · ${b.ageText}",Color(0xFFE8EEEA))
                    BookActions {
                        BookText("ⓘ 来源  ${if(discover) b.catalogSource else "本机藏书"}",11,color=bookBlue,modifier=Modifier.background(Color(0xFFE6EEF0),RoundedCornerShape(14.dp)).padding(5.dp))
                        BookText(if(discover) b.priceText else "不需购买",11,color=bookMuted,modifier=Modifier.background(Color(0xFFFCE8DA),RoundedCornerShape(14.dp)).padding(5.dp))
                    }
                    HouseActionRow {
                        if(writable) BookButton("不感兴趣",actionCell()){save(if(discover) "editions" else kind,b.libCopy().put("exclude",true),false)}
                        if(!discover) BookButton(if(writable) "一起读" else "阅读记录",actionCell(1.5f),true){if(writable) open("reading","new:${b.libId}") else open("history",b.libId)}
                        else if(writable) BookButton("加入想读清单",actionCell(1.5f),true){addWish(b)}
                    }
                    BookActions {
                        BookButton(if(discover) "详情" else "看图书"){open(if(discover) "catalog" else "detail",b.libId)}
                        if(!discover && writable) BookButton("加入想读"){addWish(b,false)}
                        if(close!=null) BookButton("和家中藏书比较"){open("compare","books:${close.libId}|$ref")}
                    }
                }
            }
        }
    }
    if(discover) {
        if(cents!=null) BookText("未知价格会保留供核对，不代表符合预算。",12,color=bookMuted)
        var isbn by rememberSaveable { mutableStateOf("") };var checked by rememberSaveable { mutableStateOf("") }
        BookCard {
            LibField("按 ISBN 查书目",isbn,25){isbn=it;checked=""}
            BookActions {
                BookButton("查本机"){checked=LibraryRules.isbn(isbn);if(checked.isEmpty()) ui.message("请核对 ISBN")}
                BookButton("清除 ISBN"){isbn="";checked=""}
                BookButton("馆外书目"){open("catalog")}
            }
            if(checked.isNotBlank()) {
                BookText("本机 ISBN 结果",16,true);BookText("$checked · 不受推荐筛选影响")
                val local=rows(kind,true).filter { it.shelfIsbn==checked };val others=catalog.filter { it.shelfIsbn==checked }
                if(local.isEmpty() && others.isEmpty()) BookText("本机未核实到同版，仍可能有这本书。")
                for(b in local) LibItem(b,true,if(b.libArchived) "曾持有" else "藏书"){open("detail",b.libId)}
                for(b in others) LibItem(b,true,"馆外书目"){open("catalog",b.libId)}
            }
        }
        if(writable) BookButton("手动登记馆外书目",Modifier.fillMaxWidth()){open("catalogEdit")}
    }
    val hidden=source.filter { it.optBoolean("exclude") && !it.libSet }
    if(writable && hidden.isNotEmpty()) BookFold(if(discover) "已隐藏的馆外书目" else "已隐藏的家中藏书（${hidden.size}）") {
        for(b in hidden) BookButton("恢复${b.bookTitle} ${b.libLine("position","isbn")}"){save(if(discover) "editions" else kind,b.libCopy().put("exclude",false),false)}
    }
    BookActions {
        BookButton("查看想读清单"){open("wish")}
        if(discover) BookButton("买前查重"){open("check")}
        BookButton("阅读偏好"){ui.go("preferences")}
    }
}
