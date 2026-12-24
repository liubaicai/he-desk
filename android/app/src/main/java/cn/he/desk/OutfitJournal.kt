package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import org.json.JSONObject

private fun JSONObject.weatherSet()=lib("source")=="weather" || !isNull("weather")
private fun LibraryNav.pieces(row:JSONObject):List<JSONObject> {
    val snapshots=row.libArray("items").associateBy {it.libId}
    return row.libIds().map {item(kind,it) ?: snapshots[it] ?: JSONObject().put("id",it).put("name","已移除")}
}

@Composable internal fun OutfitDisplay(pieces:List<JSONObject>,modifier:Modifier) {
    Column(modifier,verticalArrangement=Arrangement.Center,horizontalAlignment=Alignment.CenterHorizontally) {
        val groups=pieces.take(6).chunked(if(pieces.size>4)3 else 2)
        groups.forEach { group -> Row(Modifier.fillMaxWidth().weight(1f),horizontalArrangement=Arrangement.Center) {
            group.forEach {g->
                val m=Modifier.weight(1f).fillMaxHeight().padding(3.dp)
                if(g.lib("photo").isNotEmpty()) Image(wardrobePainter(g.lib("photo"), wardrobeBay(g)),null,m) else LibThumb(g,false,m)
            }
        } }
    }
}

@Composable private fun LibraryNav.Heart(x:JSONObject) {
    val favorite=x.optBoolean("favorite")
    TextButton(enabled=writable,onClick={save("outfits",x.libCopy().put("favorite",!favorite),false)},contentPadding=PaddingValues(0.dp),modifier=Modifier.width(38.dp)) {
        Text(if(favorite)"♥" else "♡",fontSize=23.sp,color=if(favorite)Color(0xffcd645b) else Color(0xff774d3c))
    }
}

@Composable internal fun LibraryNav.OutfitList() {
    if(writable)WebAction("新建"){open("outfit","new:$id")}
    var q by rememberSaveable {mutableStateOf("")}
    var source by rememberSaveable {mutableStateOf("全部")}
    var season by rememberSaveable {mutableStateOf("")}
    OutlinedTextField(q,{q=it.take(100)},Modifier.fillMaxWidth(),placeholder={Text("搜索搭配")},leadingIcon={Picture("/assets/icons/search-96x96.png",Modifier.size(18.dp))},singleLine=true,shape=CircleShape,trailingIcon={TextButton({q=""}){Text(if(q.isEmpty())"搜索" else "清空")}})
    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(4.dp)) {
        for(label in listOf("全部","自建","收藏","天气推荐")) {
            val on=label==source
            Box(Modifier.height(43.dp).clip(CircleShape).background(if(on)logBlue else Color(0xfff7eade)).clickable{source=label}.padding(horizontal=10.dp),contentAlignment=Alignment.Center) {
                Text(label,fontSize=13.sp,fontWeight=FontWeight.Bold,color=if(on)Color.White else logInk)
            }
        }
        JournalSelect(season.ifEmpty{"季节"},listOf("" to "季节")+LibraryRules.seasons.map{it to it},Modifier.weight(1f)){season=it}
    }
    val results=rows("outfits").filter {x-> (id.isEmpty()||id in x.libIds()) && x.libMatches(q) && (season.isBlank()||x.lib("season")==season) && when(source){
        "收藏"->x.optBoolean("favorite");"天气推荐"->x.weatherSet();"自建"->!x.weatherSet();else->true
    }}
    if(results.isEmpty()) {
        LibPanel { Picture("/assets/decorations/m14-heading-shelf-original.webp",Modifier.fillMaxWidth().height(108.dp));Text("还没有符合条件的搭配",fontWeight=FontWeight.Bold);JournalButton("去试穿",Modifier.fillMaxWidth(),true){ui.go("tryon")} }
        return
    }
    LibPages(results,8){pageRows->pageRows.forEach {x->key(x.libId){
        val garments=pieces(x)
        Surface(onClick={open("outfitDetail",x.libId)},shape=RoundedCornerShape(18.dp),color=logMilk,border=BorderStroke(1.dp,logEdge),shadowElevation=2.dp) {
            Row(Modifier.fillMaxWidth().heightIn(min=174.dp)) {
                Box(Modifier.weight(1.06f).aspectRatio(1f).clipToBounds()) {
                    coil.compose.AsyncImage("file:///android_asset/assets/backgrounds/bg-nursery-room-mobile.webp",null,Modifier.fillMaxSize(),contentScale=androidx.compose.ui.layout.ContentScale.Crop,alignment=Alignment.CenterStart)
                    Box(Modifier.fillMaxSize().background(Brush.horizontalGradient(listOf(Color(0x40fff5dd),Color(0x94fff6ec),Color(0xfffbf0e3)))))
                    Row(Modifier.fillMaxSize().padding(23.dp,22.dp,13.dp,27.dp),horizontalArrangement=Arrangement.SpaceBetween) {
                        repeat(2) { Spacer(Modifier.width(5.dp).fillMaxHeight().background(Color(0xffc99a6c),CircleShape)) }
                    }
                    Box(Modifier.fillMaxWidth().padding(start=16.dp,top=18.dp,end=6.dp).height(9.dp).background(Brush.verticalGradient(listOf(Color(0xfff3c99b),Color(0xffbe8552))),CircleShape))
                    Hanger(false,Modifier.align(Alignment.TopCenter).padding(top=20.dp).size(57.dp,24.dp))
                    OutfitDisplay(garments,Modifier.fillMaxSize().padding(25.dp,36.dp,16.dp,26.dp))
                    Picture("/assets/decorations/prop-whale-plush.webp",Modifier.align(Alignment.BottomStart).padding(bottom=12.dp,start=5.dp).size(51.dp))
                }
                Column(Modifier.weight(1f).heightIn(min=174.dp).padding(8.dp),verticalArrangement=Arrangement.SpaceBetween) {
                    Column {
                        Row(verticalAlignment=Alignment.CenterVertically) {Text(x.libName,Modifier.weight(1f),fontSize=20.sp,fontWeight=FontWeight.Bold,maxLines=2,overflow=TextOverflow.Ellipsis);Heart(x)}
                        JournalCaption(if(x.weatherSet())"天气推荐" else "自建",Modifier.background(Color(0xffe1edf4),CircleShape).padding(8.dp,4.dp))
                        if(garments.any { !it.libWearable }) JournalCaption("部分单品需核对")
                    }
                    JournalButton("去试穿",Modifier.fillMaxWidth(),true){ui.go("tryon/set/${x.libId}")}
                }
            }
        }
    }}}
}

