package cn.he.desk

import android.graphics.BitmapFactory
import androidx.compose.foundation.*
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ShoppingCart
import androidx.compose.material3.Icon
import androidx.compose.material3.AlertDialog
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.*
import kotlinx.coroutines.launch
import org.json.JSONObject

@Composable internal fun LibraryNav.BookshelfHome() {
    val all=rows()
    val showSamples=ui.home().optBoolean("demo",true)
    val samples=remember(showSamples,all) {
        if (showSamples) sampleBooks().filterNot { book ->
            all.any { it.libId==book.libId || it.libName==book.libName }
        } else emptyList()
    }
    var preview by rememberSaveable { mutableStateOf("") }
    samples.find { it.libId==preview }?.let { book ->
        AlertDialog(onDismissRequest={ preview="" },title={ BookText(book.libName,20,true) },
            text={
                Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(12.dp)) {
                    Picture(book.lib("photo"),Modifier.fillMaxWidth().height(220.dp))
                    BookText("示例绘本 · ${book.lib("tag")} · 共读提示",14,true,color=bookBlue)
                    BookText(book.lib("prompt"),16)
                }
            }, confirmButton={ BookButton("回到书架") { preview="" } })
    }
    val reading=shelfReading()
    val top=reading.latest
    val next=remember(all,reading) {
        val picks=reading.picks(all).filterNot { it.copies.any { copy->copy.libId==top?.libId } }
        picks.firstOrNull { top!=null && it.book.lib("tag").isNotBlank() && it.book.lib("tag")!=top.lib("tag") } ?: picks.firstOrNull()
    }
    var q by rememberSaveable { mutableStateOf("") }
    var theme by rememberSaveable { mutableStateOf(id) }
    var index by rememberSaveable { mutableIntStateOf(0) }
    val filtered=remember(all,samples,q,theme) {
        val term=LibraryRules.norm(q); val isbn=LibraryRules.isbn(q)
        (all+samples).filter { b -> (theme.isBlank() || b.lib("tag")==theme) && when {
            q.isBlank() -> true
            isbn.isNotBlank() -> LibraryRules.isbn(b.lib("isbn"))==isbn
            else -> term.isNotEmpty() && listOf("name","author","tag","isbn").any { term in LibraryRules.norm(b.lib(it)) }
        } }
    }
    val last=filtered.lastIndex.coerceAtLeast(0)/6
    val current=index.coerceIn(0,last)
    val focus=LocalFocusManager.current
    val bg=Brush.verticalGradient(listOf(Color(0xFFFCF2E7),Color(0xFFFFF8F0),Color(0xFFFAEFE1)))
    Column(Modifier.fillMaxSize().background(bg).verticalScroll(rememberScrollState()).padding(top=HouseStyle.section,bottom=22.dp),
        verticalArrangement=Arrangement.spacedBy(HouseStyle.gap)) {
        val inset=Modifier.fillMaxWidth().padding(horizontal=HouseStyle.page)
        Box(inset) { BookSearch("搜书名 / ISBN",q,{q=it;index=0},scan={open("check","scan")}) }
        Box(inset) { ThemeRail(theme) { focus.clearFocus();theme=it;index=0 } }
        ShelfFurniture(filtered.drop(current*6).take(6),reading) {
            if (it in samples) preview=it.libId else open("detail",it.libId)
        }
        if(filtered.isEmpty()) Box(inset) {
            BookCard {
                Row(Modifier.fillMaxWidth(), verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                    val filtering=q.isNotBlank() || theme.isNotBlank()
                    BookText(if(filtering) "没找到匹配的图书" else "书架现在还空着",15,true,modifier=Modifier.weight(1f))
                    if(filtering) BookButton("清空筛选") { q="";theme="";index=0;focus.clearFocus() }
                    else if(writable) BookButton("录入一本书",primary=true) { ui.go("capture/books") }
                }
            }
        }
        if(last>0) Row(inset,verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(HouseStyle.gap)) {
            if(current>0) BookButton("‹ 上一架",compact=true){index=current-1}
            BookText("第 ${current+1} / ${last+1} 架 · ${filtered.count { it !in samples }} 项藏书",12,color=bookMuted,modifier=Modifier.weight(1f),center=true)
            if(current<last) BookButton("下一架 ›",compact=true){index=current+1}
        }
        Column(inset,verticalArrangement=Arrangement.spacedBy(HouseStyle.gap)) {
            if(all.isNotEmpty()) {
                val record=writable && all.any { it.availableCopy }
                Row(Modifier.fillMaxWidth().houseCard().heightIn(min=74.dp).padding(HouseStyle.inset),
                    verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(HouseStyle.gap)) {
                    if(top!=null) BookCover(top,Modifier.size(58.dp))
                    Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(5.dp)) {
                        BookText(if(top!=null) "继续一起读" else "一起读一本",16,true)
                        BookText(if(top!=null) "${top.libName} · 已共读 ${reading.readCount} 次" else "从现有书目选择，或查看共读记录",11,color=bookMuted)
                        if(top!=null && reading.liked(top)) BookText("♥ 喜欢",11,true,Color(0xFFA63B37),Modifier.background(Color(0xFFFFE8E3),RoundedCornerShape(8.dp)).padding(horizontal=6.dp))
                    }
                    HouseAction(primary=true,compact=true,onClick={ if(record) open("reading","new:${top?.libId.orEmpty()}") else open("history") }) {
                        if(record) coil.compose.AsyncImage("file:///android_asset/assets/icons/book-open-48x48.png",null,Modifier.size(16.dp),colorFilter=ColorFilter.tint(Color.White))
                        androidx.compose.material3.Text(if(record) "记录共读" else "查看共读")
                    }
                }
            }
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(11.dp)).background(Brush.horizontalGradient(listOf(Color(0xFFFFEDC9),Color(0xFFFFF6E6))))
                .border(1.dp,Color(0xFFECD9B3),RoundedCornerShape(11.dp)).padding(start=10.dp,end=6.dp,top=1.dp,bottom=1.dp),verticalAlignment=Alignment.CenterVertically) {
                Row(Modifier.weight(1f).heightIn(min=44.dp).clickable { open("check") },verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(7.dp)) {
                    Icon(Icons.Outlined.ShoppingCart,null,Modifier.size(20.dp),tint=Color(0xFFA76B28))
                    BookText("买前查一查",15,true)
                    Spacer(Modifier.size(1.dp,16.dp).background(Color(0xFFE4CAA1)))
                    BookText("搜书名或 ISBN，看看家里有没有",12,color=Color(0xFF684D39),modifier=Modifier.weight(1f))
                }
                if(writable) Box(Modifier.background(Color(0xB3FFFBF2),RoundedCornerShape(10.dp))) {
                    BookScanMark("拍封面查重",bookMuted) { open("check","cover") }
                }
            }
            Column {
                Row(verticalAlignment=Alignment.CenterVertically) {
                    BookText(" ✦ ",12,color=Color(0xFFBD822E)); BookText("下一本读什么",16,true); BookText(" ✦",12,color=Color(0xFFBD822E))
                }
                if(next==null) Row(Modifier.fillMaxWidth().padding(top=5.dp).background(Color(0xFFFFF1DF),RoundedCornerShape(14.dp))
                    .border(1.dp,bookEdge,RoundedCornerShape(14.dp)).clickable { open("recommend","discover") }.padding(horizontal=11.dp,vertical=8.dp),verticalAlignment=Alignment.CenterVertically) {
                    BookText("为宝宝找本好书",13,modifier=Modifier.weight(1f)); BookText("›",20,color=bookMuted)
                } else Row(Modifier.fillMaxWidth().clickable { open("detail",next.book.libId) }.padding(horizontal=5.dp,vertical=4.dp),
                    horizontalArrangement=Arrangement.spacedBy(10.dp),verticalAlignment=Alignment.CenterVertically) {
                    BookCover(next.book,Modifier.size(92.dp,62.dp))
                    Column(Modifier.weight(1f)) {
                        BookText(next.book.libName,15,true)
                        Row(verticalAlignment=Alignment.CenterVertically) {
                            BookText("推荐理由",11,color=bookBlue,modifier=Modifier.background(Color(0xFFDEEFF9),RoundedCornerShape(4.dp)).padding(horizontal=4.dp))
                            BookText(if(next.last.isEmpty()) " 换一本还没记录过共读的书。" else " 从家里的书轮流读。",11,color=bookMuted,modifier=Modifier.weight(1f))
                        }
                        BookText("${next.copies.size} 个可用副本",11,color=bookMuted)
                    }
                    BookText("›",20,color=bookMuted)
                }
            }
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(6.dp)) {
                BookButton("管理图书",Modifier.weight(1f)) { open("items",JSONObject().put("q",q.trim()).put("theme",theme).toString()) }
                BookButton("想读清单",Modifier.weight(1f)) { open("wish") }
                BookButton("发现新书",Modifier.weight(1f)) { open("recommend","discover") }
            }
        }
    }
}

