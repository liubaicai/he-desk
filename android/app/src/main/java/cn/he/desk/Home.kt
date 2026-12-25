package cn.he.desk

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import coil.compose.AsyncImage
import org.json.JSONObject

private val peach = Color(0xffdf8e70)

@Composable internal fun TodayHeader(ui: Desk) {
    Row(Modifier.fillMaxWidth().statusBarsPadding().height(56.dp).padding(horizontal = HouseStyle.page),
        verticalAlignment = Alignment.CenterVertically) {
        Row(Modifier.semantics { contentDescription = "小鲸成长屋" }.clickable { ui.go("today") },
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Image(androidx.compose.ui.res.painterResource(R.drawable.whale), null, Modifier.size(42.dp).clip(CircleShape))
            Picture("/assets/decorations/m01-brand-wordmark-original.webp", Modifier.size(111.dp,28.dp))
        }
        Spacer(Modifier.weight(1f))
        val avatar = if (ui.home().lib("avatarPreset") == "whale") "decorations/prop-whale-plush.webp" else "samples/avatars/sample-avatar-toddler-thumb.webp"
        IconButton({ ui.go("settings") }, Modifier.semantics { contentDescription = "设置" }) {
            Picture("/assets/$avatar", Modifier.size(36.dp).clip(CircleShape))
        }
    }
}