@Composable internal fun LibraryNav.OutfitDetail() {
    val outfit=item("outfits") ?: return AccessNotice(ui)
    if(writable) {
        WebAction("编辑"){open("outfit",id)}
        val favorite=outfit.optBoolean("favorite")
        WebAction(if(favorite) "♥ 已收藏" else "♡ 收藏",secondary=true) {
            save("outfits",outfit.libCopy().put("favorite",!favorite),false)
        }
    }
    val parts=pieces(outfit)
    val count=rows("wear").count{it.lib("sourceOutfitId")==id}
    Box(Modifier.fillMaxWidth().height(198.dp).background(Brush.verticalGradient(listOf(logMilk,Color(0xffffe7cf))))) {
        Picture("/assets/decorations/m16-park-shelf-original.webp",Modifier.align(Alignment.BottomStart).width(100.dp))
        Picture("/assets/decorations/prop-house-lamp-thumb.webp",Modifier.align(Alignment.BottomEnd).size(60.dp))
        Text(outfit.libName,Modifier.width(128.dp).padding(6.dp),fontSize=25.sp,lineHeight=29.sp,fontWeight=FontWeight.Bold,maxLines=3)
        Column(Modifier.align(Alignment.CenterEnd).fillMaxWidth(.64f),horizontalAlignment=Alignment.CenterHorizontally) {
            OutfitDisplay(parts,Modifier.weight(1f).fillMaxWidth().border(5.dp,Color(0xffd5a276),RoundedCornerShape(18.dp)).padding(10.dp))
            Picture("/assets/decorations/prop-wood-pedestal.webp",Modifier.fillMaxWidth().height(33.dp))
        }
    }
    Row(Modifier.fillMaxWidth().background(Color(0xfff3ede8),RoundedCornerShape(18.dp)).padding(10.dp),verticalAlignment=Alignment.CenterVertically) {
        Picture("/assets/decorations/decoration-sprout.svg",Modifier.size(38.dp));Column(Modifier.weight(1f)) {
            Text(if(outfit.weatherSet())"天气推荐" else "家庭自建搭配",fontWeight=FontWeight.Bold)
            JournalCaption(outfit.libLine("season","scene","notes").ifBlank{"未填推荐备注，可按当天活动和体感调整。"})
        }
    }
    LibPanel {
        Text("组成单品 （${parts.size}件）",fontWeight=FontWeight.Bold)
        parts.forEach {x->LibItem(x,false,x.libLine("season","care","fit")){ if(item(kind,x.libId)!=null)open("detail",x.libId) else ui.message("该单品已移除") }}
    }
    JournalButton(if(count==0)"还没有关联的穿着记录   ›" else "关联的穿着记录 $count 次   ›",Modifier.fillMaxWidth()){open("wearHistory","outfit:$id")}
    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
        JournalButton("去试穿",Modifier.weight(1f),true){ui.go("tryon/set/$id")}
        if(writable) JournalButton("记录今天穿了",Modifier.weight(1f)){open("wear","outfit:$id")}
    }
    if(writable) LibConfirm("删除搭配","确认删除「${outfit.libName}」？历史穿着记录仍会保留。") {ui.remove("outfits",id);if(item("outfits")==null)pop()}
}

@Composable internal fun LibraryNav.WearTimeline() {
    if(writable)WebAction("新记录"){open("wear",if(id.startsWith("outfit:"))id else "new:$id")}
    val matches=rows("wear").filter {id.isEmpty() || id in it.libIds() || id=="outfit:${it.lib("sourceOutfitId")}"}.sortedByDescending {it.lib("date")}
    if(matches.isEmpty()) LibPanel {Text("还没有穿着记录"); JournalButton("去试穿"){ui.go("tryon")} }
    else LibPages(matches){group->group.forEach{x->
        Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(8.dp)) {
            Box(Modifier.size(15.dp).border(2.dp,Color(0xffcdaa88),CircleShape))
            Surface(onClick={open("wear",x.libId)},shape=RoundedCornerShape(14.dp),border=BorderStroke(1.dp,logEdge),color=logMilk,shadowElevation=2.dp) {
                Row(Modifier.fillMaxWidth().heightIn(min=48.dp).padding(horizontal=10.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                    Picture("/assets/decorations/m17-timeline-room-original.webp",Modifier.size(35.dp));Text(x.lib("date").takeLast(5).replace("-","月")+"日",fontWeight=FontWeight.Bold);Text(x.libName,Modifier.weight(1f),fontWeight=FontWeight.Bold,maxLines=1,overflow=TextOverflow.Ellipsis);Text("›")
                }
            }
        }
    }}
}
