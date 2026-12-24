package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.PhotoCamera
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONObject

private data class LibraryHit(val row:JSONObject,val reason:String,val rank:Int)
private val checkInk=Color(0xFF243F50)
private val checkBlue=Color(0xFF31758E)
private val checkShape=RoundedCornerShape(14.dp)

// A one-character correction only fills the search field. It never contributes to a match count.
private fun nearbyTitles(owned:List<JSONObject>,query:String):List<String> {
    if(query.length !in 4..42 || query.length<6 && query.none { it in '\u3400'..'\u9fff' }) return emptyList()
    fun near(other:String):Boolean {
        if(kotlin.math.abs(query.length-other.length)>1) return false
        val (short,long)=if(query.length<=other.length) query to other else other to query
        var i=0;var j=0;var changed=0
        while(i<short.length && j<long.length) {
            if(short[i]==long[j]) {i++;j++;continue}
            if(++changed>1) return false
            if(short.length==long.length) i++
            j++
        }
        return changed+long.length-j==1
    }
    return owned.asSequence().filterNot { it.libArchived }.map { it.libName.take(140) }
        .distinctBy { LibraryRules.norm(it) }.filter { near(LibraryRules.norm(it)) }.take(4).toList().takeIf { it.size<=3 }.orEmpty()
}

@Composable private fun BookNotice(title:String,body:String) {
    BookCard(Color(0xFFFFFDF6)) {
        Column(Modifier.fillMaxWidth().padding(horizontal=19.dp,vertical=29.dp),horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.spacedBy(14.dp)) {
            BookText(title,17,true,checkInk,center=true)
            BookText(body,14,color=checkInk,center=true)
        }
    }
}

