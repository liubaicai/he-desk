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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import org.json.JSONObject
import java.util.UUID

private fun LibraryNav.startBookDraft(book: JSONObject, wish: JSONObject?, catalog: Boolean) {
    if (!writable) return
    if (wish?.optBoolean("deferred") == true || wish?.lib("status") == "已购买" || !wish?.lib("ownedId").isNullOrBlank()) return ui.message("请核对想读清单中这本书的状态")
    val existing = rows("drafts").find { row ->
        row.lib("kind") == "books" && if (wish != null) row.lib("wishlistId") == wish.libId else row.lib("editionId") == book.libId && row.lib("wishlistId").isBlank()
    }
    if (existing != null) return openCapture(ui, kind, existing.libId)
    val draft = JSONObject().put("id", UUID.randomUUID().toString()).put("kind", "books")
    for (key in listOf("name", "photo", "author", "translator", "publisher", "edition", "language", "tag", "toc", "summary", "medium", "minMonths", "maxMonths", "isbn")) {
        if (!book.isNull(key)) draft.put(key, book.opt(key))
    }
    if (wish != null) draft.put("wishlistId", wish.libId)
    if (catalog) draft.put("editionId", book.libId).put("catalogIntake", 1)
    else if (book.lib("editionId").isNotBlank()) draft.put("editionId", book.lib("editionId"))
    ui.save("drafts", draft)
    if (item("drafts", draft.libId) != null) openCapture(ui, kind, draft.libId)
}

internal fun LibraryNav.addWish(book: JSONObject, catalog: Boolean = true) {
    if (!writable) return
    val edition = if (catalog) book.libId else book.lib("editionId")
    val key = LibraryRules.wishId(book.libName, book.lib("author"), book.shelfIsbn, edition)
    if (item("wishlist", key) != null || rows("wishlist").any { book.shelfIsbn.isNotBlank() && it.shelfIsbn==book.shelfIsbn || edition.isNotBlank() && it.lib("editionId")==edition }) return ui.message("这本书已在想读清单")
    val row = JSONObject().put("id", key).put("status", "想读")
    if (edition.isNotBlank()) row.put("editionId", edition)
    if(book.shelfIsbn.isNotEmpty()) row.put("isbn",book.shelfIsbn)
    for (field in listOf("name", "author", "tag", "photo", "edition", "notes", "referencePrice")) if (book.lib(field).isNotBlank()) row.put(field, book.opt(field))
    save("wishlist", row, false)
    if (item("wishlist", key) != null) ui.message("已加入想读清单")
}

internal val JSONObject.bookTitle get()="《${libName.removePrefix("《").removeSuffix("》")}》"
internal val JSONObject.priceText get()=if(isNull("referencePrice") || optLong("referencePrice",-1)<0) "价格待核实"
    else "参考价 ¥${optLong("referencePrice").toBigDecimal().movePointLeft(2).toPlainString()}"
internal val JSONObject.catalogSource get()=if(shelfIsbn.isNotEmpty() && optJSONObject("catalogEvidence")?.let { it.lib("provider")=="openlibrary" && it.lib("isbn")==shelfIsbn }==true) "Open Library · ISBN 已匹配" else "手动登记"
internal val JSONObject.ageText get()=when {
    lib("minMonths").isBlank() && lib("maxMonths").isBlank() -> "适龄待核实"
    lib("minMonths")==lib("maxMonths") -> "登记适龄 ${lib("minMonths")} 月"
    lib("minMonths").isBlank() -> "登记适龄 ≤${lib("maxMonths")} 月"
    lib("maxMonths").isBlank() -> "登记适龄 ≥${lib("minMonths")} 月"
    else -> "登记适龄 ${lib("minMonths")}–${lib("maxMonths")} 月"
}

@Composable internal fun LibraryNav.BookDiscovery() {
    when {
        page=="wish" -> WishList()
        page=="recommend" -> BookRecommendations()
        id.isNotBlank() -> CatalogDetail()
        else -> CatalogList()
    }
}