@Composable private fun ThemeRail(active:String, change:(String)->Unit) {
    val scroll=rememberScrollState();val scope=rememberCoroutineScope()
    val themes=listOf("")+LibraryRules.themes
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val width=((maxWidth+22.dp)*.149f).coerceIn(52.dp,58.dp)
        val overflow=scroll.canScrollForward || scroll.canScrollBackward
        val end=!scroll.canScrollForward && scroll.canScrollBackward
        LaunchedEffect(active) {
            if(active.isEmpty()) scroll.scrollTo(0)
            else if(themes.indexOf(active)>=5) scroll.scrollTo(scroll.maxValue)
        }
        Row(horizontalArrangement=Arrangement.spacedBy(3.dp)) {
            Row(Modifier.weight(1f).horizontalScroll(scroll),horizontalArrangement=Arrangement.spacedBy(HouseStyle.gap)) {
                for(tag in themes) {
                    HouseChip(tag.ifEmpty { "全部" },active==tag,Modifier.widthIn(min=width)) { change(tag) }
                }
            }
            if(overflow) Box(Modifier.size(HouseStyle.compact).clip(HouseStyle.shapes.small).background(bookCream).border(1.dp,HouseStyle.edge,HouseStyle.shapes.small)
                .clickable { scope.launch { scroll.animateScrollTo(if(end) 0 else scroll.maxValue) } }
                .semantics { contentDescription=if(end) "返回前面的主题" else "查看后面的主题" },contentAlignment=Alignment.Center) {
                Picture("/assets/icons/chevron-right.svg",Modifier.size(16.dp).rotate(if(end)180f else 0f))
            }
        }
    }
}