@Composable internal fun LibraryNav.BookCheck() {
    val owned=rows(kind,true)
    val pool=owned.associateBy { "books:${it.libId}" } + rows("editions").associateBy { "editions:${it.libId}" } + rows("wishlist").associateBy { "wishlist:${it.libId}" }
    if(page=="compare") return CompareBooks(pool)
    val seed=pool[id]
    var input by rememberSaveable { mutableStateOf(when {
        seed!=null -> seed.shelfIsbn.ifBlank { seed.libName }
        id in listOf("scan","cover") || id.startsWith("books:") || id.startsWith("editions:") || id.startsWith("wishlist:") -> ""
        else -> id.removePrefix("isbn:")
    }) }
    var query by rememberSaveable { mutableStateOf(input) }
    var scanner by rememberSaveable { mutableStateOf(id.takeIf { it=="scan" || it=="cover" }.orEmpty()) }
    val focus=LocalFocusManager.current
    fun search() { query=input.trim();focus.clearFocus() }
    if(scanner=="scan" || scanner=="cover" && writable) ShelfScanner(scanner=="cover",{scanner=""}) { input=it;scanner="";search() }
    Row(Modifier.fillMaxWidth().padding(start=4.dp,end=4.dp,bottom=9.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(5.dp)) {
        Row(Modifier.weight(1f).heightIn(min=46.dp).background(Color(0xFFFFFBF4),checkShape).border(1.dp,Color(0xFFD8C4AD),checkShape).padding(horizontal=8.dp),verticalAlignment=Alignment.CenterVertically) {
            BasicTextField(input,{input=it.take(140)},Modifier.weight(1f).semantics { contentDescription="搜索书名或 ISBN" },singleLine=true,
                keyboardOptions=KeyboardOptions(imeAction=ImeAction.Search),keyboardActions=KeyboardActions(onSearch={search()}),textStyle=TextStyle(fontSize=16.sp,color=checkInk),
                decorationBox={field->Box(Modifier.fillMaxWidth().heightIn(min=42.dp),contentAlignment=Alignment.CenterStart) {
                    if(input.isEmpty()) BookText("书名 / ISBN",16,color=Color.Gray,lines=1)
                    field()
                }})
            Box(Modifier.background(Color(0xFFF5EEE4),RoundedCornerShape(8.dp)).heightIn(min=44.dp).clickable { search() }.padding(horizontal=8.dp),contentAlignment=Alignment.Center) { BookText("查重",14,true,bookBlue) }
        }
        for(cover in if(writable) listOf(false,true) else listOf(false)) {
            Row(Modifier.background(checkBlue,checkShape).heightIn(min=46.dp).clickable { scanner=if(cover) "cover" else "scan" }.padding(horizontal=7.dp),verticalAlignment=Alignment.CenterVertically) {
                if(cover) Icon(Icons.Outlined.PhotoCamera,null,Modifier.size(16.dp),Color.White) else BookText("▥ ",14,color=Color.White)
                BookText(if(cover) "拍封面" else "扫 ISBN",12,true,Color.White)
            }
        }
    }
    val code=LibraryRules.isbn(query)
    val invalid=code.isEmpty() && LibraryRules.norm(query).matches(Regex("[0-9x]{9,18}"))
    val source=seed?.takeIf { code.isNotBlank() && it.shelfIsbn==code || LibraryRules.norm(query)==LibraryRules.norm(it.libName) }
    val title=if(code.isNotBlank()) LibraryRules.norm(source?.libName.orEmpty()) else LibraryRules.norm(query)
    val valid=!invalid && (title.isNotEmpty() || code.isNotEmpty())
    val singles=owned.filterNot { it.libArchived || it.libSet }.associateBy { it.libId }
    val author=source?.lib("author").orEmpty()
    val tag=source?.lib("tag").orEmpty()
    val hits=if(!valid) emptyList() else owned.mapNotNull { book ->
        val name=LibraryRules.norm(book.libName)
        when {
            code.isNotEmpty() && code==book.shelfIsbn -> LibraryHit(book,"同版 ISBN",4)
            code.isNotEmpty() && book.shelfIsbn.isNotEmpty() && title.isNotEmpty() && name==title -> LibraryHit(book,"书名相同，ISBN 不同",3)
            title.isNotEmpty() && name==title && author.isNotBlank() && LibraryRules.norm(author)==LibraryRules.norm(book.lib("author")) -> LibraryHit(book,"书名、作者相同，需核对版本",3)
            title.isNotEmpty() && title in name -> LibraryHit(book,"书名候选，版本待核实",1)
            title.isNotEmpty() && title in LibraryRules.norm(book.lib("author")) -> LibraryHit(book,"作者相近，需核对书名与版本",1)
            tag.isNotBlank() && tag==book.lib("tag") -> LibraryHit(book,"主题相近，不能确认同版",0)
            else -> null
        }
    }.plus(owned.filter { it.libSet }.flatMap { book ->
        book.libArray("members").mapNotNull { m ->
            val linked=singles[m.lib("bookId")]
            val name=linked?.libName ?: m.libName
            when {
                book.libArchived && linked!=null -> null
                code.isNotEmpty() && linked?.shelfIsbn==code -> LibraryHit(book,"套装册目「$name」，关联单册的 ISBN 一致",2)
                title.isNotEmpty() && title==LibraryRules.norm(name) -> LibraryHit(book,"套装册目「$name」，版本待核实",2)
                else -> null
            }
        }
    }).sortedByDescending { it.rank }
    val active=hits.filterNot { it.row.libArchived };val exact=active.filter { it.rank==4 }
    val first=exact.firstOrNull()?.row
    if(invalid) BookText("请核对 ISBN，号码无效。",14,true,Color(0xFF91352D))
    else if(first!=null) BookCard {
        BookText("✓ 同版已有",17,true,bookBlue)
        Row(horizontalArrangement=Arrangement.spacedBy(10.dp)) {
            BookCover(first,Modifier.size(96.dp,113.dp))
            Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(4.dp)) {
                BookText(first.bookTitle,17,true)
                BookText("作者  ${first.libLine("author","translator").ifEmpty { "待补" }}")
                BookText("出版社  ${first.lib("publisher").ifEmpty { "待补" }}")
                BookText("版本  ${first.libLine("medium","edition").ifEmpty { "待核实" }}")
                BookText("ISBN ${first.lib("isbn")}")
                BookText("✓ 证据  同版 ISBN 一致",13,true,bookBlue)
            }
        }
        Row(verticalAlignment=Alignment.CenterVertically) {
            BookText("我的藏书  已有 ${exact.size} 份${if(exact.any { it.row.libStock=="借出" }) "（含借出）" else "（同一版本）"}\n${first.libStock} · ${first.lib("position")}",13,modifier=Modifier.weight(1f))
            BookButton("查看藏书 ›"){open("detail",first.libId)}
        }
    } else if(!valid) BookNotice("查询你已经拥有的绘本","输入书名或 ISBN 查当前藏书。拍封面可在本机比较相似图片，不能直接认定同版。")
    else BookNotice(if(hits.isEmpty()) "当前本机数据里没查到" else "当前本机数据里没查到同版","仍有重复的可能。借阅和馆外目录不算家庭藏书。")
    if(valid) key(query) {
        if(hits.isEmpty() && code.isBlank()) {
            val suggestions=remember(title,owned) { nearbyTitles(owned,title) }
            if(suggestions.isNotEmpty()) BookCard {
                BookText("相近书名仅供修改搜索词，不能据此认定持有或同版。",13,color=bookMuted)
                BookActions { for(name in suggestions) BookButton(name){input=name} }
            }
        }
        val groups=listOf("查看其它同版记录" to exact.drop(1),"不同版本与书名候选" to active.filter { it.rank==1 || it.rank==3 },
            "套装包含" to active.filter { it.rank==2 },"主题相近" to active.filter { it.rank==0 },"曾经拥有" to hits.filter { it.row.libArchived })
        for((label,group) in groups) {
            if(group.isEmpty() && (label=="曾经拥有" || label=="查看其它同版记录")) continue
            key(label) { BookFold("$label（${group.size} 条）",initial=group.isNotEmpty() && first==null) {
                if(group.isEmpty()) BookText("暂无这类证据") else LibPages(group) { entries ->
                    for(hit in entries) {
                        val b=hit.row
                        LibItem(b,true,"${if(b.libArchived) "曾经持有" else b.libStock} · ${hit.reason}\n${b.libLine("author","position","isbn")}"){open("detail",b.libId)}
                        BookButton("对比版本",compact=true){ open("compare","books:${b.libId}"+if(source!=null && b!==source) "|$id" else "") }
                    }
                }
            } }
        }
        val unknown=owned.count { it.libSet && !it.libArchived && (it.optInt("setCount")<=0 || it.libArray("members").size<it.optInt("setCount") || it.libArray("members").any { m -> m.lib("bookId") !in singles }) }
        if(unknown>0) BookText("ⓘ 有 $unknown 个套装的册目不全或未核实，查重可能不完整。",13,color=bookMuted)
    }
    if(writable && !invalid) {
        if(first!=null) BookButton("＋ 仍要添加副本",Modifier.fillMaxWidth(),true){ui.go("capture/books/isbn/$code")}
        if(source!=null && id.startsWith("wishlist:")) BookButton("查看想读清单",Modifier.fillMaxWidth(),first==null){open("wish")}
        else BookButton("＋ 加到想读清单",Modifier.fillMaxWidth(),first==null){
            when {
                source!=null -> addWish(source,id.startsWith("editions:"))
                first!=null -> addWish(first,false)
                else -> open("wish","new:$query")
            }
        }
    }
    if(source!=null && code.isNotBlank()) BookButton("✓ 改按书名核对",Modifier.fillMaxWidth()){input=source.libName;search()}
    Box(Modifier.fillMaxWidth().heightIn(min=44.dp).background(Color(0xFFE7F0F1),checkShape).border(1.dp,bookEdge,checkShape)
        .clickable { open("compare",when { source!=null -> id;first!=null -> "books:${first.libId}";else -> "" }) },contentAlignment=Alignment.Center) { BookText("⚖ 比较内容",14,true,bookBlue) }
}

