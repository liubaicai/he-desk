package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import org.json.JSONObject
import java.text.Collator
import java.util.Locale

internal val bookInk = Color(0xFF33271F)
internal val bookMuted = Color(0xFF795E4B)
internal val bookBlue = Color(0xFF2B677C)
internal val bookEdge = Color(0xFFEBC9AE)
internal val bookCream = Color(0xFFFFF9F1)

@Composable internal fun BookText(value: String, size: Int = 13, bold: Boolean = false,
    color: Color = bookInk, modifier: Modifier = Modifier, lines: Int = Int.MAX_VALUE, center: Boolean = false) {
    Text(value, modifier, color, fontSize = size.sp, lineHeight = (size * 1.32f).sp, letterSpacing = 0.sp,
        fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal, maxLines = lines,
        overflow = TextOverflow.Ellipsis, textAlign = if (center) TextAlign.Center else TextAlign.Start)
}

@Composable internal fun BookButton(label: String, modifier: Modifier = Modifier, primary: Boolean = false,
    compact: Boolean = false, onClick: () -> Unit) {
    val shape = RoundedCornerShape(if (primary) 22.dp else 15.dp)
    val base = if (primary) modifier.shadow(2.dp,shape).background(Brush.verticalGradient(listOf(Color(0xFF4A91A4),Color(0xFF31768B))),shape)
        else modifier.background(bookCream,shape).border(1.dp,bookEdge,shape)
    Box(base.clip(shape).clickable(role=Role.Button,onClick=onClick).heightIn(min=if(compact) 35.dp else 44.dp)
        .padding(horizontal=9.dp,vertical=4.dp), contentAlignment=Alignment.Center) {
        BookText(label, if(primary && !compact) 15 else 12, true, if(primary) Color.White else bookInk, center=true)
    }
}

@Composable internal fun BookCard(color: Color = Color(0xFFFFFAF4), content: @Composable ColumnScope.() -> Unit) {
    val shape=RoundedCornerShape(16.dp)
    Column(Modifier.fillMaxWidth().shadow(2.dp,shape).background(color,shape).border(1.dp,Color(0xFFF0DFCA),shape).padding(10.dp),
        verticalArrangement=Arrangement.spacedBy(7.dp),content=content)
}