@Composable private fun ShelfFurniture(books:List<JSONObject>, reading:ShelfReading, detail:(JSONObject)->Unit) {
    val context=LocalContext.current
    val wood=remember { val bytes=resourceBytes(context,"/assets/furniture/furniture-bookshelf-mobile.webp");BitmapFactory.decodeByteArray(bytes,0,bytes.size).asImageBitmap() }
    Box(Modifier.fillMaxWidth().padding(horizontal=5.dp)) {
        BoxWithConstraints(Modifier.fillMaxWidth().padding(top=22.dp).aspectRatio(1.55f)
            .semantics { if (books.isEmpty()) contentDescription="空书架" }) {
            val w=maxWidth;val h=maxHeight
            Canvas(Modifier.fillMaxSize()) {
                val split=(size.height*151/286).toInt()
                drawImage(wood,IntOffset(24,23),IntSize(432,135),IntOffset.Zero,IntSize(size.width.toInt(),split))
                drawImage(wood,IntOffset(24,239),IntSize(432,90),IntOffset(0,split),IntSize(size.width.toInt(),size.height.toInt()-split))
            }
            coil.compose.AsyncImage("file:///android_asset/assets/backgrounds/bg-bookshelf-original-frame.webp",null,Modifier.fillMaxSize(),contentScale=ContentScale.FillBounds)
            Picture("/assets/backgrounds/bg-bookshelf-original-header.webp",Modifier.offset(y=(-22).dp).fillMaxWidth().aspectRatio(941f/304f))
            for((i,b) in books.withIndex()) key(b.libId) {
                val x=w*(.09f+(i%3)*.82f*.24f);val y=h*(.13f+(i/3)*.77f*.56f)
                ShelfVolume(b,i,books.size==1,reading.liked(b),Modifier.offset(x,y).size(w*.82f*.24f,h*.77f*.44f)) { detail(b) }
            }
        }
    }
}