private fun bookBadge(ref:String,b:JSONObject)=when {
    ref.startsWith("editions:")->"馆外书目";ref.startsWith("wishlist:")->"想读清单";b.libArchived->"曾经持有";else->"家中 · ${b.libStock}"
}

@Composable private fun LibraryNav.CompareBooks(pool:Map<String,JSONObject>) {
    var left by rememberSaveable { mutableStateOf(id.substringBefore('|')) }
    var right by rememberSaveable { mutableStateOf(id.substringAfter('|',"")) }
    var selectedLeft by rememberSaveable { mutableStateOf(left) };var selectedRight by rememberSaveable { mutableStateOf(right) }
    var which by rememberSaveable { mutableIntStateOf(0) };var q by rememberSaveable { mutableStateOf("") }
    val a=pool[left];val b=pool[right]
    if(which!=0) AlertDialog(onDismissRequest={which=0},title={BookText(if(which==1) "第一本" else "第二本",18,true)},text={
        Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(7.dp)) {
            BookSearch("查找要对比的书",q,{q=it})
            key(q,which) { LibPages(pool.entries.filter { it.value.libMatches(q) && it.key!=(if(which==1) selectedRight else selectedLeft) },8) { options ->
                for((ref,book) in options) LibItem(book,true,"${bookBadge(ref,book)} · ${book.libLine("author","position","edition","isbn")} · ${book.libId.takeLast(6)}") {
                    if(which==1) selectedLeft=ref else selectedRight=ref
                    which=0;q=""
                }
            } }
        }
    }, confirmButton={BookButton("关闭"){which=0}})
    val picker:@Composable ()->Unit={
        Column(Modifier.padding(horizontal=8.dp),verticalArrangement=Arrangement.spacedBy(5.dp)) {
            Row(horizontalArrangement=Arrangement.spacedBy(6.dp)) {
                for(slot in 1..2) Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(5.dp)) {
                    val chosen=pool[if(slot==1) selectedLeft else selectedRight]
                    BookText(if(slot==1) "第一本" else "第二本",13,true,bookMuted)
                    Row(Modifier.fillMaxWidth().background(Color(0xFFFFFCF7),checkShape).border(1.dp,bookEdge,checkShape).heightIn(min=46.dp)
                        .clickable { which=slot;q="" }.padding(horizontal=10.dp),verticalAlignment=Alignment.CenterVertically) {
                        BookText(chosen?.libName?:"请选择",15,true,checkInk,Modifier.weight(1f),1);Picture("/assets/icons/chevron-down.svg",Modifier.size(14.dp))
                    }
                }
            }
            BookButton("对比内容",Modifier.fillMaxWidth(),true) { left=selectedLeft;right=selectedRight }
        }
    }
    if(a==null || b==null || left==right) {
        picker();BookNotice("请选择两条不同的图书记录","未选中、已删除或来源无法确认的书目不会代替成其它记录。")
        BookButton("返回查重",Modifier.fillMaxWidth(),onClick=pop);return
    }
    val pair=listOf(left to a,right to b)
    for((ref,book) in pair) BookCard {
        Row(horizontalArrangement=Arrangement.spacedBy(10.dp)) {
            BookCover(book,Modifier.size(100.dp,118.dp))
            Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(5.dp)) {
                BookText(book.bookTitle,16,true);BookText("${bookBadge(ref,book)} · ${if(book.libSet) "套装" else "绘本"} · ${book.libLine("language","medium")}",12,color=bookBlue)
                if(a.libName==b.libName) BookText(book.libLine("edition","isbn","position")+" · "+book.libId.takeLast(6),12)
                BookText(book.lib("summary").ifBlank { "暂无简介" },lines=4)
            }
        }
    }
    BookText(when {a.shelfIsbn.isBlank() || b.shelfIsbn.isBlank()->"ISBN 资料不全，版本待核实";a.shelfIsbn==b.shelfIsbn->"ISBN 一致 · 这两条记录指向同一版本，下面只比较各自已录入的资料。";else->"ISBN 不同 · 版本不同，不代表内容一定不同。"},13,true,bookBlue)
    val l=LibraryRules.contents(a.lib("toc"));val r=LibraryRules.contents(b.lib("toc"));val common=l.keys intersect r.keys
    val both=l.isNotEmpty() && r.isNotEmpty()
    val sameTag=a.lib("tag").isNotBlank() && a.lib("tag")==b.lib("tag")
    BookCard(Color(0xFFEDF4E9)) {
        BookText("相同之处",16,true);BookText(if(sameTag) "两本书的记录主题均为「${a.lib("tag")}」。" else "未录入相同主题。")
        if(both) BookText(if(common.isEmpty()) "已录入目录中未查到同名条目。" else "同名目录项 ${common.joinToString("、"){l.getValue(it)}}。同名不代表内容相同。")
        if(sameTag) Picture("/assets/backgrounds/bg-book-compare-original-meadow.webp",Modifier.align(Alignment.End).height(48.dp))
    }
    BookCard(Color(0xFFFFEFDF)) {
        BookText(if(both) "目录差异" else "内容侧重",16,true)
        if(both) {
            BookText("以下只出现在各自这次录入的目录中，不代表另一本没有该内容。")
            for((name,toc) in listOf("第一本" to l,"第二本" to r)) BookText("$name  "+(toc.keys-common).joinToString("、"){toc.getValue(it)}.ifEmpty { "无独有条目" })
        } else BookText("目录资料不足，暂不判断互补。")
        Picture("/assets/backgrounds/bg-book-compare-original-reader.webp",Modifier.align(Alignment.End).height(48.dp))
    }
    BookFold("版本与语言","m27-versions-fold-original") {
        for((label,key) in listOf("语言" to "language","版本" to "edition","ISBN" to "isbn","形式" to "medium","作者" to "author","出版社" to "publisher")) Row(horizontalArrangement=Arrangement.spacedBy(5.dp)) {
            BookText(label,13,true,modifier=Modifier.width(57.dp));for(book in listOf(a,b)) BookText(book.lib(key).ifBlank { "未填写" },modifier=Modifier.weight(1f))
        }
    }
    BookFold("目录覆盖","m27-contents-fold-original") {
        BookText("目录重合 ${common.size} 项，只反映已录入资料。")
        Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
            for((ref,book) in pair) Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(5.dp)) {
                BookText(if(ref==left) "第一本" else "第二本",14,true);BookText(book.lib("toc").ifBlank { "尚未录入目录" })
                BookText(book.lib("summary").ifBlank { "暂无简介" });BookText(book.lib("provenance"))
                val catalog=ref.startsWith("editions:")
                if(!ref.startsWith("wishlist:")) {
                    BookButton(if(ref==left) "查看第一本" else "查看第二本"){open(if(catalog) "catalog" else "detail",book.libId)}
                    if(writable && !book.libArchived) BookButton("补充目录"){open(if(catalog) "catalogEdit" else "edit",book.libId)}
                } else BookButton("查看想读清单"){open("wish")}
            }
        }
    }
    BookText("ⓘ 资料来源  各书目已录入的简介、主题、目录及版次信息。",12,color=bookMuted)
    if(writable && !right.startsWith("wishlist:")) {
        BookText("加入 ${b.libName} · ${bookBadge(right,b)}",12,color=bookBlue)
        BookButton("♡ 加入想读清单",Modifier.fillMaxWidth(),true){addWish(b,right.startsWith("editions:"))}
    }
    BookButton("返回",Modifier.fillMaxWidth(),onClick=pop)
    BookFold("更换对比书目"){picker()}
}