@Composable private fun LibraryNav.WishList() {
    val seed=remember(id) { if(id.startsWith("new:")) id.substringAfter(':') else "" }
    var q by rememberSaveable { mutableStateOf("") }
    var filter by rememberSaveable { mutableStateOf("") }
    val owned=rows();val editions=rows("editions").associateBy { it.libId }
    Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically) {
        BookText("先收藏，买之前再查一查。",14,true,modifier=Modifier.weight(1f))
        coil.compose.AsyncImage("file:///android_asset/assets/decorations/m53-wishlist-books-original.webp",null,Modifier.fillMaxWidth(.51f).height(39.dp),contentScale=androidx.compose.ui.layout.ContentScale.Crop)
    }
    BookSearch("搜索书名",q,{q=it.take(100)})
    Row(horizontalArrangement=Arrangement.spacedBy(6.dp)) {
        for(tab in listOf("","想读","已购买")) {
            val active=filter==tab
            Box(Modifier.weight(1f).heightIn(min=44.dp).clip(RoundedCornerShape(17.dp))
                .background(if(active) Color(0xFF427F94) else Color(0xFFF4E3D2)).semantics { selected=active }.clickable { filter=tab },
                contentAlignment=Alignment.Center) { BookText(tab.ifEmpty { "全部" },14,true,if(active) Color.White else bookMuted) }
        }
    }
    val selected=rows("wishlist").filter {
        val paid=it.lib("status")=="已购买" || it.lib("ownedId").isNotBlank()
        it.libMatches(q) && when(filter) {
            "已购买" -> paid
            "想读" -> !paid && !it.optBoolean("deferred")
            else -> true
        }
    }
    if(selected.isEmpty()) BookCard { BookText("还没有符合条件的收藏",17,true,modifier=Modifier.fillMaxWidth().padding(vertical=31.dp),center=true) }
    else key(filter,q) { LibPages(selected,12) { pageRows ->
        for(w in pageRows) key(w.libId) {
            val paid=w.lib("status")=="已购买" || w.lib("ownedId").isNotBlank()
            val deferred=!paid && w.optBoolean("deferred")
            val edition=editions[w.lib("editionId")]?.takeIf { w.lib("isbn").isBlank() || w.shelfIsbn.isNotEmpty() && w.shelfIsbn==it.shelfIsbn }
            val copies=owned.filter { !paid && w.shelfIsbn.isNotEmpty() && w.shelfIsbn==it.shelfIsbn }
            var remove by remember { mutableStateOf(false) }
            if(remove) AlertDialog(onDismissRequest={remove=false},text={BookText("从想读清单移除「${w.libName}」？")},
                confirmButton={BookButton("移除收藏"){remove=false;ui.remove("wishlist",w.libId)}},dismissButton={BookButton("取消"){remove=false}})
            BookCard {
                Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                    val photo=if(w.lib("photo").isBlank() && edition!=null) edition else w
                    val target=Modifier.size(90.dp,110.dp)
                    BookCover(photo,if(edition==null) target else target.clickable { open("catalog",edition.libId) }.semantics { contentDescription="查看馆外书目 ${w.libName}" })
                    Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(5.dp)) {
                        Row(verticalAlignment=Alignment.CenterVertically) {
                            BookText(w.libName,16,true,modifier=Modifier.weight(1f))
                            if(writable) BookText(if(deferred) "♡" else "♥",22,color=Color(0xFFCB7568),modifier=Modifier.clickable {
                                if(deferred) save("wishlist",w.libCopy().put("deferred",false),false) else remove=true
                            }.semantics { contentDescription=if(deferred) "恢复想读" else "移除收藏" }.padding(horizontal=8.dp))
                        }
                        BookText(listOfNotNull(w.lib("tag").ifBlank { edition?.lib("tag").orEmpty().ifBlank { "主题待定" } },
                            if(edition==null && w.lib("editionId").isNotEmpty()) "关联版本待核对" else null,
                            when { paid->"已购买";deferred->"暂缓";copies.isNotEmpty()->"已有同 ISBN 藏书";else->null }).joinToString(" · "),12,color=bookBlue)
                        if(w.lib("notes").isNotBlank()) BookText(w.lib("notes"))
                        BookText((if(w.isNull("referencePrice")) edition?:w else w).priceText,12,color=bookMuted)
                        BookActions {
                            val ref="wishlist:${w.libId}"
                            if(paid && w.lib("ownedId").isNotBlank()) BookButton("查看藏书",compact=true){open("detail",w.lib("ownedId"))}
                            if(copies.size==1) BookButton("查看同 ISBN 藏书",compact=true){open("detail",copies.single().libId)}
                            if(copies.size>1) BookButton("查看 ${copies.size} 条同 ISBN 记录",compact=true){open("check",ref)}
                            else BookButton("买前查重",compact=true){open("check",ref)}
                            if(writable && !paid) {
                                if(!deferred) BookButton("已买，去录入",primary=true,compact=true){startBookDraft(w,w,false)}
                                BookButton(if(deferred) "移除收藏" else "暂缓",compact=true) {
                                    if(deferred) remove=true else save("wishlist",w.libCopy().put("deferred",true),false)
                                }
                            }
                            if(writable) BookButton("编辑备注",compact=true){open("wishEdit",w.libId)}
                            BookButton("对比",compact=true){open("compare",ref)}
                        }
                    }
                }
            }
        }
    } }
    if(writable) BookFold("手动加入想读",initial=id.startsWith("new:")) {
        val initial=LibraryRules.isbn(seed)
        var title by rememberSaveable { mutableStateOf(if(initial.isEmpty()) seed else "") }
        var isbn by rememberSaveable { mutableStateOf(initial) }
        var tag by rememberSaveable { mutableStateOf("") }
        var notes by rememberSaveable { mutableStateOf("") }
        LibField("要加入的书名",title){title=it};LibChoice(LibraryRules.themes,tag,"未定"){tag=it}
        LibField("ISBN（可不填）",isbn,36){isbn=it};LibField("想读理由",notes,600,2){notes=it}
        BookButton("＋ 手动加入想读",Modifier.fillMaxWidth(),true) {
            val code=LibraryRules.isbn(isbn)
            when {
                title.isBlank() -> ui.message("请填写要加入的书名")
                isbn.isNotBlank() && code.isBlank() -> ui.message("请核对 ISBN")
                else -> {
                    val before=ui.rows("wishlist")
                    addWish(JSONObject().put("name",title.trim()).put("isbn",code).put("tag",tag).put("notes",notes),false)
                    if(before!==ui.rows("wishlist")) { title="";isbn="";notes="";tag="";q="";filter="" }
                }
            }
        }
    }
    Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(8.dp,Alignment.CenterHorizontally)) {
        Picture("/assets/decorations/m53-wishlist-leaves-left-original.webp",Modifier.size(28.dp))
        BookText("收藏不会计入藏书或花费。",11,color=bookMuted,modifier=Modifier.weight(1f,false))
        BookButton("看看家中推荐"){open("recommend")}
        Picture("/assets/decorations/m53-wishlist-leaves-right-original.webp",Modifier.size(28.dp))
    }
}