@Composable internal fun BookFold(title:String, art:String="", initial:Boolean=false, content:@Composable ColumnScope.()->Unit) {
    var shown by rememberSaveable { mutableStateOf(initial) }
    BookCard {
        Row(Modifier.fillMaxWidth().clickable { shown=!shown }.heightIn(min=34.dp),verticalAlignment=Alignment.CenterVertically,
            horizontalArrangement=Arrangement.spacedBy(7.dp)) {
            if(art.isNotEmpty()) Picture("/assets/decorations/$art.webp", Modifier.size(35.dp))
            BookText(title,15,true,modifier=Modifier.weight(1f))
            Picture("/assets/icons/chevron-${if(shown) "up" else "down"}.svg",Modifier.size(16.dp))
        }
        if(shown) content()
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable internal fun BookActions(content: @Composable () -> Unit) {
    FlowRow(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(6.dp),verticalArrangement=Arrangement.spacedBy(5.dp)) { content() }
}

@Composable internal fun BookScanMark(label:String, color:Color, click:()->Unit) {
    Box(Modifier.size(44.dp).clip(RoundedCornerShape(10.dp)).clickable(role=Role.Button,onClick=click)
        .semantics { contentDescription=label },contentAlignment=Alignment.Center) {
        Canvas(Modifier.size(21.dp)) {
            val u=size.width/24f
            fun line(a:Int,b:Int,c:Int,d:Int) = drawLine(color, androidx.compose.ui.geometry.Offset(a*u,b*u),
                androidx.compose.ui.geometry.Offset(c*u,d*u),1.8f*u,StrokeCap.Round)
            for(x in listOf(4,20)) for(y in listOf(3,21)) {
                line(x,y,if(x<12) 8 else 16,y); line(x,y,x,if(y<12) 7 else 17)
            }
            line(3,12,21,12)
        }
    }
}

@Composable internal fun BookSearch(hint:String, value:String, change:(String)->Unit, scan:(()->Unit)?=null,
    submitLabel:String="", submit:()->Unit={}) {
    val focus=LocalFocusManager.current
    val shape=RoundedCornerShape(22.dp)
    val search={ focus.clearFocus(); submit() }
    Box(Modifier.fillMaxWidth().heightIn(min=44.dp)) {
        Box(Modifier.matchParentSize().padding(vertical=if(scan!=null)4.dp else 0.dp).background(bookCream,shape).border(1.dp,Color(0xFFC7B9AD),shape))
        Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(3.dp)) {
            Box(Modifier.size(44.dp).clickable(onClick=search).semantics { contentDescription="搜索" },contentAlignment=Alignment.Center) {
                Picture("/assets/icons/search.svg",Modifier.size(18.dp))
            }
            BasicTextField(value, {change(it.take(140))}, Modifier.weight(1f).semantics {contentDescription=hint},singleLine=true,
                keyboardActions=KeyboardActions(onSearch={search()}),keyboardOptions=KeyboardOptions(imeAction=ImeAction.Search),
                textStyle=TextStyle(color=bookInk,fontSize=16.sp), decorationBox={ field ->
                    Box(Modifier.fillMaxWidth().heightIn(min=36.dp),contentAlignment=Alignment.CenterStart) {
                        if(value.isEmpty()) BookText(hint,16,color=Color(0xFF807A7B), lines=1)
                        field()
                    }
                })
            if(value.isNotEmpty()) BookText("×",20,color=bookMuted,modifier=Modifier.clickable {change("")}.semantics { contentDescription="清除搜索词" }.padding(9.dp))
            if(scan!=null) {
                Spacer(Modifier.size(1.dp,26.dp).background(Color(0xFFD8C9BD)))
                BookScanMark("扫 ISBN 买前查重",bookBlue,scan)
            }
            if(submitLabel.isNotEmpty()) BookButton(submitLabel,primary=true,onClick=search)
        }
    }
}

@Composable internal fun BookCover(b:JSONObject, modifier:Modifier, caption:Boolean=false, dark:Boolean=false) {
    val context=LocalContext.current
    val version by SyncStore.changes.collectAsState()
    val photo=b.lib("photo")
    val model=remember(photo,version) { runCatching { resourceSource(context,photo) }.getOrNull() }
    var loaded by remember(model,version) { mutableStateOf(false) }
    val shape=if(caption) RoundedCornerShape(2.dp,4.dp,3.dp,1.dp) else RoundedCornerShape(6.dp,7.dp,3.dp,3.dp)
    Box(modifier.shadow(3.dp,shape).background(Brush.horizontalGradient(listOf(Color(0xFFEDCF9C),Color(0xFFFFF1CD))),shape)
        .border(0.7.dp,Color(0x5364401C),shape).clip(shape)) {
        if(model!=null) AsyncImage(model,null,Modifier.matchParentSize(),contentScale=ContentScale.Crop,onSuccess={loaded=true},onError={loaded=false})
        if(!loaded || caption && !photo.startsWith("/assets/samples/books/")) {
            val shade=if(dark && loaded) Color(0xDD213657) else Color(0xEAFFF4DC)
            BookText(b.libName,if(caption) 11 else 12,true,if(dark && loaded) Color(0xFFFFF0BA) else Color(0xFF3A271A),
                Modifier.fillMaxWidth().background(Brush.verticalGradient(listOf(shade,shade.copy(alpha=.68f),Color.Transparent)))
                    .padding(start=if(caption) 8.dp else 4.dp,end=3.dp,top=if(caption) 5.dp else 9.dp,bottom=4.dp),2,true)
        }
        if(caption) Box(Modifier.matchParentSize().background(Brush.horizontalGradient(0f to Color(0x47301707),.04f to Color.Transparent,
            .06f to Color(0x30543122),.08f to Color(0x56FFFFFF),.12f to Color.Transparent,.96f to Color.Transparent,1f to Color(0x29502900))))
    }
}

internal val JSONObject.shelfIsbn get() = if(lib("isbnSource")=="candidate") "" else LibraryRules.isbn(lib("isbn"))
internal val JSONObject.shelfKey get() = shelfIsbn.ifBlank { "copy:$libId" }
internal val JSONObject.availableCopy get() = !libSet && libStock=="在家" && !optBoolean("exclude") && !libArchived && !optBoolean("deleted")
internal data class ShelfPick(val book:JSONObject,val copies:List<JSONObject>,val last:String)

// Keep physical-copy reactions separate from edition-level dates used for rotation.
internal class ShelfReading(books:List<JSONObject>, logs:List<JSONObject>, editions:List<JSONObject>, child:String, today:String) {
    private val copyDates=mutableMapOf<String,String>()
    private val editionDates=mutableMapOf<String,String>()
    private val reactions=mutableMapOf<String,MutableList<String>>()
    private val counts=mutableMapOf<String,Int>()
    var latest:JSONObject?=null
        private set
    val readCount get() = counts[latest?.libId] ?: 0
    fun liked(book:JSONObject) = reactions[book.libId]?.all { it=="喜欢" || it=="很喜欢" } == true
    init {
        val copies=books.filterNot { it.libSet }.associateBy { it.libId }
        val known=editions.map { it.libId }.toSet()
        val legacy=logs.none { it.lib("childId").ifBlank{child}!=child }
        val moodDates=mutableMapOf<String,String>()
        val sorted=logs.filter { !it.optBoolean("deleted") && !it.libArchived && it.libId.isNotBlank() &&
            (it.lib("childId")==child || legacy && it.lib("childId").isBlank()) && it.lib("date")<=today && LibraryRules.validDate(it.lib("date")) }
            .distinctBy { it.libId }.sortedWith(compareByDescending<JSONObject>{it.lib("date")}.thenBy {it.libId})
        for(log in sorted) {
            val date=log.lib("date"); val code=LibraryRules.isbn(log.lib("isbn")); val key=log.lib("bookId")
            if(log.lib("editionId").isNotBlank()) {
                if(key.isBlank() && code.isNotBlank() && log.lib("editionId") in known && log.lib("source") in listOf("图书馆","借阅")) editionDates.putIfAbsent(code,date)
                continue
            }
            val book=copies[key] ?: continue
            // Rotation follows the recorded edition even after the copy's ISBN was corrected.
            if(code.isNotBlank()) editionDates.putIfAbsent(code,date)
            if(code.isBlank() || code==book.shelfIsbn) copyDates.putIfAbsent(key,date)
            if(log.lib("isbn").isNotBlank() && (code.isBlank() || code!=book.shelfIsbn)) continue
            if(log.lib("source") !in listOf("","自有","owned")) continue
            if(book.availableCopy && latest==null) latest=book
            counts[key]=(counts[key]?:0)+1
            if(log.lib("mood") in LibraryRules.moods) {
                moodDates.putIfAbsent(key,date)
                if(moodDates[key]==date) reactions.getOrPut(key){mutableListOf()}.add(log.lib("mood"))
            }
        }
    }
    fun picks(books:List<JSONObject>):List<ShelfPick> {
        val order=Collator.getInstance(Locale.CHINA)
        return books.filter { it.availableCopy }.groupBy { it.shelfKey }.map { (key,group) ->
            val sorted=group.sortedWith(compareBy<JSONObject> { copyDates[it.libId].orEmpty() }.thenBy { it.libId })
            ShelfPick(sorted.first(),sorted,maxOf(editionDates[key].orEmpty(),copyDates[sorted.last().libId].orEmpty()))
        }.sortedWith(compareBy<ShelfPick>{ it.last }.thenComparator { a,b -> order.compare(a.book.libName,b.book.libName) })
    }
}

@Composable internal fun LibraryNav.shelfReading():ShelfReading {
    val all=ui.rows("books"); val logs=ui.rows("reading"); val editions=ui.rows("editions"); val day=LibraryRules.today()
    return remember(all,logs,editions,child,day) { ShelfReading(all.filterNot{it.optBoolean("deleted")},logs,editions.filterNot{it.optBoolean("deleted")},child,day) }
}