@Composable internal fun TodayScreen(ui: Desk) {
    val look = ui.homeLook()
    val clothes = remember(look.toString()) { look }
    var weather by rememberSaveable { mutableIntStateOf(0) }
    val day = houseDay()
    val reminder = homeReminders(ui, day.toString())
    val draftCount = ui.rows("drafts").count { it.liveRecord }
    val net = costEntries(ui.rows("purchases"), CostFilter(from = day.withDayOfMonth(1).toString(), to = day.toString()))
        .sumOf { it.amount ?: 0L }
    CompositionLocalProvider(LocalContentColor provides HouseStyle.ink) {
        BoxWithConstraints(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xfffff9f1), Color(0xfff8eddf))))) {
            val width = maxWidth
            val scroll = rememberScrollState()
            val request = ui.scrollHome
            val reduce=LocalReduceMotion.current
            LaunchedEffect(request) { if (request > 0) { if(reduce) scroll.scrollTo(0) else scroll.animateScrollTo(0) } }
            Column(Modifier.fillMaxSize().verticalScroll(scroll)) {
                Row(Modifier.fillMaxWidth().padding(start=HouseStyle.page,end=HouseStyle.page,top=5.dp,bottom=10.dp),
                    verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(5.dp)) {
                    BoxWithConstraints(Modifier.weight(1f)) {
                        val size = minOf((width.value*.0535f).coerceIn(15f,24f), maxWidth.value / 10.6f / androidx.compose.ui.platform.LocalDensity.current.fontScale)
                        Row {
                            Text("今天，也在好好长大。", fontWeight=FontWeight.ExtraBold, fontSize=size.sp,
                                lineHeight=(size*1.4f).sp, maxLines=1, modifier=Modifier.drawBehind {
                                    drawLine(Color(0xffeea288),Offset(6.dp.toPx(),this.size.height),Offset(this.size.width*.41f,this.size.height-5.dp.toPx()),2.dp.toPx())
                                })
                            Icon(Icons.Rounded.Favorite,null,Modifier.padding(top=3.dp).size(12.dp).rotate(14f),tint=peach)
                        }
                    }
                    HomeWeather(ui,weather)
                }
                HomeRoom(ui,clothes)
                Column(Modifier.padding(start=HouseStyle.page,end=HouseStyle.page,top=1.dp,bottom=HouseStyle.section),verticalArrangement=Arrangement.spacedBy(HouseStyle.gap)) {
                    OutfitCard(ui, clothes) { weather++ }
                    ReadingCard(ui)
                    HomeLink({ui.go("garments/reminders/")},Color(0xfffaede0)) {
                        Icon(Icons.Outlined.Notifications,null,Modifier.size(15.dp),tint=peach)
                        Text(reminder,style=HouseStyle.type(14))
                    }
                    if (!ui.readOnly) {
                        HomeLink({ui.go("costs")}) {
                            Text("本月净投入",style=HouseStyle.type(14))
                            Text("¥" + java.math.BigDecimal.valueOf(net,2).stripTrailingZeros().toPlainString(),color=HouseStyle.sea,style=HouseStyle.type(14,true))
                        }
                        if (draftCount > 0) {
                            var opened by rememberSaveable { mutableStateOf(false) }
                            HomeLink({opened=!opened}) { Text("录入待办 $draftCount 项",style=HouseStyle.type(14)) }
                            if (opened) HouseActionRow {
                                HouseButton("草稿 $draftCount 份", actionCell(), compact=true) { ui.go("tasks/drafts") }
                                HouseButton("查看素材任务", actionCell(), compact=true) { ui.go("tasks/jobs") }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable private fun HomeRoom(ui: Desk, clothes: List<JSONObject>) {
    Box(Modifier.fillMaxWidth().aspectRatio(4f/3f).background(Color(0xffefd1b4))) {
        val room = "/assets/backgrounds/bg-nursery-room-mobile.webp"
        AsyncImage(updatedFile(ui.context,room) ?: "file:///android_asset$room",null,Modifier.fillMaxSize(),contentScale=ContentScale.Crop)
        BabyStage(clothes,Modifier.fillMaxSize(),home=true, onExample = {ui.go("tryon")})
        if (!ui.readOnly) {
            var open by remember { mutableStateOf(false) }
            BackHandler(open) { open=false }
            Column(Modifier.align(Alignment.BottomEnd).padding(HouseStyle.page), horizontalAlignment=Alignment.End,
                verticalArrangement=Arrangement.spacedBy(HouseStyle.gap)) {
                HouseAction(compact=true, onClick={open=!open}) {
                    Picture("/assets/icons/camera-96x96.png",Modifier.size(16.dp))
                    Text("拍照录入")
                }
                if(open) Row(horizontalArrangement=Arrangement.spacedBy(HouseStyle.gap)) {
                    HouseButton("拍衣物",primary=true,compact=true) {ui.go("capture/garments")}
                    HouseButton("拍图书",compact=true) {ui.go("capture/books")}
                }
            }
        }
    }
}

@Composable private fun HomeLink(onClick:()->Unit, color:Color=HouseStyle.paper, content:@Composable RowScope.()->Unit) {
    Row(Modifier.fillMaxWidth().houseCard(color).clickable(onClick=onClick).heightIn(min=HouseStyle.action)
        .padding(horizontal=HouseStyle.inset,vertical=HouseStyle.gap),verticalAlignment=Alignment.CenterVertically) {
        Row(Modifier.weight(1f),horizontalArrangement=Arrangement.spacedBy(HouseStyle.gap),verticalAlignment=Alignment.CenterVertically,content=content)
        Text("›",style=HouseStyle.type(16,true))
    }
}

@Composable private fun OutfitCard(ui: Desk, clothes: List<JSONObject>, openWeather:()->Unit) = HouseCard {
    val suggestion = ui.savedWeather(false)?.let { ui.manualAdvice(it) }
    val garments = ui.usable()
    val former = ui.rows("garments").any { !it.optBoolean("deleted") && it.lib("assignedChildId").ifBlank {ui.childId} == ui.childId }
    val examples = clothes.isNotEmpty() && clothes.all { it.libId.startsWith("sample-") }
    val empty = examples && ui.previewIds().isEmpty()
    val previous = ui.rows("weather").firstOrNull { it.libId == "home" && it.liveRecord }
    val source = when {
        examples -> "内置示例 · 我的 ${garments.size} 件"
        suggestion != null -> "按今天手填天气选搭"
        previous != null -> "未用旧天气 · 手工搭配"
        else -> "从可穿衣物选搭"
    }
    Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(6.dp)) {
        val shirt = remember { PathParser().parsePathString("M8 4.6 4.1 6l-2 4.1L6 12l1.2-2v8.5h9.6V10l1.1 2 3.9-1.9-2-4.1-3.9-1.4a4.1 4.1 0 0 1-7.9 0Z").toPath() }
        Canvas(Modifier.size(18.dp)) {
            drawContext.canvas.save()
            drawContext.canvas.scale(size.width / 24f, size.height / 24f)
            drawPath(shirt, peach)
            drawContext.canvas.restore()
        }
        Text("今日穿搭",Modifier.weight(1f),style=HouseStyle.type(16,true))
        Text(source,Modifier.clip(CircleShape).background(HouseStyle.tint).clickable(onClick=openWeather).padding(horizontal=HouseStyle.gap,vertical=4.dp),style=HouseStyle.type(12),color=HouseStyle.sea)
    }
    Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(HouseStyle.gap)) {
        if(empty) {
            Text(when { garments.isNotEmpty() -> "没有合身可穿的衣物"; former -> "目前没有在用衣物"; ui.home().optBoolean("demo", true) -> "去衣柜试穿示例 ›"; else -> "还没录入衣物" },Modifier.weight(1f).clickable { ui.go("garments") },style=HouseStyle.type(14))
            if (garments.isEmpty() && !ui.readOnly) HouseButton("拍照录入",compact=true) {ui.go("capture/garments")}
            else HouseButton("查看衣柜",compact=true) {ui.go("garments")}
        } else if(clothes.isEmpty()) Text("未选择单品",Modifier.weight(1f),style=HouseStyle.type(14))
        else Row(Modifier.weight(1f),horizontalArrangement=Arrangement.spacedBy(5.dp)) {
            for(g in clothes) {
                val photo=g.lib("photo")
                Box(Modifier.weight(1f).height(64.dp).clip(RoundedCornerShape(HouseStyle.small)).background(Color(0xfff5eada))
                    .clickable { ui.go(if(g.libId.startsWith("sample-")) "tryon" else "garments/detail/${g.libId}") }
                    .semantics { contentDescription=g.libName }.padding(5.dp),contentAlignment=Alignment.Center) {
                    if(photo.isNotBlank()) Picture(photo,Modifier.fillMaxSize()) else Text(g.libName,style=HouseStyle.type(12),maxLines=2)
                }
            }
        }
        if (!empty) HouseButton("更换穿搭",primary=true,compact=true) {ui.go("tryon")}
    }
    if (suggestion != null && suggestion.missing.isNotEmpty()) {
        Text("还缺：" + suggestion.missing.joinToString("、"),Modifier.clickable {ui.go("garments")}.padding(4.dp),style=HouseStyle.type(12),color=HouseStyle.sea)
    }
}

@Composable private fun ReadingCard(ui: Desk) = HouseCard {
    val books = ui.rows("books").filter { it.liveRecord }
    val (book,count) = tonightBook(books,ui.rows("reading"),ui.childId,houseDay().toString())
    val sample = if (books.isEmpty() && ui.home().optBoolean("demo", true)) remember { sampleBooks().first() } else null
    val detail = { ui.go(if (book == null) "books" else "books/detail/${book.libId}") }
    Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(HouseStyle.gap)) {
        val cover=(book ?: sample)?.lib("photo").orEmpty()
        Picture(cover.ifEmpty {"/assets/decorations/decoration-little-book.svg"},Modifier.size(62.dp,70.dp).clip(RoundedCornerShape(8.dp)).background(Color(0xfff5eada)).clickable(onClick=detail))
        Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(3.dp)) {
            Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(5.dp)) {
                Picture("/assets/icons/book-open-96x96.png",Modifier.size(16.dp))
                Text("今晚一起读",style=HouseStyle.type(16,true))
            }
            Text(when {book!=null->"《${book.libName.removeSurrounding("《","》")}》";sample!=null->"《${sample.libName}》· 示例";books.isEmpty()->"书架还没有图书";else->"暂时没有可推荐的单册"},
                Modifier.clickable(onClick=detail),style=HouseStyle.type(14,true),maxLines=2,overflow=TextOverflow.Ellipsis)
            Text(when { count>0->"已共读 $count 次";book!=null->"还没有这本书的共读记录";sample!=null->"去书架看共读提示";books.isEmpty()->"放进第一本想共读的书";else->"可去书架查看现有藏书" },style=HouseStyle.type(12),color=HouseStyle.muted)
        }
        when {
            book!=null && !ui.readOnly -> HouseButton("记录共读",compact=true){ ui.go("books/reading/new:${book.libId}") }
            books.isEmpty() && !ui.readOnly -> HouseButton("录入一本书",compact=true){ui.go("capture/books")}
            else -> HouseButton("去书架",compact=true){ui.go("books")}
        }
    }
}