@Composable private fun LibraryNav.CatalogList() {
    var q by rememberSaveable { mutableStateOf("") };var tag by rememberSaveable { mutableStateOf("") }
    var language by rememberSaveable { mutableStateOf("") }
    BookSearch("搜索书名、作者、ISBN",q,{q=it})
    LibChoice(LibraryRules.themes,tag,"全部主题"){tag=it}
    LibChoice(listOf("中文","英文","双语","其他"),language,"全部语言"){language=it}
    if(writable) BookButton("登记馆外书目",Modifier.fillMaxWidth(),true){open("catalogEdit")}
    key(q,tag,language) { LibPages(rows("editions").filter { it.libMatches(q) && (tag.isBlank() || tag==it.lib("tag")) && (language.isBlank() || language==it.lib("language")) }) { rows ->
        for(b in rows) BookCard { LibItem(b,true,b.libLine("author","edition","publisher","language","tag","isbn")){open("catalog",b.libId)} }
    } }
}

@Composable private fun LibraryNav.CatalogDetail() {
    val b=rows("editions").find { it.libId==id } ?: return BookText("这条馆外书目已移除")
    val wish=rows("wishlist").find { it.lib("editionId")==id || b.shelfIsbn.isNotEmpty() && it.shelfIsbn==b.shelfIsbn }
    val matched=rows().filter { b.shelfIsbn.isNotEmpty() && it.shelfIsbn==b.shelfIsbn }
    val ref="editions:$id"
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val h=(maxWidth*.5f).coerceIn(132.dp,190.dp)
        Box(Modifier.fillMaxWidth().height(h)) {
            Picture("/assets/decorations/m54-shelf-plant-original.webp",Modifier.align(Alignment.BottomStart).offset(4.dp,-h*.08f).fillMaxWidth(.19f))
            Picture("/assets/decorations/m54-shelf-rabbit-original.webp",Modifier.align(Alignment.BottomEnd).offset((-7).dp,-h*.08f).fillMaxWidth(.14f))
            val cover=Modifier.align(Alignment.TopCenter).fillMaxWidth(.58f).height(h*.91f)
            if(b.lib("photo").isBlank()) BookCover(b,cover)
            else Picture(b.lib("photo"),cover.clip(RoundedCornerShape(7.dp)).background(Color(0xFFDAE9EB)))
            Picture("/assets/decorations/m54-bookshelf-original.webp",Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(h*.10f))
        }
    }
    Column(Modifier.fillMaxWidth(),horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.spacedBy(4.dp)) {
        BookText(b.libName,20,true);BookText(b.lib("author").ifBlank { "作者待核实" },15)
        BookText(b.lib("publisher").ifBlank { "出版社待核实" },12,color=bookMuted)
        BookText("ISBN ${b.lib("isbn").ifBlank { "未填写" }}",12,color=bookMuted)
        BookText("${b.lib("tag").ifBlank { "主题待定" }} · ${b.ageText}",13,true,bookBlue)
    }
    BookText("馆外书目 · 未计入家庭库存与账本",14,true,bookBlue,Modifier.fillMaxWidth().background(Color(0xFFE2F0F2),RoundedCornerShape(12.dp)).padding(10.dp),center=true)
    BookCard(Color(0xFFEBF4F7)) {
        Row(verticalAlignment=Alignment.Bottom) {
            Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(5.dp)) {
                BookText("☆ 为什么推荐",16,true)
                BookText("• ${b.lib("tag").ifBlank { "暂无可核实的主题资料" }}\n• ${b.ageText}")
            }
            Picture("/assets/decorations/m54-recommendation-cloud-original.webp",Modifier.size(92.dp,64.dp))
        }
    }
    BookFold("简介与目录") { BookText(b.lib("summary").ifBlank { "未核实简介" });BookText(b.lib("toc").ifBlank { "暂无可核实的目录" }) }
    BookCard {
        BookText("来源与参考价格",16,true);BookText(b.catalogSource);BookText("${b.priceText}，不代表实际成交价。")
        if(b.lib("provenance").isNotBlank()) BookText(b.lib("provenance"))
    }
    BookCard {
        BookText("与家中藏书的重叠",16,true)
        BookText(if(matched.isEmpty()) "本机没有查到同 ISBN 版次，仍可能重复。" else "本机有 ${matched.size} 条同 ISBN 记录，可逐一核对。")
        for(copy in matched) LibItem(copy,true,copy.libLine("position","edition","isbn")){open("detail",copy.libId)}
    }
    BookActions {
        BookButton("比较内容"){open("compare",ref+matched.singleOrNull()?.let { "|books:${it.libId}" }.orEmpty())}
        if(writable) {
            BookButton("编辑"){open("catalogEdit",id)}
            if(wish==null || wish.lib("status")!="已购买" && wish.lib("ownedId").isEmpty() && !wish.optBoolean("deferred")) BookButton("购买后录入"){startBookDraft(b,wish,true)}
            if(!wish?.lib("ownedId").isNullOrBlank()) BookButton("查看藏书"){open("detail",wish?.lib("ownedId").orEmpty())}
            BookButton("记录图书馆或借阅共读",primary=true){open("reading","catalog:$id")}
        }
        if(rows("reading").any { it.lib("editionId")==id }) BookButton("查看这本的共读"){open("history",id)}
    }
    Row(horizontalArrangement=Arrangement.spacedBy(7.dp)) {
        if(wish!=null) BookButton("查看想读清单",Modifier.weight(1f)){open("wish")}
        else if(writable) BookButton("♡ 加入想读清单",Modifier.weight(1f)){addWish(b)}
        BookButton(if(writable) "查重后录入" else "查看查重结果",Modifier.weight(1f),true){open("check",ref)}
    }
}