@Composable private fun ShelfVolume(b:JSONObject,i:Int,single:Boolean,liked:Boolean,modifier:Modifier,detail:()->Unit) {
    val state=when { b.libStock!="在家"->b.libStock;liked->"喜欢";else->b.libReading.ifEmpty { "未标记" } }
    val source=remember { MutableInteractionSource() };val pressing by source.collectIsPressedAsState()
    val lean=when { pressing->0f;single->-7f;else->listOf(-5f,-2f,4f,3f,3f,7f)[i] }
    val turn=when { pressing->9f;single->28f;else->listOf(37f,44f,32f,42f,34f,42f)[i] }
    val scale=listOf(.98f,.9f,.95f,.98f,.99f,.88f)[i]
    val binding=listOf(0xFF9A5039,0xFF376475,0xFF647449,0xFF966B44,0xFF945569,0xFF3F736D)[i]
    BoxWithConstraints(modifier.clickable(source,null,role=Role.Button,onClick=detail).semantics {contentDescription="${b.libName}，$state"}) {
        val coverWidth=maxWidth*.96f;val spine=coverWidth*.22f*kotlin.math.sin(Math.toRadians(turn.toDouble())).toFloat()
        val height=maxHeight*scale
        Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth(.87f).height(5.dp).background(Color(0x60613312),RoundedCornerShape(50)))
        Box(Modifier.align(Alignment.BottomStart).offset(x=maxWidth*.1f).size(coverWidth,height).graphicsLayer {
            rotationZ=lean;transformOrigin=TransformOrigin(.5f,1f)
        }) {
            Box(Modifier.matchParentSize().graphicsLayer {rotationY=turn;rotationX=-5f;cameraDistance=380f*density;transformOrigin=TransformOrigin(.5f,1f)}) {
                BookCover(b,Modifier.fillMaxSize(),true,i==1)
            }
            val edge=coverWidth*((1f-kotlin.math.cos(Math.toRadians(turn.toDouble())).toFloat())/2f)
            Box(Modifier.offset(x=edge-spine).size(spine,height).clip(RoundedCornerShape(2.dp)).background(Color(binding))
                .background(Brush.horizontalGradient(listOf(Color(0x44000000),Color(0x33FFFFFF),Color.Transparent,Color(0x33000000)))),contentAlignment=Alignment.Center) {
                BookText(b.libName,9,color=Color(0xFFFFF3CF),modifier=Modifier.wrapContentSize(unbounded=true).requiredWidth(height-10.dp).rotate(90f),lines=1,center=true)
            }
        }
        val (fg,bg)=when(state) {
            "喜欢"->Color(0xFFA63B37) to Color(0xFFFFE8E3)
            "常读"->Color(0xFF17607E) to Color(0xFFE5F4FC)
            "借出"->Color(0xFF944139) to Color(0xFFFFF0E5)
            else->Color(0xFF604F45) to Color(0xFFFFF9EF)
        }
        Row(Modifier.align(Alignment.TopEnd).offset((-3).dp,(-9).dp).shadow(1.dp,RoundedCornerShape(9.dp)).background(bg).padding(horizontal=5.dp,vertical=1.dp),
            verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(2.dp)) {
            if(state=="喜欢") BookText("♥",9,color=fg) else Picture("/assets/icons/book-${if(b.libReading=="常读") "open" else "closed"}.svg",Modifier.size(10.dp))
            BookText(state,9,color=fg)
        }
    }
}
